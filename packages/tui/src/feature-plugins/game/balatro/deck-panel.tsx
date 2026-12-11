import { TextAttributes, type MarkdownOptions, type ScrollBoxRenderable } from "@opentui/core"
import { useRenderer, useTerminalDimensions } from "@opentui/solid"
import { createMemo, createSignal, For } from "solid-js"
import { useNewDesigns } from "../../../config"
import { Keymap } from "../../../context/keymap"
import { useTheme, useThemes } from "../../../context/theme"
import { t } from "../../../i18n"
import { GAME_COLORS_FILTER, createGameHook, gameColors } from "./colors"
import { DECKS, SUIT_ORDER, SUIT_SYMBOL } from "./data"
import { deckSuitCounts, formatDeckMessage } from "./formatter"
import { renderGameTable } from "./game-table"
import { balatroStore } from "./store"
import type { Suit } from "./types"

const TABS: (Suit | "all")[] = ["all", ...(Object.keys(SUIT_ORDER) as Suit[]).sort((a, b) => SUIT_ORDER[a] - SUIT_ORDER[b])]
const TAB_LABEL: Record<Suit | "all", string> = { all: "All", S: "Spades", H: "Hearts", C: "Clubs", D: "Diamonds" }

/** A top tab strip; the active tab swaps the table below instead of the whole view. */
function DeckTabs(props: { active: Suit | "all"; counts: Record<Suit, number>; compact: boolean; onSelect: (tab: Suit | "all") => void }) {
  const theme = useTheme()
  const newDesigns = useNewDesigns()
  const colors = () => gameColors(theme, newDesigns())
  const suitColor = (suit: Suit) => (suit === "H" || suit === "D" ? colors().red : colors().black)
  const label = (tab: Suit | "all") => {
    const count = tab === "all" ? balatroStore.state.fullDeck.length : props.counts[tab]
    if (tab === "all") return t("All {{count}}", { count })
    return props.compact
      ? `${SUIT_SYMBOL[tab]} ${count}`
      : `${SUIT_SYMBOL[tab]} ${t(TAB_LABEL[tab])} ${count}`
  }
  return (
    <box flexShrink={0} flexDirection="row" gap={1} paddingLeft={2} paddingRight={2}>
      <For each={TABS}>
        {(tab) => {
          const current = () => props.active === tab
          return (
            <box
              flexShrink={0}
              paddingLeft={1}
              paddingRight={1}
              backgroundColor={current() ? theme.background.action.primary.focused : undefined}
              onMouseUp={(event) => {
                event.stopPropagation()
                props.onSelect(tab)
              }}
            >
              <text
                fg={current() ? theme.text.action.primary.focused : theme.text.muted}
                attributes={current() ? TextAttributes.BOLD : undefined}
                selectable={false}
                wrapMode="none"
              >
                <span
                  style={{
                    fg: current() ? theme.text.action.primary.focused : tab === "all" ? undefined : suitColor(tab),
                  }}
                >
                  {label(tab)}
                </span>
              </text>
            </box>
          )
        }}
      </For>
    </box>
  )
}

/** Full-screen deck viewer: every owned card, grouped by suit. */
export function BalatroDeckPanel(props: { close: () => void }) {
  const theme = useTheme()
  const newDesigns = useNewDesigns()
  const { currentSyntax } = useThemes()
  const renderer = useRenderer()
  const dimensions = useTerminalDimensions()
  const state = balatroStore.state
  const colors = () => gameColors(theme, newDesigns())
  const hook = createGameHook(colors)
  const table: MarkdownOptions["renderBlock"] = (block) => renderGameTable(block, renderer, theme, colors)
  const [tab, setTab] = createSignal<Suit | "all">("all")
  const counts = createMemo(() => deckSuitCounts(state))
  const content = createMemo(() => {
    const selected = tab()
    return formatDeckMessage(state, selected === "all" ? undefined : selected)
  })
  const deck = () => {
    const name = DECKS.find((entry) => entry.id === state.deckId)?.name ?? state.deckId
    return t(name)
  }

  let scroll: ScrollBoxRenderable | undefined
  const scrollPage = (direction: -1 | 1) => {
    if (scroll) scroll.scrollBy(direction * Math.max(1, Math.floor(scroll.viewport.height - 2)))
  }
  // Always start a freshly picked suit at its first card.
  const selectTab = (next: Suit | "all") => {
    setTab(next)
    scroll?.scrollTo(0)
  }

  Keymap.createLayer(() => ({
    commands: [
      { bind: "escape,q", title: t("Close deck viewer"), group: "Balatro", run: props.close },
      { bind: "up,k", title: t("Scroll deck up"), group: "Balatro", run: () => scroll?.scrollBy(-1) },
      { bind: "down,j", title: t("Scroll deck down"), group: "Balatro", run: () => scroll?.scrollBy(1) },
      { bind: "pageup", title: t("Page deck up"), group: "Balatro", run: () => scrollPage(-1) },
      { bind: "pagedown", title: t("Page deck down"), group: "Balatro", run: () => scrollPage(1) },
      {
        bind: "left,shift+tab",
        title: t("Previous deck tab"),
        group: "Balatro",
        run: () => {
          const index = TABS.indexOf(tab())
          selectTab(TABS[(index - 1 + TABS.length) % TABS.length]!)
        },
      },
      {
        bind: "right,tab",
        title: t("Next deck tab"),
        group: "Balatro",
        run: () => {
          const index = TABS.indexOf(tab())
          selectTab(TABS[(index + 1) % TABS.length]!)
        },
      },
    ],
  }))

  return (
    <box width="100%" height="100%" flexDirection="column" backgroundColor={theme.background.base}>
      <box flexShrink={0} flexDirection="row" gap={2} paddingLeft={2} paddingRight={2} paddingTop={1}>
        <text fg={theme.text.base} attributes={TextAttributes.BOLD} wrapMode="none">
          {t("Deck")}
        </text>
        <text fg={theme.text.muted} wrapMode="none" flexGrow={1} minWidth={0} truncate>
          {t(" · {{deck}} · {{count}} cards", { deck: deck(), count: state.fullDeck.length })}
        </text>
      </box>
      <box flexShrink={0} paddingLeft={2} paddingRight={2} paddingBottom={1}>
        <text fg={theme.text.muted} wrapMode="none">
          {t("Hand {{hand}} · Draw {{draw}} · Played {{played}}", {
            hand: state.hand.length,
            draw: state.deckRemaining.length,
            played: state.fullDeck.length - state.hand.length - state.deckRemaining.length,
          })}
        </text>
      </box>
      <DeckTabs active={tab()} counts={counts()} compact={dimensions().width < 96} onSelect={selectTab} />
      <scrollbox
        id="balatro-deck-scroll"
        ref={(element: ScrollBoxRenderable) => (scroll = element)}
        flexGrow={1}
        minHeight={0}
        paddingLeft={2}
        paddingRight={2}
        paddingTop={1}
        verticalScrollbarOptions={{ visible: false }}
        horizontalScrollbarOptions={{ visible: false }}
      >
        <markdown
          content={content()}
          syntaxStyle={currentSyntax()}
          conceal
          inlineHook={hook}
          inlineHookFilter={GAME_COLORS_FILTER}
          renderBlock={table}
        />
      </scrollbox>
      <box flexShrink={0} paddingLeft={2} paddingRight={2} paddingBottom={1}>
        <text fg={theme.text.muted} wrapMode="none">
          {t("esc close · tab suit · ↑/↓ scroll · pgup/pgdn page")}
        </text>
      </box>
    </box>
  )
}
