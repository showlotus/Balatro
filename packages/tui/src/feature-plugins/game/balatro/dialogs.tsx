import { TextAttributes } from "@opentui/core"
import { createMemo, createSignal } from "solid-js"
import { useTerminalDimensions } from "@opentui/solid"
import type { Plugin } from "@opencode/plugin/tui"
import { Keymap } from "../../../context/keymap"
import { useTheme } from "../../../context/theme"
import { DialogHeader, DialogLayout, useDialog } from "../../../ui/dialog"
import { DialogSelect, type DialogSelectOption } from "../../../ui/dialog-select"
import { DECKS, STAKES } from "./data"
import { moneyColor } from "./colors"
import { formatEffectTag, formatNumber } from "./formatter"
import { balatroStore, cardLabel, jokerStatus } from "./store"

function wrapLine(text: string, maxWidth: number): string[] {
  const width = Math.max(16, maxWidth)
  const words = text.trim().split(/\s+/)
  const lines: string[] = []
  let current = ""
  for (const word of words) {
    if (!word) continue
    if (!current) {
      if (word.length <= width) {
        current = word
      } else {
        for (let i = 0; i < word.length; i += width) {
          lines.push(word.slice(i, i + width))
        }
      }
      continue
    }
    if (current.length + 1 + word.length <= width) {
      current = `${current} ${word}`
    } else {
      lines.push(current)
      if (word.length <= width) {
        current = word
      } else {
        for (let i = 0; i < word.length; i += width) {
          const chunk = word.slice(i, i + width)
          if (i + width < word.length) lines.push(chunk)
          else current = chunk
        }
      }
    }
  }
  if (current) lines.push(current)
  return lines
}

function wrapDetails(paragraphs: string[], maxWidth: number): string[] {
  return paragraphs.flatMap((p) => wrapLine(p, maxWidth))
}

function useDetailWidth(size: "medium" | "large") {
  const dimensions = useTerminalDimensions()
  return () => {
    const cap = size === "large" ? 88 : 60
    return Math.max(20, Math.min(cap, dimensions().width - 2) - 12)
  }
}

export function createBalatroDialogs(context: Plugin.Context) {
  function openMenu() {
    context.ui.dialog.show(() => <MenuDialog />)
  }

  function openDeckSelect() {
    context.ui.dialog.show(() => <DeckDialog />)
    context.ui.dialog.set({ size: "large" })
  }

  function openStakeSelect(deckId: string) {
    context.ui.dialog.show(() => <StakeDialog deckId={deckId} />)
    context.ui.dialog.set({ size: "large" })
  }

  function openBlinds() {
    context.ui.dialog.show(() => <BlindsDialog />)
    context.ui.dialog.set({ size: "large" })
  }

  function openPack() {
    context.ui.dialog.show(() => <PackDialog />)
    context.ui.dialog.set({ size: "large" })
  }

  function openJokers() {
    context.ui.dialog.show(() => <JokersDialog />)
    context.ui.dialog.set({ size: "large" })
  }

  function openConsumables() {
    context.ui.dialog.show(() => <ConsumablesDialog />)
    context.ui.dialog.set({ size: "large" })
  }

  function openStatus() {
    context.ui.dialog.show(() => <StatusDialog />)
  }

  function openHelp() {
    context.ui.dialog.show(() => <HelpDialog />, () => queueMicrotask(() => openMenu()))
  }

  function HelpDialog() {
    const dialog = useDialog()
    const theme = useTheme().surface("dialog")

    Keymap.createLayer(() => ({
      mode: "modal",
      commands: [
        { bind: "escape", title: "Close help", group: "Dialog", run: () => dialog.clear() },
        { bind: "return", title: "Close help", group: "Dialog", run: () => dialog.clear() },
      ],
    }))

    const help = [
      "Build poker hands to beat each Blind's Target before your Hands run out.",
      "",
      "Blinds    Select the current Blind to start, or Skip it for a Tag.",
      "          Boss Blinds cannot be skipped.",
      "Score     Chips × Mult. Clear the Target to earn cash and open the Shop.",
      "Cards     /play and /discard take 1-5 cards; run them alone for a panel.",
      "          Shift+Tab switches hand sorting.",
      "Shop      /buy, /reroll and /next. Open booster packs from the Shop table.",
      "Jokers    /jokers to reorder or sell.",
      "Items     /consumables to use or sell.",
      "Blinds    /blinds reopens the blind select dialog.",
    ].join("\n")
    return (
      <DialogLayout
        header={<DialogHeader title="Help" closeLabel="esc" />}
        footer={{ actions: { primary: [{ title: "ok", key: "enter", onTrigger: () => dialog.clear() }] } }}
      >
        <text fg={theme.text.muted} wrapMode="word">
          {help}
        </text>
      </DialogLayout>
    )
  }

  function MenuDialog() {
    const state = balatroStore.state
    const theme = useTheme().surface("dialog")
    const options = createMemo<DialogSelectOption<string>[]>(() => {
      const list: DialogSelectOption<string>[] = []
      if (state.hasSave) {
        list.push({
          title: "Continue Run",
          value: "continue",
          description: `Ante ${state.ante}/${state.maxAnte} · Round ${state.round}`,
          footer: `$${state.money}`,
          footerColor: moneyColor(theme),
          onSelect: () => {
            if (state.phase === "pack") {
              openPack()
            } else if (state.phase === "blinds") {
              openBlinds()
            } else {
              context.ui.dialog.clear()
            }
          },
        })
      }
      list.push({
        title: "New Run",
        value: "new",
        description: "Choose a Deck and Stake to start",
        onSelect: () => {
          if (!state.hasSave) {
            openDeckSelect()
            return
          }
          void context.ui.dialog
            .confirm({
              title: "New Run",
              message: "Starting a new run abandons your current progress.",
              label: { confirm: "start", cancel: "cancel" },
            })
            .then((ok) => {
              if (ok) openDeckSelect()
              else openMenu()
            })
        },
      })
      list.push({
        title: "Help",
        value: "help",
        description: "Rules, commands and controls",
        onSelect: () => openHelp(),
      })
      if (state.hasSave) {
        list.push({
          title: "Abandon Run",
          value: "abandon",
          description: "Clear current save and reset",
          onSelect: () => {
            void context.ui.dialog
              .confirm({
                title: "Abandon Run",
                message: "Abandon this run? Your save will be deleted.",
                label: { confirm: "abandon", cancel: "cancel" },
              })
              .then((ok) => {
                if (ok) {
                  balatroStore.abandonRun()
                  context.ui.dialog.clear()
                } else {
                  openMenu()
                }
              })
          },
        })
      }
      return list
    })

    return (
      <DialogSelect
        title="balatro"
        options={options()}
        renderFilter={false}
        footerHints={[
          { title: "Close", label: "esc", side: "left", group: "secondary" },
          { title: "Select", label: "enter", side: "right", group: "primary" },
        ]}
      />
    )
  }

  function DeckDialog() {
    const detailWidth = useDetailWidth("large")
    const options = createMemo<DialogSelectOption<string>[]>(() => {
      const width = detailWidth()
      return DECKS.map((deck, index) => ({
        title: deck.name,
        value: deck.id,
        details: [...wrapDetails([deck.description], width), ...(index < DECKS.length - 1 ? [""] : [])],
        onSelect: () => openStakeSelect(deck.id),
      }))
    })
    return (
      <DialogSelect
        title="Select Deck"
        options={options()}
        renderFilter={false}
        footerHints={[
          { title: "Close", label: "esc", side: "left", group: "secondary" },
          { title: "Select", label: "enter", side: "right", group: "primary" },
        ]}
      />
    )
  }

  function StakeDialog(props: { deckId: string }) {
    const detailWidth = useDetailWidth("large")
    const options = createMemo<DialogSelectOption<string>[]>(() => {
      const width = detailWidth()
      return STAKES.map((stake, index) => ({
        title: stake.name,
        value: stake.id,
        details: [...wrapDetails([stake.description], width), ...(index < STAKES.length - 1 ? [""] : [])],
        onSelect: () => {
          balatroStore.startNewRun(props.deckId, stake.id)
          openBlinds()
        },
      }))
    })
    return (
      <DialogSelect
        title="Select Stake"
        options={options()}
        renderFilter={false}
        footerHints={[
          { title: "Close", label: "esc", side: "left", group: "secondary" },
          { title: "Select", label: "enter", side: "right", group: "primary" },
        ]}
      />
    )
  }

  function BlindsDialog() {
    const state = balatroStore.state
    const theme = useTheme().surface("dialog")
    const detailWidth = useDetailWidth("large")

    const options = createMemo<DialogSelectOption<string>[]>(() => {
      const list: DialogSelectOption<string>[] = []
      const width = detailWidth()
      state.blinds.forEach((blind, idx) => {
        const isCurrent = idx === state.currentBlindIndex
        const selectable = isCurrent && state.phase === "blinds"
        const statusLabel =
          blind.status === "current"
            ? "Current"
            : blind.status === "defeated"
              ? "Defeated"
              : blind.status === "skipped"
                ? "Skipped"
                : "Upcoming"
        const category = `${blind.name}${blind.kind === "boss" ? " (Boss)" : ""} · ${statusLabel}`

        const selectDetails = blind.bossEffect ? wrapDetails([blind.bossEffect], width) : undefined
        list.push({
          title: "Select",
          value: `select-${idx}`,
          category,
          footer: `Target ${formatNumber(blind.target)} · $${blind.reward}`,
          footerColor: moneyColor(theme),
          details: selectDetails,
          disabled: !selectable,
          onSelect: () => {
            balatroStore.selectCurrentBlind()
            context.ui.dialog.clear()
          },
        })

        if (blind.kind !== "boss") {
          list.push({
            title: "Skip",
            value: `skip-${idx}`,
            category,
            footer: blind.skipTag?.name,
            details: blind.skipTag ? wrapDetails([blind.skipTag.description], width) : undefined,
            disabled: !selectable,
            onSelect: () => {
              balatroStore.skipCurrentBlind()
            },
          })
        } else {
          // Director's Cut / Retcon: swap this Ante's Boss for another one once
          // the Small and Big Blinds are out of the way.
          const left = balatroStore.bossRerollsLeft()
          if (left !== 0) {
            const bossUp = state.currentBlindIndex === 2 && state.phase === "blinds"
            list.push({
              title: "Reroll Boss",
              value: `reroll-boss-${idx}`,
              category,
              footer: left < 0 ? "Reroll $10" : `Reroll $10 · ${left} left`,
              footerColor: moneyColor(theme),
              details: wrapDetails(["Swap the Boss Blind for a different one this Ante."], width),
              disabled: !bossUp || state.money < 10,
              onSelect: () => {
                balatroStore.rerollBoss()
              },
            })
          }
        }
      })
      return list
    })

    return (
      <DialogSelect
        title={`Ante ${state.ante}/${state.maxAnte} — Blinds`}
        options={options()}
        renderFilter={false}
        showDisabled
        footerHints={[
          { title: "Close", label: "esc", side: "left", group: "secondary" },
          { title: "Select", label: "enter", side: "right", group: "primary" },
        ]}
      />
    )
  }

  function PackDialog() {
    const state = balatroStore.state
    const [selectedTargets, setSelectedTargets] = createSignal<string[]>([])
    const detailWidth = useDetailWidth("large")

    const pack = () => state.activePack
    const pending = () => pack()?.pendingOption

    function toggleTarget(id: string) {
      const pend = pending()
      if (!pend) return
      const exists = selectedTargets().includes(id)
      if (exists) {
        setSelectedTargets((prev) => prev.filter((item) => item !== id))
      } else if (selectedTargets().length < (pend.targetCount ?? 1)) {
        setSelectedTargets((prev) => [...prev, id])
      }
    }

    function confirmTarget() {
      const pend = pending()
      if (!pend || selectedTargets().length === 0) return
      const res = balatroStore.pickPackOption(pend.id, selectedTargets())
      setSelectedTargets([])
      if (res.done) context.ui.dialog.clear()
    }

    const title = createMemo(() => {
      const p = pack()
      if (!p) return "Booster Pack"
      const pend = pending()
      if (pend) {
        return `${pend.name} — Select up to ${pend.targetCount} card(s) (${selectedTargets().length}/${pend.targetCount})`
      }
      const handPreview =
        p.tempHand.length > 0 ? ` · Hand: ${p.tempHand.map(cardLabel).join(" ")}` : ""
      return `${p.name} (Pick ${p.remainingPicks})${handPreview}`
    })

    const options = createMemo<DialogSelectOption<string>[]>(() => {
      const p = pack()
      if (!p) return []
      const pend = pending()
      if (pend) {
        return p.tempHand.map((card, i) => {
          const picked = selectedTargets().includes(card.id)
          return {
            title: `${picked ? "●" : "○"} ${i + 1}. ${cardLabel(card)}`,
            value: card.id,
            description: card.effects.length > 0 ? card.effects.map(formatEffectTag).join(" · ") : `+${card.chips} Chips`,
            onSelect: confirmTarget,
          }
        })
      }
      return p.options.map((opt) => ({
        title: opt.name,
        value: opt.id,
        details: wrapDetails([opt.description], detailWidth()),
        onSelect: () => {
          const res = balatroStore.pickPackOption(opt.id)
          if (res.done) {
            context.ui.dialog.clear()
          }
        },
      }))
    })

    return (
      <DialogSelect
        title={title()}
        options={options()}
        renderFilter={false}
        onCancel={() => {
          balatroStore.skipPack()
          context.ui.dialog.clear()
        }}
        footerHints={[
          { title: "Skip Pack", label: "esc", side: "left", group: "secondary" },
          { title: pending() ? "Confirm" : "Select", label: "enter", side: "right", group: "primary" },
        ]}
        actions={
          pending()
            ? [
                {
                  command: "dialog.balatro.pack.toggle",
                  bind: "space",
                  title: "Toggle Target",
                  side: "left",
                  group: "secondary",
                  onTrigger: (option) => toggleTarget(option.value),
                },
              ]
            : undefined
        }
      />
    )
  }

  function JokersDialog() {
    const state = balatroStore.state
    const [confirmSellId, setConfirmSellId] = createSignal<string | undefined>()
    const theme = useTheme().surface("dialog")
    const detailWidth = useDetailWidth("large")

    function triggerSell(index: number) {
      const joker = state.jokers[index]
      if (!joker) return
      // Black Stake adds Eternal Jokers that can never leave the row.
      if (joker.eternal) return
      if (confirmSellId() === joker.id) {
        balatroStore.sellJoker(index)
        setConfirmSellId(undefined)
      } else {
        setConfirmSellId(joker.id)
      }
    }

    const options = createMemo<DialogSelectOption<number>[]>(() => {
      const width = detailWidth()
      return state.jokers.map((joker, idx) => {
        const confirming = confirmSellId() === joker.id
        const label = `${idx + 1}. ${joker.name}${joker.edition ? ` [${joker.edition}]` : ""} · ${joker.rarity}${joker.eternal ? " · Eternal" : ""}`
        // Static value line so the player can compare Jokers at a glance.
        const status = jokerStatus(joker)
        const detail = confirming
          ? "Press backspace/delete again to confirm sell"
          : `${joker.description}${status.amount && status.amount !== "—" ? `  (${status.amount})` : ""}`
        return {
          title: label,
          titleView: (
            <span style={{ attributes: TextAttributes.BOLD }}>
              {label}
            </span>
          ),
          value: idx,
          details: [
            ...wrapDetails([detail], width),
            ...(idx < state.jokers.length - 1 ? [""] : []),
          ],
          footer:
            joker.eternal
              ? "Eternal"
              : joker.effect?.kind === "duplicate-on-sell" && (joker.roundsHeld ?? 0) < 2
                ? `${joker.roundsHeld ?? 0}/2 rounds`
                : `+$${joker.sellValue}`,
          footerColor: moneyColor(theme),
          fg: confirming ? theme.text.feedback.warning.base : undefined,
        }
      })
    })

    return (
      <DialogSelect
        title={`Jokers (${state.jokers.length}/${state.jokerSlots})`}
        options={options()}
        renderFilter={false}
        onMove={() => setConfirmSellId(undefined)}
        footerHints={[{ title: "Close", label: "esc", side: "left", group: "secondary" }]}
        actions={[
          {
            command: "dialog.balatro.jokers.move-left",
            bind: "[",
            title: "Move Left",
            onTrigger: (opt) => balatroStore.moveJoker(opt.value, -1),
          },
          {
            command: "dialog.balatro.jokers.move-right",
            bind: "]",
            title: "Move Right",
            onTrigger: (opt) => balatroStore.moveJoker(opt.value, 1),
          },
          {
            command: "dialog.balatro.jokers.sell",
            bind: "backspace, delete",
            title: "Sell",
            onTrigger: (opt) => triggerSell(opt.value),
          },
        ]}
      />
    )
  }

  function ConsumablesDialog() {
    const state = balatroStore.state
    const [confirmSellId, setConfirmSellId] = createSignal<string | undefined>()
    const theme = useTheme().surface("dialog")
    const detailWidth = useDetailWidth("large")

    function triggerSell(index: number) {
      const item = state.consumables[index]
      if (!item) return
      if (confirmSellId() === item.id) {
        balatroStore.sellConsumable(index)
        setConfirmSellId(undefined)
      } else {
        setConfirmSellId(item.id)
      }
    }

    const options = createMemo<DialogSelectOption<number>[]>(() => {
      const width = detailWidth()
      return state.consumables.map((item, idx) => {
        const confirming = confirmSellId() === item.id
        const label = `${idx + 1}. ${item.name} · ${item.kind}`
        return {
          title: label,
          titleView: (
            <span style={{ attributes: TextAttributes.BOLD }}>
              {label}
            </span>
          ),
          value: idx,
          details: [
            ...wrapDetails(confirming ? ["Press backspace/delete again to confirm sell"] : [item.description], width),
            ...(idx < state.consumables.length - 1 ? [""] : []),
          ],
          footer: `+$${item.sellValue}`,
          footerColor: moneyColor(theme),
          fg: confirming ? theme.text.feedback.warning.base : undefined,
          onSelect: () => {
            // Tarots that need targets close the dialog and open the card selector.
            const res = balatroStore.useConsumable(idx)
            setConfirmSellId(undefined)
            if (res.needsTarget) {
              if (balatroStore.openConsumeTarget(idx)) {
                context.ui.dialog.clear()
              } else {
                void context.ui.dialog.alert({ title: "No hand to target", message: "Play a blind first." })
              }
            }
          },
        }
      })
    })

    return (
      <DialogSelect
        title={`Consumables (${state.consumables.length}/${state.consumableSlots})`}
        options={options()}
        renderFilter={false}
        onMove={() => setConfirmSellId(undefined)}
        footerHints={[
          { title: "Close", label: "esc", side: "left", group: "secondary" },
          { title: "Use", label: "enter", side: "right", group: "primary" },
        ]}
        actions={[
          {
            command: "dialog.balatro.consumables.sell",
            bind: "backspace, delete",
            title: "Sell",
            onTrigger: (opt) => triggerSell(opt.value),
          },
        ]}
      />
    )
  }

  function StatusDialog() {
    const state = balatroStore.state
    const theme = useTheme().surface("dialog")
    const deck = DECKS.find((d) => d.id === state.deckId)?.name ?? state.deckId
    const stake = STAKES.find((s) => s.id === state.stakeId)?.name ?? state.stakeId
    const options: DialogSelectOption<string>[] = [
      { title: "Deck & Stake", value: "deck", footer: `${deck} · ${stake}` },
      { title: "Progress", value: "progress", footer: `Ante ${state.ante}/${state.maxAnte} · Round ${state.round}` },
      { title: "Score", value: "score", footer: `${formatNumber(state.score)} / ${formatNumber(state.targetScore)}` },
      { title: "Money", value: "money", footer: `$${state.money}`, footerColor: moneyColor(theme) },
      { title: "Hands / Discards", value: "hd", footer: `${state.handsLeft}/${state.maxHands} hands · ${state.discardsLeft}/${state.maxDiscards} discards` },
      { title: "Deck Remaining", value: "rem", footer: `${state.deckRemaining.length} cards` },
    ]
    return (
      <DialogSelect
        title="Run Status"
        options={options}
        renderFilter={false}
        footerHints={[{ title: "Close", label: "esc", side: "left", group: "secondary" }]}
      />
    )
  }

  return {
    openMenu,
    openDeckSelect,
    openBlinds,
    openPack,
    openJokers,
    openConsumables,
    openStatus,
    openHelp,
  }
}
