import { createMemo, createResource, createSignal, onMount, type JSX } from "solid-js"
import { createStore } from "solid-js/store"
import type { SessionInfo } from "@opencode/client"
import { TextAttributes, type RGBA } from "@opentui/core"
import { t } from "../i18n"
import { DIALOG_LIST_INSET, useDialog } from "../ui/dialog"
import { DialogSelect } from "../ui/dialog-select"
import { useRoute } from "../context/route"
import { useData } from "../context/data"
import { Keymap } from "../context/keymap"
import { useTheme } from "../context/theme"
import { useClient } from "../context/client"
import { useLocal } from "../context/local"
import { currentSessionNoun, scopedSessionTitle } from "../context/command-scope"
import { createDebouncedSignal } from "../util/signal"
import { Locale } from "../util/locale"
import { useToast } from "../ui/toast"
import { DialogSessionRename } from "./dialog-session-rename"
import { Spinner } from "./spinner"
import { errorMessage } from "../util/error"
import { useSessionTabs } from "../context/session-tabs"
import { useNewDesigns } from "../config"

export function DialogSessionList() {
  const dialog = useDialog()
  const route = useRoute()
  const data = useData()
  const theme = useTheme().surface("dialog")
  const client = useClient()
  const local = useLocal()
  const sessionTabs = useSessionTabs()
  const newDesigns = useNewDesigns()
  const toast = useToast()
  const [filter, setFilter] = createSignal("")
  const shortcuts = Keymap.useShortcuts()
  const noun = currentSessionNoun
  const [search, setSearch] = createDebouncedSignal("", 150)
  const [toDelete, setToDelete] = createSignal<string>()
  // balatro: 触底无限加载的累积页（云端 fetch_page 分页）
  const [extraPages, setExtraPages] = createStore<{
    sessions: SessionInfo[]
    cursor?: string
    loading: boolean
    done: boolean
  }>({ sessions: [], cursor: undefined, loading: false, done: false })

  const [searchResults, { mutate: setSearchResults }] = createResource(
    () => ({ query: search().trim() }),
    async ({ query }) => {
      try {
        setExtraPages({ sessions: [], cursor: undefined, loading: false, done: false })
        const response = await client.api.session.list({
          ...(query ? { search: query } : {}),
          limit: 50,
          order: "desc",
          parentID: null,
          archived: false,
        })
        return {
          query,
          sessions: response.data,
          cursor: response.cursor.next ?? undefined,
          error: undefined,
        }
      } catch (error) {
        // A transient transport failure must degrade search, not crash the TUI
        // through the root ErrorBoundary when the errored resource is read.
        return { query, sessions: [] as SessionInfo[], cursor: undefined, error }
      }
    },
  )

  const loadMore = () => {
    const cursor = searchResults.latest?.cursor ?? extraPages.cursor
    if (extraPages.loading || extraPages.done || !cursor || filter().trim()) return
    setExtraPages("loading", true)
    void client.api.session
      .list({
        limit: 50,
        order: "desc",
        parentID: null,
        cursor,
      })
      .then((response) => {
        const merged = [...extraPages.sessions, ...response.data]
        const seen = new Set<string>()
        const deduped = merged.filter((session) => (seen.has(session.id) ? false : (seen.add(session.id), true)))
        const next = response.cursor.next ?? undefined
        setExtraPages({ sessions: deduped, cursor: next, loading: false, done: !next })
      })
      .catch(() => setExtraPages("loading", false))
  }

  const currentSessionID = createMemo(() => (route.data.type === "session" ? route.data.sessionID : undefined))
  const localSessions = createMemo(() => {
    const query = filter().trim().toLowerCase()
    const sessions = data.session.list().filter((session) => session.time.archived === undefined)
    if (!query) return sessions
    return sessions.filter((session) => !session.parentID && scopedSessionTitle(session).toLowerCase().includes(query))
  })
  const sessions = createMemo(() => {
    const query = filter().trim()
    const local = localSessions()
    if (query !== search().trim()) return searchResults.latest?.sessions ?? local
    if (searchResults.loading) return searchResults.latest?.sessions ?? []
    const result = searchResults()
    if (result?.query !== query || result.error) return local
    if (!extraPages.sessions.length) return result.sessions
    const seen = new Set<string>()
    return [...result.sessions, ...extraPages.sessions].filter((session) =>
      seen.has(session.id) ? false : (seen.add(session.id), true),
    )
  })
  const searchState = createMemo(() => {
    const query = filter().trim()
    if (query !== search().trim() || searchResults.loading)
      return { message: t(query ? "Searching {{noun}}…" : "Loading {{noun}}…", { noun: t(noun().plural) }), error: false }
    const result = searchResults()
    if (result?.query === query && result.error)
      return {
        message: query
          ? t("Could not search {{noun}}. Change the search to try again.", { noun: t(noun().plural) })
          : t("Could not load {{noun}}.", { noun: t(noun().plural) }),
        error: true,
      }
    return { message: t(query ? "No {{noun}} found" : "No {{noun}} available", { noun: t(noun().plural) }), error: false }
  })

  const quickSwitchHint = createMemo(() => {
    if (sessionTabs.enabled()) return
    const first = shortcuts.get("session.quick_switch.1")
    const last = shortcuts.get("session.quick_switch.9")
    if (!first || !last) return
    return quickSwitchRange(first, last)
  })
  const quickSwitchFooterHints = createMemo(() => {
    const hint = quickSwitchHint()
    return hint && local.session.slots().length > 0 ? [{ title: t("switch"), label: hint }] : []
  })
  const options = createMemo(() => {
    const today = new Date().toDateString()
    const sessionMap = new Map(
      sessions()
        .filter((session) => !session.parentID)
        .map((session) => [session.id, session]),
    )
    const pinned = sessionTabs.enabled() ? [] : local.session.pinned().filter((sessionID) => sessionMap.has(sessionID))
    const pinnedSet = new Set(pinned)
    const slotByID = new Map(local.session.slots().map((sessionID, index) => [sessionID, index + 1]))

    const option = (session: SessionInfo, category: string) => {
      const slot = sessionTabs.enabled() ? undefined : slotByID.get(session.id)
      const deleting = toDelete() === session.id
      const attention = sessionTabs.status(session.id).attention
      return {
        title: deleting ? t("Press {{key}} again to confirm", { key: String(shortcuts.get("session.delete")) }) : scopedSessionTitle(session),
        value: session.id,
        category,
        bg: deleting ? theme.background.action.destructive.focused : undefined,
        fg: deleting ? theme.text.action.destructive.focused : undefined,
        gutter: sessionStatusGutter(
          theme,
          attention,
          !attention &&
            (data.session.status(session.id) === "running" ||
              data.session.family(session.id).some((id) => data.session.status(id) === "running")),
          slot === undefined ? undefined : () => <text fg={theme.hue.accent[200]}>{slot}</text>,
        ),
      }
    }

    const remaining = sessions()
      .filter((session) => !session.parentID && !pinnedSet.has(session.id))
      .map((session) => {
        const date = new Date(session.time.updated).toDateString()
        return option(session, date === today ? t("Today") : date)
      })

    return [...pinned.map((sessionID) => option(sessionMap.get(sessionID)!, t("Pinned"))), ...remaining]
  })

  onMount(() => dialog.setSize("large"))

  return (
    <DialogSelect
      title={t(Locale.titlecase(noun().plural))}
      searchInTitle
      titlePlaceholder={t("Search {{noun}}", { noun: t(noun().plural) })}
      options={options()}
      onLoadMore={loadMore}
      skipFilter={true}
      current={currentSessionID()}
      focusCurrent={false}
      preserveSelection
      onFilter={(query) => {
        setFilter(query)
        setSearch(query)
      }}
      emptyView={
        <box paddingLeft={DIALOG_LIST_INSET} paddingRight={DIALOG_LIST_INSET}>
          <text fg={searchState().error ? theme.text.feedback.error.base : theme.text.muted}>
            {searchState().message}
          </text>
        </box>
      }
      noMatchView={
        <box paddingLeft={DIALOG_LIST_INSET} paddingRight={DIALOG_LIST_INSET}>
          <text fg={searchState().error ? theme.text.feedback.error.base : theme.text.muted}>
            {searchState().message}
          </text>
        </box>
      }
      onMove={() => setToDelete(undefined)}
      onSelect={(option) => {
        // balatro: 从列表打开时强制刷新消息（同一会话重复打开时 route 不变、进入 effect 不重跑）
        data.session.message.invalidate(option.value)
        void data.session.message.sync(option.value).catch(() => undefined)
        route.navigate({ type: "session", sessionID: option.value })
        dialog.clear()
      }}
      actions={[
        {
          command: "session.pin.toggle",
          title: t("pin/unpin"),
          hidden: sessionTabs.enabled(),
          onTrigger: (option) => local.session.togglePin(option.value),
        },
        {
          command: "session.delete",
          title: t("delete"),
          onTrigger: (option: { value: string }) => {
            if (toDelete() !== option.value) {
              setToDelete(option.value)
              return
            }
            void client.api.session
              .remove({ sessionID: option.value })
              .then(() => {
                setSearchResults((result) =>
                  result
                    ? { ...result, sessions: result.sessions.filter((session) => session.id !== option.value) }
                    : result,
                )
              })
              .catch((error) => {
                setToDelete(undefined)
                toast.show({
                  message: t("Failed to delete {{noun}}: {{error}}", { noun: t(noun().singular), error: errorMessage(error) }),
                  variant: "error",
                  duration: 5000,
                })
              })
          },
        },
        {
          command: "session.rename",
          title: t("rename"),
          onTrigger: (option: { value: string }) => {
            // The row title may be the delete confirmation prompt, so prefill from the session itself.
            const session = sessions().find((session) => session.id === option.value)
            DialogSessionRename.show(dialog, option.value, session && scopedSessionTitle(session))
          },
        },
      ]}
      footerHints={newDesigns() ? [] : quickSwitchFooterHints()}
    />
  )
}

function quickSwitchRange(first: string, last: string) {
  const prefix = first.slice(0, -1)
  if (first.endsWith("1") && last === `${prefix}9`) return `${prefix}1-9`
  return `${first} through ${last}`
}

export function sessionStatusGutter(
  theme: ReturnType<ReturnType<typeof useTheme>["surface"]>,
  attention: "permission" | "question" | false,
  running: boolean,
  fallback?: () => JSX.Element,
) {
  if (attention) {
    return (color: RGBA) => (
      <text
        fg={color === theme.text.action.primary.focused ? color : theme.text.feedback.warning.base}
        attributes={TextAttributes.BOLD}
      >
        {attention === "permission" ? "!" : "?"}
      </text>
    )
  }
  if (running) return (color: RGBA) => <Spinner color={color} />
  return fallback
}
