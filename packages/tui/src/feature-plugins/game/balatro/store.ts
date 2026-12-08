import { createEffect } from "solid-js"
import { createStore, produce } from "solid-js/store"
import {
  CONSUMABLE_POOL,
  createBlinds,
  createDeck,
  createPackOptions,
  createPokerHands,
  createShopItems,
  createStarterConsumables,
  createStarterJokers,
  DECKS,
  JOKER_POOL,
  RANK_CHIPS,
  RANK_ORDER,
  type ShopConfig,
  STAKES,
  SUIT_ORDER,
  TAG_POOL,
  SUIT_SYMBOL,
  syncCardEffects,
  VOUCHER_POOL,
} from "./data"
import {
  effectivePrice,
  formatBlindDefeated,
  formatDiscardResult,
  formatHandMessage,
  formatLog,
  formatPlayResult,
  formatRunEnd,
  formatShopMessage,
  shopUnavailableReason,
} from "./formatter"
import type {
  BalatroSave,
  BossEffect,
  BalatroState,
  CardSelectState,
  ConsumableEffect,
  GameMessage,
  GamePhase,
  JokerCard,
  JokerEffect,
  JokerHook,
  PlayingCard,
  Rank,
  ShopItem,
  SortMode,
  TagItem,
  VoucherEffect,
} from "./types"

function sortCards(cards: PlayingCard[], mode: SortMode): PlayingCard[] {
  return [...cards].sort((a, b) => {
    if (mode === "suit") {
      const suitDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]
      if (suitDiff !== 0) return suitDiff
      return RANK_ORDER[b.rank] - RANK_ORDER[a.rank]
    }
    const rankDiff = RANK_ORDER[b.rank] - RANK_ORDER[a.rank]
    if (rankDiff !== 0) return rankDiff
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]
  })
}

const FACE_RANKS = new Set(["J", "Q", "K"])

function createShuffledDeck(deckId: string): PlayingCard[] {
  const start = DECKS.find((deck) => deck.id === deckId)?.starting
  let deck = createDeck()
  if (deckId === "abandoned") {
    deck = deck.filter((card) => !FACE_RANKS.has(card.rank))
  }
  // Checkered Deck: only Spades and Hearts remain (Clubs→Spades, Diamonds→Hearts).
  if (start?.twoSuits) {
    deck = deck.map((card) => ({
      ...card,
      suit: card.suit === "C" ? "S" : card.suit === "D" ? "H" : card.suit,
    }))
  }
  // Erratic Deck: every card gets a random rank and suit.
  if (start?.randomRanks) {
    const suits: PlayingCard["suit"][] = ["S", "H", "C", "D"]
    const ranks: PlayingCard["rank"][] = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"]
    deck = deck.map((card) => {
      const suit = suits[Math.floor(Math.random() * suits.length)]!
      const rank = ranks[Math.floor(Math.random() * ranks.length)]!
      return { ...card, suit, rank, chips: RANK_CHIPS[rank] }
    })
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const card = deck[i]!
    deck[i] = deck[j]!
    deck[j] = card
  }
  return deck
}

function createInitialState(): BalatroState {
  return {
    phase: "idle",
    hasSave: false,
    deckId: DECKS[0].id,
    stakeId: STAKES[0].id,
    ante: 1,
    maxAnte: 8,
    round: 1,
    money: 4,
    score: 0,
    targetScore: 300,
    handsLeft: 4,
    maxHands: 4,
    discardsLeft: 3,
    maxDiscards: 3,
    handSize: 8,
    jokerSlots: 5,
    consumableSlots: 2,
    sortMode: "rank",
    rerollCost: 5,
    blinds: createBlinds(1),
    currentBlindIndex: 0,
    hand: [],
    deckRemaining: [],
    jokers: [],
    consumables: [],
    tags: [],
    skips: 0,
    unusedDiscards: 0,
    handsPlayed: 0,
    rerollFree: false,
    shopFree: false,
    extraVoucher: false,
    freeJokerEdition: undefined,
    freeJokerRarity: undefined,
    nextHandSizeBonus: 0,
    interestCap: 25,
    shopSlots: 0,
    rerollDiscount: 0,
    shopDiscount: 0,
    planetXMult: 1,
    shopEnhancements: false,
    shopRates: { joker: 20, tarot: 4, planet: 4, playingCard: 0, spectral: 0 },
    editionRate: 1,
    boughtVouchers: [],
    spectralInArcana: false,
    telescope: false,
    bossRerolls: 0,
    bossRerollsUsed: 0,
    bossHandsPlayed: [],
    bossOnlyHand: undefined,
    pokerHands: createPokerHands(),
    shopItems: [],
    activePack: undefined,
    cardSelect: undefined,
    animating: false,
    messages: [],
  }
}

export function createInitialSave(): BalatroSave {
  const { animating, cardSelect, messages, ...rest } = createInitialState()
  return { ...rest, messages: [] }
}

let msgSeq = 1
const sessionTag = Date.now().toString(36)
function nextMsgId() {
  return `balatro-msg-${sessionTag}-${msgSeq++}`
}

let shopSeed = 1

function isFiveCardStraight(ranks: number[]): boolean {
  if (ranks.length !== 5) return false
  const consecutive = ranks.every((rank, index) => index === 0 || ranks[index - 1]! - rank === 1)
  if (consecutive) return true
  // A-2-3-4-5 counts as a straight with the Ace low.
  return ranks[0] === 14 && ranks[1] === 5 && ranks[2] === 4 && ranks[3] === 3 && ranks[4] === 2
}

function isWildCard(card: PlayingCard) {
  return (card.enhancement ?? "").toLowerCase().includes("wild")
}

function isStoneCard(card: PlayingCard) {
  return (card.enhancement ?? "").toLowerCase().includes("stone")
}

function detectHandName(cards: PlayingCard[]): string {
  if (cards.length === 0) return "High Card"
  // Wild cards count as any suit, Stone cards have no rank or suit and never
  // help form a pair, straight or flush.
  const ranked = cards.filter((card) => !isStoneCard(card))
  const suited = ranked.filter((card) => !isWildCard(card))
  const suits = new Set(suited.map((c) => c.suit))
  const rankCounts = new Map<string, number>()
  for (const card of ranked) {
    rankCounts.set(card.rank, (rankCounts.get(card.rank) ?? 0) + 1)
  }
  const counts = [...rankCounts.values()].sort((a, b) => b - a)
  const ranks = [...rankCounts.keys()].map((rank) => RANK_ORDER[rank as keyof typeof RANK_ORDER]).sort((a, b) => b - a)
  const flush = cards.length === 5 && suited.length > 0 && suits.size === 1
  const straight = isFiveCardStraight(ranks)
  // Five of a Kind and Flush Five need all 5 cards on one rank.
  const fiveKind = cards.length === 5 && counts[0] === 5
  if (fiveKind && flush) return "Flush Five"
  if (fiveKind) return "Five of a Kind"
  // Flush House: a full house that is also a flush.
  if (flush && counts[0] === 3 && counts[1] === 2) return "Flush House"
  if (flush && straight) return "Straight Flush"
  if (counts[0] === 4) return "Four of a Kind"
  if (counts[0] === 3 && counts[1] === 2) return "Full House"
  if (flush) return "Flush"
  if (straight) return "Straight"
  if (counts[0] === 3) return "Three of a Kind"
  if (counts[0] === 2 && counts[1] === 2) return "Two Pair"
  if (counts[0] === 2) return "Pair"
  return "High Card"
}

export function evaluateMockHand(cards: PlayingCard[]): { name: string; chips: number; mult: number } {
  const name = detectHandName(cards)
  const stat = state.pokerHands.find((hand) => hand.name === name)
  return { name, chips: stat?.chips ?? 5, mult: stat?.mult ?? 1 }
}

const [state, setState] = createStore<BalatroState>(createInitialState())

function pushMessage(role: "user" | "dealer", markdown: string, kind?: "hand") {
  setState(
    produce((draft) => {
      draft.messages.push({ id: nextMsgId(), role, kind, markdown })
    }),
  )
}

function pushDivider(title: string) {
  setState(
    produce((draft) => {
      draft.messages.push({ id: nextMsgId(), role: "dealer", kind: "divider", title, markdown: "" })
    }),
  )
}

function refreshLastMessage(draft: BalatroState, kind: "hand" | "shop", markdown: string) {
  for (let i = draft.messages.length - 1; i >= 0; i--) {
    if (draft.messages[i].kind === kind) {
      draft.messages[i].markdown = markdown
      return
    }
  }
  draft.messages.push({ id: nextMsgId(), role: "dealer", kind, markdown })
}

function refreshLastMessageAtEnd(draft: BalatroState, kind: "hand" | "shop", markdown: string) {
  let index = -1
  for (let i = draft.messages.length - 1; i >= 0; i--) {
    if (draft.messages[i].kind === kind) {
      index = i
      break
    }
  }
  if (index >= 0) draft.messages.splice(index, 1)
  draft.messages.push({ id: nextMsgId(), role: "dealer", kind, markdown })
}

const CHAR_DELAY = 10
const ROW_DELAY = 220

/**
 * Tests disable the reveal animation so scoring resolves synchronously instead of
 * waiting on real timers. Production code never sets this.
 */
let instantReveal = false
export function setInstantReveal(value: boolean) {
  instantReveal = value
}
const DEAL_DELAY = 150
const SETTLE_HOLD = 400

type RevealStep = { content: string; delay: number }
type FollowMessage = Omit<GameMessage, "id">

let reveal:
  | {
      index: number
      steps: RevealStep[]
      final: string
      follow: FollowMessage[]
      hold: number
      done: () => void
      timer?: ReturnType<typeof setTimeout>
    }
  | undefined

function revealSteps(markdown: string): RevealStep[] {
  const steps: RevealStep[] = []
  let offset = 0
  const push = (length: number, delay: number) => {
    offset += length
    steps.push({ content: markdown.slice(0, offset), delay })
  }
  const lines = markdown.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (line.startsWith("|")) {
      const end = i === 0 || !lines[i - 1]!.startsWith("|") ? i + 1 : i
      push(lines.slice(i, end + 1).join("\n").length + (end < lines.length - 1 ? 1 : 0), ROW_DELAY)
      i = end
      continue
    }
    for (const char of line + (i < lines.length - 1 ? "\n" : "")) push(char.length, CHAR_DELAY)
  }
  return steps
}

function startReveal() {
  const current = reveal
  if (!current) return
  const step = current.steps.shift()
  if (!step) {
    if (current.hold > 0) {
      const hold = current.hold
      current.hold = 0
      current.timer = setTimeout(completeReveal, hold)
      return
    }
    completeReveal()
    return
  }
  current.timer = setTimeout(() => {
    setState("messages", current.index, "markdown", step.content)
    startReveal()
  }, step.delay)
}

function completeReveal() {
  const current = reveal
  if (!current) return
  reveal = undefined
  clearTimeout(current.timer)
  const follow = current.follow.map((message) => ({ id: nextMsgId(), ...message }))
  setState(
    produce((draft) => {
      draft.messages[current.index]!.markdown = current.final
      draft.messages[current.index]!.streaming = undefined
      draft.messages.push(...follow)
      draft.animating = false
    }),
  )
  current.done()
}

function flushReveal() {
  if (reveal) reveal.hold = 0
  completeReveal()
}

function streamMessages(input: {
  steps: RevealStep[]
  final: string
  message?: Pick<GameMessage, "kind" | "title">
  follow?: FollowMessage[]
  hold?: number
}) {
  // Tests skip the typing animation and land on the final content immediately.
  if (instantReveal) {
    const follow = (input.follow ?? []).map((message) => ({ id: nextMsgId(), ...message }))
    setState(
      produce((draft) => {
        draft.animating = false
        draft.messages.push({ id: nextMsgId(), role: "dealer", ...input.message, markdown: input.final })
        draft.messages.push(...follow)
      }),
    )
    return Promise.resolve()
  }
  if (input.steps[0]) input.steps[0].delay = 0
  const index = state.messages.length
  setState(
    produce((draft) => {
      draft.animating = true
      draft.messages.push({
        id: nextMsgId(),
        role: "dealer",
        ...input.message,
        markdown: "",
        streaming: true,
      })
    }),
  )
  return new Promise<void>((done) => {
    reveal = {
      index,
      steps: input.steps,
      final: input.final,
      follow: input.follow ?? [],
      hold: input.hold ?? 0,
      done,
    }
    startReveal()
  })
}

function drawUpToHandSize(draft: BalatroState) {
  const needed = Math.max(0, draft.handSize - draft.hand.length)
  if (needed === 0) return []
  const drawn = draft.deckRemaining.splice(0, needed)
  draft.hand = sortCards([...draft.hand, ...drawn], draft.sortMode)
  return drawn
}

function selectableItems(): { id: string }[] {
  return state.cardSelect?.mode === "buy" ? state.shopItems.filter((item) => !item.sold) : state.hand
}

export function parseIndices(input: string | undefined, max: number): number[] | undefined {
  if (!input?.trim()) return []
  const indices = new Set<number>()
  const firstInvalid = max + 1
  for (const part of input.trim().split(/[\s,]+/)) {
    const range = /^(\d+)-(\d+)$/.exec(part)
    if (!range) {
      if (!/^\d+$/.test(part)) return undefined
      indices.add(Number(part))
      continue
    }
    const [low, high] = [Number(range[1]), Number(range[2])].sort((a, b) => a - b)
    for (let i = low; i <= Math.max(low, Math.min(high, firstInvalid)); i++) indices.add(i)
  }
  return [...indices].sort((a, b) => a - b)
}

function pickCards(indices: number[], handSize: number, verb: "play" | "discard") {
  const unique = [...new Set(indices)].sort((a, b) => a - b)
  if (unique.length > 5) return { error: `You can ${verb} up to 5 cards` }
  const outside = unique.find((i) => i < 1 || i > handSize)
  if (outside !== undefined) return { error: `Card ${outside} is out of range (1-${handSize})` }
  if (unique.length === 0) return { error: "Select 1 to 5 cards" }
  return { indices: unique }
}

// Per-card bonuses match the original: Bonus +30 chips, Mult +4 Mult,
// Glass X2 Mult, Stone +50 chips (no rank/suit), Steel X1.5 while held.
// Enhancement names may appear as "Mult" or "Mult Card", so match by prefix.
function enhancementKind(card: PlayingCard): string {
  return (card.enhancement ?? "").toLowerCase()
}

function cardChips(card: PlayingCard) {
  const kind = enhancementKind(card)
  // Stone cards contribute their own chips instead of the printed rank value.
  if (kind.startsWith("stone")) return 50
  return card.chips + (kind.startsWith("bonus") ? 30 : 0)
}

/** Lucky Card rolls: 1 in 5 for +20 Mult and 1 in 15 for $20. */
function rollLucky(card: PlayingCard): { mult: number; dollars: number } {
  if (!enhancementKind(card).startsWith("lucky")) return { mult: 0, dollars: 0 }
  const mult = Math.random() < 1 / 5 ? 20 : 0
  const dollars = Math.random() < 1 / 15 ? 20 : 0
  return { mult, dollars }
}

function cardMult(card: PlayingCard) {
  return enhancementKind(card).startsWith("mult") ? 4 : 0
}

function editionKind(card: PlayingCard): string {
  return (card.edition ?? "").toLowerCase()
}

function sealKind(card: PlayingCard): string {
  return (card.seal ?? "").toLowerCase()
}

function editionChips(card: PlayingCard) {
  return editionKind(card).startsWith("foil") ? 50 : 0
}

function editionMult(card: PlayingCard) {
  return editionKind(card).startsWith("holo") ? 10 : 0
}

// Steel cards only score their X1.5 Mult while held in hand, not when played.
function cardXMult(card: PlayingCard, inPlay: boolean) {
  const kind = enhancementKind(card)
  const glass = kind.startsWith("glass") ? 2 : 1
  const steel = kind.startsWith("steel") && !inPlay ? 1.5 : 1
  const polychrome = editionKind(card).startsWith("polychrome") ? 1.5 : 1
  return glass * steel * polychrome
}

function applyCard(card: PlayingCard, scaled: { chips: number; mult: number }) {
  const addChips = cardChips(card)
  const addMult = cardMult(card)
  const xMult = cardXMult(card, true)
  const eChips = editionChips(card)
  const eMult = editionMult(card)
  scaled.chips += addChips + eChips
  scaled.mult += addMult + eMult
  if (xMult !== 1) scaled.mult *= xMult
  return { addChips, addMult, xMult, eChips, eMult }
}

/** Runs every Joker hook matching the given phase, returning log lines. */
function runJokerHooks(draft: BalatroState, on: JokerHook["on"]): string[] {
  const logs: string[] = []
  for (const joker of draft.jokers) {
    if (!joker.hooks) continue
    for (const hook of joker.hooks) {
      if (hook.on !== on) continue
      switch (hook.kind) {
        case "gain-hands":
          draft.handsLeft += hook.amount
          draft.maxHands += hook.amount
          if (hook.loseDiscards) {
            draft.discardsLeft = 0
            draft.maxDiscards = 0
          }
          logs.push(`${joker.name}: +${hook.amount} hand${hook.loseDiscards ? ", discards lost" : ""}`)
          break
        case "create-joker": {
          let created = 0
          for (let i = 0; i < hook.count; i++) {
            if (draft.jokers.length >= draft.jokerSlots) break
            const pick = JOKER_POOL[Math.floor(Math.random() * JOKER_POOL.length)]!
            draft.jokers.push({
              id: `j-hook-${Date.now()}-${i}`,
              name: pick.name,
              rarity: "Common",
              description: pick.description,
              sellValue: Math.max(1, Math.floor(pick.cost / 2)),
              effect: pick.effect,
              hooks: pick.hooks,
            })
            created++
          }
          if (created > 0) logs.push(`${joker.name}: created ${created} Joker(s)`)
          break
        }
        case "create-tarot": {
          if (draft.consumables.length >= draft.consumableSlots) break
          const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Tarot")
          const pick = pool[Math.floor(Math.random() * pool.length)]
          if (!pick) break
          draft.consumables.push({ ...pick, id: `${pick.id}-hook-${Date.now()}` })
          logs.push(`${joker.name}: created ${pick.name}`)
          break
        }
        case "destroy-right": {
          const index = draft.jokers.indexOf(joker)
          const right = draft.jokers[index + 1]
          if (!right) break
          draft.jokers.splice(index + 1, 1)
          joker.scaling = (joker.scaling ?? 0) + hook.gainMult
          logs.push(`${joker.name}: destroyed ${right.name}, +${hook.gainMult} Mult`)
          break
        }
        case "gain-money":
          draft.money += hook.amount
          logs.push(`${joker.name}: +$${hook.amount}`)
          break
        case "gain-money-per-rank": {
          const count = draft.deckRemaining.filter((card) => card.rank === hook.rank).length
          const gained = count * hook.amount
          if (gained > 0) {
            draft.money += gained
            logs.push(`${joker.name}: +$${gained} (${count}×${hook.rank})`)
          }
          break
        }
        case "grow-sell-value":
          joker.sellValue += hook.amount
          logs.push(`${joker.name}: sell value +$${hook.amount}`)
          break
        case "grow-all-sell-value":
          for (const other of draft.jokers) other.sellValue += hook.amount
          logs.push(`${joker.name}: all Jokers +$${hook.amount} sell value`)
          break
        case "grow-mult":
          joker.scaling = (joker.scaling ?? 0) + hook.amount
          logs.push(`${joker.name}: +${hook.amount} Mult`)
          break
        case "grow-xmult": {
          const current = joker.xScaling ?? 1
          joker.xScaling = Math.round(current * hook.amount * 100) / 100
          logs.push(`${joker.name}: X${joker.xScaling} Mult`)
          break
        }
      }
    }
  }
  // Passive end-of-round payouts live on the effect, not a hook.
  if (on === "round-end") {
    for (const joker of draft.jokers) {
      const effect = joker.effect
      if (!effect) continue
      if (effect.kind === "money-per-round" || effect.kind === "round-money") {
        draft.money += effect.value
        logs.push(`${joker.name}: +$${effect.value}`)
      }
    }
  }
  return logs
}

/** Context used to decide whether a Joker would trigger on a given play. */
export interface JokerContext {
  handName: string
  played: PlayingCard[]
  held: PlayingCard[]
  jokerIndex: number
}

export interface JokerStatus {
  /** True when the Joker would contribute to this play. */
  active: boolean
  /** Short contribution text, e.g. "+8 Mult" or "X3 Mult". */
  amount: string
  /** Why it does or does not fire, e.g. "Pair" or "needs Pair". */
  reason: string
}

/**
 * Describes how a Joker behaves for a hypothetical play. The sidebar and the
 * Jokers dialog call this without playing a hand, so a player can see which
 * Jokers are live before committing.
 */
export function jokerStatus(joker: JokerCard, ctx?: JokerContext): JokerStatus {
  const effect = joker.effect
  if (!effect) return { active: false, amount: "—", reason: "no effect" }
  // Without a play context, fall back to a static description.
  if (!ctx) {
    return { active: true, amount: describeEffect(effect), reason: "" }
  }
  const { handName, played } = ctx
  const playedLength = played.length
  switch (effect.kind) {
    case "flat-mult":
      return { active: true, amount: `+${effect.value} Mult`, reason: "" }
    case "flat-chips":
      return { active: true, amount: `+${effect.value} Chips`, reason: "" }
    case "xmult":
      return { active: true, amount: `X${effect.value} Mult`, reason: "" }
    case "hand-mult":
      return handName === effect.hand
        ? { active: true, amount: `+${effect.value} Mult`, reason: handName }
        : { active: false, amount: `+${effect.value} Mult`, reason: `needs ${effect.hand}` }
    case "hand-chips":
      return handName === effect.hand
        ? { active: true, amount: `+${effect.value} Chips`, reason: handName }
        : { active: false, amount: `+${effect.value} Chips`, reason: `needs ${effect.hand}` }
    case "suit-mult": {
      const count = played.filter((card) => card.suit === effect.suit).length
      return count > 0
        ? { active: true, amount: `+${effect.value * count} Mult`, reason: `${count} matching` }
        : { active: false, amount: `+${effect.value} Mult`, reason: "no matching suit" }
    }
    case "suit-chips": {
      const count = played.filter((card) => card.suit === effect.suit).length
      return count > 0
        ? { active: true, amount: `+${effect.value * count} Chips`, reason: `${count} matching` }
        : { active: false, amount: `+${effect.value} Chips`, reason: "no matching suit" }
    }
    case "small-hand-mult":
      return playedLength <= effect.maxSize
        ? { active: true, amount: `+${effect.value} Mult`, reason: `${playedLength} cards` }
        : { active: false, amount: `+${effect.value} Mult`, reason: `needs ≤${effect.maxSize} cards` }
    case "joker-count-mult":
      return { active: true, amount: `+${effect.perJoker * Math.max(1, ctx.jokerIndex + 1)} Mult`, reason: "" }
    case "empty-slots-mult":
      return { active: true, amount: `+${effect.value} Mult per empty slot`, reason: "" }
    case "rank-mult":
    case "rank-chips":
    case "rank-chips-mult": {
      const count = played.filter((card) => effect.ranks.includes(card.rank)).length
      return count > 0
        ? { active: true, amount: describeEffect(effect, count), reason: `${count} matching` }
        : { active: false, amount: describeEffect(effect), reason: "no matching rank" }
    }
    case "face-mult":
    case "face-chips": {
      const count = ctx.played.filter((card) => FACE_RANKS.has(card.rank)).length
      return count > 0
        ? { active: true, amount: describeEffect(effect, count), reason: `${count} face cards` }
        : { active: false, amount: describeEffect(effect), reason: "no face cards" }
    }
    case "discards-chips":
      return { active: true, amount: `+${effect.perDiscard * state.discardsLeft} Chips`, reason: `${state.discardsLeft} discards` }
    case "deck-chips":
      return { active: true, amount: `+${effect.perCard * state.deckRemaining.length} Chips`, reason: `${state.deckRemaining.length} in deck` }
    case "held-king-xmult": {
      const kings = ctx.held.filter((card) => card.rank === "K").length
      return kings > 0
        ? { active: true, amount: `X${Math.pow(effect.value, kings)} Mult`, reason: `${kings} Kings held` }
        : { active: false, amount: `X${effect.value} Mult`, reason: "no Kings held" }
    }
    case "growth-on-hand":
    case "growth-on-discard":
    case "growth-on-skip": {
      const scaling = joker.scaling ?? 0
      return {
        active: true,
        amount: `+${scaling} Mult`,
        reason: effect.label ?? `${scaling} stacks`,
      }
    }
    case "copy-left":
    case "copy-right": {
      const target = findCopyTarget(ctx.jokerIndex, effect.kind)
      if (!target) return { active: false, amount: "—", reason: "no Joker to copy" }
      const copied = jokerStatus(target, ctx)
      return { ...copied, reason: `copies ${target.name}` }
    }
    case "money-per-round":
    case "money-per-gold-card":
      return { active: true, amount: `+$${effect.value}`, reason: "" }
    case "money-mult":
      return { active: true, amount: `+${effect.perDollar * Math.floor(state.money)} Mult`, reason: `$${Math.floor(state.money)}` }
    case "money-chips":
      return { active: true, amount: `+${effect.perDollar * Math.floor(state.money)} Chips`, reason: `$${Math.floor(state.money)}` }
    case "round-money":
      return { active: true, amount: `+$${effect.value}`, reason: "" }
    case "hand-size":
      return { active: true, amount: `${effect.amount >= 0 ? "+" : ""}${effect.amount} hand size`, reason: "" }
    case "discards-per-round":
      return { active: true, amount: `${effect.amount >= 0 ? "+" : ""}${effect.amount} discard/round`, reason: "" }
    case "final-hand-xmult":
      return state.handsLeft === 1
        ? { active: true, amount: `X${effect.value} Mult`, reason: "final hand" }
        : { active: false, amount: `X${effect.value} Mult`, reason: "needs final hand" }
    case "first-face-xmult": {
      const firstFace = ctx.played.find((card) => FACE_RANKS.has(card.rank))
      return firstFace
        ? { active: true, amount: `X${effect.value} Mult`, reason: "first face card" }
        : { active: false, amount: `X${effect.value} Mult`, reason: "no face card played" }
    }
    case "four-card-chips":
      return playedLength === 4
        ? { active: true, amount: `+${effect.value} Chips`, reason: "exactly 4 cards" }
        : { active: false, amount: `+${effect.value} Chips`, reason: "needs exactly 4 cards" }
    case "held-queen-mult": {
      const queens = ctx.held.filter((card) => card.rank === "Q").length
      return queens > 0
        ? { active: true, amount: `+${effect.value * queens} Mult`, reason: `${queens} Queens held` }
        : { active: false, amount: `+${effect.value} Mult`, reason: "no Queens held" }
    }
    case "held-card-rank-mult":
      return { active: true, amount: `+${effect.value} Mult per held card`, reason: "" }
    case "all-suits-xmult": {
      const suits = new Set(played.map((card) => card.suit))
      return suits.size === 4
        ? { active: true, amount: `X${effect.value} Mult`, reason: "all 4 suits" }
        : { active: false, amount: `X${effect.value} Mult`, reason: "needs all 4 suits" }
    }
    case "repeat-hand-xmult": {
      const stat = state.pokerHands.find((h) => h.name === handName)
      return (stat?.played ?? 0) > 0
        ? { active: true, amount: `X${effect.value} Mult`, reason: `${handName} played before` }
        : { active: false, amount: `X${effect.value} Mult`, reason: `${handName} not played yet` }
    }
    case "joker-sell-mult": {
      const other = state.jokers.reduce((sum, other) => sum + (other === joker ? 0 : other.sellValue), 0)
      return { active: other > 0, amount: `+${other} Mult`, reason: `${other} sell value` }
    }
    case "hand-played-count-mult": {
      const stat = state.pokerHands.find((h) => h.name === handName)
      const count = stat?.played ?? 0
      return { active: count > 0, amount: `+${count} Mult`, reason: `${handName} ×${count}` }
    }
  }
}

/** Resolves which Joker a copy effect refers to, or undefined when there is none. */
export function findCopyTarget(index: number, kind: "copy-left" | "copy-right"): JokerCard | undefined {
  const targetIndex = kind === "copy-left" ? index - 1 : index + 1
  return state.jokers[targetIndex]
}

/** Static one-line description of an effect, used when no play context exists. */
function describeEffect(effect: JokerEffect, count = 1): string {
  switch (effect.kind) {
    case "flat-mult":
      return `+${effect.value} Mult`
    case "flat-chips":
      return `+${effect.value} Chips`
    case "xmult":
      return `X${effect.value} Mult`
    case "hand-mult":
      return `+${effect.value} Mult (${effect.hand})`
    case "hand-chips":
      return `+${effect.value} Chips (${effect.hand})`
    case "suit-mult":
      return `+${effect.value} Mult (${effect.suit})`
    case "suit-chips":
      return `+${effect.value} Chips (${effect.suit})`
    case "small-hand-mult":
      return `+${effect.value} Mult (≤${effect.maxSize} cards)`
    case "joker-count-mult":
      return `+${effect.perJoker} Mult per Joker`
    case "empty-slots-mult":
      return `+${effect.value} Mult per empty slot`
    case "rank-mult":
      return `+${effect.value * count} Mult`
    case "rank-chips":
      return `+${effect.value * count} Chips`
    case "rank-chips-mult":
      return `+${effect.chips * count} Chips, +${effect.mult * count} Mult`
    case "face-mult":
      return `+${effect.value * count} Mult`
    case "face-chips":
      return `+${effect.value * count} Chips`
    case "discards-chips":
      return `+${effect.perDiscard} Chips per discard`
    case "deck-chips":
      return `+${effect.perCard} Chips per deck card`
    case "held-king-xmult":
      return `X${effect.value} Mult per King held`
    case "growth-on-hand":
      return `+${effect.perPlay} Mult per hand played`
    case "growth-on-discard":
      return `+${effect.perDiscard} Mult per discard`
    case "growth-on-skip":
      return `+${effect.perSkip} Mult per skipped Blind`
    case "copy-left":
      return "copies the Joker to the left"
    case "copy-right":
      return "copies the Joker to the right"
    case "money-per-round":
      return `+$${effect.value} per round`
    case "money-per-gold-card":
      return `+$${effect.value} per Gold card`
    case "money-mult":
      return `+${effect.perDollar} Mult per $1`
    case "money-chips":
      return `+${effect.perDollar} Chips per $1`
    case "round-money":
      return `+$${effect.value}`
    case "hand-size":
      return `${effect.amount >= 0 ? "+" : ""}${effect.amount} hand size`
    case "discards-per-round":
      return `${effect.amount >= 0 ? "+" : ""}${effect.amount} discard per round`
    case "final-hand-xmult":
      return `X${effect.value} Mult on final hand`
    case "first-face-xmult":
      return `X${effect.value} Mult on first face card`
    case "four-card-chips":
      return `+${effect.value} Chips with exactly 4 cards`
    case "held-queen-mult":
      return `+${effect.value} Mult per held Queen`
    case "held-card-rank-mult":
      return `+${effect.value} Mult per held card`
    case "all-suits-xmult":
      return `X${effect.value} Mult with all 4 suits`
    case "repeat-hand-xmult":
      return `X${effect.value} Mult for a repeat hand`
    case "joker-sell-mult":
      return "adds other Jokers' sell value to Mult"
    case "hand-played-count-mult":
      return "adds times this hand was played to Mult"
  }
}

// Jokers that trigger once per scored card are applied inside the per-card loop,
// alongside the card's own enhancement bonuses.
function perCardJokerBonus(card: PlayingCard) {
  let chips = 0
  let mult = 0
  const sources: string[] = []
  for (const joker of state.jokers) {
    const effect = joker.effect
    if (!effect) continue
    let c = 0
    let m = 0
    switch (effect.kind) {
      case "rank-chips":
        if (effect.ranks.includes(card.rank)) c = effect.value
        break
      case "rank-mult":
        if (effect.ranks.includes(card.rank)) m = effect.value
        break
      case "rank-chips-mult":
        if (effect.ranks.includes(card.rank)) {
          c = effect.chips
          m = effect.mult
        }
        break
      case "face-chips":
        if (FACE_RANKS.has(card.rank)) c = effect.value
        break
      case "face-mult":
        if (FACE_RANKS.has(card.rank)) m = effect.value
        break
    }
    if (c === 0 && m === 0) continue
    chips += c
    mult += m
    sources.push(joker.name)
  }
  return { chips, mult, sources }
}

function scorePlayed(played: PlayingCard[], heldCards: PlayingCard[] = [], boss?: BossEffect) {
  const hand = evaluateMockHand(played)
  const steps: { source: string; chips: number; mult: number; detail: string }[] = []
  let luckyDollars = 0

  const baseChips = boss?.kind === "halve-base" ? Math.floor(hand.chips / 2) : hand.chips
  const baseMult = boss?.kind === "halve-base" ? Math.max(1, Math.floor(hand.mult / 2)) : hand.mult
  const scaled = { chips: baseChips, mult: baseMult }
  steps.push({ source: `Base (${hand.name})`, chips: scaled.chips, mult: scaled.mult, detail: "" })

  for (const card of played) {
    const label = `${card.rank}${SUIT_SYMBOL[card.suit]}`
    // Debuffed cards contribute nothing at all.
    if (isDebuffed(card, boss)) {
      steps.push({ source: label, chips: scaled.chips, mult: scaled.mult, detail: "debuffed" })
      continue
    }
    const parts: string[] = []
    // Red Seal retriggers the card, so every per-card bonus applies twice.
    const triggers = sealKind(card).startsWith("red") ? 2 : 1
    for (let i = 0; i < triggers; i++) {
      const add = applyCard(card, scaled)
      if (add.addChips > 0) parts.push(`+${add.addChips} Chips`)
      if (add.eChips > 0) parts.push(`+${add.eChips} Chips (Foil)`)
      if (add.addMult > 0) parts.push(`+${add.addMult} Mult`)
      if (add.eMult > 0) parts.push(`+${add.eMult} Mult (Holo)`)
      if (add.xMult !== 1) parts.push(`X${add.xMult} Mult`)

      const jokerBonus = perCardJokerBonus(card)
      if (jokerBonus.chips > 0) {
        scaled.chips += jokerBonus.chips
        parts.push(`+${jokerBonus.chips} Chips (${jokerBonus.sources.join(", ")})`)
      }
      if (jokerBonus.mult > 0) {
        scaled.mult += jokerBonus.mult
        parts.push(`+${jokerBonus.mult} Mult (${jokerBonus.sources.join(", ")})`)
      }

      // Lucky Card rolls its +20 Mult / $20 independently on each trigger.
      const lucky = rollLucky(card)
      if (lucky.mult > 0) {
        scaled.mult += lucky.mult
        parts.push(`+${lucky.mult} Mult (Lucky)`)
      }
      if (lucky.dollars > 0) {
        luckyDollars += lucky.dollars
        parts.push(`+$${lucky.dollars} (Lucky)`)
      }
    }
    if (triggers > 1) parts.push("(Red Seal)")
    steps.push({ source: label, chips: scaled.chips, mult: scaled.mult, detail: parts.join(" · ") })
  }

  // Steel cards left in hand multiply the total Mult; they never score chips.
  for (const card of heldCards) {
    if (!enhancementKind(card).startsWith("steel")) continue
    const xMult = cardXMult(card, false)
    scaled.mult *= xMult
    steps.push({
      source: `${card.rank}${SUIT_SYMBOL[card.suit]} (held)`,
      chips: scaled.chips,
      mult: scaled.mult,
      detail: `X${xMult} Mult`,
    })
  }

  // Jokers score in slot order, each contributing per its own effect.
  let jokerMult = 0
  for (const [jokerIndex, joker] of state.jokers.entries()) {
    // Copy Jokers borrow the effect (and the counter) of their neighbour.
    let effect = joker.effect
    let source = joker
    if (effect?.kind === "copy-left" || effect?.kind === "copy-right") {
      const target = findCopyTarget(jokerIndex, effect.kind)
      effect = target?.effect
      if (target) source = target
    }
    if (!effect) continue
    let addChips = 0
    let addMult = 0
    let xMult = 1
    switch (effect.kind) {
      case "flat-mult":
        addMult = effect.value
        break
      case "flat-chips":
        addChips = effect.value
        break
      case "xmult":
        xMult = effect.value
        break
      case "hand-mult":
        if (hand.name === effect.hand) addMult = effect.value
        break
      case "hand-chips":
        if (hand.name === effect.hand) addChips = effect.value
        break
      case "suit-mult": {
        const count = played.filter((card) => card.suit === effect.suit).length
        addMult = effect.value * count
        break
      }
      case "suit-chips": {
        const count = played.filter((card) => card.suit === effect.suit).length
        addChips = effect.value * count
        break
      }
      case "small-hand-mult":
        if (played.length <= effect.maxSize) addMult = effect.value
        break
      case "joker-count-mult":
        addMult = effect.perJoker * state.jokers.length
        break
      case "empty-slots-mult": {
        const empty = Math.max(0, state.jokerSlots - state.jokers.length)
        addMult = effect.value * empty
        break
      }
      case "discards-chips":
        addChips = effect.perDiscard * state.discardsLeft
        break
      case "deck-chips":
        addChips = effect.perCard * state.deckRemaining.length
        break
      case "held-king-xmult": {
        const kings = heldCards.filter((card) => card.rank === "K").length
        if (kings > 0) xMult = Math.pow(effect.value, kings)
        break
      }
      // Growth Jokers add their stored counter as flat Mult.
      case "growth-on-hand":
      case "growth-on-discard":
      case "growth-on-skip":
        addMult = source.scaling ?? 0
        break
      case "money-mult":
        addMult = effect.perDollar * Math.floor(state.money)
        break
      case "money-chips":
        addChips = effect.perDollar * Math.floor(state.money)
        break
      case "final-hand-xmult":
        if (state.handsLeft === 1) xMult = effect.value
        break
      case "first-face-xmult":
        if (played.some((card) => FACE_RANKS.has(card.rank))) xMult = effect.value
        break
      case "four-card-chips":
        if (played.length === 4) addChips = effect.value
        break
      case "held-queen-mult": {
        const queens = heldCards.filter((card) => card.rank === "Q").length
        addMult = effect.value * queens
        break
      }
      case "held-card-rank-mult":
        addMult = effect.value * heldCards.length
        break
      case "all-suits-xmult":
        if (new Set(played.map((card) => card.suit)).size === 4) xMult = effect.value
        break
      case "repeat-hand-xmult": {
        const playedCount = state.pokerHands.find((h) => h.name === hand.name)?.played ?? 0
        if (playedCount > 0) xMult = effect.value
        break
      }
      case "joker-sell-mult":
        addMult = state.jokers.reduce((sum, other) => sum + (other === joker ? 0 : other.sellValue), 0)
        break
      case "hand-played-count-mult":
        addMult = state.pokerHands.find((h) => h.name === hand.name)?.played ?? 0
        break
      // Passive effects (money, hand size) contribute nothing during scoring.
      case "money-per-round":
      case "money-per-gold-card":
      case "round-money":
      case "hand-size":
      case "discards-per-round":
        break
    }
    // x-mult growth hooks accumulate on the Joker and multiply here.
    if (source.xScaling && source.xScaling > 1) xMult *= source.xScaling
    if (addChips === 0 && addMult === 0 && xMult === 1) continue
    scaled.chips += addChips
    scaled.mult += addMult
    if (xMult !== 1) scaled.mult *= xMult
    jokerMult += addMult
    const parts: string[] = []
    if (addChips > 0) parts.push(`+${addChips} Chips`)
    if (addMult > 0) parts.push(`+${addMult} Mult`)
    if (xMult !== 1) parts.push(`X${xMult} Mult`)
    const label = source === joker ? joker.name : `${joker.name} → ${source.name}`
    steps.push({ source: label, chips: scaled.chips, mult: scaled.mult, detail: parts.join(" · ") })
  }

  const totalChips = Math.round(scaled.chips)
  const totalMult = Math.round(scaled.mult * 100) / 100
  // Plasma Deck averages Chips and Mult before multiplying.
  const plasma = DECKS.find((deck) => deck.id === state.deckId)?.starting?.plasma === true
  const gained = plasma
    ? Math.round(((totalChips + totalMult) / 2) ** 2)
    : Math.round(totalChips * totalMult)
  return {
    ...hand,
    jokerMult,
    totalChips,
    totalMult,
    gained,
    luckyDollars,
    steps,
  }
}

const PLANET_HANDS: Record<string, string> = {
  Pluto: "High Card",
  Mercury: "Pair",
  Uranus: "Two Pair",
  Venus: "Three of a Kind",
  Saturn: "Straight",
  Jupiter: "Flush",
  Earth: "Full House",
  Mars: "Four of a Kind",
  Neptune: "Straight Flush",
  "Planet X": "Five of a Kind",
  Ceres: "Flush House",
  Eris: "Flush Five",
}

// Reverse map so a played hand can pick its Planet for the Blue Seal.
const PLANET_NAME_BY_HAND: Record<string, string> = Object.fromEntries(
  Object.entries(PLANET_HANDS).map(([planet, hand]) => [hand, planet]),
)

/** Effects that require the player to pick cards before the card can be used. */
const NEEDS_TARGET = new Set<ConsumableEffect["kind"]>(["enhance", "change-suit", "upgrade-rank", "destroy", "copy-card", "add-seal", "random-edition", "copy-card-count"])

/** Finds a card by id in the hand, then the deck. */
function findCard(draft: BalatroState, id: string): PlayingCard | undefined {
  return draft.hand.find((card) => card.id === id) ?? draft.deckRemaining.find((card) => card.id === id)
}

/** Applies a consumable's effect, returning a short log line. */
function applyConsumableEffect(
  draft: BalatroState,
  effect: ConsumableEffect | undefined,
  targetIds: string[],
  name: string,
): string | undefined {
  if (!effect) return undefined
  const targets = targetIds
    .map((id) => findCard(draft, id))
    .filter((card): card is PlayingCard => card !== undefined)

  switch (effect.kind) {
    case "level-hand": {
      const stat = draft.pokerHands.find((hand) => hand.name === effect.hand)
      if (!stat) return undefined
      stat.level += 1
      stat.chips += effect.chips
      stat.mult += effect.mult
      return `${effect.hand} → lv.${stat.level} (${stat.chips}×${stat.mult})`
    }
    case "enhance": {
      for (const card of targets) {
        card.enhancement = effect.enhancement
        syncCardEffects(card)
      }
      return targets.length > 0 ? `${effect.label} on ${targets.map(cardLabel).join(" ")}` : undefined
    }
    case "change-suit": {
      for (const card of targets) card.suit = effect.suit
      return targets.length > 0 ? `${effect.label} on ${targets.map(cardLabel).join(" ")}` : undefined
    }
    case "upgrade-rank": {
      const order: Rank[] = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]
      const changed: string[] = []
      for (const card of targets) {
        const index = order.indexOf(card.rank)
        if (index < 0 || index >= order.length - 1) continue
        const next = order[index + 1]!
        card.rank = next
        card.chips = RANK_CHIPS[next]
        changed.push(cardLabel(card))
      }
      return changed.length > 0 ? `rank up: ${changed.join(" ")}` : undefined
    }
    case "destroy": {
      const ids = new Set(targets.map((card) => card.id))
      draft.hand = draft.hand.filter((card) => !ids.has(card.id))
      draft.deckRemaining = draft.deckRemaining.filter((card) => !ids.has(card.id))
      // Jokers that react to destroyed cards.
      if (targets.length > 0) runJokerHooks(draft, "card-destroyed")
      return targets.length > 0 ? `destroyed ${targets.map(cardLabel).join(" ")}` : undefined
    }
    case "copy-card": {
      // The first selected card becomes a copy of the second.
      if (targets.length < 2) return "select 2 cards"
      const [source, template] = targets
      if (!source || !template) return undefined
      const before = cardLabel(source)
      source.rank = template.rank
      source.suit = template.suit
      source.chips = template.chips
      source.enhancement = template.enhancement
      source.edition = template.edition
      source.seal = template.seal
      source.effects = [...template.effects]
      return `${before} → ${cardLabel(source)}`
    }
    case "money-double": {
      const gained = Math.min(effect.max, Math.max(0, draft.money))
      draft.money += gained
      return `+$${gained}`
    }
    case "money-per-sell": {
      const sellTotal = draft.jokers.reduce((sum, joker) => sum + joker.sellValue, 0)
      const gained = Math.min(50, Math.floor(sellTotal * effect.multiplier))
      draft.money += gained
      return `+$${gained}`
    }
    case "create-tarots":
    case "create-planets": {
      const pool = CONSUMABLE_POOL.filter((item) =>
        effect.kind === "create-tarots" ? item.kind === "Tarot" : item.kind === "Planet",
      )
      const created: string[] = []
      for (let i = 0; i < effect.count; i++) {
        if (draft.consumables.length >= draft.consumableSlots) break
        const pick = pool[Math.floor(Math.random() * pool.length)]
        if (!pick) break
        draft.consumables.push({ ...pick, id: `${pick.id}-gen-${Date.now()}-${i}` })
        created.push(pick.name)
      }
      return created.length > 0 ? `created ${created.join(", ")}` : "no room"
    }
    case "create-joker": {
      if (draft.jokers.length >= draft.jokerSlots) return "no room"
      const pick = JOKER_POOL[Math.floor(Math.random() * JOKER_POOL.length)]!
      draft.jokers.push({
        id: `j-judgement-${Date.now()}`,
        name: pick.name,
        rarity: "Common",
        description: pick.description,
        sellValue: Math.max(1, Math.floor(pick.cost / 2)),
        effect: pick.effect,
        hooks: pick.hooks,
      })
      return `created ${pick.name}`
    }
    case "enhance-random": {
      const candidates = draft.jokers.filter((joker) => !joker.edition)
      if (candidates.length === 0) return "no eligible Joker"
      if (Math.random() >= 0.25) return "nothing happened"
      const target = candidates[Math.floor(Math.random() * candidates.length)]!
      const editions = ["Foil", "Holographic", "Polychrome"]
      target.edition = editions[Math.floor(Math.random() * editions.length)]!
      return `${target.name} \u2192 ${target.edition}`
    }
    case "add-seal": {
      for (const card of targets) {
        card.seal = effect.seal
        syncCardEffects(card)
      }
      return targets.length > 0 ? `${effect.seal} Seal on ${targets.map(cardLabel).join(" ")}` : undefined
    }
    case "add-edition": {
      const candidates = draft.jokers.filter((joker) => !joker.edition)
      if (candidates.length === 0) return "no eligible Joker"
      for (const joker of candidates) joker.edition = effect.edition
      return `${effect.edition} on ${candidates.map((joker) => joker.name).join(", ")}`
    }
    case "random-edition": {
      const editions = ["Foil", "Holographic", "Polychrome"]
      const edition = editions[Math.floor(Math.random() * editions.length)]!
      for (const card of targets) {
        card.edition = edition
        syncCardEffects(card)
      }
      return targets.length > 0 ? `${edition} on ${targets.map(cardLabel).join(" ")}` : undefined
    }
    case "copy-card-count": {
      const template = targets[0]
      if (!template) return undefined
      const created: string[] = []
      for (let i = 0; i < effect.count; i++) {
        if (draft.deckRemaining.length + draft.hand.length >= 200) break
        const copy: PlayingCard = {
          ...template,
          id: `${template.id}-copy-${Date.now()}-${i}`,
          effects: [...template.effects],
        }
        draft.deckRemaining.push(copy)
        created.push(cardLabel(copy))
      }
      return created.length > 0 ? `copied ${cardLabel(template)} x${created.length}` : "deck is full"
    }
    case "copy-joker": {
      if (draft.jokers.length === 0) return "no Joker to copy"
      const source = draft.jokers[Math.floor(Math.random() * draft.jokers.length)]!
      const copy = { ...source, id: `${source.id}-copy-${Date.now()}` }
      draft.jokers = [copy]
      return `kept only a copy of ${source.name}`
    }
    case "negative-joker": {
      const candidates = draft.jokers.filter((joker) => !joker.edition)
      if (candidates.length === 0) return "no eligible Joker"
      const target = candidates[Math.floor(Math.random() * candidates.length)]!
      target.edition = "Negative"
      draft.handSize = Math.max(1, draft.handSize + effect.jokerSlots)
      return `${target.name} \u2192 Negative \u00b7 hand size ${draft.handSize}`
    }
    case "convert-all-suit": {
      for (const card of draft.hand) card.suit = effect.suit
      return `all hand cards \u2192 ${effect.suit}`
    }
    case "convert-all-rank": {
      for (const card of draft.hand) {
        card.rank = effect.rank
        card.chips = RANK_CHIPS[effect.rank]
      }
      return `all hand cards \u2192 ${effect.rank}`
    }
    case "level-all-hands": {
      for (const stat of draft.pokerHands) {
        stat.level += 1
        stat.chips += stat.chipsPerLevel
        stat.mult += stat.multPerLevel
      }
      return "every poker hand +1 level"
    }
    case "destroy-random": {
      const removed: string[] = []
      for (let i = 0; i < effect.count && draft.hand.length > 0; i++) {
        const index = Math.floor(Math.random() * draft.hand.length)
        const [card] = draft.hand.splice(index, 1)
        if (card) removed.push(cardLabel(card))
      }
      // Immolate pays out after clearing cards.
      if (effect.dollars) draft.money += effect.dollars
      const reward = effect.dollars ? ` (+$${effect.dollars})` : ""
      return removed.length > 0 ? `destroyed ${removed.join(" ")}${reward}` : `no cards in hand${reward}`
    }
    case "create-spectral": {
      if (draft.consumables.length >= draft.consumableSlots) return "no room"
      const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Spectral")
      const pick = pool[Math.floor(Math.random() * pool.length)]
      if (!pick) return undefined
      draft.consumables.push({ ...pick, id: `${pick.id}-gen-${Date.now()}` })
      return `created ${pick.name}`
    }
    case "create-legendary": {
      if (draft.jokers.length >= draft.jokerSlots) return "no room"
      // A negative value means the card zeroes out the player's money.
      const zeroMoney = effect.dollars < 0
      const pick = JOKER_POOL[Math.floor(Math.random() * JOKER_POOL.length)]!
      draft.jokers.push({
        id: `j-spectral-${Date.now()}`,
        name: pick.name,
        rarity: "Legendary",
        description: pick.description,
        sellValue: Math.max(1, Math.floor(pick.cost / 2)),
        effect: pick.effect,
        hooks: pick.hooks,
      })
      if (zeroMoney) draft.money = 0
      return `created ${pick.name}${zeroMoney ? " · money set to $0" : ""}`
    }
  }
}

/** Applies a bought Voucher's permanent upgrade, returning a summary line. */
function applyVoucher(draft: BalatroState, effect: VoucherEffect | undefined, name: string): string {
  if (!effect) return name
  switch (effect.kind) {
    case "joker-slot":
      draft.jokerSlots += effect.amount
      return `+${effect.amount} Joker slot`
    case "consumable-slot":
      draft.consumableSlots += effect.amount
      return `+${effect.amount} consumable slot`
    case "hand-size":
      draft.handSize += effect.amount
      return `+${effect.amount} hand size`
    case "hands-per-round":
      draft.maxHands += effect.amount
      return `+${effect.amount} hand per round`
    case "discards-per-round":
      draft.maxDiscards += effect.amount
      return `+${effect.amount} discard per round`
    case "shop-slots":
      draft.shopSlots += effect.amount
      return `+${effect.amount} shop slot`
    case "reroll-discount":
      draft.rerollDiscount += effect.amount
      return `rerolls cost $${effect.amount} less`
    case "interest-cap":
      draft.interestCap = effect.amount
      return `interest cap $${effect.amount}`
    case "planet-mult":
      draft.planetXMult = effect.value
      return `Planets give X${effect.value} Mult`
    case "shop-enhancements":
      draft.shopEnhancements = true
      return `shop playing cards may be enhanced`
    case "discount":
      draft.shopDiscount = effect.percent
      return `${effect.percent}% off shop`
    case "shop-rate": {
      const key = effect.rate === "playing_card" ? "playingCard" : effect.rate
      // Merchant / Tycoon replace the base rate rather than stacking.
      const base = key === "tarot" ? 4 : key === "planet" ? 4 : 4
      draft.shopRates[key] = base * effect.value
      return `${effect.rate} cards appear ${effect.value}X more often`
    }
    case "edition-rate":
      draft.editionRate = effect.value
      return `edition cards appear ${effect.value}X more often`
    case "spectral-in-arcana":
      draft.spectralInArcana = true
      return `Spectral cards may appear in Arcana Packs`
    case "telescope":
      draft.telescope = true
      return `Celestial Packs guarantee your most played Planet`
    case "boss-reroll":
      draft.bossRerolls = effect.free
      return effect.free < 0 ? "Boss Blind can be rerolled freely" : `${effect.free} Boss reroll per Ante`
    case "ease-ante": {
      draft.ante = Math.max(1, draft.ante - effect.amount)
      if (effect.hands) draft.maxHands = Math.max(1, draft.maxHands - effect.hands)
      if (effect.discards) draft.maxDiscards = Math.max(0, draft.maxDiscards - effect.discards)
      const costs = [effect.hands ? `-${effect.hands} hand` : "", effect.discards ? `-${effect.discards} discard` : ""]
      return `-${effect.amount} Ante${costs.some(Boolean) ? `, ${costs.filter(Boolean).join(", ")}` : ""}`
    }
    case "none":
      return "nothing happened"
  }
}

/** Decks whose description promises starting Vouchers. */
const STARTING_VOUCHERS: Record<string, string[]> = {
  magic: ["Crystal Ball"],
  nebula: ["Telescope"],
  zodiac: ["Tarot Merchant", "Planet Merchant", "Overstock"],
}

/** Builds the shop-generation config from the current run's permanent upgrades. */
function shopConfigFor(draft: BalatroState): ShopConfig {
  return {
    rates: draft.shopRates,
    slots: 2 + draft.shopSlots,
    packSlots: 2,
    boughtVouchers: draft.boughtVouchers,
    enhancements: draft.shopEnhancements,
    editionRate: draft.editionRate,
    telescope: draft.telescope,
    spectralInArcana: draft.spectralInArcana,
    firstShop: draft.round === 1 && draft.ante === 1,
  }
}

/**
 * Applies a Tag's effect the moment it is picked up, returning a log line.
 * Tags that only modify the next shop set a flag instead of acting now.
 */
function applyTagOnPickup(draft: BalatroState, tag: TagItem): string | undefined {
  const effect = tag.effect
  if (!effect) return undefined
  switch (effect.kind) {
    case "money-now":
      draft.money += effect.amount
      return `+$${effect.amount}`
    case "money-per-skip": {
      const gained = draft.skips * effect.perSkip
      draft.money += gained
      return `+$${gained} (${draft.skips} skips)`
    }
    case "money-per-unused-discard": {
      const gained = draft.unusedDiscards * effect.perDiscard
      draft.money += gained
      return `+$${gained} (${draft.unusedDiscards} unused discards)`
    }
    case "money-per-played-hand": {
      const gained = draft.handsPlayed * effect.perHand
      draft.money += gained
      return `+$${gained} (${draft.handsPlayed} hands)`
    }
    case "double-money": {
      const gained = Math.min(effect.max, Math.max(0, draft.money))
      draft.money += gained
      return `+$${gained}`
    }
    case "free-jokers": {
      const space = Math.max(0, draft.jokerSlots - draft.jokers.length)
      const count = Math.min(effect.count, space)
      for (let index = 0; index < count; index++) {
        const pick = JOKER_POOL[Math.floor(Math.random() * JOKER_POOL.length)]!
        draft.jokers.push({
          id: `j-tag-${Date.now()}-${index}`,
          name: pick.name,
          rarity: "Common",
          description: pick.description,
          sellValue: Math.max(1, Math.floor(pick.cost / 2)),
          effect: pick.effect,
          hooks: pick.hooks,
        })
      }
      return count > 0 ? `${count} free Joker(s)` : "no room for Jokers"
    }
    case "free-reroll":
      draft.rerollFree = true
      return "next shop rerolls start at $0"
    case "free-shop":
      draft.shopFree = true
      return "next shop items are free"
    case "extra-voucher":
      draft.extraVoucher = true
      return "next shop gains a Voucher"
    case "free-joker-rarity":
      draft.freeJokerRarity = effect.rarity
      return `next shop has a free ${effect.rarity} Joker`
    case "free-joker-edition":
      draft.freeJokerEdition = effect.edition
      return `next shop Joker is free and ${effect.edition}`
    case "hand-size-next":
      draft.nextHandSizeBonus += effect.amount
      return `+${effect.amount} hand size next round`
    case "free-pack":
      return `free ${effect.mega ? "Mega " : ""}${effect.packKind} Pack next shop`
    case "reroll-boss":
      return "Boss Blind rerolled"
    case "money-after-boss":
      return `+$${effect.amount} after defeating the Boss`
    case "upgrade-hand":
      return `poker hand upgraded ${effect.levels} level(s)`
    case "copy-next-tag":
      return "next Tag is copied"
  }
}

/** Runs the cash-out-phase Tags, returning extra money and a per-Tag breakdown. */
function applyTagsOnCashOut(draft: BalatroState): { money: number; logs: { name: string; amount: number }[] } {
  let money = 0
  const logs: { name: string; amount: number }[] = []
  for (const tag of draft.tags) {
    if (tag.triggered) continue
    if (tag.effect?.kind !== "money-after-boss") continue
    const blind = draft.blinds[draft.currentBlindIndex]
    if (blind?.kind !== "boss") continue
    tag.triggered = true
    money += tag.effect.amount
    logs.push({ name: tag.name, amount: tag.effect.amount })
  }
  draft.money += money
  return { money, logs }
}

/** True when a card is debuffed by the active Boss Blind and scores nothing. */
function isDebuffed(card: PlayingCard, boss: BossEffect | undefined): boolean {
  if (!boss) return false
  switch (boss.kind) {
    case "debuff-suit":
      return card.suit === boss.suit
    case "debuff-face":
      return FACE_RANKS.has(card.rank)
    default:
      return false
  }
}

/**
 * Checks the active Boss Blind's play restriction. Returns an error message when
 * the play should be refused, or undefined when it is allowed.
 */
function bossPlayError(boss: BossEffect | undefined, cards: PlayingCard[], handName: string, state: BalatroState): string | undefined {
  if (!boss) return undefined
  switch (boss.kind) {
    case "require-exact-cards":
      if (cards.length !== boss.count) return `${state.blinds[state.currentBlindIndex]?.name}: must play exactly ${boss.count} cards`
      return undefined
    case "no-repeat-hand":
      if (state.bossHandsPlayed.includes(handName)) return `${state.blinds[state.currentBlindIndex]?.name}: ${handName} was already played this round`
      return undefined
    case "one-hand-type":
      if (state.bossOnlyHand && state.bossOnlyHand !== handName) {
        return `${state.blinds[state.currentBlindIndex]?.name}: only ${state.bossOnlyHand} is allowed this round`
      }
      return undefined
    default:
      return undefined
  }
}

/** Applies round-setup Boss effects when a blind is selected. */
function applyBossSetup(draft: BalatroState, boss: BossEffect | undefined) {
  if (!boss) return
  switch (boss.kind) {
    case "hand-size":
      draft.handSize = Math.max(1, draft.handSize + boss.amount)
      break
    case "zero-discards":
      draft.discardsLeft = 0
      draft.maxDiscards = 0
      break
    case "limit-hands":
      draft.handsLeft = boss.count
      draft.maxHands = boss.count
      break
  }
}

export const balatroStore = {
  state,

  isActive() {
    return state.phase !== "idle"
  },

  snapshot(): BalatroSave {
    const { animating, cardSelect, messages, ...rest } = state
    return { ...rest, messages: messages.map(({ streaming, ...message }) => message) }
  },

  restore(save: BalatroSave) {
    flushReveal()
    setState({ ...createInitialState(), ...JSON.parse(JSON.stringify(save)) })
  },

  flush() {
    flushReveal()
  },

  persistTo(save: (run: BalatroSave) => Promise<void>) {
    let lastSave = JSON.stringify(this.snapshot())
    let queued = false
    createEffect(() => {
      if (state.animating) return
      if (queued || JSON.stringify(this.snapshot()) === lastSave) return
      queued = true
      setTimeout(() => {
        queued = false
        if (state.animating) return
        const run = this.snapshot()
        const json = JSON.stringify(run)
        if (json === lastSave) return
        lastSave = json
        void save(run)
      }, 0)
    })
  },

  startNewRun(deckId: string, stakeId: string) {
    flushReveal()
    // Deck effects come from each DeckDef's `starting` config.
    const deck = DECKS.find((d) => d.id === deckId)
    const start = deck?.starting ?? {}
    const baseMoney = 4 + (start.money ?? 0)
    const maxHands = 4 + (start.hands ?? 0)
    // Blue Stake removes one discard on top of the deck's own modifier.
    const maxDiscards = 3 + (start.discards ?? 0) - (stakeId === "blue" ? 1 : 0)
    const jokerSlots = 5 + (start.jokerSlots ?? 0)
    const consumableSlots = 2 + (start.consumableSlots ?? 0)
    const handSize = 8 + (start.handSize ?? 0)
    setState(
      produce((draft) => {
        draft.phase = "blinds"
        draft.hasSave = true
        draft.deckId = deckId
        draft.stakeId = stakeId
        draft.ante = 1
        draft.round = 1
        draft.money = baseMoney
        draft.score = 0
        draft.handsLeft = maxHands
        draft.maxHands = maxHands
        draft.discardsLeft = maxDiscards
        draft.maxDiscards = maxDiscards
        draft.jokerSlots = jokerSlots
        draft.consumableSlots = consumableSlots
        draft.handSize = handSize
        draft.blinds = createBlinds(1)
        draft.currentBlindIndex = 0
        draft.targetScore = draft.blinds[0].target
        draft.hand = []
        draft.deckRemaining = createShuffledDeck(deckId)
        draft.jokers = createStarterJokers()
        draft.consumables = createStarterConsumables(deckId)
        draft.tags = []
        draft.skips = 0
        draft.unusedDiscards = 0
        draft.handsPlayed = 0
        draft.rerollFree = false
        draft.shopFree = false
        draft.extraVoucher = false
        draft.freeJokerEdition = undefined
        draft.freeJokerRarity = undefined
        draft.nextHandSizeBonus = 0
        draft.interestCap = 25
        draft.shopSlots = 0
        draft.rerollDiscount = 0
        draft.shopDiscount = 0
        draft.planetXMult = 1
        draft.shopEnhancements = false
        draft.shopRates = { joker: 20, tarot: 4, planet: 4, playingCard: 0, spectral: 0 }
        draft.editionRate = 1
        draft.boughtVouchers = []
        draft.spectralInArcana = false
        draft.telescope = false
        draft.bossRerolls = 0
        draft.bossRerollsUsed = 0
        draft.bossHandsPlayed = []
        draft.bossOnlyHand = undefined
        draft.pokerHands = createPokerHands()
        draft.shopItems = []
        draft.activePack = undefined
        draft.cardSelect = undefined
        // Decks that start with Vouchers apply them before the first Blind.
        for (const name of STARTING_VOUCHERS[deckId] ?? []) {
          const voucher = VOUCHER_POOL.find((entry) => entry.name === name)
          if (!voucher) continue
          applyVoucher(draft, voucher.effect, voucher.name)
          draft.boughtVouchers.push(voucher.name)
        }
        draft.messages = []
      }),
    )
    const deckName = deck?.name ?? deckId
    const stake = STAKES.find((s) => s.id === stakeId)?.name ?? stakeId
    pushMessage("dealer", formatLog(`New Run started — **${deckName}** · **${stake}**`))
  },

  abandonRun() {
    flushReveal()
    setState(createInitialState())
  },

  async selectCurrentBlind() {
    if (state.animating) return
    let drawOrder: PlayingCard[] = []
    let hookLogs: string[] = []
    setState(
      produce((draft) => {
        const blind = draft.blinds[draft.currentBlindIndex]
        if (!blind) return
        blind.status = "current"
        draft.phase = "playing"
        draft.score = 0
        draft.targetScore = blind.target
        draft.handsLeft = draft.maxHands
        draft.discardsLeft = draft.maxDiscards
        // Boss effects can change hand size, hands or discards for the round.
        if (blind.kind === "boss") {
          draft.bossHandsPlayed = []
          draft.bossOnlyHand = undefined
          applyBossSetup(draft, blind.effect)
        }
        // Jokers that fire when a Blind is selected.
        hookLogs = runJokerHooks(draft, "blind-select")
        // Juggle Tag adds hand size for the next round only.
        if (draft.nextHandSizeBonus > 0) {
          draft.handSize += draft.nextHandSizeBonus
          draft.nextHandSizeBonus = 0
        }
        draft.deckRemaining = createShuffledDeck(draft.deckId)
        draft.hand = []
        drawOrder = drawUpToHandSize(draft)
      }),
    )
    const blind = state.blinds[state.currentBlindIndex]
    if (!blind) return
    pushDivider(`Ante ${state.ante}/${state.maxAnte} · ${blind.name}`)
    if (hookLogs.length > 0) pushMessage("dealer", formatLog(hookLogs.join(" · ")))
    await streamMessages({
      steps: drawOrder.map((_, count) => ({
        content: formatHandMessage(state, sortCards(drawOrder.slice(0, count + 1), state.sortMode)),
        delay: DEAL_DELAY,
      })),
      final: formatHandMessage(state),
      message: { kind: "hand" },
    })
  },

  skipCurrentBlind() {
    const blind = state.blinds[state.currentBlindIndex]
    if (!blind || blind.kind === "boss") return false
    const tag = blind.skipTag
    let effectLog: string | undefined
    setState(
      produce((draft) => {
        draft.blinds[draft.currentBlindIndex].status = "skipped"
        // Skipped count is read before this skip is added, matching the original
        // ("Will give $N" counts earlier skips only).
        if (tag) {
          draft.tags.push({ ...tag, triggered: false })
          effectLog = applyTagOnPickup(draft, tag)
        }
        draft.skips += 1
        // Growth Jokers gain a stack for each skipped Blind.
        for (const joker of draft.jokers) {
          if (joker.effect?.kind === "growth-on-skip") {
            joker.scaling = (joker.scaling ?? 0) + joker.effect.perSkip
          }
        }
        draft.currentBlindIndex += 1
        if (draft.blinds[draft.currentBlindIndex]) {
          draft.blinds[draft.currentBlindIndex].status = "current"
          draft.targetScore = draft.blinds[draft.currentBlindIndex].target
        }
      }),
    )
    const effect = effectLog ? ` · ${effectLog}` : ""
    pushMessage(
      "dealer",
      formatLog(`Skipped **${blind.name}**${tag ? ` → gained Tag: **${tag.name}** (${tag.description})${effect}` : ""}`),
    )
    return true
  },

  /** Director's Cut / Retcon: swaps the Boss Blind for a different one for $10. */
  rerollBoss(price = 10): { ok: boolean; reason?: string } {
    if (state.phase !== "blinds") return { ok: false, reason: "Blinds are already locked in" }
    // The original only reveals the Boss once the Small and Big Blinds are done.
    if (state.currentBlindIndex !== 2) return { ok: false, reason: "Boss Blind is not up yet" }
    if (state.bossRerolls === 0) return { ok: false, reason: "Needs Director's Cut" }
    if (state.bossRerolls > 0 && state.bossRerollsUsed >= state.bossRerolls) {
      return { ok: false, reason: "No Boss rerolls left this Ante" }
    }
    if (state.money < price) return { ok: false, reason: `Need $${price}` }
    const current = state.blinds.find((blind) => blind.kind === "boss")
    if (!current) return { ok: false, reason: "No Boss Blind" }

    let nextName = ""
    setState(
      produce((draft) => {
        draft.money -= price
        draft.bossRerollsUsed += 1
        const index = draft.blinds.findIndex((blind) => blind.kind === "boss")
        if (index < 0) return
        const fresh = createBlinds(draft.ante, current.name).find((blind) => blind.kind === "boss")!
        draft.blinds[index] = { ...fresh, status: draft.blinds[index]!.status }
        nextName = fresh.name
      }),
    )
    pushMessage("dealer", formatLog(`Rerolled Boss Blind → **${nextName}** (-$${price}) · Money: **$${state.money}**`))
    return { ok: true }
  },

  /** How many Boss rerolls are still available this Ante, or -1 for unlimited. */
  bossRerollsLeft(): number {
    if (state.bossRerolls === 0) return 0
    if (state.bossRerolls < 0) return -1
    return Math.max(0, state.bossRerolls - state.bossRerollsUsed)
  },

  toggleSortMode() {
    if (state.phase !== "playing" || state.animating || state.hand.length === 0) return
    const next: SortMode = state.sortMode === "rank" ? "suit" : "rank"
    const cursorId = state.cardSelect ? state.hand[state.cardSelect.cursor]?.id : undefined
    setState(
      produce((draft) => {
        draft.sortMode = next
        draft.hand = sortCards(draft.hand, next)
        if (draft.cardSelect && cursorId !== undefined) {
          const cursor = draft.hand.findIndex((card) => card.id === cursorId)
          if (cursor >= 0) draft.cardSelect.cursor = cursor
        }
        refreshLastMessage(draft, "hand", formatHandMessage(draft))
      }),
    )
  },

  openCardSelect(mode: CardSelectState["mode"]) {
    if (state.animating) return
    if (state.phase !== (mode === "buy" ? "shop" : "playing")) return
    setState("cardSelect", { mode, selectedIds: [], cursor: 0 })
  },

  /** Opens the card selector so a Tarot can pick its target cards. */
  openConsumeTarget(index: number): boolean {
    const item = state.consumables[index]
    if (!item || state.phase !== "playing" || state.animating) return false
    if (state.hand.length === 0) return false
    setState("cardSelect", {
      mode: "consume",
      selectedIds: [],
      cursor: 0,
      consumeIndex: index,
      consumeLimit: item.targetCount ?? 1,
    })
    return true
  },

  closeCardSelect() {
    setState("cardSelect", undefined)
  },

  moveCardSelectCursor(delta: number) {
    const sel = state.cardSelect
    const count = selectableItems().length
    if (!sel || count === 0) return
    const next = (sel.cursor + delta + count) % count
    setState("cardSelect", "cursor", next)
  },

  toggleCardSelectAt(index: number) {
    const sel = state.cardSelect
    const entry = selectableItems()[index]
    if (!sel || !entry) return
    setState(
      produce((draft) => {
        if (!draft.cardSelect) return
        const exists = draft.cardSelect.selectedIds.includes(entry.id)
        // Tarot targeting caps at the card's own limit; play/discard cap at 5.
        const limit = draft.cardSelect.mode === "consume" ? (draft.cardSelect.consumeLimit ?? 1) : 5
        if (exists) {
          draft.cardSelect.selectedIds = draft.cardSelect.selectedIds.filter((id) => id !== entry.id)
        } else if (draft.cardSelect.selectedIds.length < limit) {
          draft.cardSelect.selectedIds.push(entry.id)
        }
      }),
    )
  },

  async playIndices(indices: number[]): Promise<{ ok: boolean; ended?: boolean; error?: string }> {
    if (state.animating) return { ok: false, error: "Animation in progress" }
    if (state.phase !== "playing") return { ok: false, error: "Not in a blind" }
    if (state.handsLeft <= 0) return { ok: false, error: "No hands remaining" }
    const picked = pickCards(indices, state.hand.length, "play")
    if ("error" in picked) return { ok: false, error: picked.error }
    const unique = picked.indices

    const played = unique.map((i) => state.hand[i - 1])
    const playedIds = new Set(played.map((c) => c.id))
    const held = state.hand.filter((c) => !playedIds.has(c.id))
    const bossBlind = state.blinds[state.currentBlindIndex]
    const boss = bossBlind?.kind === "boss" ? bossBlind.effect : undefined

    // Boss play restrictions are checked before any state changes.
    const handName = evaluateMockHand(played).name
    const bossError = bossPlayError(boss, played, handName, state)
    if (bossError) return { ok: false, error: bossError }

    const handEval = scorePlayed(played, held, boss)
    const { jokerMult, totalChips, totalMult, gained, luckyDollars } = handEval

    // Gold Seal: earn $3 when the card is played and scores.
    const goldSealMoney = played.filter((card) => sealKind(card).startsWith("gold")).length * 3
    // Blue Seal: a Planet is created for the played hand while held in hand.
    const blueSeals = held.filter((card) => sealKind(card).startsWith("blue")).length
    // Glass cards shatter with a 1 in 4 chance after scoring.
    const shattered = played.filter(
      (card) => enhancementKind(card).startsWith("glass") && Math.random() < 0.25,
    )
    const shatteredIds = new Set(shattered.map((card) => card.id))

    pushMessage("user", `/play ${played.map(cardLabel).join(" ")} · ${handEval.name}`)

    let ended = false
    let phase = state.phase as GamePhase
    let cashOutSummary: {
      blindReward: number
      handsBonus: number
      discardsBonus: number
      interest: number
      total: number
      tagLogs?: { name: string; amount: number }[]
      hookLogs?: string[]
    } | undefined

    setState(
      produce((draft) => {
        draft.cardSelect = undefined
        draft.handsLeft -= 1
        draft.handsPlayed += 1
        draft.score += gained
        draft.money += goldSealMoney + luckyDollars
        draft.hand = draft.hand.filter((c) => !playedIds.has(c.id))
        // Shattered glass cards leave the hand permanently.
        if (shatteredIds.size > 0) {
          draft.deckRemaining = draft.deckRemaining.filter((c) => !shatteredIds.has(c.id))
        }
        // Blue Seal: create the Planet for the played hand (if there is room).
        for (let i = 0; i < blueSeals; i++) {
          if (draft.consumables.length >= draft.consumableSlots) break
          const target = PLANET_NAME_BY_HAND[handEval.name]
          const planet = target ? CONSUMABLE_POOL.find((item) => item.name === target) : undefined
          if (!planet) break
          draft.consumables.push({ ...planet, id: `${planet.id}-blue-${Date.now()}-${i}` })
        }
        // Growth Jokers gain a stack for each hand played.
        for (const joker of draft.jokers) {
          if (joker.effect?.kind === "growth-on-hand") {
            joker.scaling = (joker.scaling ?? 0) + joker.effect.perPlay
          }
        }
        // Boss effects that act after the hand settles.
        if (boss) {
          switch (boss.kind) {
            case "no-repeat-hand":
              draft.bossHandsPlayed.push(handEval.name)
              break
            case "one-hand-type":
              if (!draft.bossOnlyHand) draft.bossOnlyHand = handEval.name
              break
            case "money-per-card":
              draft.money = Math.max(0, draft.money + boss.amount * played.length)
              break
            case "discard-random": {
              const pool = draft.hand
              for (let i = 0; i < boss.count && pool.length > 0; i++) {
                const index = Math.floor(Math.random() * pool.length)
                const [removed] = draft.hand.splice(draft.hand.indexOf(pool[index]!), 1)
                if (removed) pool.splice(index, 1)
              }
              break
            }
            case "delevel-hand": {
              const stat = draft.pokerHands.find((h) => h.name === handEval.name)
              if (stat && stat.level > 1) {
                stat.level -= 1
                stat.chips = Math.max(0, stat.chips - stat.chipsPerLevel)
                stat.mult = Math.max(1, stat.mult - stat.multPerLevel)
              }
              break
            }
          }
        }
        const stat = draft.pokerHands.find((h) => h.name === handEval.name)
        if (stat) stat.played += 1

        if (draft.score >= draft.targetScore) {
          const blind = draft.blinds[draft.currentBlindIndex]
          if (blind) blind.status = "defeated"
          // Garbage Tag reads the run-wide total of unspent discards.
          draft.unusedDiscards += draft.discardsLeft
          // Red Stake: Small Blind gives no reward money.
          const redStake = draft.stakeId === "red"
          const blindReward = redStake && blind?.kind === "small" ? 0 : (blind?.reward ?? 3)
          // Green Deck: $2 per remaining Hand, $1 per remaining Discard, no Interest.
          const greenDeck = draft.deckId === "green"
          const handsBonus = draft.handsLeft * (greenDeck ? 2 : 1)
          const discardsBonus = greenDeck ? draft.discardsLeft : 0
          const interest = greenDeck ? 0 : Math.min(Math.floor(draft.interestCap / 5), Math.floor(draft.money / 5))
          // Cash-out Tags (e.g. Investment) trigger when the Boss dies.
          const tagBonus = applyTagsOnCashOut(draft)
          const total = blindReward + handsBonus + discardsBonus + interest + tagBonus.money
          draft.money += blindReward + handsBonus + discardsBonus + interest
          cashOutSummary = { blindReward, handsBonus, discardsBonus, interest, total }
          if (tagBonus.logs.length > 0) cashOutSummary.tagLogs = tagBonus.logs
          // Jokers that fire at the end of a round.
          const roundEndLogs = runJokerHooks(draft, "round-end")
          if (roundEndLogs.length > 0) cashOutSummary.hookLogs = roundEndLogs

          // Anaglyph Deck: each Boss Blind defeated grants a Double Tag.
          if (draft.deckId === "anaglyph" && blind?.kind === "boss") {
            const doubleTag = TAG_POOL.find((tag) => tag.effect?.kind === "copy-next-tag")
            if (doubleTag) draft.tags.push({ ...doubleTag, triggered: false })
          }

          if (draft.ante >= draft.maxAnte && draft.currentBlindIndex === 2) {
            draft.phase = "victory"
            ended = true
          } else {
            draft.phase = "shop"
            // D6 Tag keeps the normal $5 price; only the first reroll is free.
            draft.rerollCost = 5
            draft.shopItems = createShopItems(shopSeed++, shopConfigFor(draft))
            // Uncommon / Rare Tag adds a free Joker of that rarity.
            if (draft.freeJokerRarity) {
              const rarity = draft.freeJokerRarity
              draft.freeJokerRarity = undefined
              const pick = JOKER_POOL[Math.floor(Math.random() * JOKER_POOL.length)]!
              draft.shopItems.push({
                id: `shop-joker-free-${shopSeed++}`,
                section: "card",
                kind: "joker",
                name: pick.name,
                description: `${pick.description} · Free (${rarity} Tag)`,
                price: 0,
                joker: {
                  id: `j-free-${Date.now()}`,
                  name: pick.name,
                  rarity,
                  description: pick.description,
                  sellValue: Math.max(1, Math.floor(pick.cost / 2)),
                  effect: pick.effect,
              hooks: pick.hooks,
                },
              })
            }
            // Voucher Tag adds one extra Voucher to this shop.
            if (draft.extraVoucher) {
              draft.extraVoucher = false
              draft.shopItems.push({
                id: `shop-voucher-extra-${shopSeed++}`,
                section: "voucher",
                kind: "voucher",
                name: "Clearance Sale",
                description: "All shop items are 25% off",
                price: 8,
              })
            }
          }
        } else if (draft.handsLeft <= 0) {
          draft.phase = "gameover"
          ended = true
        } else {
          drawUpToHandSize(draft)
        }
        phase = draft.phase
      }),
    )

    const after: FollowMessage[] = []
    let shop: string | undefined
    if (phase === "victory") {
      const end = formatRunEnd(true, state)
      after.push({ role: "dealer", kind: "victory", title: end.title, markdown: end.body })
    } else if (phase === "gameover") {
      const end = formatRunEnd(false, state)
      after.push({ role: "dealer", kind: "gameover", title: end.title, markdown: end.body })
    } else if (phase === "shop") {
      shop = formatShopMessage(state)
    } else if (phase === "playing") {
      after.push({ role: "dealer", kind: "hand", markdown: formatHandMessage(state) })
    }

    const result = formatPlayResult({
      played,
      handName: handEval.name,
      baseChips: handEval.chips,
      baseMult: handEval.mult,
      jokerMult,
      totalChips,
      totalMult,
      gained,
      score: state.score,
      target: state.targetScore,
      steps: handEval.steps,
    })
    const notices: string[] = []
    if (goldSealMoney > 0) notices.push(`Gold Seal +$${goldSealMoney}`)
    if (shattered.length > 0) notices.push(`Glass shattered: ${shattered.map(cardLabel).join(" ")}`)
    const full = notices.length > 0 ? `${result}\n\n*${notices.join(" · ")}*` : result
    if (!cashOutSummary) {
      await streamMessages({ steps: revealSteps(full), final: full, follow: after })
      return { ok: true, ended }
    }

    const blindName = state.blinds[state.currentBlindIndex]?.name ?? "Blind"
    const defeated = formatBlindDefeated(blindName, cashOutSummary, state.money)
    await streamMessages({ steps: revealSteps(full), final: full })
    await streamMessages({
      steps: revealSteps(defeated.body),
      final: defeated.body,
      message: { kind: "defeat", title: defeated.title },
      follow: after,
      hold: SETTLE_HOLD,
    })
    if (shop) {
      await streamMessages({ steps: revealSteps(shop), final: shop, message: { kind: "shop" } })
    }

    return { ok: true, ended }
  },

  async discardIndices(indices: number[]): Promise<{ ok: boolean; error?: string }> {
    if (state.animating) return { ok: false, error: "Animation in progress" }
    if (state.phase !== "playing") return { ok: false, error: "Not in a blind" }
    if (state.discardsLeft <= 0) return { ok: false, error: "No discards remaining" }
    const picked = pickCards(indices, state.hand.length, "discard")
    if ("error" in picked) return { ok: false, error: picked.error }
    const unique = picked.indices

    const discarded = unique.map((i) => state.hand[i - 1])
    const discardedIds = new Set(discarded.map((c) => c.id))
    pushMessage("user", `/discard ${discarded.map(cardLabel).join(" ")}`)

    let drawn: PlayingCard[] = []
    let purpleSeals = 0
    setState(
      produce((draft) => {
        draft.cardSelect = undefined
        draft.discardsLeft -= 1
        // Growth Jokers gain a stack for each discard.
        for (const joker of draft.jokers) {
          if (joker.effect?.kind === "growth-on-discard") {
            joker.scaling = (joker.scaling ?? 0) + joker.effect.perDiscard
          }
        }
        // Purple Seal: create a Tarot when this card is discarded (if there is room).
        purpleSeals = discarded.filter((card) => sealKind(card).startsWith("purple")).length
        for (let i = 0; i < purpleSeals; i++) {
          if (draft.consumables.length >= draft.consumableSlots) break
          const tarot = CONSUMABLE_POOL[Math.floor(Math.random() * CONSUMABLE_POOL.length)]!
          draft.consumables.push({ ...tarot, id: `${tarot.id}-purple-${draft.discardsLeft}-${i}` })
        }
        draft.hand = draft.hand.filter((c) => !discardedIds.has(c.id))
        drawn = drawUpToHandSize(draft)
      }),
    )
    const sealNote = purpleSeals > 0 ? ` · Purple Seal → +${purpleSeals} Tarot` : ""
    pushMessage("dealer", formatDiscardResult(discarded, state.discardsLeft) + sealNote)
    const pending = new Set(drawn.map((card) => card.id))
    const visible = () => state.hand.filter((card) => !pending.has(card.id))
    const steps: RevealStep[] = [{ content: formatHandMessage(state, visible()), delay: DEAL_DELAY }]
    for (const card of drawn) {
      pending.delete(card.id)
      steps.push({ content: formatHandMessage(state, visible()), delay: DEAL_DELAY })
    }
    await streamMessages({ steps, final: formatHandMessage(state), message: { kind: "hand" } })
    return { ok: true }
  },

  preview(indices: number[], verb: "play" | "discard") {
    if (verb === "discard" && state.discardsLeft <= 0) return { error: "No discards remaining" }
    const picked = pickCards(indices, state.hand.length, verb)
    if ("error" in picked) return { error: picked.error }
    const cards = picked.indices.map((i) => state.hand[i - 1])
    if (verb === "discard") return { cards }
    const playedIds = new Set(cards.map((card) => card.id))
    const held = state.hand.filter((card) => !playedIds.has(card.id))
    return { cards, score: scorePlayed(cards, held) }
  },

  canBuyShopItem(item: ShopItem): { allowed: boolean; reason?: string } {
    const reason = shopUnavailableReason(item, state)
    return reason ? { allowed: false, reason } : { allowed: true }
  },

  buyIndices(indices: number[]): { ok: boolean; openedPack?: boolean; reason?: string } {
    if (state.phase !== "shop") return { ok: false, reason: "Shop is not open" }
    const items = state.shopItems.filter((item) => !item.sold)
    const unique = [...new Set(indices)].filter((i) => i >= 1 && i <= items.length)
    if (unique.length === 0) return { ok: false, reason: `Select 1 to ${items.length}` }
    let result: { ok: boolean; openedPack?: boolean; reason?: string } = {
      ok: false,
      reason: "Nothing bought",
    }
    for (const index of unique) {
      result = this.buyShopItem(items[index - 1]!.id)
      if (!result.ok) break
      setState("cardSelect", undefined)
      if (result.openedPack) break
    }
    return result
  },

  buyShopItem(itemId: string): { ok: boolean; openedPack?: boolean; reason?: string } {
    const item = state.shopItems.find((i) => i.id === itemId)
    if (!item) return { ok: false, reason: "Item not found" }
    const check = this.canBuyShopItem(item)
    if (!check.allowed) return { ok: false, reason: check.reason }

    let openedPack = false
    let voucherLog: string | undefined
    let paid = item.price
    setState(
      produce((draft) => {
        const target = draft.shopItems.find((i) => i.id === itemId)
        if (!target) return
        // Coupon Tag and Clearance Sale / Liquidation set the final price.
        const price = effectivePrice(target, draft)
        paid = price
        draft.money -= price
        target.sold = true
        if (target.kind === "joker" && target.joker) {
          // Foil / Holo / Polychrome / Negative Tags upgrade the next shop Joker.
          const edition = draft.freeJokerEdition
          if (edition) {
            target.joker.edition = edition
            draft.freeJokerEdition = undefined
          }
          draft.jokers.push(target.joker)
        } else if ((target.kind === "tarot" || target.kind === "planet") && target.consumable) {
          draft.consumables.push(target.consumable)
        } else if (target.kind === "playing_card" && target.playingCard) {
          // Illusion Voucher stock goes straight into the deck.
          draft.deckRemaining.push({ ...target.playingCard, id: `${target.playingCard.id}-${Date.now()}` })
        } else if (target.kind === "voucher" && target.voucher) {
          voucherLog = applyVoucher(draft, target.voucher, target.name)
          if (!draft.boughtVouchers.includes(target.name)) draft.boughtVouchers.push(target.name)
        } else if (target.kind === "booster" && target.packKind) {
          const tempHand =
            target.packKind === "Arcana" || target.packKind === "Spectral"
              ? sortCards(createDeck().slice(0, 8), draft.sortMode)
              : []
          // Pack sizes follow the original: 2 Spectral, 2 Buffoon, 3 otherwise;
          // Jumbo/Mega variants show 5 (or 4 for Buffoon / Spectral).
          const jumbo = /Jumbo|Mega/.test(target.name)
          const size =
            target.packKind === "Standard"
              ? jumbo
                ? 5
                : 3
              : target.packKind === "Buffoon"
                ? jumbo
                  ? 4
                  : 2
                : target.packKind === "Spectral"
                  ? jumbo
                    ? 4
                    : 2
                  : jumbo
                    ? 5
                    : 3
          const telescopeHand = draft.telescope
            ? draft.pokerHands.reduce((best, hand) => (hand.played > best.played ? hand : best), draft.pokerHands[0]!).name
            : undefined
          draft.activePack = {
            name: target.name,
            packKind: target.packKind,
            remainingPicks: target.chooseCount ?? 1,
            options: createPackOptions(target.packKind, size, {
              telescopeHand,
              spectralInArcana: draft.spectralInArcana,
            }),
            tempHand,
          }
          draft.phase = "pack"
          openedPack = true
        }
      }),
    )

    const bought = voucherLog ? `Bought **${item.name}** (-$${paid}) · ${voucherLog}` : `Bought **${item.name}** (-$${paid})`
    pushMessage("dealer", formatLog(`${bought} · Money: **$${state.money}**`))
    setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    return { ok: true, openedPack }
  },

  rerollShop(): { ok: boolean; reason?: string } {
    // D6 Tag makes the first reroll of the next shop free and does not raise the cost.
    const free = state.rerollFree
    // Reroll Surplus / Glut permanently discount every reroll.
    const base = Math.max(0, state.rerollCost - state.rerollDiscount)
    const cost = free ? 0 : base
    if (state.money < cost) return { ok: false, reason: `Need $${cost}` }
    setState(
      produce((draft) => {
        draft.money -= cost
        draft.rerollFree = false
        // The free reroll leaves the price where the shop opened it.
        if (!free) draft.rerollCost += 1
        const refreshed = createShopItems(shopSeed++, shopConfigFor(draft))
        const kept = draft.shopItems.filter((i) => i.section !== "card")
        draft.shopItems = [...refreshed.filter((i) => i.section === "card"), ...kept]
      }),
    )
    const label = cost === 0 ? "Rerolled Shop (free)" : `Rerolled Shop (-$${cost})`
    pushMessage("dealer", formatLog(`${label} · Money: **$${state.money}**`))
    setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    return { ok: true }
  },

  nextRoundFromShop() {
    setState(
      produce((draft) => {
        draft.activePack = undefined
        draft.round += 1
        if (draft.currentBlindIndex >= 2) {
          draft.ante += 1
          draft.blinds = createBlinds(draft.ante)
          draft.currentBlindIndex = 0
          // Director's Cut / Retcon refill once per Ante.
          draft.bossRerollsUsed = 0
        } else {
          draft.currentBlindIndex += 1
          if (draft.blinds[draft.currentBlindIndex]) {
            draft.blinds[draft.currentBlindIndex].status = "current"
          }
        }
        draft.targetScore = draft.blinds[draft.currentBlindIndex]?.target ?? draft.targetScore
        draft.phase = "blinds"
      }),
    )
  },

  pickPackOption(optionId: string, targetCardIds?: string[]): { ok: boolean; needsTarget?: boolean; done?: boolean } {
    const pack = state.activePack
    if (!pack) return { ok: false }
    const opt = pack.options.find((o) => o.id === optionId)
    if (!opt) return { ok: false }
    if (opt.targetCount && (!targetCardIds || targetCardIds.length === 0)) {
      setState("activePack", "pendingOption", opt)
      return { ok: true, needsTarget: true }
    }

    let done = false
    setState(
      produce((draft) => {
        if (!draft.activePack) return
        if (opt.kind === "joker" && opt.joker && draft.jokers.length < draft.jokerSlots) {
          draft.jokers.push(opt.joker)
        } else if (opt.kind === "playing_card" && opt.playingCard) {
          // Standard packs add the chosen card straight into the deck.
          draft.deckRemaining.push({ ...opt.playingCard, id: `${opt.playingCard.id}-${Date.now()}` })
        } else if (opt.name === "The Hermit") {
          draft.money += Math.min(20, draft.money)
        }
        draft.activePack.pendingOption = undefined
        draft.activePack.remainingPicks -= 1
        draft.activePack.options = draft.activePack.options.filter((o) => o.id !== optionId)
        if (draft.activePack.remainingPicks <= 0) {
          draft.activePack = undefined
          draft.phase = "shop"
          done = true
        }
      }),
    )

    const suffix = targetCardIds?.length ? ` on ${targetCardIds.length} card(s)` : ""
    pushMessage("dealer", formatLog(`Pack: used/took **${opt.name}**${suffix}`))
    return { ok: true, done }
  },

  skipPack() {
    const name = state.activePack?.name ?? "Booster Pack"
    let hookLogs: string[] = []
    setState(
      produce((draft) => {
        draft.activePack = undefined
        draft.phase = "shop"
        hookLogs = runJokerHooks(draft, "pack-skip")
      }),
    )
    pushMessage("dealer", formatLog(`Skipped **${name}**${hookLogs.length > 0 ? ` · ${hookLogs.join(" · ")}` : ""}`))
  },

  moveJoker(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= state.jokers.length) return
    setState(
      produce((draft) => {
        const [item] = draft.jokers.splice(index, 1)
        draft.jokers.splice(target, 0, item)
      }),
    )
  },

  sellJoker(index: number) {
    const joker = state.jokers[index]
    if (!joker) return
    setState(
      produce((draft) => {
        draft.jokers.splice(index, 1)
        draft.money += joker.sellValue
      }),
    )
    pushMessage("dealer", formatLog(`Sold Joker **${joker.name}** (+$${joker.sellValue}) · Money: **$${state.money}**`))
    if (state.phase === "shop") {
      setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    }
  },

  /**
   * Uses a consumable. Tarots that need targets take `targetIds` (card ids from
   * the current hand); the caller opens the card selector first when they are missing.
   */
  useConsumable(index: number, targetIds?: string[]): { ok: boolean; needsTarget?: boolean; log?: string } {
    const item = state.consumables[index]
    if (!item) return { ok: false }
    const effect = item.effect
    // Tarots with a target count refuse to fire without a selection.
    if (effect && NEEDS_TARGET.has(effect.kind) && (!targetIds || targetIds.length === 0)) {
      return { ok: false, needsTarget: true }
    }

    const used = { name: item.name, kind: item.kind, description: item.description, effect }
    let log: string | undefined
    let hookLogs: string[] = []
    setState(
      produce((draft) => {
        draft.consumables.splice(index, 1)
        log = applyConsumableEffect(draft, used.effect, targetIds ?? [], used.name)
        // Jokers that fire whenever a consumable is used.
        hookLogs = runJokerHooks(draft, "consumable-used")
      }),
    )
    const hookNote = hookLogs.length > 0 ? ` · ${hookLogs.join(" · ")}` : ""
    pushMessage("dealer", formatLog(`Used **${used.name}**${log ? ` · ${log}` : ` (${used.description})`}${hookNote}`))
    return { ok: true, log }
  },

  sellConsumable(index: number) {
    const item = state.consumables[index]
    if (!item) return
    setState(
      produce((draft) => {
        draft.consumables.splice(index, 1)
        draft.money += item.sellValue
      }),
    )
    pushMessage("dealer", formatLog(`Sold **${item.name}** (+$${item.sellValue}) · Money: **$${state.money}**`))
    if (state.phase === "shop") {
      setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    }
  },
}

export function cardLabel(card: PlayingCard): string {
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`
}
