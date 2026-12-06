import { createSignal } from "solid-js"
import type { KeymapCommand } from "@opencode/plugin/tui/context"

export interface CommandScopeConfig {
  filter: (command: KeymapCommand) => boolean
  disabled?: ReadonlySet<string>
  settings?: boolean
  unknownSlashMessage?: string
  commandsOnly?: boolean
  plainInputMessage?: string
}

const [activeAgentId, setActiveAgentId] = createSignal<string | undefined>(undefined)
const scopes = new Map<string, CommandScopeConfig>()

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

export function filterScopedCommands(commands: readonly KeymapCommand[]): readonly KeymapCommand[] {
  const config = currentCommandScopeConfig()
  if (!config) return commands
  return commands.filter(config.filter)
}
