import { createMemo, createSignal, For, Show } from "solid-js"
import { useNewDesigns } from "../../../config"
import { useTheme } from "../../../context/theme"
import { handColor, moneyColor } from "./colors"
import { activeSessionID } from "./session"
import { balatroStore, jokerStatus } from "./store"

/**
 * Columns the Poker Hands block can draw in: the sidebar is 46 wide with 2
 * padding on each side, 1 reserved for the scrollbar and 2 for the section
 * indent.
 */
const HAND_TEXT_WIDTH = 39

/** Compact number for the narrow sidebar: 1.2K / 3.4M rather than 1,234. */
function compactNumber(value: number): string {
  const rounded = Math.round(value)
  const abs = Math.abs(rounded)
  if (abs < 10_000) return String(rounded)
  const units: [number, string][] = [
    [1_000_000_000, "B"],
    [1_000_000, "M"],
    [1_000, "K"],
  ]
  const [scale, suffix] = units.find(([amount]) => abs >= amount)!
  const scaled = rounded / scale
  const digits = Math.abs(scaled) >= 100 ? 0 : Math.abs(scaled) >= 10 ? 1 : 2
  const text = scaled.toFixed(digits).replace(/\.?0+$/, "")
  return `${text}${suffix}`
}

export function BalatroSidebar(props: { sessionID: string }) {
  const theme = useTheme()
  const newDesigns = useNewDesigns()
  const state = balatroStore.state
  const [openJokers, setOpenJokers] = createSignal(true)
  const [openItems, setOpenItems] = createSignal(true)
  const [openTags, setOpenTags] = createSignal(true)
  const [openHands, setOpenHands] = createSignal(true)

  const handColumns = createMemo(() => {
    const hands = state.pokerHands
    const level = Math.max(0, ...hands.map((hand) => `Lv.${hand.level}`.length))
    const chips = Math.max(0, ...hands.map((hand) => compactNumber(hand.chips).length))
    const mult = Math.max(0, ...hands.map((hand) => compactNumber(hand.mult).length))
    const played = Math.max(0, ...hands.map((hand) => `(${compactNumber(hand.played)})`.length))
    // "• " + level + " " + name + " " + chips + " × " + mult + " " + played.
    // Chips are right-aligned so they end flush against " × ", Mult is
    // left-aligned so it starts right after it, and the play count is
    // right-aligned at the edge.
    const fixed = 2 + level + 1 + 1 + chips + 3 + mult + 1 + played
    // The name column takes whatever is left so Chips, Mult and the play count
    // always end flush with the right edge.
    const name = Math.max(1, HAND_TEXT_WIDTH - fixed)
    return { level, name, chips, mult, played }
  })

  /** Shortens a hand name that would push the row past the sidebar width. */
  const fitName = (name: string, width: number) =>
    name.length <= width ? name : `${name.slice(0, Math.max(1, width - 1))}…`

  return (
    <Show when={activeSessionID() === props.sessionID && balatroStore.isActive()}>
      <box gap={1}>
        <box>
          <box onMouseUp={() => setOpenJokers((v) => !v)}>
            <text fg={theme.text.base}>
              {`${openJokers() ? "-" : "+"} Jokers · ${state.jokers.length}/${state.jokerSlots}`}
            </text>
          </box>
          <Show when={openJokers()}>
            <box paddingLeft={2}>
              <Show
                when={state.jokers.length > 0}
                fallback={<text fg={theme.text.muted}>None</text>}
              >
                <For each={state.jokers}>
                  {(joker, i) => {
                    const status = jokerStatus(joker)
                    return (
                      <box marginTop={i() > 0 ? 1 : 0}>
                        <text fg={theme.text.base} wrapMode="word">
                          {`${i() + 1}. ${joker.name}${joker.edition ? ` [${joker.edition}]` : ""} `}
                          <span style={{ fg: moneyColor(theme) }}>{`($${joker.sellValue})`}</span>
                        </text>
                        <text fg={theme.text.muted} wrapMode="word">
                          {joker.description}
                        </text>
                        <Show when={status.amount && status.amount !== "—"}>
                          <text fg={theme.text.feedback.info.base} wrapMode="word">
                            {`▸ ${status.amount}`}
                          </text>
                        </Show>
                      </box>
                    )
                  }}
                </For>
              </Show>
            </box>
          </Show>
        </box>

        <box>
          <box onMouseUp={() => setOpenItems((v) => !v)}>
            <text fg={theme.text.base}>
              {`${openItems() ? "-" : "+"} Consumables · ${state.consumables.length}/${state.consumableSlots}`}
            </text>
          </box>
          <Show when={openItems()}>
            <box paddingLeft={2}>
              <Show
                when={state.consumables.length > 0}
                fallback={<text fg={theme.text.muted}>None</text>}
              >
                <For each={state.consumables}>
                  {(item, i) => (
                    <box marginTop={i() > 0 ? 1 : 0}>
                      <text fg={theme.text.base} wrapMode="word">
                        {`${i() + 1}. ${item.name} [${item.kind}] `}
                        <span style={{ fg: moneyColor(theme) }}>{`($${item.sellValue})`}</span>
                      </text>
                      <text fg={theme.text.muted} wrapMode="word">
                        {item.description}
                      </text>
                    </box>
                  )}
                </For>
              </Show>
            </box>
          </Show>
        </box>

        <box>
          <box onMouseUp={() => setOpenTags((v) => !v)}>
            <text fg={theme.text.base}>
              {`${openTags() ? "-" : "+"} Tags · ${state.tags.length}`}
            </text>
          </box>
          <Show when={openTags()}>
            <box paddingLeft={2}>
              <Show
                when={state.tags.length > 0}
                fallback={<text fg={theme.text.muted}>None</text>}
              >
                <For each={state.tags}>
                  {(tag, i) => (
                    <box marginTop={i() > 0 ? 1 : 0}>
                      <text fg={theme.text.base} wrapMode="word">
                        {tag.name}
                        {tag.triggered ? <span style={{ fg: theme.text.muted }}> (used)</span> : null}
                      </text>
                      <text fg={theme.text.muted} wrapMode="word">
                        {tag.description}
                      </text>
                    </box>
                  )}
                </For>
              </Show>
            </box>
          </Show>
        </box>

        <box>
          <box onMouseUp={() => setOpenHands((v) => !v)}>
            <text fg={theme.text.base}>
              {`${openHands() ? "-" : "+"} Poker Hands`}
            </text>
          </box>
          <Show when={openHands()}>
            <box paddingLeft={2}>
              <For each={state.pokerHands}>
                {(hand) => {
                  const columns = handColumns()
                  return (
                    <text fg={theme.text.muted} wrapMode="none">
                      <span style={{ fg: handColor(theme, hand.name, newDesigns()) ?? theme.text.muted }}>{"• "}</span>
                      {`${`Lv.${hand.level}`.padEnd(columns.level)} ${fitName(hand.name, columns.name).padEnd(columns.name)} ${compactNumber(hand.chips).padStart(columns.chips)} × ${compactNumber(hand.mult).padEnd(columns.mult)} ${`(${compactNumber(hand.played)})`.padStart(columns.played)}`}
                    </text>
                  )
                }}
              </For>
            </box>
          </Show>
        </box>
      </box>
    </Show>
  )
}
