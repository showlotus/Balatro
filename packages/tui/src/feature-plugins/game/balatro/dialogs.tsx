import { TextAttributes } from "@opentui/core"
import { createMemo, createSignal } from "solid-js"
import { useTerminalDimensions } from "@opentui/solid"
import type { Plugin } from "@opencode/plugin/tui"
import { useConfig } from "../../../config"
import { Keymap } from "../../../context/keymap"
import { useTheme } from "../../../context/theme"
import { DIALOG_LIST_INSET, DialogHeader, DialogLayout, useDialog } from "../../../ui/dialog"
import { DialogSelect, type DialogSelectOption } from "../../../ui/dialog-select"
import { t } from "../../../i18n"
import { graphemes } from "../../../util/locale"
import { stringWidth } from "../../../util/string-width"
import { DECKS, STAKES } from "./data"
import { moneyColor } from "./colors"
import { canSpend, formatEffectTag, formatNumber, itemDescription, itemName } from "./formatter"
import { formatPlaytime, sessionPlaytime, totalPlaytime } from "./playtime"
import { balatroStore, cardLabel, jokerStatus, limits } from "./store"
import type { NewRunChoice } from "./types"

function wrapLine(text: string, maxWidth: number): string[] {
  const width = Math.max(16, maxWidth)
  const words = text.trim().split(/\s+/)
  const lines: string[] = []
  let current = ""
  const split = (word: string) => {
    const chunks: string[] = []
    let chunk = ""
    let used = 0
    for (const grapheme of graphemes(word)) {
      const next = stringWidth(grapheme)
      if (chunk && used + next > width) {
        chunks.push(chunk)
        chunk = ""
        used = 0
      }
      chunk += grapheme
      used += next
    }
    if (chunk) chunks.push(chunk)
    return chunks
  }
  for (const word of words) {
    if (!word) continue
    const size = stringWidth(word)
    if (!current) {
      if (size <= width) {
        current = word
      } else {
        lines.push(...split(word))
      }
      continue
    }
    if (stringWidth(current) + 1 + size <= width) {
      current = `${current} ${word}`
    } else {
      lines.push(current)
      if (size <= width) {
        current = word
      } else {
        const chunks = split(word)
        lines.push(...chunks.slice(0, -1))
        current = chunks.at(-1) ?? ""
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

  function openDeckSelect(start?: (run: NewRunChoice) => void, deckId?: string) {
    let picked = false
    context.ui.dialog.show(
      () => <DeckDialog start={start} current={deckId} onPick={() => (picked = true)} />,
      start
        ? undefined
        : () => {
            if (picked) return
            queueMicrotask(() => {
              if (balatroStore.state.hasSave) openMenu()
              else context.ui.router.navigate({ type: "home" })
            })
          },
    )
    context.ui.dialog.set({ size: "large" })
  }

  function openStakeSelect(deckId: string, start?: (run: NewRunChoice) => void) {
    let picked = false
    context.ui.dialog.show(
      () => <StakeDialog deckId={deckId} start={start} onPick={() => (picked = true)} />,
      () => {
        if (!picked) queueMicrotask(() => openDeckSelect(start, deckId))
      },
    )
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
    const config = useConfig()
    const sequenceInput = () => config.data.game?.sequence_input === true

    Keymap.createLayer(() => ({
      mode: "modal",
      commands: [
        { bind: "escape", title: t("Close help"), group: "Dialog", run: () => dialog.clear() },
        { bind: "return", title: t("Close help"), group: "Dialog", run: () => dialog.clear() },
      ],
    }))

    const help = () =>
      [
        t("Build poker hands to beat each Blind's Target before your Hands run out."),
        "",
        t("Blinds    Select the current Blind to start, or Skip it for a Tag."),
        t("          Boss Blinds cannot be skipped."),
        t("Score     Chips × Mult. Clear the Target to earn cash and open the Shop."),
        sequenceInput()
          ? t("Cards     /play and /discard take 1-5 cards; run them alone for a panel.")
          : t("Cards     /play and /discard open the card selector."),
        t("          Shift+Tab switches hand sorting."),
        sequenceInput()
          ? t("Shop      /buy, /reroll and /next. Open booster packs from the Shop table.")
          : t("Shop      /buy, /reroll and /next. /buy opens the item selector; open packs from the Shop table."),
        t("Jokers    /jokers to reorder or sell."),
        t("Items     /consumables to use or sell."),
        t("Blinds    /blinds reopens the blind select dialog."),
      ].join("\n")
    return (
      <DialogLayout
        header={<DialogHeader title={t("Help")} closeLabel="esc" />}
        footer={{ actions: { primary: [{ title: t("ok"), key: "enter", onTrigger: () => dialog.clear() }] } }}
      >
        <text fg={theme.text.muted} wrapMode="word">
          {help()}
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
          title: t("Continue Run"),
          value: "continue",
          description: t("Ante {{ante}}/{{max}} · Round {{round}}", {
            ante: state.ante,
            max: state.maxAnte,
            round: state.round,
          }),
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
        title: t("New Run"),
        value: "new",
        description: t("Choose a Deck and Stake to start"),
        onSelect: () => {
          if (!state.hasSave) {
            openDeckSelect()
            return
          }
          void context.ui.dialog
            .confirm({
              title: t("New Run"),
              message: t("Starting a new run abandons your current progress."),
              label: { confirm: t("start"), cancel: t("cancel") },
            })
            .then((ok) => {
              if (ok) openDeckSelect()
              else openMenu()
            })
        },
      })
      list.push({
        title: t("Help"),
        value: "help",
        description: t("Rules, commands and controls"),
        onSelect: () => openHelp(),
      })
      if (state.hasSave) {
        list.push({
          title: t("Abandon Run"),
          value: "abandon",
          description: t("Clear current save and reset"),
          onSelect: () => {
            void context.ui.dialog
              .confirm({
                title: t("Abandon Run"),
                message: t("Abandon this run? Your save will be deleted."),
                label: { confirm: t("abandon"), cancel: t("cancel") },
              })
              .then((ok) => {
                if (ok) {
                  balatroStore.abandonRun()
                  const route = context.ui.router.current()
                  if (route.type === "session") {
                    void context.client.session
                      .update({ sessionID: route.sessionID, title: t("New Game") })
                      .catch(() => {})
                  }
                  context.ui.dialog.clear()
                  context.ui.router.navigate({ type: "home" })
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
          { title: t("Close"), label: "esc", side: "left", group: "secondary" },
          { title: t("Select"), label: "enter", side: "right", group: "primary" },
        ]}
      />
    )
  }

  function DeckDialog(props: { start?: (run: NewRunChoice) => void; current?: string; onPick: () => void }) {
    const detailWidth = useDetailWidth("large")
    const options = createMemo<DialogSelectOption<string>[]>(() => {
      const width = detailWidth()
      return DECKS.map((deck, index) => ({
        title: t(deck.name),
        value: deck.id,
        details: [...wrapDetails([t(deck.description)], width), ...(index < DECKS.length - 1 ? [""] : [])],
        onSelect: () => {
          props.onPick()
          openStakeSelect(deck.id, props.start)
        },
      }))
    })
    return (
      <DialogSelect
        title={t("Select Deck")}
        options={options()}
        current={props.current}
        renderFilter={false}
        footerHints={[
          { title: props.start ? t("Close") : t("Back"), label: "esc", side: "left", group: "secondary" },
          { title: t("Select"), label: "enter", side: "right", group: "primary" },
        ]}
      />
    )
  }

  function StakeDialog(props: { deckId: string; start?: (run: NewRunChoice) => void; onPick: () => void }) {
    const detailWidth = useDetailWidth("large")
    const options = createMemo<DialogSelectOption<string>[]>(() => {
      const width = detailWidth()
      return STAKES.map((stake, index) => ({
        title: t(stake.name),
        value: stake.id,
        details: [...wrapDetails([t(stake.description)], width), ...(index < STAKES.length - 1 ? [""] : [])],
        onSelect: () => {
          props.onPick()
          if (props.start) {
            props.start({ deckId: props.deckId, stakeId: stake.id })
            return
          }
          balatroStore.startNewRun(props.deckId, stake.id)
          openBlinds()
        },
      }))
    })
    return (
      <DialogSelect
        title={t("Select Stake")}
        options={options()}
        renderFilter={false}
        footerHints={[
          { title: t("Back"), label: "esc", side: "left", group: "secondary" },
          { title: t("Select"), label: "enter", side: "right", group: "primary" },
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
        const statusLabel = t(
          blind.status === "current"
            ? "Current"
            : blind.status === "defeated"
              ? "Defeated"
              : blind.status === "skipped"
                ? "Skipped"
                : "Upcoming",
        )
        const category = `${t(blind.name)}${blind.kind === "boss" ? t(" (Boss)") : ""} · ${statusLabel}`

        const selectDetails = blind.bossEffect ? wrapDetails([t(blind.bossEffect)], width) : undefined
        list.push({
          title: t("Select"),
          value: `select-${idx}`,
          category,
          footer: t("Target {{target}} · ${{reward}}", {
            target: formatNumber(blind.target),
            reward: blind.reward,
          }),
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
            title: t("Skip"),
            value: `skip-${idx}`,
            category,
            footer: blind.skipTag ? t(blind.skipTag.name) : undefined,
            details: blind.skipTag ? wrapDetails([t(blind.skipTag.description)], width) : undefined,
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
              title: t("Reroll Boss"),
              value: `reroll-boss-${idx}`,
              category,
              footer: left < 0 ? t("Reroll $10") : t("Reroll $10 · {{count}} left", { count: left }),
              footerColor: moneyColor(theme),
              details: wrapDetails([t("Swap the Boss Blind for a different one this Ante.")], width),
              disabled: !bossUp || !canSpend(state, 10),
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
        title={t("Ante {{ante}}/{{max}} — Blinds", { ante: state.ante, max: state.maxAnte })}
        options={options()}
        renderFilter={false}
        showDisabled
        footerHints={[
          { title: t("Close"), label: "esc", side: "left", group: "secondary" },
          { title: t("Select"), label: "enter", side: "right", group: "primary" },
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
      if (!p) return t("Booster Pack")
      const pend = pending()
      if (pend) {
        return t("{{name}} — Select up to {{count}} card(s) ({{chosen}}/{{count}})", {
          name: t(pend.name),
          count: String(pend.targetCount),
          chosen: selectedTargets().length,
        })
      }
      const handPreview =
        p.tempHand.length > 0 ? t(" · Hand: {{cards}}", { cards: p.tempHand.map(cardLabel).join(" ") }) : ""
      return t("{{name}} (Pick {{count}}){{hand}}", {
        name: t(p.name),
        count: p.remainingPicks,
        hand: handPreview,
      })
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
            description:
              card.effects.length > 0 ? card.effects.map(formatEffectTag).join(" · ") : t("+{{count}} Chips", { count: card.chips }),
            details: i < p.tempHand.length - 1 ? [""] : undefined,
            onSelect: confirmTarget,
          }
        })
      }
      return p.options.map((opt, i) => ({
        title: itemName(opt),
        value: opt.id,
        details: [
          ...wrapDetails([itemDescription(opt)], detailWidth()),
          ...(i < p.options.length - 1 ? [""] : []),
        ],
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
          { title: t("Skip Pack"), label: "esc", side: "left", group: "secondary" },
          { title: pending() ? t("Confirm") : t("Select"), label: "enter", side: "right", group: "primary" },
        ]}
        actions={
          pending()
            ? [
                {
                  command: "dialog.balatro.pack.toggle",
                  bind: "space",
                  title: t("Toggle Target"),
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
        const label = `${idx + 1}. ${t(joker.name)}${joker.edition ? ` [${t(joker.edition)}]` : ""} · ${t(joker.rarity)}${joker.eternal ? t(" · Eternal") : ""}`
        // Static value line so the player can compare Jokers at a glance.
        const status = jokerStatus(joker)
        const detail = confirming
          ? t("Press backspace/delete again to confirm sell")
          : `${t(joker.description)}${status.amount && status.amount !== "—" ? `  (${status.amount})` : ""}`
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
          footer: joker.eternal
            ? t("Eternal")
            : joker.effect?.kind === "duplicate-on-sell" && (joker.roundsHeld ?? 0) < 2
              ? t("{{count}}/2 rounds", { count: joker.roundsHeld ?? 0 })
              : `+$${joker.sellValue}`,
          footerColor: moneyColor(theme),
          fg: confirming ? theme.text.feedback.warning.base : undefined,
        }
      })
    })

    return (
      <DialogSelect
        title={t("Jokers ({{count}}/{{max}})", { count: state.jokers.length, max: limits().jokerSlots })}
        options={options()}
        renderFilter={false}
        emptyView={
          <box paddingLeft={DIALOG_LIST_INSET} paddingRight={DIALOG_LIST_INSET}>
            <text fg={theme.text.muted}>{t("No Jokers yet")}</text>
          </box>
        }
        onMove={() => setConfirmSellId(undefined)}
        footerHints={[{ title: t("Close"), label: "esc", side: "left", group: "secondary" }]}
        actions={[
          {
            command: "dialog.balatro.jokers.move-left",
            bind: "[",
            title: t("Move Left"),
            onTrigger: (opt) => balatroStore.moveJoker(opt.value, -1),
          },
          {
            command: "dialog.balatro.jokers.move-right",
            bind: "]",
            title: t("Move Right"),
            onTrigger: (opt) => balatroStore.moveJoker(opt.value, 1),
          },
          {
            command: "dialog.balatro.jokers.sell",
            bind: "backspace, delete",
            title: t("Sell"),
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
        const label = `${idx + 1}. ${t(item.name)} · ${t(item.kind)}`
        return {
          title: label,
          titleView: (
            <span style={{ attributes: TextAttributes.BOLD }}>
              {label}
            </span>
          ),
          value: idx,
          details: [
            ...wrapDetails(confirming ? [t("Press backspace/delete again to confirm sell")] : [t(item.description)], width),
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
                void context.ui.dialog.alert({ title: t("No hand to target"), message: t("Play a blind first.") })
              }
            }
          },
        }
      })
    })

    return (
      <DialogSelect
        title={t("Consumables ({{count}}/{{max}})", {
          count: state.consumables.length,
          max: limits().consumableSlots,
        })}
        options={options()}
        renderFilter={false}
        emptyView={
          <box paddingLeft={DIALOG_LIST_INSET} paddingRight={DIALOG_LIST_INSET}>
            <text fg={theme.text.muted}>{t("No consumables yet")}</text>
          </box>
        }
        onMove={() => setConfirmSellId(undefined)}
        footerHints={
          state.consumables.length > 0
            ? [
                { title: t("Close"), label: "esc", side: "left", group: "secondary" },
                { title: t("Use"), label: "enter", side: "right", group: "primary" },
              ]
            : [{ title: t("Close"), label: "esc", side: "left", group: "secondary" }]
        }
        actions={[
          {
            command: "dialog.balatro.consumables.sell",
            bind: "backspace, delete",
            title: t("Sell"),
            onTrigger: (opt) => triggerSell(opt.value),
          },
        ]}
      />
    )
  }

  function StatusDialog() {
    const state = balatroStore.state
    const theme = useTheme().surface("dialog")
    const deck = () => DECKS.find((d) => d.id === state.deckId)?.name ?? state.deckId
    const stake = () => STAKES.find((s) => s.id === state.stakeId)?.name ?? state.stakeId
    const options = createMemo<DialogSelectOption<string>[]>(() => [
      { title: t("Deck & Stake"), value: "deck", footer: `${t(deck())} · ${t(stake())}` },
      {
        title: t("Progress"),
        value: "progress",
        footer: t("Ante {{ante}}/{{max}} · Round {{round}}", { ante: state.ante, max: state.maxAnte, round: state.round }),
      },
      { title: t("Score"), value: "score", footer: `${formatNumber(state.score)} / ${formatNumber(state.targetScore)}` },
      { title: t("Money"), value: "money", footer: `$${state.money}`, footerColor: moneyColor(theme) },
      {
        title: t("Hands / Discards"),
        value: "hd",
        footer: t("{{handsLeft}}/{{maxHands}} hands · {{discardsLeft}}/{{maxDiscards}} discards", {
          handsLeft: state.handsLeft,
          maxHands: limits().roundHands,
          discardsLeft: state.discardsLeft,
          maxDiscards: limits().roundDiscards,
        }),
      },
      { title: t("Deck Remaining"), value: "rem", footer: t("{{count}} cards", { count: state.deckRemaining.length }) },
      {
        title: t("Play time"),
        value: "time",
        footer: <span>{formatPlaytime(sessionPlaytime())}</span>,
      },
      {
        title: t("Total play time"),
        value: "total",
        footer: <span>{formatPlaytime(totalPlaytime())}</span>,
      },
    ])
    return (
      <DialogSelect
        title={t("Run Status")}
        options={options()}
        renderFilter={false}
        footerHints={[{ title: t("Close"), label: "esc", side: "left", group: "secondary" }]}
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
