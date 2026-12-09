import { SUIT_SYMBOL } from "./data"
import { handLimit } from "./store"
import type { BalatroState, CardEffectTag, PlayingCard, ShopItem } from "./types"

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

const EFFECT_SYMBOL: Record<CardEffectTag["type"], string> = {
  enhancement: "◆",
  edition: "✦",
  seal: "◉",
  debuff: "▽",
}

/** Renders one effect tag as a compact, symbol-prefixed cell fragment. */
export function formatEffectTag(tag: CardEffectTag): string {
  return `${EFFECT_SYMBOL[tag.type]} ${tag.short}`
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
    const effects = card.effects.length > 0 ? card.effects.map(formatEffectTag).join(" · ") : "—"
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
    `Hand: ${hand.length}/${handLimit()} · Hands: ${state.handsLeft}/${state.maxHands} · Discards: ${state.discardsLeft}/${state.maxDiscards} · **Score: ${formatNumber(state.score)}**/${formatNumber(state.targetScore)} · Money: **$${state.money}**`,
  )
  return lines.join("\n")
}

export type PlayStep = { source: string; chips: number; mult: number; detail: string }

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
  steps?: PlayStep[]
}): string {
  const cardsStr = input.played.map(formatCard).join(" ")
  const lines = [
    `**Played ${input.handName}**: ${cardsStr}`,
    "",
    "| Step | Chips | Mult | Source |",
    "| :-: | :-: | :-: | :-- |",
  ]
  const steps = input.steps ?? []
  if (steps.length > 0) {
    steps.forEach((step, index) => {
      const source = step.detail ? `${step.source} · ${step.detail}` : step.source
      lines.push(`| ${index + 1} | ${formatNumber(step.chips)} | ${formatNumber(step.mult)} | ${source} |`)
    })
  } else {
    lines.push(
      `| 1 | ${input.baseChips} | ${input.baseMult} | Base (${input.handName}) |`,
      `| 2 | +${input.totalChips - input.baseChips} | — | Scored Cards |`,
    )
    if (input.jokerMult > 0) lines.push(`| 3 | — | +${input.jokerMult} | Jokers |`)
  }
  lines.push(
    "",
    `**Chips ${formatNumber(input.totalChips)} × Mult ${formatNumber(input.totalMult)} = +${formatNumber(input.gained)}** → **Score: ${formatNumber(input.score)}**/${formatNumber(input.target)}`,
  )
  return lines.join("\n")
}

export function formatDiscardResult(discarded: PlayingCard[], discardsLeft: number): string {
  const cardsStr = discarded.map(formatCard).join(" ")
  return `**Discarded**: ${cardsStr} · Discards left: **${discardsLeft}**`
}

export function effectivePrice(item: ShopItem, state: BalatroState): number {
  // Astronomer makes every Planet card and Celestial Pack free.
  if (state.jokers.some((joker) => joker.effect?.kind === "free-planets")) {
    if (item.kind === "planet") return 0
    if (item.kind === "booster" && item.packKind === "Celestial") return 0
  }
  // Coupon Tag makes cards and packs free for one shop.
  if (state.shopFree && item.section !== "voucher") return 0
  // Clearance Sale / Liquidation discount cards and packs.
  if (state.shopDiscount > 0 && item.section !== "voucher") {
    return Math.max(1, Math.floor(item.price * (1 - state.shopDiscount / 100)))
  }
  return item.price
}

export function shopUnavailableReason(item: ShopItem, state: BalatroState): string | undefined {
  if (item.sold) return "Sold"
  const price = effectivePrice(item, state)
  if (state.money < price) return `Need $${price}`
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
  const commands = "Shop: `/buy` · `/reroll` · `/next round` │ Manage: `/jokers` · `/consumables`"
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
    lines.push(`| ${marker} | ${item.name} | ${type} | $${effectivePrice(item, state)} | ${effect} |`)
  })
  lines.push("", commands)
  return lines.join("\n")
}

export function formatBlindDefeated(
  blindName: string,
  summary: {
    blindReward: number
    handsBonus: number
    discardsBonus: number
    interest: number
    total: number
    tagLogs?: { name: string; amount: number }[]
    hookLogs?: string[]
  },
  money: number,
): { title: string; body: string } {
  const rows = [
    "| Item | Amount |",
    "| :-- | :-: |",
    `| Blind Reward | +$${summary.blindReward} |`,
    `| Remaining Hands | +$${summary.handsBonus} |`,
  ]
  if (summary.discardsBonus > 0) rows.push(`| Remaining Discards | +$${summary.discardsBonus} |`)
  rows.push(`| Interest | +$${summary.interest} |`)
  for (const log of summary.tagLogs ?? []) rows.push(`| ${log.name} | +$${log.amount} |`)
  // Joker hook results appear as plain rows under the money breakdown.
  for (const log of summary.hookLogs ?? []) rows.push(`| ${log} | — |`)
  rows.push(`| Total Earned | +$${summary.total} |`, `| Money | $${money} |`)
  return { title: `Blind Defeated · ${blindName}`, body: rows.join("\n") }
}

export function formatRunEnd(
  victory: boolean,
  state: BalatroState,
): { title: string; body: string } {
  if (victory) {
    return {
      title: `YOU WIN! Ante ${state.maxAnte} Cleared`,
      body: [
        `- Deck: **${state.deckId}** · Stake: **${state.stakeId}**`,
        `- Final Score: **${formatNumber(state.score)}**/${formatNumber(state.targetScore)}`,
        `- Money: **$${state.money}**`,
        "",
        "Run `/endless` to continue in Endless Mode · `/balatro` to start a new run.",
      ].join("\n"),
    }
  }
  return {
    title: "GAME OVER",
    body: [
      `- Ante Reached: **${state.ante}/${state.maxAnte}** (Round ${state.round})`,
      `- Final Score: **${formatNumber(state.score)}**/${formatNumber(state.targetScore)}`,
      `- Money: **$${state.money}**`,
      "",
      "Run `/balatro` to start a new run.",
    ].join("\n"),
  }
}

export function formatLog(text: string): string {
  return text
}
