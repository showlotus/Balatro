import { RANK_ORDER, SUIT_ORDER, SUIT_SYMBOL } from "./data"
import { handLimit } from "./store"
import type { BalatroState, CardEffectTag, PlayingCard, ShopItem, Suit } from "./types"

function formatCard(card: PlayingCard): string {
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`
}

const SUIT_NAME: Record<Suit, string> = {
  S: "Spades",
  H: "Hearts",
  C: "Clubs",
  D: "Diamonds",
}

/** Identity of a card ignoring its id, for matching copies across piles. */
function cardKey(card: PlayingCard): string {
  return [card.rank, card.suit, card.enhancement, card.edition, card.seal].join("|")
}

function countKeys(cards: PlayingCard[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const card of cards) {
    const key = cardKey(card)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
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

export type Pile = "Hand" | "Draw" | "Played"

/**
 * Where each card of `fullDeck` sits right now. Cards are matched by rank, suit
 * and effect fields rather than id: the shop and Booster packs push a copy into
 * `deckRemaining` and `fullDeck` under two different ids.
 */
export function deckPiles(state: BalatroState): Map<string, Pile> {
  const inHand = countKeys(state.hand)
  const inDraw = countKeys(state.deckRemaining)
  const piles = new Map<string, Pile>()
  for (const card of state.fullDeck) {
    const key = cardKey(card)
    const handLeft = inHand.get(key) ?? 0
    if (handLeft > 0) {
      inHand.set(key, handLeft - 1)
      piles.set(card.id, "Hand")
      continue
    }
    const drawLeft = inDraw.get(key) ?? 0
    if (drawLeft > 0) {
      inDraw.set(key, drawLeft - 1)
      piles.set(card.id, "Draw")
      continue
    }
    piles.set(card.id, "Played")
  }
  return piles
}

/** Every card the run owns, grouped by suit, for the full-screen deck viewer. */
export function formatDeckMessage(state: BalatroState, only?: Suit): string {
  const piles = deckPiles(state)
  const suits = (Object.keys(SUIT_ORDER) as Suit[])
    .filter((suit) => only === undefined || suit === only)
    .sort((a, b) => SUIT_ORDER[a] - SUIT_ORDER[b])
  const lines: string[] = []
  let index = 0
  for (const suit of suits) {
    const cards = state.fullDeck
      .filter((card) => card.suit === suit)
      .sort((a, b) => RANK_ORDER[b.rank] - RANK_ORDER[a.rank])
    if (cards.length === 0) continue
    if (lines.length > 0) lines.push("")
    lines.push(`**${SUIT_SYMBOL[suit]} ${SUIT_NAME[suit]}** · ${cards.length}`)
    lines.push("")
    lines.push("| # | Card | Pile | Chips | Effects |")
    lines.push("| :-: | :-: | :-: | :-: | :-- |")
    for (const card of cards) {
      index += 1
      const effects = card.effects.length > 0 ? card.effects.map(formatEffectTag).join(" · ") : "—"
      lines.push(`| ${index} | ${formatCard(card)} | ${piles.get(card.id)} | +${card.chips} | ${effects} |`)
    }
  }
  if (lines.length === 0) return "The deck is empty."
  const hand = state.hand.length
  const draw = state.deckRemaining.length
  lines.push("")
  lines.push(`Hand ${hand} · Draw ${draw} · Played ${state.fullDeck.length - hand - draw}`)
  return lines.join("\n")
}

/** How many cards of each suit the run owns, for the deck viewer's tabs. */
export function deckSuitCounts(state: BalatroState): Record<Suit, number> {
  const counts: Record<Suit, number> = { S: 0, H: 0, C: 0, D: 0 }
  for (const card of state.fullDeck) counts[card.suit] += 1
  return counts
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
