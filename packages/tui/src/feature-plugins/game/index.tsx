import { Plugin } from "@opencode/plugin/tui"
import { onBlur, onFocus } from "@opentui/solid"
import { createEffect, on, onCleanup, onMount, Show, untrack } from "solid-js"
import { useConfig } from "../../config"
import { registerCommandScope, type CommandOverride } from "../../context/command-scope"
import { Keymap, MODE } from "../../context/keymap"
import { useClient } from "../../context/client"
import { useData } from "../../context/data"
import { useLocal } from "../../context/local"
import { t } from "../../i18n"
import { useToast } from "../../ui/toast"
import { canRunCommand, selectionSlash } from "./balatro/commands"
import { BalatroDeckPanel } from "./balatro/deck-panel"
import { createBalatroDialogs } from "./balatro/dialogs"
import {
  attachPlaytime,
  detachPlaytime,
  forgetPlaytime,
  loadPlaytime,
  persistPlaytime,
  playtimeActivity,
  playtimeBlur,
  playtimeTick,
} from "./balatro/playtime"
import { activeSessionID, deletedSessions, setActiveSessionID } from "./balatro/session"
import { BalatroSidebar } from "./balatro/sidebar"
import { BalatroPromptInfo, BalatroStatusBar } from "./balatro/status-bar"
import { DECKS } from "./balatro/data"
import { balatroStore, createInitialSave, parseIndices } from "./balatro/store"
import type { BalatroSave, NewRunChoice } from "./balatro/types"

export const BALATRO_AGENT_ID = "balatro"
const BALATRO_ALLOWED_COMMANDS = new Set([
  "session.list",
  "session.rename",
  "help.show",
  "theme.switch",
  "opencode.settings",
  "app.exit",
  "open.menu",
])
const BALATRO_DISABLED_COMMANDS = new Set([
  "model.list",
  "model.cycle_recent",
  "model.cycle_recent_reverse",
  "model.cycle_favorite",
  "model.cycle_favorite_reverse",
  "agent.list",
  "agent.cycle",
  "agent.cycle.reverse",
  "variant.list",
  "variant.cycle",
  "speed.list",
  "speed.cycle",
  "usage.show",
  "mcp.list",
  "provider.connect",
  "session.compact",
  "session.fork",
  "session.undo",
  "session.redo",
  "messages.copy",
  "session.copy",
  "session.export",
  "session.aside",
  "prompt.skills",
  "session.interrupt",
  "session.background",
  "session.toggle.thinking",
  "session.verbosity.cycle",
  "session.toggle.exploration_grouping",
  "session.child.first",
  "session.queued_prompts",
  "session.parent",
  "session.cd",
  "session.move",
  "prompt.editor",
  "diff.open",
  "session.terminal",
  "terminal.toggle",
  "terminal.select",
  "terminal.close",
  "session.sidebar.toggle",
  "session.quick_switch.1",
  "session.quick_switch.2",
  "session.quick_switch.3",
  "session.quick_switch.4",
  "session.quick_switch.5",
  "session.quick_switch.6",
  "session.quick_switch.7",
  "session.quick_switch.8",
  "session.quick_switch.9",
  "pane.focus.left",
  "pane.focus.right",
  "prompt.queue",
  "prompt.images.view",
  "plugins.list",
  "stats.open",
  "server.pair",
  "service.restart",
  "location.reload",
  "opencode.debug",
  "opencode.highlights",
  "opencode.status",
  "session.new",
  "session.clear",
  "session.find",
  "session.timeline",
  "app.debug",
  "app.console",
])
const BALATRO_ALLOWED_SETTINGS = new Set([
  "language",
  "game.sequence_input",
  "theme.name",
  "theme.mode",
  "animations",
  "session.sidebar",
  "session.scrollbar",
  "scroll.speed",
  "scroll.acceleration",
  "mouse",
  "terminal.title",
  "terminal.copy",
  "highlights",
])
const BALATRO_COMMAND_OVERRIDES: Record<string, CommandOverride> = {
  "session.list": { title: "Switch game", group: "Game", suggested: false },
  "session.rename": { title: "Rename game", group: "Game" },
  "open.menu": { title: "Open game", group: "Game" },
  "opencode.settings": { title: "Settings", suggested: false },
  "theme.switch": { title: "Theme" },
  "app.exit": { title: "Exit" },
}

let activeDialogs: ReturnType<typeof createBalatroDialogs> | undefined

export function openBalatroPack() {
  activeDialogs?.openPack()
}

let stagedRun: { sessionID: string; run: NewRunChoice } | undefined

export function openBalatroNewRun(start: (run: NewRunChoice) => void) {
  activeDialogs?.openDeckSelect(start)
}

export function stageBalatroRun(sessionID: string, run: NewRunChoice) {
  stagedRun = { sessionID, run }
}

function takeStagedRun(sessionID: string) {
  if (stagedRun?.sessionID !== sessionID) return undefined
  const run = stagedRun.run
  stagedRun = undefined
  return run
}

type SessionRecord = {
  version: number
  sessionID: string
  savedAt: number
  run: BalatroSave
}

function BalatroSessionState(props: { context: Plugin.Context; sessionID: string }) {
  const sessionID = props.sessionID
  const [record, updateRecord] = props.context.storage.store<SessionRecord>(`record.${sessionID}`, {
    initial: { version: 1, sessionID, savedAt: 0, run: createInitialSave() },
  })
  let disposed = false
  let hydrating = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = JSON.stringify(record.run ?? createInitialSave())

  async function saveRecord(run: BalatroSave) {
    await updateRecord((draft) => {
      draft.version = 1
      draft.sessionID = sessionID
      draft.savedAt = Date.now()
      draft.run = run
    })
  }

  onMount(() => {
    balatroStore.flush()
    const run = record.run?.hasSave ? record.run : createInitialSave()
    balatroStore.restore(run)
    setActiveSessionID(sessionID)
    attachPlaytime(sessionID)
    hydrating = false
    const staged = takeStagedRun(sessionID)
    if (staged) {
      balatroStore.startNewRun(staged.deckId, staged.stakeId)
      queueMicrotask(() => activeDialogs?.openBlinds())
    } else if (!run.hasSave) queueMicrotask(() => activeDialogs?.openDeckSelect())
    else if (run.phase === "blinds") queueMicrotask(() => activeDialogs?.openBlinds())
    else if (run.phase === "pack") queueMicrotask(() => activeDialogs?.openPack())
  })

  createEffect(() => {
    const run = balatroStore.snapshot()
    if (hydrating || balatroStore.state.animating) return
    const json = JSON.stringify(run)
    if (json === last) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (disposed || deletedSessions.has(sessionID)) return
      last = json
      void saveRecord(run)
    }, 0)
  })

  createEffect(() => {
    if (!balatroStore.state.hasSave) return
    const deck = DECKS.find((entry) => entry.id === balatroStore.state.deckId)?.name ?? balatroStore.state.deckId
    const ante = balatroStore.state.ante
    const title = untrack(() => t("Balatro · {{deck}} · Ante {{ante}}", { deck: t(deck), ante }))
    void props.context.client.session.update({ sessionID, title }).catch(() => {})
  })

  onCleanup(() => {
    detachPlaytime()
    disposed = true
    clearTimeout(timer)
    balatroStore.flush()
    const run = balatroStore.snapshot()
    if (!deletedSessions.has(sessionID) && activeSessionID() === sessionID) {
      void saveRecord(run).then(() => props.context.storage.flush())
    }
    if (activeSessionID() === sessionID) setActiveSessionID(undefined)
  })

  return null
}

export default Plugin.define({
  id: "balatro.game",
  setup(context) {
    const dialogs = createBalatroDialogs(context)
    activeDialogs = dialogs

    context.ui.slot({
      prepend: "prompt.footer",
      render: (props) => <BalatroStatusBar sessionID={props.sessionID} />,
    })

    // The play/discard preview line under the composer, shown only inside a run.
    context.ui.slot({
      append: "prompt.metadata",
      render: () => <BalatroPromptInfo />,
    })

    context.ui.slot({
      append: "sidebar.content",
      render: (props) => <BalatroSidebar sessionID={props.sessionID} />,
    })

    context.ui.slot({
      prepend: "session.composer.top",
      render: (props) => <BalatroSessionState context={context} sessionID={props.sessionID} />,
    })

    // The full-screen deck viewer, opened by /deck on the session route.
    context.ui.slot({
      append: "session.panel",
      render: (panel) => (
        <Show when={panel.name === "deck"}>
          <BalatroDeckPanel close={panel.close} />
        </Show>
      ),
    })

    context.ui.slot({
      append: "app",
      render() {
        const data = useData()
        const client = useClient()
        const local = useLocal()
        const toast = useToast()
        const keymap = Keymap.use()
        const config = useConfig()
        const sequenceInput = () => config.data.game?.sequence_input === true

        const unregisterScope = registerCommandScope(BALATRO_AGENT_ID, {
          filter: (command) =>
            Boolean(
              command.id?.startsWith("balatro.") ||
                (command.id !== undefined && BALATRO_ALLOWED_COMMANDS.has(command.id)),
            ),
          disabled: BALATRO_DISABLED_COMMANDS,
          settings: false,
          allowedSettings: BALATRO_ALLOWED_SETTINGS,
          overrides: BALATRO_COMMAND_OVERRIDES,
          unknownSlashMessage: "Unknown balatro command",
          commandsOnly: true,
          plainInputMessage: "balatro accepts commands only · /balatro for the menu",
          sessionNoun: { singular: "game", plural: "games" },
          openDialog: {
            placeholder: "Search games…",
            refreshing: "Refreshing games…",
            empty: "No recent games",
            searching: "Searching games…",
            noMatches: () => "No matches · search all games with {{shortcut}}",
          },
        })
        onCleanup(unregisterScope)
        onCleanup(
          keymap.intercept(
            "key",
            ({ event }) => {
              if (keymap.mode.current() === MODE.base) return
              const menuKey =
                event.ctrl &&
                !event.shift &&
                !event.meta &&
                !event.option &&
                !event.super &&
                (event.name.toLowerCase() === "m" || event.baseCode === 77 || event.baseCode === 109)
              if (!menuKey) return
              event.preventDefault()
              event.stopPropagation()
            },
            { priority: 100 },
          ),
        )

        onMount(() => {
          loadPlaytime(context.storage)
          const timer = setInterval(playtimeTick, 1000)
          onCleanup(() => clearInterval(timer))
        })
        onFocus(playtimeActivity)
        onBlur(playtimeBlur)
        onCleanup(keymap.intercept("key:after", playtimeActivity))

        onCleanup(
          context.data.on("session.deleted", (event) => {
            const sessionID = event.data.sessionID
            deletedSessions.add(sessionID)
            forgetPlaytime(sessionID)
            if (activeSessionID() === sessionID) {
              setActiveSessionID(undefined)
              balatroStore.restore(createInitialSave())
            }
            void context.storage.flush().then(() => context.storage.remove(`record.${sessionID}`))
            setTimeout(() => void context.storage.remove(`record.${sessionID}`), 300)
          }),
        )

        const [migration, updateMigration] = context.storage.store<{ done: boolean }>("migration", {
          initial: { done: false },
        })
        let migrated = false
        async function migrateLegacy() {
          if (migrated || migration.done) return
          const [legacy] = context.storage.store<{ run: BalatroSave }>("save", {
            initial: { run: createInitialSave() },
          })
          if (!legacy.run?.hasSave) {
            migrated = true
            await updateMigration((draft) => {
              draft.done = true
            })
            return
          }
          const location = context.location
          if (!location) return
          const existing = data.session.list().find((session) => session.title === "Imported Game")
          const created =
            existing ?? data.session.create({ title: "Imported Game", agent: BALATRO_AGENT_ID, location })
          const [, updateRecord] = context.storage.store<SessionRecord>(`record.${created.id}`, {
            initial: { version: 1, sessionID: created.id, savedAt: 0, run: createInitialSave() },
          })
          await updateRecord((draft) => {
            draft.version = 1
            draft.sessionID = created.id
            draft.savedAt = Date.now()
            draft.run = legacy.run
          })
          migrated = true
          await updateMigration((draft) => {
            draft.done = true
          })
        }
        let migrationAttempts = 0
        function tryMigrate() {
          if (migrated || migration.done) return
          if (!context.location) {
            if (++migrationAttempts < 50) setTimeout(tryMigrate, 100)
            return
          }
          void migrateLegacy()
        }
        queueMicrotask(tryMigrate)
        createEffect(
          on(
            () => client.connection.status(),
            (status) => {
              if (status === "connected") tryMigrate()
            },
          ),
        )

        const balatroAgentAvailable = () =>
          local.agent.list().some((agent) => agent.id === BALATRO_AGENT_ID)

        function ensureBalatroSession(): "created" | "existing" | undefined {
          const route = context.ui.router.current()
          const agent = balatroAgentAvailable() ? BALATRO_AGENT_ID : undefined
          if (route.type !== "session") {
            const location = context.location
            if (!location) return
            const created = data.session.create({ location, ...(agent ? { agent } : {}) })
            context.ui.router.navigate({ type: "session", sessionID: created.id })
            return "created"
          }
          if (agent && local.agent.current()?.id !== agent) {
            local.agent.set(agent)
            client.api.session.switchAgent({ sessionID: route.sessionID, agent }).catch(() => {})
          }
          return "existing"
        }

        // Each command hides itself when the current state cannot act on it, so
        // the palette and slash completion only offer usable entries.
        const can = (id: string) => () => canRunCommand(id, balatroStore.state)

        context.keymap.layer(() => ({
          mode: "global",
          commands: [
            {
              id: "balatro.menu",
              title: "Balatro menu",
              group: "Balatro",
              palette: true,
              slash: { name: "balatro" },
              bind: "ctrl+m",
              enabled: can("balatro.menu"),
              run() {
                const state = ensureBalatroSession()
                if (state !== "created") dialogs.openMenu()
              },
            },
            {
              id: "balatro.play",
              title: "Play cards",
              description: "Open the card selector to play cards",
              group: "Balatro",
              palette: true,
              slash: selectionSlash("play", sequenceInput()),
              enabled: can("balatro.play"),
              async run(input) {
                if (!sequenceInput()) {
                  balatroStore.openCardSelect("play")
                  return
                }
                const indices = parseIndices(input, balatroStore.state.hand.length)
                if (indices === undefined) {
                  toast.show({ message: t("Open the card selector with /play"), variant: "warning" })
                  return
                }
                if (indices.length === 0) {
                  balatroStore.openCardSelect("play")
                  return
                }
                const res = await balatroStore.playIndices(indices)
                if (!res.ok && res.error) {
                  toast.show({ message: t(res.error), variant: "warning" })
                }
              },
            },
            {
              id: "balatro.buy",
              title: "Buy",
              description: "Open the item selector",
              group: "Balatro",
              palette: true,
              slash: selectionSlash("buy", sequenceInput()),
              enabled: can("balatro.buy"),
              run(input) {
                if (!sequenceInput()) {
                  balatroStore.openCardSelect("buy")
                  return
                }
                const indices = parseIndices(
                  input,
                  balatroStore.state.shopItems.filter((item) => !item.sold).length,
                )
                if (indices === undefined) {
                  toast.show({ message: t("Open the item selector with /buy"), variant: "warning" })
                  return
                }
                if (indices.length === 0) {
                  balatroStore.openCardSelect("buy")
                  return
                }
                const res = balatroStore.buyIndices(indices)
                if (!res.ok) {
                  toast.show({ message: t(res.reason ?? "Cannot buy"), variant: "warning" })
                } else if (res.openedPack) {
                  dialogs.openPack()
                }
              },
            },
            {
              id: "balatro.reroll",
              title: "Reroll shop",
              description: "Reroll the shop",
              group: "Balatro",
              palette: true,
              slash: { name: "reroll" },
              enabled: can("balatro.reroll"),
              run() {
                const res = balatroStore.rerollShop()
                if (!res.ok) {
                  toast.show({ message: t(res.reason ?? "Cannot reroll"), variant: "warning" })
                }
              },
            },
            {
              id: "balatro.next",
              title: "Next round",
              description: "Leave the shop and pick the next blind",
              group: "Balatro",
              palette: true,
              slash: { name: "next" },
              enabled: can("balatro.next"),
              run() {
                // While choosing a blind there is nothing to advance; reopen the dialog.
                if (balatroStore.state.phase === "blinds") {
                  dialogs.openBlinds()
                  return
                }
                balatroStore.nextRoundFromShop()
                dialogs.openBlinds()
              },
            },
            {
              id: "balatro.blinds",
              title: "Blinds",
              description: "View the blinds for this ante",
              group: "Balatro",
              palette: true,
              slash: { name: "blinds" },
              enabled: can("balatro.blinds"),
              run() {
                dialogs.openBlinds()
              },
            },
            {
              id: "balatro.discard",
              title: "Discard cards",
              description: "Open the card selector to discard cards",
              group: "Balatro",
              palette: true,
              slash: selectionSlash("discard", sequenceInput()),
              enabled: can("balatro.discard"),
              async run(input) {
                if (!sequenceInput()) {
                  balatroStore.openCardSelect("discard")
                  return
                }
                const indices = parseIndices(input, balatroStore.state.hand.length)
                if (indices === undefined) {
                  toast.show({ message: t("Open the card selector with /discard"), variant: "warning" })
                  return
                }
                if (indices.length === 0) {
                  balatroStore.openCardSelect("discard")
                  return
                }
                const res = await balatroStore.discardIndices(indices)
                if (!res.ok && res.error) {
                  toast.show({ message: t(res.error), variant: "warning" })
                }
              },
            },
            {
              id: "balatro.jokers",
              title: "Jokers",
              description: "Manage Jokers (reorder or sell)",
              group: "Balatro",
              palette: true,
              slash: { name: "jokers" },
              enabled: can("balatro.jokers"),
              run() {
                dialogs.openJokers()
              },
            },
            {
              id: "balatro.consumables",
              title: "Consumables",
              description: "Manage Consumables (use or sell)",
              group: "Balatro",
              palette: true,
              slash: { name: "consumables" },
              enabled: can("balatro.consumables"),
              run() {
                dialogs.openConsumables()
              },
            },
            {
              id: "balatro.endless",
              title: "Endless mode",
              description: "Continue this run into Endless Mode",
              group: "Balatro",
              palette: true,
              slash: { name: "endless" },
              enabled: can("balatro.endless"),
              run() {
                const res = balatroStore.endlessMode()
                if (!res.ok) {
                  toast.show({ message: t(res.reason ?? "Cannot continue"), variant: "warning" })
                  return
                }
                dialogs.openBlinds()
              },
            },
            {
              id: "balatro.status",
              title: "Run status",
              description: "View current run status",
              group: "Balatro",
              palette: true,
              slash: { name: "status" },
              enabled: can("balatro.status"),
              run() {
                dialogs.openStatus()
              },
            },
            {
              id: "balatro.deck",
              title: "Deck",
              description: "View every card in the deck grouped by suit",
              group: "Balatro",
              palette: true,
              slash: { name: "deck" },
              // A panel only exists on the session route, so the command needs one.
              enabled: () => can("balatro.deck")() && context.ui.router.current().type === "session",
              run() {
                context.ui.panel.open("deck", { presentation: "fullscreen" })
              },
            },
            {
              id: "balatro.sort",
              title: "Toggle sort",
              group: "Balatro",
              bind: "shift+tab",
              enabled: can("balatro.sort"),
              run() {
                balatroStore.toggleSortMode()
              },
            },
          ],
        }))

        return null
      },
    })

    return async () => {
      await persistPlaytime()
      await context.storage.flush()
    }
  },
})
