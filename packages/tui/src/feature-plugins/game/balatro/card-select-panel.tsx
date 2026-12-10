import { createEffect, createMemo, For, onCleanup, Show } from "solid-js"
import { TextAttributes } from "@opentui/core"
import { useTheme } from "../../../context/theme"
import { useNewDesigns } from "../../../config"
import { Keymap } from "../../../context/keymap"
import { SplitBorder } from "../../../ui/border"
import { useToast } from "../../../ui/toast"
import { handColor, gameColors } from "./colors"
import { balatroStore, cardLabel, evaluateMockHand } from "./store"
import type { Suit } from "./types"

export function BalatroCardSelectPanel(props: { onOpenedPack?: () => void }) {
  const theme = useTheme()
  const newDesigns = useNewDesigns()
  const toast = useToast()
  const state = balatroStore.state
  const sel = () => state.cardSelect
  const keymap = Keymap.use()

  createEffect(() => {
    if (!sel()) return
    const pop = keymap.mode.push("balatro-select")
    onCleanup(pop)
  })

  const buying = () => sel()?.mode === "buy"

  const entries = createMemo<{ id: string; label: string; suit?: Suit }[]>(() => {
    if (buying()) {
      return state.shopItems
        .filter((item) => !item.sold)
        .map((item) => ({ id: item.id, label: `${item.name} $${item.price}` }))
    }
    return state.hand.map((card) => ({ id: card.id, label: cardLabel(card), suit: card.suit }))
  })

  const colors = () => gameColors(theme, newDesigns())
  const suitColor = (suit: Suit) => (suit === "H" || suit === "D" ? colors().red : colors().black)

  const selectedCards = createMemo(() => {
    const ids = new Set(sel()?.selectedIds ?? [])
    return state.hand.filter((c) => ids.has(c.id))
  })

  const previewHand = createMemo(() => {
    const current = sel()
    if (!current || current.mode !== "play" || current.selectedIds.length === 0) return
    const indices = entries().flatMap((entry, index) => (current.selectedIds.includes(entry.id) ? [index + 1] : []))
    const preview = balatroStore.preview(indices, "play")
    if ("error" in preview) return
    return preview.score?.name
  })

  const railColor = () => {
    const hand = previewHand()
    return (hand ? handColor(theme, hand, newDesigns()) : undefined) ?? theme.border.base
  }

  const summary = createMemo(() => {
    const current = sel()
    const count = current?.selectedIds.length ?? 0
    if (buying()) {
      const total = state.shopItems
        .filter((item) => sel()?.selectedIds.includes(item.id))
        .reduce((sum, item) => sum + item.price, 0)
      return `Selected: ${count} · Total: $${total}`
    }
    if (current?.mode === "consume") {
      const limit = current.consumeLimit ?? 1
      const name = current.consumeIndex !== undefined ? state.consumables[current.consumeIndex]?.name : undefined
      return `Selected: ${count}/${limit}${name ? ` · ${name}` : ""}`
    }
    if (count === 0) return `Selected: 0/5 · Preview: —`
    if (current?.mode === "play") {
      const indices = entries().flatMap((entry, index) => (current.selectedIds.includes(entry.id) ? [index + 1] : []))
      const preview = balatroStore.preview(indices, "play")
      if ("error" in preview) return `Selected: ${count}/5 · ${preview.error}`
      if (!preview.score) return `Selected: ${count}/5`
      const { name, totalChips, totalMult, gained } = preview.score
      return `Selected: ${count}/5 · ${name} · ${totalChips} × ${totalMult} = +${gained}`
    }
    const res = evaluateMockHand(selectedCards())
    return `Selected: ${count}/5 · Preview: ${res.name} (${res.chips}×${res.mult})`
  })

  async function confirm(swap = false) {
    const current = sel()
    if (!current) return
    const indices = entries()
      .map((entry, i) => (current.selectedIds.includes(entry.id) ? i + 1 : -1))
      .filter((i) => i > 0)
    if (indices.length === 0) {
      toast.show({ message: "Select at least 1 card", variant: "warning" })
      return
    }
    if (current.mode === "consume") {
      // Tarot target selection: hand the chosen card ids to the consumable.
      const limit = current.consumeLimit ?? 1
      if (indices.length > limit) {
        toast.show({ message: `Select up to ${limit} card(s)`, variant: "warning" })
        return
      }
      const ids = current.selectedIds
      const index = current.consumeIndex
      balatroStore.closeCardSelect()
      if (index !== undefined) balatroStore.useConsumable(index, ids)
      return
    }
    if (current.mode === "buy") {
      const result = balatroStore.buyIndices(indices)
      if (!result.ok) {
        toast.show({ message: result.reason ?? "Cannot buy", variant: "warning" })
      } else if (result.openedPack) {
        props.onOpenedPack?.()
      }
    } else if ((current.mode === "play") !== swap) {
      const result = await balatroStore.playIndices(indices)
      if (!result.ok && result.error) {
        toast.show({ message: result.error, variant: "warning" })
      }
    } else {
      const result = await balatroStore.discardIndices(indices)
      if (!result.ok && result.error) {
        toast.show({ message: result.error, variant: "warning" })
      }
    }
  }

  Keymap.createLayer(() => ({
    mode: "balatro-select",
    enabled: () => Boolean(sel()),
    priority: 10,
    commands: [
      { bind: "left", title: "Previous card", group: "Balatro", run: () => balatroStore.moveCardSelectCursor(-1) },
      { bind: "right", title: "Next card", group: "Balatro", run: () => balatroStore.moveCardSelectCursor(1) },
      { bind: "up", title: "Previous card", group: "Balatro", run: () => balatroStore.moveCardSelectCursor(-1) },
      { bind: "down", title: "Next card", group: "Balatro", run: () => balatroStore.moveCardSelectCursor(1) },
      { bind: "tab", title: "Next card", group: "Balatro", run: () => balatroStore.moveCardSelectCursor(1) },
      {
        bind: "shift+tab",
        title: "Toggle sort",
        group: "Balatro",
        enabled: () => sel()?.mode === "play" || sel()?.mode === "discard",
        run: () => balatroStore.toggleSortMode(),
      },
      {
        bind: "space",
        title: "Toggle card",
        group: "Balatro",
        run: () => {
          const current = sel()
          if (current) balatroStore.toggleCardSelectAt(current.cursor)
        },
      },
      { bind: "return", title: "Confirm", group: "Balatro", run: () => confirm() },
      {
        bind: "ctrl+return",
        title: "Play / discard selected",
        group: "Balatro",
        enabled: () => sel()?.mode === "play" || sel()?.mode === "discard",
        run: () => confirm(true),
      },
      { bind: "ctrl+n", run: () => undefined },
      { bind: "escape", title: "Cancel", group: "Balatro", run: () => balatroStore.closeCardSelect() },
    ],
  }))

  return (
    <Show when={sel()}>
      {(current) => (
        <box
          flexShrink={0}
          {...SplitBorder}
          border={["left"]}
          borderColor={railColor()}
          backgroundColor={theme.background.raised.base}
          paddingLeft={2}
          paddingRight={2}
          paddingTop={1}
          paddingBottom={1}
          gap={1}
        >
          <box flexDirection="row" justifyContent="space-between">
            <text fg={theme.text.muted}>{summary()}</text>
            <text fg={theme.text.base} attributes={TextAttributes.BOLD}>
              {buying()
                ? `Buy · Money: $${state.money}`
                : current().mode === "play"
                  ? "Play Cards (1-5)"
                  : current().mode === "consume"
                    ? "Choose Target Card(s)"
                    : "Discard Cards (1-5)"}
            </text>
          </box>

          <box flexDirection="row" flexWrap="wrap" gap={1}>
            <For each={entries()}>
              {(entry, index) => {
                const isCursor = () => current().cursor === index()
                const isSelected = () => current().selectedIds.includes(entry.id)
                return (
                  <box
                    paddingLeft={1}
                    paddingRight={1}
                    backgroundColor={
                      isCursor()
                        ? theme.background.action.primary.focused
                        : isSelected()
                          ? theme.background.raised.high
                          : undefined
                    }
                    onMouseUp={() => balatroStore.toggleCardSelectAt(index())}
                  >
                    <text
                      fg={
                        isCursor()
                          ? theme.text.action.primary.focused
                          : isSelected()
                            ? theme.text.base
                            : theme.text.muted
                      }
                      attributes={isSelected() ? TextAttributes.BOLD : undefined}
                    >
                      {`${isSelected() ? "●" : "○"} `}
                      <Show when={!isCursor() && entry.suit} fallback={entry.label}>
                        <span style={{ fg: suitColor(entry.suit!) }}>{entry.label}</span>
                      </Show>
                    </text>
                  </box>
                )
              }}
            </For>
          </box>

          <text fg={theme.text.muted}>
            <Show
              when={!buying()}
              fallback={"←/→ move · tab next · space toggle · enter buy · esc cancel"}
            >
              {current().mode === "consume" ? (
                "←/→ move · tab next · space toggle · enter confirm · esc cancel"
              ) : (
                <>
                  {"←/→ move · tab next · "}
                  <span style={{ fg: theme.text.feedback.info.base }}>shift+tab</span>
                  {current().mode === "play"
                    ? " sort · space toggle · enter play · ctrl+enter discard · esc cancel"
                    : " sort · space toggle · enter discard · ctrl+enter play · esc cancel"}
                </>
              )}
            </Show>
          </text>
        </box>
      )}
    </Show>
  )
}
