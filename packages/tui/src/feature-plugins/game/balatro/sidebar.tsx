import { createMemo, createSignal, For, Show } from "solid-js"
import { useNewDesigns } from "../../../config"
import { useTheme } from "../../../context/theme"
import { handColor, moneyColor } from "./colors"
import { activeSessionID } from "./session"
import { balatroStore, jokerStatus } from "./store"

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
    return {
      level: Math.max(0, ...hands.map((hand) => `Lv.${hand.level}`.length)),
      name: Math.max(0, ...hands.map((hand) => hand.name.length)),
      chips: Math.max(0, ...hands.map((hand) => String(hand.chips).length)),
      mult: Math.max(0, ...hands.map((hand) => String(hand.mult).length)),
      played: Math.max(0, ...hands.map((hand) => `(${hand.played})`.length)),
    }
  })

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
                      {`${`Lv.${hand.level}`.padEnd(columns.level)} ${hand.name.padEnd(columns.name)} ${String(hand.chips).padStart(columns.chips)} × ${String(hand.mult).padStart(columns.mult)}  ${`(${hand.played})`.padStart(columns.played)}`}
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
