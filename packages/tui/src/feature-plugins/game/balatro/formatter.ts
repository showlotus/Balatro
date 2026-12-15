import { t } from "../../../i18n"
import { DECKS, RANK_ORDER, STAKES, SUIT_ORDER, SUIT_SYMBOL } from "./data"
import { resolveLimits } from "./limits"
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
  return `${EFFECT_SYMBOL[tag.type]} ${t(tag.short)}`
}

const ENHANCEMENT_NAME: Record<string, string> = {
  Bonus: "Bonus Card",
  Mult: "Mult Card",
  Wild: "Wild Card",
  Glass: "Glass Card",
  Steel: "Steel Card",
  Stone: "Stone Card",
  Gold: "Gold Card",
  Lucky: "Lucky Card",
}

export function itemName(item: { name: string; playingCard?: PlayingCard }): string {
  const card = item.playingCard
  if (!card || !item.name.includes(" [")) return t(item.name)
  const [label, tags] = item.name.split(" [")
  const names = tags!
    .slice(0, -1)
    .split(" · ")
    .map((tag) => (tag === card.enhancement ? t(ENHANCEMENT_NAME[tag] ?? tag) : t(tag)))
  return `${label} [${names.join(" · ")}]`
}

export function itemDescription(item: { description: string; playingCard?: PlayingCard }): string {
  const chips = /^\+(\d+) Chips$/.exec(item.description)
  if (chips) return t("+{{value}} Chips", { value: chips[1]! })
  const whole = t(item.description)
  if (whole !== item.description) return whole
  return item.description
    .split(" · ")
    .map((part) => {
      const tag = /^([◆✦◉▽]) (.+)$/.exec(part)
      return tag ? `${tag[1]} ${t(tag[2]!)}` : t(part)
    })
    .join(" · ")
}

export function formatHandMessage(
  state: BalatroState,
  hand: PlayingCard[] = state.hand,
  selection?: { cursor: number; selectedIds: ReadonlySet<string> },
): string {
  const blind = state.blinds[state.currentBlindIndex]
  const limits = resolveLimits(state)
  const sortLabel = state.sortMode === "rank" ? "Rank" : "Suit"
  const lines: string[] = []
  lines.push(
    t("**{{blind}}** · Ante {{ante}}/{{max}} · Target: {{target}} · Sort: {{sort}} (`Shift+Tab` to switch)", {
      blind: t(blind?.name ?? "Blind"),
      ante: state.ante,
      max: state.maxAnte,
      target: formatNumber(state.targetScore),
      sort: t(sortLabel),
    }),
  )
  lines.push("")
  lines.push(t("| # | Card | Chips | Effects |"))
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
    t(
      "Hand: {{hand}}/{{limit}} · Hands: {{handsLeft}}/{{maxHands}} · Discards: {{discardsLeft}}/{{maxDiscards}} · **Score: {{score}}**/{{target}} · Money: **${{money}}**",
      {
        hand: hand.length,
        limit: limits.handSize,
        handsLeft: state.handsLeft,
        maxHands: limits.roundHands,
        discardsLeft: state.discardsLeft,
        maxDiscards: limits.roundDiscards,
        score: formatNumber(state.score),
        target: formatNumber(state.targetScore),
        money: state.money,
      },
    ),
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
    lines.push(`**${SUIT_SYMBOL[suit]} ${t(SUIT_NAME[suit])}** · ${cards.length}`)
    lines.push("")
    lines.push(t("| # | Card | Pile | Chips | Effects |"))
    lines.push("| :-: | :-: | :-: | :-: | :-- |")
    for (const card of cards) {
      index += 1
      const effects = card.effects.length > 0 ? card.effects.map(formatEffectTag).join(" · ") : "—"
      lines.push(`| ${index} | ${formatCard(card)} | ${t(String(piles.get(card.id)))} | +${card.chips} | ${effects} |`)
    }
  }
  if (lines.length === 0) return t("The deck is empty.")
  const hand = state.hand.length
  const draw = state.deckRemaining.length
  lines.push("")
  lines.push(t("Hand {{hand}} · Draw {{draw}} · Played {{played}}", { hand, draw, played: state.fullDeck.length - hand - draw }))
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
    t("**Played {{hand}}**: {{cards}}", { hand: t(input.handName), cards: cardsStr }),
    "",
    t("| Step | Chips | Mult | Source |"),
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
      `| 1 | ${input.baseChips} | ${input.baseMult} | ${t("Base ({{hand}})", { hand: t(input.handName) })} |`,
      `| 2 | +${input.totalChips - input.baseChips} | — | ${t("Scored Cards")} |`,
    )
    if (input.jokerMult > 0) lines.push(`| 3 | — | +${input.jokerMult} | ${t("Jokers")} |`)
  }
  lines.push(
    "",
    t("**Chips {{chips}} × Mult {{mult}} = +{{score}}** → **Score: {{total}}**/{{target}}", {
      chips: formatNumber(input.totalChips),
      mult: formatNumber(input.totalMult),
      score: formatNumber(input.gained),
      total: formatNumber(input.score),
      target: formatNumber(input.target),
    }),
  )
  return lines.join("\n")
}

export function formatDiscardResult(discarded: PlayingCard[], discardsLeft: number): string {
  const cardsStr = discarded.map(formatCard).join(" ")
  return t("**Discarded**: {{cards}} · Discards left: **{{left}}**", { cards: cardsStr, left: discardsLeft })
}

export function canSpend(state: BalatroState, cost: number): boolean {
  const effect = state.jokers.find((joker) => joker.effect?.kind === "debt-limit")?.effect
  const limit = effect?.kind === "debt-limit" ? effect.amount : 0
  return state.money - cost >= -limit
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
  if (item.sold) return t("Sold")
  const price = effectivePrice(item, state)
  if (!canSpend(state, price)) return t("Need ${{price}}", { price })
  const limits = resolveLimits(state)
  if (item.kind === "joker" && state.jokers.length >= limits.jokerSlots) return t("Joker slots full")
  if ((item.kind === "tarot" || item.kind === "planet") && state.consumables.length >= limits.consumableSlots) {
    return t("Consumable slots full")
  }
  return undefined
}

export function formatShopMessage(
  state: BalatroState,
  selection?: { cursor: number; selectedIds: ReadonlySet<string> },
): string {
  const items = state.shopItems.filter((item) => !item.sold)
  const commands = t("Shop: `/buy` · `/reroll` · `/next round` │ Manage: `/jokers` · `/consumables`")
  const lines = [t("Money: **${{money}}** · Reroll: **${{cost}}**", { money: state.money, cost: state.rerollCost }), ""]
  if (items.length === 0) {
    lines.push(t("Shop is empty"), "", commands)
    return lines.join("\n")
  }
  lines.push(t("| # | Item | Type | Price | Effect |"), "| :-: | :-- | :-: | :-: | :-- |")
  items.forEach((item, i) => {
    const type =
      item.section === "card" ? t("Card") : item.section === "voucher" ? t("Voucher") : t("Booster")
    const reason = shopUnavailableReason(item, state)
    const effect = reason ? `${itemDescription(item)} · ${t("Unavailable: {{reason}}", { reason })}` : itemDescription(item)
    const marker = selection
      ? i === selection.cursor
        ? "▶"
        : selection.selectedIds.has(item.id)
          ? "●"
          : `${i + 1}`
      : `${i + 1}`
    lines.push(`| ${marker} | ${itemName(item)} | ${type} | $${effectivePrice(item, state)} | ${effect} |`)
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
    t("| Item | Amount |"),
    "| :-- | :-: |",
    `| ${t("Blind Reward")} | +$${summary.blindReward} |`,
    `| ${t("Remaining Hands")} | +$${summary.handsBonus} |`,
  ]
  if (summary.discardsBonus > 0) rows.push(`| ${t("Remaining Discards")} | +$${summary.discardsBonus} |`)
  rows.push(`| ${t("Interest")} | +$${summary.interest} |`)
  for (const log of summary.tagLogs ?? []) rows.push(`| ${t(log.name)} | +$${log.amount} |`)
  // Joker hook results appear as plain rows under the money breakdown.
  for (const log of summary.hookLogs ?? []) rows.push(`| ${log} | — |`)
  rows.push(`| ${t("Total Earned")} | +$${summary.total} |`, `| ${t("Money")} | $${money} |`)
  return { title: t("Blind Defeated · {{blind}}", { blind: t(blindName) }), body: rows.join("\n") }
}

export function formatRunEnd(
  victory: boolean,
  state: BalatroState,
): { title: string; body: string } {
  if (victory) {
    const deck = DECKS.find((entry) => entry.id === state.deckId)?.name ?? state.deckId
    const stake = STAKES.find((entry) => entry.id === state.stakeId)?.name ?? state.stakeId
    return {
      title: t("YOU WIN! Ante {{ante}} Cleared", { ante: state.maxAnte }),
      body: [
        t("- Deck: **{{deck}}** · Stake: **{{stake}}**", { deck: t(deck), stake: t(stake) }),
        t("- Final Score: **{{score}}**/{{target}}", { score: formatNumber(state.score), target: formatNumber(state.targetScore) }),
        t("- Money: **${{money}}**", { money: state.money }),
        "",
        t("Run `/endless` to continue in Endless Mode · `/balatro` to start a new run."),
      ].join("\n"),
    }
  }
  return {
    title: t("GAME OVER"),
    body: [
      t("- Ante Reached: **{{ante}}/{{max}}** (Round {{round}})", { ante: state.ante, max: state.maxAnte, round: state.round }),
      t("- Final Score: **{{score}}**/{{target}}", { score: formatNumber(state.score), target: formatNumber(state.targetScore) }),
      t("- Money: **${{money}}**", { money: state.money }),
      "",
      t("Run `/balatro` to start a new run."),
    ].join("\n"),
  }
}

export function formatLog(text: string): string {
  return text
}
