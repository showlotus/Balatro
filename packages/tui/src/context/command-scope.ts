import { createSignal } from "solid-js"
import type { KeymapCommand } from "@opencode/plugin/tui/context"
import { withTimestampedFallback } from "@opencode/util/session-title-fallback"
import { t } from "../i18n"

export interface CommandOverride {
  title?: string
  group?: string
  suggested?: boolean
}

export interface CommandScopeOpenDialog {
  placeholder: string
  refreshing: string
  empty: string
  searching: string
  noMatches: (shortcut: string) => string
}

export interface CommandScopeSessionNoun {
  singular: string
  plural: string
}

export interface CommandScopeConfig {
  filter: (command: KeymapCommand) => boolean
  disabled?: ReadonlySet<string>
  settings?: boolean
  allowedSettings?: ReadonlySet<string>
  overrides?: Readonly<Record<string, CommandOverride>>
  unknownSlashMessage?: string
  commandsOnly?: boolean
  plainInputMessage?: string
  openDialog?: CommandScopeOpenDialog
  sessionNoun?: CommandScopeSessionNoun
}

const [activeAgentId, setActiveAgentId] = createSignal<string | undefined>(undefined)
const scopes = new Map<string, CommandScopeConfig>()
const SESSION_NOUN: CommandScopeSessionNoun = { singular: "session", plural: "sessions" }

export function setActiveCommandScope(agentId: string | undefined) {
  setActiveAgentId(agentId)
}

export function activeCommandScope(): string | undefined {
  return activeAgentId()
}

export function registerCommandScope(agentId: string, config: CommandScopeConfig) {
  scopes.set(agentId, config)
  return () => {
    if (scopes.get(agentId) === config) scopes.delete(agentId)
  }
}

export function currentCommandScopeConfig(): CommandScopeConfig | undefined {
  const id = activeAgentId()
  return id ? scopes.get(id) : undefined
}

export function currentSessionNoun(): CommandScopeSessionNoun {
  return currentCommandScopeConfig()?.sessionNoun ?? SESSION_NOUN
}

interface SessionTitleInfo {
  readonly title?: string
  readonly parentID?: string
  readonly time: {
    readonly created: number
  }
}

export function scopedSessionTitle(info: SessionTitleInfo): string {
  const noun = currentSessionNoun()
  if (info.title !== undefined || noun === SESSION_NOUN) return withTimestampedFallback(info)
  return t("{{kind}} {{noun}} - {{time}}", {
    kind: t(info.parentID ? "Child" : "New"),
    noun: t(noun.singular),
    time: new Date(info.time.created).toISOString(),
  })
}

export function filterScopedCommands(commands: readonly KeymapCommand[]): readonly KeymapCommand[] {
  const config = currentCommandScopeConfig()
  const scoped = config ? commands.filter(config.filter) : commands
  return scoped.map((command) => {
    const patch = command.id === undefined ? undefined : config?.overrides?.[command.id]
    const next = patch ? { ...command, ...patch } : command
    if (next.title === undefined && next.description === undefined && next.group === undefined) return next
    return {
      ...next,
      title: next.title === undefined ? undefined : t(next.title),
      description: next.description === undefined ? undefined : t(next.description),
      group: next.group === undefined ? undefined : t(next.group),
    }
  })
}
