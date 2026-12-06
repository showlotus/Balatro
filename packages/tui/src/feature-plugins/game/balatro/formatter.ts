import { SUIT_SYMBOL } from "./mock-data"
import type { BalatroState, PlayingCard, ShopItem } from "./types"

function formatCard(card: PlayingCard): string {
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0"
  const rounded = Math.round(value)
  const sign = rounded < 0 ? "-" : ""
  const abs = Math.abs(rounded)
  if (abs < 1_000_000) return sign + `${abs}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  const units: [number, string][] = [
    [1_000_000_000_000, "T"],
    [1_000_000_000, "B"],
    [1_000_000, "M"],
  ]
  const [scale, suffix] = units.find(([amount]) => abs >= amount)!
  const scaled = abs / scale
  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2
  const text = scaled.toFixed(digits)
  return `${sign}${text.includes(".") ? text.replace(/\.?0+$/, "") : text}${suffix}`
}

export function formatHandMessage(
  state: BalatroState,
  hand: PlayingCard[] = state.hand,
  selection?: { cursor: number; selectedIds: ReadonlySet<string> },
): string {
  const blind = state.blinds[state.currentBlindIndex]
  const sortLabel = state.sortMode === "rank" ? "Rank" : "Suit"
  const lines: string[] = []
  lines.push(
    `**${blind?.name ?? "Blind"}** · Ante ${state.ante}/${state.maxAnte} · Target: ${formatNumber(state.targetScore)} · Sort: ${sortLabel} (\`Shift+Tab\` to switch)`,
  )
  lines.push("")
  lines.push("| # | Card | Chips | Effects |")
  lines.push("| :-: | :-: | :-: | :-- |")
  hand.forEach((card, i) => {
    const effects = card.effects.length > 0 ? card.effects.join(" · ") : "—"
    const marker = selection
      ? i === selection.cursor
        ? "▶"
        : selection.selectedIds.has(card.id)
          ? "●"
          : `${i + 1}`
      : `${i + 1}`
    lines.push(`| ${marker} | ${formatCard(card)} | +${card.chips} | ${effects} |`)
  })
  lines.push("")
  lines.push(
    `Hand: **${hand.length}/${state.handSize}** · Hands: **${state.handsLeft}/${state.maxHands}** · Discards: **${state.discardsLeft}/${state.maxDiscards}** · **Score: ${formatNumber(state.score)}** / ${formatNumber(state.targetScore)} · Money: **$${state.money}**`,
  )
  return lines.join("\n")
}

export function formatPlayResult(input: {
  played: PlayingCard[]
  handName: string
  baseChips: number
  baseMult: number
  jokerMult: number
  totalChips: number
  totalMult: number
  gained: number
  score: number
  target: number
}): string {
  const cardsStr = input.played.map(formatCard).join(" ")
  const lines = [
    `**Played ${input.handName}**: ${cardsStr}`,
    "",
    "| Step | Chips | Mult | Source |",
    "| :-: | :-: | :-: | :-- |",
    `| 1 | ${input.baseChips} | ${input.baseMult} | Base (${input.handName}) |`,
    `| 2 | +${input.totalChips - input.baseChips} | — | Scored Cards |`,
    `| 3 | — | +${input.jokerMult} | Jokers |`,
    "",
    `**Chips ${input.totalChips} × Mult ${input.totalMult} = +${formatNumber(input.gained)}** → **Score: ${formatNumber(input.score)}** / ${formatNumber(input.target)}`,
  ]
  return lines.join("\n")
}

export function formatDiscardResult(discarded: PlayingCard[], discardsLeft: number): string {
  const cardsStr = discarded.map(formatCard).join(" ")
  return `**Discarded**: ${cardsStr} · Discards left: **${discardsLeft}**`
}

export function shopUnavailableReason(item: ShopItem, state: BalatroState): string | undefined {
  if (item.sold) return "Sold"
  if (state.money < item.price) return `Need $${item.price}`
  if (item.kind === "joker" && state.jokers.length >= state.jokerSlots) return "Joker slots full"
  if ((item.kind === "tarot" || item.kind === "planet") && state.consumables.length >= state.consumableSlots) {
    return "Consumable slots full"
  }
  return undefined
}

export function formatShopMessage(
  state: BalatroState,
  selection?: { cursor: number; selectedIds: ReadonlySet<string> },
): string {
  const items = state.shopItems.filter((item) => !item.sold)
  const commands = "Shop: `/buy` · `/reroll` · `/next round` │ Manage: `/jokers` · `/items`"
  const lines = [`Money: **$${state.money}** · Reroll: **$${state.rerollCost}**`, ""]
  if (items.length === 0) {
    lines.push("Shop is empty", "", commands)
    return lines.join("\n")
  }
  lines.push("| # | Item | Type | Price | Effect |", "| :-: | :-- | :-: | :-: | :-- |")
  items.forEach((item, i) => {
    const type =
      item.section === "card" ? "Card" : item.section === "voucher" ? "Voucher" : "Booster"
    const reason = shopUnavailableReason(item, state)
    const effect = reason ? `${item.description} · Unavailable: ${reason}` : item.description
    const marker = selection
      ? i === selection.cursor
        ? "▶"
        : selection.selectedIds.has(item.id)
          ? "●"
          : `${i + 1}`
      : `${i + 1}`
    lines.push(`| ${marker} | ${item.name} | ${type} | $${item.price} | ${effect} |`)
  })
  lines.push("", commands)
  return lines.join("\n")
}

export function formatBlindDefeated(
  blindName: string,
  summary: { blindReward: number; handsBonus: number; interest: number; total: number },
  money: number,
): { title: string; body: string } {
  return {
    title: `Blind Defeated · ${blindName}`,
    body: [
      "| Item | Amount |",
      "| :-- | :-: |",
      `| Blind Reward | +$${summary.blindReward} |`,
      `| Remaining Hands × ${summary.handsBonus} | +$${summary.handsBonus} |`,
      `| Interest | +$${summary.interest} |`,
      `| Total Earned | +$${summary.total} |`,
      `| Money | $${money} |`,
    ].join("\n"),
  }
}

export function formatRunEnd(
  victory: boolean,
  state: BalatroState,
): { title: string; body: string } {
  return {
    title: victory ? `VICTORY! Ante ${state.maxAnte} Cleared` : "GAME OVER",
    body: [
      `- Ante Reached: **${state.ante}/${state.maxAnte}** (Round ${state.round})`,
      `- Final Score: **${formatNumber(state.score)}** / ${formatNumber(state.targetScore)}`,
      `- Money: **$${state.money}**`,
      "",
      "Run `/balatro` to start a new run.",
    ].join("\n"),
  }
}

export function formatLog(text: string): string {
  return text
}
