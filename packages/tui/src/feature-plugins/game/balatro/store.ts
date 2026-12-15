import { createEffect, createMemo } from "solid-js"
import { createStore, produce } from "solid-js/store"
import { t } from "../../../i18n"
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
import { bossSuppressed, resolveLimits, slotEffect } from "./limits"
import {
  canSpend,
  effectivePrice,
  formatBlindDefeated,
  formatDiscardResult,
  formatHandMessage,
  formatLog,
  formatPlayResult,
  formatRunEnd,
  formatShopMessage,
  itemName,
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
  HandParts,
  HandRules,
  JokerCard,
  JokerEffect,
  JokerHook,
  PlayingCard,
  Rank,
  ShopItem,
  SortMode,
  Suit,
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

/** Resolves a Joker's effect, following Blueprint / Brainstorm copies. */
export function resolvedEffect(index: number): JokerEffect | undefined {
  return slotEffect(state.jokers, index)
}

/** Every rule-granting effect currently in play, copies included. */
function currentEffects(): JokerEffect[] {
  return state.jokers
    .map((_, index) => resolvedEffect(index))
    .filter((effect): effect is JokerEffect => effect !== undefined)
}

export function handRules(): HandRules {
  const effects = currentEffects()
  const has = (kind: JokerEffect["kind"]) => effects.some((effect) => effect.kind === kind)
  return {
    fourFingers: has("four-fingers"),
    shortcut: has("shortcut"),
    smeared: has("smeared"),
    pareidolia: has("all-cards-face"),
    splash: has("splash"),
  }
}

function isFaceCard(card: PlayingCard, rules: HandRules = handRules()): boolean {
  if (isStoneCard(card)) return false
  return rules.pareidolia || FACE_RANKS.has(card.rank)
}

/** Smeared Joker folds Clubs into Spades and Diamonds into Hearts. */
function suitGroup(suit: PlayingCard["suit"], rules: HandRules): string {
  if (!rules.smeared) return suit
  return suit === "C" ? "S" : suit === "D" ? "H" : suit
}

/** Shuffles a card list in place, returning it. */
function shuffleCards(cards: PlayingCard[]): PlayingCard[] {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const card = cards[i]!
    cards[i] = cards[j]!
    cards[j] = card
  }
  return cards
}

/** The run's owned deck: the 52-card base after every deck-specific rule. */
function createFullDeck(deckId: string): PlayingCard[] {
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
    roundHands: undefined,
    roundDiscards: undefined,
    handSize: 8,
    jokerSlots: 5,
    consumableSlots: 2,
    sortMode: "rank",
    rerollCost: 5,
    blinds: createBlinds(1),
    currentBlindIndex: 0,
    hand: [],
    deckRemaining: [],
    fullDeck: [],
    jokers: [],
    consumables: [],
    tags: [],
    skips: 0,
    unusedDiscards: 0,
    handsPlayed: 0,
    discardsUsed: 0,
    jacksDiscarded: 0,
    planetsUsed: [],
    bossDisabled: false,
    mrBonesUsed: false,
    roundsSinceShop: 0,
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

/** Finds the straight run among sorted ranks, honoring Shortcut / Four Fingers. */
function straightRun(ranks: number[], rules: HandRules): number[] | undefined {
  const needed = rules.fourFingers ? 4 : 5
  const gap = rules.shortcut ? 2 : 1
  // Ace-high first, then the A-2-3-4-5 wheel with the Ace low.
  const tries = [ranks, ranks.map((rank) => (rank === 14 ? 1 : rank)).sort((a, b) => b - a)]
  for (const list of tries) {
    let run: number[] = []
    for (const rank of list) {
      if (run.length === 0 || (run[run.length - 1]! - rank > 0 && run[run.length - 1]! - rank <= gap)) {
        run.push(rank)
      } else {
        run = [rank]
      }
      // Keep the whole run: with Four Fingers a five-rank straight still
      // scores every rank it covers.
      if (run.length >= needed) return run
    }
  }
  return undefined
}

function isWildCard(card: PlayingCard) {
  return (card.enhancement ?? "").toLowerCase().includes("wild")
}

function isStoneCard(card: PlayingCard) {
  return (card.enhancement ?? "").toLowerCase().includes("stone")
}

/** Cards grouped by exact rank size, highest rank first. Stone cards never group. */
function exactRankGroups(cards: PlayingCard[], size: number): PlayingCard[][] {
  const byRank = new Map<string, PlayingCard[]>()
  for (const card of cards) {
    if (isStoneCard(card)) continue
    const group = byRank.get(card.rank)
    if (group) group.push(card)
    else byRank.set(card.rank, [card])
  }
  return [...byRank.entries()]
    .filter(([, group]) => group.length === size)
    .sort((a, b) => RANK_ORDER[b[0] as keyof typeof RANK_ORDER] - RANK_ORDER[a[0] as keyof typeof RANK_ORDER])
    .map(([, group]) => group)
}

/**
 * The cards that make up a flush. With Four Fingers a 4-card flush counts even
 * when a fifth off-suit card was played; the off-suit card does not score.
 */
function flushCards(cards: PlayingCard[], rules: HandRules): PlayingCard[] | undefined {
  if (cards.length > 5) return undefined
  const size = rules.fourFingers ? 4 : 5
  const suits: PlayingCard["suit"][] = ["S", "H", "C", "D"]
  for (const suit of suits) {
    const group = suitGroup(suit, rules)
    const matching = cards.filter(
      (card) => !isStoneCard(card) && (isWildCard(card) || suitGroup(card.suit, rules) === group),
    )
    if (matching.length >= size) return matching
  }
  return undefined
}

/**
 * Every played card whose rank sits in the winning straight. The original
 * appends all cards of each run rank, so a duplicated rank still scores when
 * Four Fingers makes a four-rank straight.
 */
function straightCards(cards: PlayingCard[], rules: HandRules): PlayingCard[] | undefined {
  if (cards.length > 5) return undefined
  const ranks = new Set(cards.filter((card) => !isStoneCard(card)).map((card) => RANK_ORDER[card.rank]))
  const run = straightRun(
    [...ranks].sort((a, b) => b - a),
    rules,
  )
  if (!run) return undefined
  // The wheel reports its Ace as 1; the played card is keyed 14.
  const allowed = new Set(run.map((rank) => (rank === 1 ? 14 : rank)))
  return cards.filter((card) => !isStoneCard(card) && allowed.has(RANK_ORDER[card.rank]))
}

/** High Card scores only the single highest card, as in the original. */
function highestCard(cards: PlayingCard[]): PlayingCard[] {
  const playable = cards.filter((card) => !isStoneCard(card))
  if (playable.length === 0) return []
  const nominal = (card: PlayingCard) => RANK_ORDER[card.rank] * 10 + (4 - SUIT_ORDER[card.suit])
  return [[...playable].sort((a, b) => nominal(b) - nominal(a))[0]!]
}

/**
 * The hand type plus the cards that actually score it. Mirrors the original's
 * `evaluate_poker_hand` priority and its "best group" selection, so kicker
 * cards never score and a pair of Aces beats a pair of Kings.
 */
export function evaluateHandParts(cards: PlayingCard[], rules: HandRules = handRules()): HandParts {
  if (cards.length === 0) return { name: "High Card", scoring: [] }
  const five = exactRankGroups(cards, 5)[0]
  const four = exactRankGroups(cards, 4)[0]
  const three = exactRankGroups(cards, 3)[0]
  const pairs = exactRankGroups(cards, 2)
  const flush = flushCards(cards, rules)
  const straight = straightCards(cards, rules)

  // Flush Five / Flush House need the rank groups to sit inside the flush.
  if (five && flush && five.every((card) => flush.includes(card))) {
    return { name: "Flush Five", scoring: five }
  }
  if (flush && three) {
    const inFlush = flush.filter((card) => three.includes(card))
    if (inFlush.length === 3) {
      const pair = pairs.find((group) => group.every((card) => flush.includes(card)))
      if (pair) return { name: "Flush House", scoring: [...three, ...pair] }
    }
  }
  if (five) return { name: "Five of a Kind", scoring: five }

  if (flush && straight) {
    const inFlush = straight.filter((card) => flush.includes(card))
    if (inFlush.length >= (rules.fourFingers ? 4 : 5)) {
      // Matches the original: flush cards plus straight cards outside the suit.
      const scoring = [...flush]
      for (const card of straight) if (!scoring.includes(card)) scoring.push(card)
      return { name: "Straight Flush", scoring }
    }
  }

  if (four) return { name: "Four of a Kind", scoring: four }
  if (three) {
    const pair = pairs.find((group) => group.every((card) => !three.includes(card)))
    if (pair) return { name: "Full House", scoring: [...three, ...pair] }
  }
  if (flush) return { name: "Flush", scoring: flush }
  if (straight) return { name: "Straight", scoring: straight }
  if (three) return { name: "Three of a Kind", scoring: three }
  if (pairs.length >= 2) return { name: "Two Pair", scoring: [...pairs[0]!, ...pairs[1]!] }
  if (pairs.length === 1) return { name: "Pair", scoring: pairs[0]! }
  return { name: "High Card", scoring: highestCard(cards) }
}

/** Splash makes every played card score, hand type aside. */
function splashActive(rules: HandRules = handRules()): boolean {
  return rules.splash
}

/**
 * The cards that score for a play: the hand's own cards, plus every played
 * Stone card, or everything at once while Splash is held.
 */
export function scoringCards(played: PlayingCard[], rules: HandRules = handRules()): PlayingCard[] {
  if (splashActive(rules)) return played
  const scoring = [...evaluateHandParts(played, rules).scoring]
  for (const card of played) {
    if (isStoneCard(card) && !scoring.includes(card)) scoring.push(card)
  }
  return scoring
}

export function detectHandName(cards: PlayingCard[], rules: HandRules = handRules()): string {
  return evaluateHandParts(cards, rules).name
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
const REDRAW_LEAD = 250
const REDRAW_DELAY = 150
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
  lead?: number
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
  if (input.steps[0]) input.steps[0].delay = input.lead ?? 0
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

export const limits = createMemo(() => resolveLimits(state))

function drawUpToHandSize(draft: BalatroState) {
  const needed = Math.max(0, resolveLimits(draft).handSize - draft.hand.length)
  if (needed === 0) return []
  const drawn = draft.deckRemaining.splice(0, needed)
  draft.hand = sortCards([...draft.hand, ...drawn], draft.sortMode)
  return drawn
}

/** Round settlement returns every card to the deck so stale hand/played piles do not leak into the shop. */
function resetRoundPiles(draft: BalatroState) {
  draft.hand = []
  draft.deckRemaining = draft.fullDeck.map((card) => ({ ...card, effects: [...card.effects] }))
}

/** Reveals the redrawn hand one row at a time in its final sorted order. */
function handRevealSteps(hand: PlayingCard[]): RevealStep[] {
  return hand.map((_, index) => ({
    content: formatHandMessage(state, hand.slice(0, index + 1)),
    delay: REDRAW_DELAY,
  }))
}

function streamNewHand() {
  const hand = state.hand
  return streamMessages({
    steps: handRevealSteps(hand),
    final: formatHandMessage(state),
    message: { kind: "hand" },
    lead: REDRAW_LEAD,
  })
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
  if (unique.length > 5) return { error: t("You can {{verb}} up to 5 cards", { verb: t(verb) }) }
  const outside = unique.find((i) => i < 1 || i > handSize)
  if (outside !== undefined) return { error: t(
    "Card {{outside}} is out of range (1-{{handSize}})",
    { outside: outside, handSize: handSize },
  ) }
  if (unique.length === 0) return { error: t("Select 1 to 5 cards") }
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

/** Extra details some hooks need: the hand just played or discarded. */
interface HookContext {
  handName?: string
  faceCount?: number
}

/** Oops! All 6s doubles every listed probability. */
function doubledOdds(odds: number): number {
  const doubled = currentEffects().some((effect) => effect.kind === "double-probabilities")
  return doubled ? Math.max(1, Math.floor(odds / 2)) : odds
}

/** Runs every Joker hook matching the given phase, returning log lines. */
function runJokerHooks(draft: BalatroState, on: JokerHook["on"], context?: HookContext): string[] {
  const logs: string[] = []
  for (const joker of draft.jokers) {
    if (!joker.hooks) continue
    for (const hook of joker.hooks) {
      if (hook.on !== on) continue
      switch (hook.kind) {
        case "gain-hands":
          draft.handsLeft += hook.amount
          if (hook.loseDiscards) draft.discardsLeft = 0
          logs.push(t(
            "{{name}}: +{{amount}} hand{{lost}}",
            { name: t(joker.name), amount: hook.amount, lost: hook.loseDiscards ? t(", discards lost") : "" },
          ))
          break
        case "create-joker": {
          let created = 0
          for (let i = 0; i < hook.count; i++) {
            if (draft.jokers.length >= resolveLimits(draft).jokerSlots) break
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
          if (created > 0) logs.push(t(
            "{{name}}: created {{created}} Joker(s)",
            { name: t(joker.name), created: created },
          ))
          break
        }
        case "create-tarot": {
          if (draft.consumables.length >= resolveLimits(draft).consumableSlots) break
          const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Tarot")
          const pick = pool[Math.floor(Math.random() * pool.length)]
          if (!pick) break
          draft.consumables.push({ ...pick, id: `${pick.id}-hook-${Date.now()}` })
          logs.push(t("{{name}}: created {{item}}", { name: t(joker.name), item: t(pick.name) }))
          break
        }
        case "destroy-right": {
          const index = draft.jokers.indexOf(joker)
          const right = draft.jokers[index + 1]
          if (!right) break
          draft.jokers.splice(index + 1, 1)
          joker.scaling = (joker.scaling ?? 0) + hook.gainMult
          logs.push(t(
            "{{name}}: destroyed {{right}}, +{{value}} Mult",
            { name: t(joker.name), right: t(right.name), value: hook.gainMult },
          ))
          break
        }
        case "gain-money":
          draft.money += hook.amount
          logs.push(`${t(joker.name)}: +$${hook.amount}`)
          break
        case "gain-money-per-rank": {
          const count = draft.deckRemaining.filter((card) => card.rank === hook.rank).length
          const gained = count * hook.amount
          if (gained > 0) {
            draft.money += gained
            logs.push(`${t(joker.name)}: +$${gained} (${count}×${hook.rank})`)
          }
          break
        }
        case "grow-sell-value":
          joker.sellValue += hook.amount
          logs.push(t("{{name}}: sell value +${{amount}}", { name: t(joker.name), amount: hook.amount }))
          break
        case "grow-all-sell-value":
          for (const other of draft.jokers) other.sellValue += hook.amount
          logs.push(t("{{name}}: all Jokers +${{amount}} sell value", { name: t(joker.name), amount: hook.amount }))
          break
        case "grow-mult":
          joker.scaling = (joker.scaling ?? 0) + hook.amount
          logs.push(t("{{name}}: +{{amount}} Mult", { name: t(joker.name), amount: hook.amount }))
          break
        case "grow-xmult": {
          const current = joker.xScaling ?? 1
          joker.xScaling = Math.round(current * hook.amount * 100) / 100
          logs.push(t("{{name}}: X{{value}} Mult", { name: t(joker.name), value: joker.xScaling }))
          break
        }
        case "add-stone": {
          const stone: PlayingCard = {
            id: `c-stone-${Date.now()}-${draft.fullDeck.length}`,
            rank: "2",
            suit: "S",
            chips: 0,
            enhancement: "Stone",
            effects: [],
          }
          syncCardEffects(stone)
          draft.fullDeck.push(stone)
          growOnCardAdded(draft)
          logs.push(t("{{name}}: added a Stone card", { name: t(joker.name) }))
          break
        }
        case "add-sealed-card": {
          const suits: PlayingCard["suit"][] = ["S", "H", "C", "D"]
          const ranks: PlayingCard["rank"][] = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"]
          const seals = ["Red", "Blue", "Gold", "Purple"]
          const suit = suits[Math.floor(Math.random() * suits.length)]!
          const rank = ranks[Math.floor(Math.random() * ranks.length)]!
          const seal = seals[Math.floor(Math.random() * seals.length)]!
          const made: PlayingCard = { id: `c-cert-${Date.now()}`, rank, suit, chips: RANK_CHIPS[rank], seal, effects: [] }
          syncCardEffects(made)
          draft.fullDeck.push({ ...made, effects: [...made.effects] })
          draft.hand.push(made)
          growOnCardAdded(draft)
          logs.push(
            t("{{name}}: added {{card}} with {{seal}}", {
              name: t(joker.name),
              card: `${rank}${SUIT_SYMBOL[suit]}`,
              seal: t(`${seal} Seal`),
            }),
          )
          break
        }
        case "gain-xmult-destroy-random": {
          if (draft.jokers.length <= 1) break
          const candidates = draft.jokers.filter((entry) => entry !== joker)
          const victim = candidates[Math.floor(Math.random() * candidates.length)]
          if (!victim) break
          joker.xScaling = Math.round((joker.xScaling ?? 1) * (1 + hook.amount) * 100) / 100
          draft.jokers.splice(draft.jokers.indexOf(victim), 1)
          logs.push(t(
            "{{name}}: X{{value}} Mult, destroyed {{victim}}",
            { name: t(joker.name), value: joker.xScaling, victim: t(victim.name) },
          ))
          break
        }
        case "transfer-edition-to-right": {
          const index = draft.jokers.indexOf(joker)
          const right = draft.jokers[index + 1]
          if (!right) break
          right.edition = joker.edition
          joker.edition = "Negative"
          logs.push(
            t("{{name}}: moved {{edition}} to {{right}}", {
              name: t(joker.name),
              edition: t(right.edition ?? "Negative"),
              right: t(right.name),
            }),
          )
          break
        }
        case "chance-tarot": {
          const odds = doubledOdds(hook.odds)
          if (Math.random() >= 1 / odds) break
          if (draft.consumables.length >= resolveLimits(draft).consumableSlots) break
          const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Tarot")
          const pick = pool[Math.floor(Math.random() * pool.length)]
          if (!pick) break
          draft.consumables.push({ ...pick, id: `${pick.id}-halluc-${Date.now()}` })
          logs.push(t("{{name}}: created {{item}}", { name: t(joker.name), item: t(pick.name) }))
          break
        }
        case "chance-level-hand": {
          const hand = context?.handName
          const stat = hand ? draft.pokerHands.find((entry) => entry.name === hand) : undefined
          if (!stat) break
          if (Math.random() >= 1 / doubledOdds(hook.odds)) break
          stat.level += 1
          stat.chips += stat.chipsPerLevel
          stat.mult += stat.multPerLevel
          logs.push(t(
            "{{name}}: {{hand}} → lv.{{level}}",
            { name: t(joker.name), hand: t(stat.name), level: stat.level },
          ))
          break
        }
        case "create-spectral-if-straight-flush": {
          if (context?.handName !== "Straight Flush") break
          if (draft.consumables.length >= resolveLimits(draft).consumableSlots) break
          const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Spectral")
          const pick = pool[Math.floor(Math.random() * pool.length)]
          if (!pick) break
          draft.consumables.push({ ...pick, id: `${pick.id}-seance-${Date.now()}` })
          logs.push(t("{{name}}: created {{item}}", { name: t(joker.name), item: t(pick.name) }))
          break
        }
        case "level-discarded-hand": {
          const hand = context?.handName
          if (!hand) break
          const stat = draft.pokerHands.find((entry) => entry.name === hand)
          if (!stat) break
          stat.level += 1
          stat.chips += stat.chipsPerLevel
          stat.mult += stat.multPerLevel
          logs.push(t(
            "{{name}}: {{hand}} → lv.{{level}}",
            { name: t(joker.name), hand: t(stat.name), level: stat.level },
          ))
          break
        }
        case "money-if-faces": {
          if ((context?.faceCount ?? 0) < hook.faces) break
          draft.money += hook.dollars
          logs.push(`${t(joker.name)}: +$${hook.dollars}`)
          break
        }
        case "copy-self": {
          if (draft.jokers.length >= resolveLimits(draft).jokerSlots) break
          draft.jokers.push({ ...joker, id: `${joker.id}-copy-${Date.now()}` })
          logs.push(t("{{name}}: duplicated", { name: t(joker.name) }))
          break
        }
        case "negative-consumable": {
          if (draft.consumables.length === 0) break
          const pick = draft.consumables[Math.floor(Math.random() * draft.consumables.length)]
          if (!pick) break
          draft.consumables.push({ ...pick, id: `${pick.id}-perkeo-${Date.now()}` })
          logs.push(t("{{name}}: Negative copy of {{item}}", { name: t(joker.name), item: t(pick.name) }))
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
      switch (effect.kind) {
        case "money-per-round":
        case "round-money":
          draft.money += effect.value
          logs.push(`${t(joker.name)}: +$${effect.value}`)
          break
        case "money-per-round-scaling": {
          const payout = effect.base + (joker.scaling ?? 0)
          draft.money += payout
          logs.push(`${t(joker.name)}: +$${payout}`)
          break
        }
        case "money-per-planet": {
          const payout = effect.value * draft.planetsUsed.length
          if (payout > 0) {
            draft.money += payout
            logs.push(t(
              "{{name}}: +${{payout}} ({{count}} Planets)",
              { name: t(joker.name), payout: payout, count: draft.planetsUsed.length },
            ))
          }
          break
        }
        case "interest-per-5": {
          const payout = effect.value * Math.floor(draft.money / 5)
          if (payout > 0) {
            draft.money += payout
            logs.push(t("{{name}}: +${{payout}} interest", { name: t(joker.name), payout: payout }))
          }
          break
        }
        case "money-per-discard-left": {
          const payout = effect.value * draft.discardsLeft
          if (payout > 0) {
            draft.money += payout
            logs.push(t(
              "{{name}}: +${{payout}} ({{count}} discards)",
              { name: t(joker.name), payout: payout, count: draft.discardsLeft },
            ))
          }
          break
        }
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
  const rules = handRules()
  const { handName, played } = ctx
  // Counts mirror scoring: individual Jokers only see the cards that score.
  const scoring = scoringCards(played, rules)
  const playedLength = played.length
  const heldFaces = ctx.held.filter((card) => isFaceCard(card, rules)).length
  const playedFaces = scoring.filter((card) => isFaceCard(card, rules)).length
  const ongoingX = joker.xScaling ?? 1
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
    case "xmult-hand":
      return handName === effect.hand
        ? { active: true, amount: `X${effect.value} Mult`, reason: handName }
        : { active: false, amount: `X${effect.value} Mult`, reason: `needs ${effect.hand}` }
    case "suit-mult": {
      const count = scoring.filter((card) => suitGroup(card.suit, rules) === suitGroup(effect.suit, rules)).length
      return count > 0
        ? { active: true, amount: `+${effect.value * count} Mult`, reason: `${count} matching` }
        : { active: false, amount: `+${effect.value} Mult`, reason: "no matching suit" }
    }
    case "suit-chips": {
      const count = scoring.filter((card) => suitGroup(card.suit, rules) === suitGroup(effect.suit, rules)).length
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
      const count = scoring.filter((card) => effect.ranks.includes(card.rank)).length
      return count > 0
        ? { active: true, amount: describeEffect(effect, count), reason: `${count} matching` }
        : { active: false, amount: describeEffect(effect), reason: "no matching rank" }
    }
    case "face-mult":
    case "face-chips":
      return playedFaces > 0
        ? { active: true, amount: describeEffect(effect, playedFaces), reason: `${playedFaces} face cards` }
        : { active: false, amount: describeEffect(effect), reason: "no face cards" }
    case "xmult-played-rank": {
      const count = scoring.filter((card) => effect.ranks.includes(card.rank)).length
      return count > 0
        ? { active: true, amount: `X${Math.round(effect.value ** count * 100) / 100} Mult`, reason: `${count} matching` }
        : { active: false, amount: `X${effect.value} Mult`, reason: "no matching rank" }
    }
    case "suit-xmult": {
      const tracked = joker.trackedSuit
      const count = tracked
        ? scoring.filter((card) => suitGroup(card.suit, rules) === suitGroup(tracked, rules)).length
        : 0
      return count > 0
        ? { active: true, amount: `X${Math.round(effect.value ** count * 100) / 100} Mult`, reason: `${count} ${SUIT_SYMBOL[tracked!]}` }
        : { active: false, amount: `X${effect.value} Mult`, reason: tracked ? `needs ${SUIT_SYMBOL[tracked]}` : "no suit tracked" }
    }
    case "rank-suit-xmult": {
      const tracked = joker.trackedSuit
      const rank = joker.trackedRank
      const count =
        tracked && rank
          ? scoring.filter((card) => card.rank === rank && suitGroup(card.suit, rules) === suitGroup(tracked, rules)).length
          : 0
      const label = rank && tracked ? `${rank}${SUIT_SYMBOL[tracked]}` : "no card tracked"
      return count > 0
        ? { active: true, amount: `X${Math.round(effect.value ** count * 100) / 100} Mult`, reason: `${count} ${label}` }
        : { active: false, amount: `X${effect.value} Mult`, reason: label }
    }
    case "discards-chips":
      return { active: true, amount: `+${effect.perDiscard * state.discardsLeft} Chips`, reason: `${state.discardsLeft} discards` }
    case "deck-chips":
      return { active: true, amount: `+${effect.perCard * state.deckRemaining.length} Chips`, reason: `${state.deckRemaining.length} in deck` }
    case "deck-stone-chips": {
      const stones = state.fullDeck.filter((card) => isStoneCard(card)).length
      return { active: stones > 0, amount: `+${effect.perCard * stones} Chips`, reason: `${stones} Stone cards` }
    }
    case "deck-steel-xmult": {
      const steels = state.fullDeck.filter((card) => enhancementKind(card).startsWith("steel")).length
      return { active: steels > 0, amount: `X${Math.round((1 + effect.perCard * steels) * 100) / 100} Mult`, reason: `${steels} Steel cards` }
    }
    case "deck-erosion-mult": {
      const missing = Math.max(0, effect.threshold - state.fullDeck.length)
      return { active: missing > 0, amount: `+${effect.perCard * missing} Mult`, reason: `${missing} missing` }
    }
    case "deck-enhanced-xmult": {
      const enhanced = state.fullDeck.filter((card) => Boolean(card.enhancement)).length
      return enhanced >= effect.threshold
        ? { active: true, amount: `X${effect.value} Mult`, reason: `${enhanced} Enhanced` }
        : { active: false, amount: `X${effect.value} Mult`, reason: `${enhanced}/${effect.threshold} Enhanced` }
    }
    case "held-king-xmult": {
      const kings = ctx.held.filter((card) => card.rank === "K").length
      return kings > 0
        ? { active: true, amount: `X${Math.pow(effect.value, kings)} Mult`, reason: `${kings} Kings held` }
        : { active: false, amount: `X${effect.value} Mult`, reason: "no Kings held" }
    }
    case "growth-on-hand":
    case "growth-on-discard":
    case "growth-on-skip":
    case "mult-decay-per-round":
    case "mult-growth-hand-discard":
    case "mult-growth-no-face":
    case "mult-per-reroll": {
      const scaling = joker.scaling ?? (effect.kind === "mult-decay-per-round" ? effect.start : 0)
      return { active: true, amount: `+${scaling} Mult`, reason: effect.kind === "mult-decay-per-round" ? `${effect.decay}/round` : `${scaling} stacks` }
    }
    case "chips-growth-hand":
    case "chips-growth-rank":
    case "chips-growth-suit-discard": {
      const scaling = joker.scaling ?? 0
      return { active: true, amount: `+${scaling} Chips`, reason: `${scaling} stacks` }
    }
    case "mult-growth-hand": {
      const active = handName === effect.hand
      const scaling = joker.scaling ?? 0
      return active
        ? { active: true, amount: `+${scaling + effect.perPlay} Mult`, reason: handName }
        : { active: scaling > 0, amount: `+${scaling} Mult`, reason: `needs ${effect.hand}` }
    }
    case "obelisk": {
      const most = mostPlayedHand()
      const current = handName === most ? 0 : (joker.xScaling ?? 1)
      return {
        active: handName !== most,
        amount: `X${Math.round(Math.max(1, current) * 100) / 100} Mult`,
        reason: handName === most ? `most played is ${most}` : `${handName} is not ${most}`,
      }
    }
    case "xmult-decay-per-discard":
      return { active: true, amount: `X${Math.round(Math.max(1, ongoingX) * 100) / 100} Mult`, reason: `${effect.decay}/discard` }
    case "xmult-vampire":
    case "xmult-per-sold":
    case "xmult-per-jack":
    case "xmult-destroyed-face":
    case "xmult-per-discards":
    case "xmult-growth-per-card":
      return { active: true, amount: `X${Math.round(Math.max(1, ongoingX) * 100) / 100} Mult`, reason: `${Math.round(Math.max(1, ongoingX) * 100) / 100}X` }
    case "copy-left":
    case "copy-right": {
      const target = findCopyTarget(ctx.jokerIndex, effect.kind)
      if (!target) return { active: false, amount: "—", reason: "no Joker to copy" }
      const copied = jokerStatus(target, ctx)
      return { ...copied, reason: `copies ${target.name}` }
    }
    case "money-mult":
      return { active: true, amount: `+${effect.perDollar * Math.floor(state.money)} Mult`, reason: `$${Math.floor(state.money)}` }
    case "money-chips":
      return { active: true, amount: `+${effect.perDollar * Math.floor(state.money)} Chips`, reason: `$${Math.floor(state.money)}` }
    case "final-hand-xmult":
      return state.handsLeft === 1
        ? { active: true, amount: `X${effect.value} Mult`, reason: "final hand" }
        : { active: false, amount: `X${effect.value} Mult`, reason: "needs final hand" }
    case "first-face-xmult":
      return playedFaces > 0
        ? { active: true, amount: `X${effect.value} Mult`, reason: "first face card" }
        : { active: false, amount: `X${effect.value} Mult`, reason: "no face card played" }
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
      const suits = new Set(scoring.map((card) => suitGroup(card.suit, rules)))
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
      const other = state.jokers.reduce((sum, entry) => sum + (entry === joker ? 0 : entry.sellValue), 0)
      return { active: other > 0, amount: `+${other} Mult`, reason: `${other} sell value` }
    }
    case "hand-played-count-mult": {
      const stat = state.pokerHands.find((h) => h.name === handName)
      const count = stat?.played ?? 0
      return { active: count > 0, amount: `+${count} Mult`, reason: `${handName} ×${count}` }
    }
    case "xmult-held-suits": {
      const allOk = ctx.held.length > 0 && ctx.held.every((card) => effect.suits.includes(card.suit))
      return allOk
        ? { active: true, amount: `X${effect.value} Mult`, reason: "held cards match" }
        : { active: false, amount: `X${effect.value} Mult`, reason: "held cards do not match" }
    }
    case "xmult-per-skip": {
      const multiplier = 1 + effect.perSkip * state.skips
      return { active: state.skips > 0, amount: `X${Math.round(multiplier * 100) / 100} Mult`, reason: `${state.skips} skipped` }
    }
    case "mult-at-zero-discards":
      return state.discardsLeft === 0
        ? { active: true, amount: `+${effect.value} Mult`, reason: "no discards left" }
        : { active: false, amount: `+${effect.value} Mult`, reason: `${state.discardsLeft} discards left` }
    case "xmult-per-uncommon": {
      const uncommon = state.jokers.filter((entry) => entry !== joker && entry.rarity === "Uncommon").length
      const multiplier = effect.value ** uncommon
      return uncommon > 0
        ? { active: true, amount: `X${Math.round(multiplier * 100) / 100} Mult`, reason: `${uncommon} Uncommon` }
        : { active: false, amount: `X${effect.value} Mult`, reason: "no Uncommon Jokers" }
    }
    case "xmult-club-and-other": {
      const groups = new Set(scoring.map((card) => suitGroup(card.suit, rules)))
      const hasClub = groups.has(suitGroup("C", rules))
      const hasOther = [...groups].some((group) => group !== suitGroup("C", rules))
      return hasClub && hasOther
        ? { active: true, amount: `X${effect.value} Mult`, reason: "Club + another suit" }
        : { active: false, amount: `X${effect.value} Mult`, reason: "needs Club + another suit" }
    }
    case "xmult-interval": {
      // Loyalty Card counts every hand played this run, not per hand type.
      const count = state.handsPlayed + 1
      const active = count % effect.every === 0
      return active
        ? { active: true, amount: `X${effect.value} Mult`, reason: `hand ${count}` }
        : { active: false, amount: `X${effect.value} Mult`, reason: `every ${effect.every} hands (${count})` }
    }
    case "money-held-face-chance":
      return heldFaces > 0
        ? { active: true, amount: `$${effect.dollars} · 1 in ${effect.odds}`, reason: `${heldFaces} face cards held` }
        : { active: false, amount: `$${effect.dollars} · 1 in ${effect.odds}`, reason: "no face cards held" }
    case "money-face-chance":
      return playedFaces > 0
        ? { active: true, amount: `$${effect.dollars} · 1 in ${effect.odds}`, reason: `${playedFaces} face cards` }
        : { active: false, amount: `$${effect.dollars} · 1 in ${effect.odds}`, reason: "no face cards" }
    case "money-hand-match":
      return joker.trackedHand === handName
        ? { active: true, amount: `+$${effect.dollars}`, reason: handName }
        : { active: false, amount: `+$${effect.dollars}`, reason: `needs ${joker.trackedHand ?? "—"}` }
    default:
      return { active: true, amount: describeEffect(effect), reason: "" }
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
      return t("+{{value}} Mult", { value: effect.value })
    case "flat-chips":
      return t("+{{value}} Chips", { value: effect.value })
    case "xmult":
      return t("X{{value}} Mult", { value: effect.value })
    case "hand-mult":
      return t("+{{value}} Mult ({{name}})", { value: effect.value, name: t(effect.hand) })
    case "hand-chips":
      return t("+{{value}} Chips ({{name}})", { value: effect.value, name: t(effect.hand) })
    case "xmult-hand":
      return t("X{{value}} Mult ({{name}})", { value: effect.value, name: t(effect.hand) })
    case "suit-mult":
      return t("+{{value}} Mult ({{name}})", { value: effect.value, name: t(effect.suit) })
    case "suit-chips":
      return t("+{{value}} Chips ({{name}})", { value: effect.value, name: t(effect.suit) })
    case "suit-xmult":
      return t("X{{value}} Mult (tracked suit)", { value: effect.value })
    case "rank-suit-xmult":
      return t("X{{value}} Mult (tracked card)", { value: effect.value })
    case "small-hand-mult":
      return t("+{{value}} Mult (≤{{maxSize}} cards)", { value: effect.value, maxSize: effect.maxSize })
    case "joker-count-mult":
      return t("+{{perJoker}} Mult per Joker", { perJoker: effect.perJoker })
    case "empty-slots-mult":
      return t("+{{value}} Mult per empty slot", { value: effect.value })
    case "rank-mult":
      return t("+{{value}} Mult", { value: effect.value * count })
    case "rank-chips":
      return t("+{{value}} Chips", { value: effect.value * count })
    case "rank-chips-mult":
      return t("+{{chips}} Chips, +{{mult}} Mult", { chips: effect.chips * count, mult: effect.mult * count })
    case "face-mult":
      return t("+{{value}} Mult", { value: effect.value * count })
    case "face-chips":
      return t("+{{value}} Chips", { value: effect.value * count })
    case "xmult-played-rank":
      return t("X{{value}} Mult per {{ranks}}", { value: effect.value, ranks: effect.ranks.join("/") })
    case "discards-chips":
      return t("+{{perDiscard}} Chips per discard", { perDiscard: effect.perDiscard })
    case "deck-chips":
      return t("+{{perCard}} Chips per deck card", { perCard: effect.perCard })
    case "deck-stone-chips":
      return t("+{{perCard}} Chips per Stone card", { perCard: effect.perCard })
    case "deck-steel-xmult":
      return t("X{{perCard}} Mult per Steel card", { perCard: effect.perCard })
    case "deck-erosion-mult":
      return t("+{{perCard}} Mult per missing card", { perCard: effect.perCard })
    case "deck-enhanced-xmult":
      return t(
        "X{{value}} Mult with {{threshold}}+ Enhanced cards",
        { value: effect.value, threshold: effect.threshold },
      )
    case "held-king-xmult":
      return t("X{{value}} Mult per King held", { value: effect.value })
    case "growth-on-hand":
      return t("+{{perPlay}} Mult per hand played", { perPlay: effect.perPlay })
    case "growth-on-discard":
      return t("+{{perDiscard}} Mult per discard", { perDiscard: effect.perDiscard })
    case "growth-on-skip":
      return t("+{{perSkip}} Mult per skipped Blind", { perSkip: effect.perSkip })
    case "mult-decay-per-round":
      return t("+{{start}} Mult, -{{decay}} per round", { start: effect.start, decay: effect.decay })
    case "mult-growth-hand-discard":
      return t(
        "+{{onHand}} Mult per hand, {{onDiscard}} per discard",
        { onHand: effect.onHand, onDiscard: effect.onDiscard },
      )
    case "mult-growth-no-face":
      return t("+{{perHand}} Mult per face-free hand", { perHand: effect.perHand })
    case "chips-growth-hand":
      return t("+{{perPlay}} Chips on {{hand}}", { perPlay: effect.perPlay, hand: t(effect.hand) })
    case "chips-growth-rank":
      return t("+{{perPlay}} Chips per scored {{rank}}", { perPlay: effect.perPlay, rank: t(effect.rank) })
    case "chips-growth-suit-discard":
      return t("+{{perCard}} Chips per discarded tracked suit", { perCard: effect.perCard })
    case "mult-growth-hand":
      return t("+{{perPlay}} Mult on {{hand}}", { perPlay: effect.perPlay, hand: t(effect.hand) })
    case "mult-per-reroll":
      return t("+{{perReroll}} Mult per shop reroll", { perReroll: effect.perReroll })
    case "obelisk":
      return t("X0.2 Mult per off-hand ({{perHand}})", { perHand: effect.perHand })
    case "xmult-decay-per-discard":
      return t("X{{start}} Mult, -X{{decay}} per discard", { start: effect.start, decay: effect.decay })
    case "xmult-vampire":
      return t("X0.1 Mult per Enhanced card ({{perCard}})", { perCard: effect.perCard })
    case "xmult-per-sold":
      return t("X0.25 Mult per card sold ({{perSold}})", { perSold: effect.perSold })
    case "xmult-per-jack":
      return t("X0.5 Mult per Jack discarded ({{perJack}})", { perJack: effect.perJack })
    case "xmult-destroyed-face":
      return t("X1 Mult per destroyed face card")
    case "xmult-per-discards":
      return t("X1 Mult every {{every}} discards", { every: effect.every })
    case "xmult-growth-per-card":
      return t("X0.25 Mult per card added ({{perCard}})", { perCard: effect.perCard })
    case "xmult-held-suits":
      return t("X{{value}} Mult if held cards match", { value: effect.value })
    case "xmult-per-skip":
      return t("X{{perSkip}} Mult per skipped Blind", { perSkip: effect.perSkip })
    case "mult-at-zero-discards":
      return t("+{{value}} Mult with no discards", { value: effect.value })
    case "xmult-per-uncommon":
      return t("X{{value}} Mult per Uncommon Joker", { value: effect.value })
    case "xmult-club-and-other":
      return t("X{{value}} Mult with Club + other suit", { value: effect.value })
    case "xmult-interval":
      return t("X{{value}} Mult every {{every}} plays", { value: effect.value, every: effect.every })
    case "random-mult":
      return t("+0 to +{{max}} Mult", { max: effect.max })
    case "retrigger-final-hand":
      return t("retriggers final hand")
    case "retrigger-face":
      return t("retriggers face cards")
    case "retrigger-low-rank":
      return t("retriggers 2-5")
    case "retrigger-first":
      return t("retriggers first card ×{{count}}", { count: effect.count })
    case "retrigger-held":
      return t("retriggers held cards")
    case "retrigger-plays":
      return t("retriggers all cards for {{count}} hands", { count: effect.count })
    case "copy-left":
      return t("copies the Joker to the left")
    case "copy-right":
      return t("copies the Joker to the right")
    case "money-per-round":
      return t("+${{value}} per round", { value: effect.value })
    case "money-per-round-scaling":
      return t("+${{base}} per round (+${{increase}} per Boss)", { base: effect.base, increase: effect.increase })
    case "money-per-planet":
      return t("+${{value}} per unique Planet", { value: effect.value })
    case "interest-per-5":
      return t("+${{value}} interest per $5", { value: effect.value })
    case "money-per-discard-left":
      return t("+${{value}} per unused discard", { value: effect.value })
    case "money-per-gold-card":
      return t("+${{value}} per Gold card", { value: effect.value })
    case "money-mult":
      return t("+{{perDollar}} Mult per $1", { perDollar: effect.perDollar })
    case "money-chips":
      return t("+{{perDollar}} Chips per $1", { perDollar: effect.perDollar })
    case "money-held-face-chance":
      return t("${{dollars}} · 1 in {{odds}} per held face", { dollars: effect.dollars, odds: effect.odds })
    case "money-face-chance":
      return t("${{dollars}} · 1 in {{odds}} per face card", { dollars: effect.dollars, odds: effect.odds })
    case "chance-tarot-rank":
      return t("1 in {{odds}} per {{rank}} → Tarot", { odds: effect.odds, rank: t(effect.rank) })
    case "chance-level-hand":
      return t("1 in {{odds}} to level the hand", { odds: effect.odds })
    case "money-discard-rank":
      return t("+${{dollars}} per discarded tracked rank", { dollars: effect.dollars })
    case "money-hand-match":
      return t("+${{dollars}} on the tracked hand", { dollars: effect.dollars })
    case "money-on-boss-trigger":
      return t("+${{dollars}} when the Boss triggers", { dollars: effect.dollars })
    case "chance-destroy-self":
      return t("1 in {{odds}} to be destroyed", { odds: effect.odds })
    case "flat-mult-chance-destroy":
      return t("+{{value}} Mult · 1 in {{odds}} destroyed", { value: effect.value, odds: effect.odds })
    case "round-money":
      return `+$${effect.value}`
    case "hand-size":
      return t("{{sign}}{{amount}} hand size", { sign: effect.amount >= 0 ? "+" : "", amount: effect.amount })
    case "discards-per-round":
      return t("{{sign}}{{amount}} discard per round", { sign: effect.amount >= 0 ? "+" : "", amount: effect.amount })
    case "stat-mods": {
      const parts: string[] = []
      if (effect.handSize) parts.push(t(
        "{{sign}}{{amount}} hand size",
        { sign: effect.handSize > 0 ? "+" : "", amount: effect.handSize },
      ))
      if (effect.hands) parts.push(t(
        "{{sign}}{{hands}} hands",
        { sign: effect.hands > 0 ? "+" : "", hands: effect.hands },
      ))
      if (effect.discards) parts.push(t(
        "{{sign}}{{discards}} discards",
        { sign: effect.discards > 0 ? "+" : "", discards: effect.discards },
      ))
      if (effect.jokerSlots) parts.push(t(
        "{{sign}}{{jokerSlots}} Joker slots",
        { sign: effect.jokerSlots > 0 ? "+" : "", jokerSlots: effect.jokerSlots },
      ))
      return parts.join(", ") || t("no stat change")
    }
    case "hand-size-decay":
      return t("+{{start}} hand size, -{{decay}}/round", { start: effect.start, decay: effect.decay })
    case "chips-with-hand-size":
      return t("+{{chips}} Chips, -{{handSize}} hand size", { chips: effect.chips, handSize: effect.handSize })
    case "final-hand-xmult":
      return t("X{{value}} Mult on final hand", { value: effect.value })
    case "first-face-xmult":
      return t("X{{value}} Mult on first face card", { value: effect.value })
    case "four-card-chips":
      return t("+{{value}} Chips with exactly 4 cards", { value: effect.value })
    case "held-queen-mult":
      return t("+{{value}} Mult per held Queen", { value: effect.value })
    case "held-card-rank-mult":
      return t("+{{value}} Mult per held card", { value: effect.value })
    case "all-suits-xmult":
      return t("X{{value}} Mult with all 4 suits", { value: effect.value })
    case "repeat-hand-xmult":
      return t("X{{value}} Mult for a repeat hand", { value: effect.value })
    case "joker-sell-mult":
      return t("adds other Jokers' sell value to Mult")
    case "hand-played-count-mult":
      return t("adds times this hand was played to Mult")
    case "hiker":
      return t("+{{chips}} Chips permanently per card", { chips: effect.chips })
    case "midas-mask":
      return t("played face cards become Gold")
    case "four-fingers":
      return t("Flushes/Straights with 4 cards")
    case "shortcut":
      return t("Straights may skip 1 rank")
    case "smeared":
      return t("suit pairs count together")
    case "all-cards-face":
      return t("all cards count as face cards")
    case "splash":
      return t("every played card scores")
    case "double-probabilities":
      return t("doubles listed probabilities")
    case "allow-duplicates":
      return t("cards may repeat")
    case "free-planets":
      return t("Planet cards are free")
    case "one-free-reroll":
      return t("1 free reroll per shop")
    case "debt-limit":
      return t("Go up to -$20 in debt")
    case "disable-boss":
      return t("disables Boss effects")
    case "disable-boss-on-sell":
      return t("sell to disable the Boss")
    case "create-tag-on-sell":
      return t("sell to gain {{tag}}", { tag: t(effect.tag) })
    case "duplicate-on-sell":
      return t("sell to duplicate a Joker")
    case "prevent-death":
      return t("survives a fatal hand at 25%")
    case "dna":
      return t("copies a single-card first hand")
    case "sixth-sense":
      return t("single 6 destroys itself → Spectral")
    case "trading-card":
      return t("single-card first discard → $3")
    case "vagabond":
      return t("Tarot when playing at $4 or less")
    case "superposition":
      return t("Ace + Straight → Tarot")
    case "passive":
      return t("passive")
  }
}

// Jokers that trigger once per scored card are applied inside the per-card loop,
// alongside the card's own enhancement bonuses.
function perCardJokerBonus(card: PlayingCard, rules: HandRules) {
  let chips = 0
  let mult = 0
  const sources: string[] = []
  for (const [index, joker] of state.jokers.entries()) {
    const effect = resolvedEffect(index)
    if (!effect) continue
    let c = 0
    let m = 0
    const face = isFaceCard(card, rules)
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
        if (face) c = effect.value
        break
      case "face-mult":
        if (face) m = effect.value
        break
    }
    if (c === 0 && m === 0) continue
    chips += c
    mult += m
    sources.push(joker.name)
  }
  return { chips, mult, sources }
}

/** Permanent card edits a Joker requests during scoring. */
interface PlayCardChanges {
  /** Extra Chips added to a card id, from Hiker. */
  chips: Map<string, number>
  /** Replacement Enhancement for a card id; `undefined` strips it (Vampire). */
  enhancements: Map<string, string | undefined>
}

/** Applies a scored play's permanent card edits to the live card and the deck copy. */
function commitCardChanges(draft: BalatroState, changes: PlayCardChanges) {
  if (changes.chips.size === 0 && changes.enhancements.size === 0) return
  const apply = (card: PlayingCard) => {
    const extra = changes.chips.get(card.id)
    if (extra) card.chips += extra
    if (changes.enhancements.has(card.id)) {
      card.enhancement = changes.enhancements.get(card.id)
      syncCardEffects(card)
    }
  }
  for (const card of draft.hand) apply(card)
  for (const card of draft.fullDeck) apply(card)
}

/** Scores a play without touching run state; the caller commits `pending`. */
function scorePlayed(played: PlayingCard[], heldCards: PlayingCard[] = [], boss?: BossEffect) {
  const rules = handRules()
  const hand = evaluateMockHand(played)
  // Only the cards taking part in the hand score. Stone cards and Splash are
  // folded in by `scoringCards`, matching the original's scoring_hand.
  const scoring = scoringCards(played, rules)
  const steps: { source: string; chips: number; mult: number; detail: string }[] = []
  let luckyDollars = 0
  // Permanent card edits a Joker wants to make, applied by the caller.
  const pending: PlayCardChanges = { chips: new Map(), enhancements: new Map() }

  // Retrigger sources gathered once so every played card can consult them.
  const effects = state.jokers.map((joker, index) => ({ joker, effect: resolvedEffect(index) }))
  const retriggers = (card: PlayingCard, index: number): number => {
    let extra = 0
    for (const { effect } of effects) {
      if (!effect) continue
      switch (effect.kind) {
        case "retrigger-final-hand":
          if (state.handsLeft === 1) extra += 1
          break
        case "retrigger-face":
          if (isFaceCard(card, rules)) extra += 1
          break
        case "retrigger-low-rank":
          if (["2", "3", "4", "5"].includes(card.rank)) extra += 1
          break
        case "retrigger-first":
          if (index === 0) extra += effect.count
          break
        case "retrigger-plays":
          // Seltzer stores the hands it has left in `scaling`.
          extra += 1
          break
      }
    }
    return extra
  }
  const heldRetrigger = effects.some(({ effect }) => effect?.kind === "retrigger-held") ? 2 : 1

  const baseChips = boss?.kind === "halve-base" ? Math.floor(hand.chips / 2) : hand.chips
  const baseMult = boss?.kind === "halve-base" ? Math.max(1, Math.floor(hand.mult / 2)) : hand.mult
  const scaled = { chips: baseChips, mult: baseMult }
  steps.push({ source: t(
    "Base ({{hand}})",
    { hand: t(hand.name) },
  ), chips: scaled.chips, mult: scaled.mult, detail: "" })

  for (const [cardIndex, card] of scoring.entries()) {
    const label = `${card.rank}${SUIT_SYMBOL[card.suit]}`
    // Debuffed cards contribute nothing at all.
    if (isDebuffed(card, boss)) {
      steps.push({ source: label, chips: scaled.chips, mult: scaled.mult, detail: "debuffed" })
      continue
    }
    const parts: string[] = []
    // Other effects may retrigger the card on top of its Red Seal.
    const triggers = Math.max(1, retriggers(card, cardIndex) + 1) + (sealKind(card).startsWith("red") ? 1 : 0)
    for (let i = 0; i < triggers; i++) {
      const add = applyCard(card, scaled)
      if (add.addChips > 0) parts.push(t("+{{value}} Chips", { value: add.addChips }))
      if (add.eChips > 0) parts.push(t("+{{value}} Chips (Foil)", { value: add.eChips }))
      if (add.addMult > 0) parts.push(t("+{{value}} Mult", { value: add.addMult }))
      if (add.eMult > 0) parts.push(t("+{{value}} Mult (Holo)", { value: add.eMult }))
      if (add.xMult !== 1) parts.push(t("X{{value}} Mult", { value: add.xMult }))

      // Retrigger-sensitive Jokers: triboulet, ancient, idol, wee.
      for (const { joker, effect } of effects) {
        if (!effect) continue
        let x = 1
        switch (effect.kind) {
          case "xmult-played-rank":
            if (effect.ranks.includes(card.rank)) x = effect.value
            break
          case "suit-xmult":
            if (joker.trackedSuit && suitGroup(card.suit, rules) === suitGroup(joker.trackedSuit, rules)) {
              x = effect.value
            }
            break
          case "rank-suit-xmult":
            if (
              joker.trackedRank === card.rank &&
              joker.trackedSuit &&
              suitGroup(card.suit, rules) === suitGroup(joker.trackedSuit, rules)
            ) {
              x = effect.value
            }
            break
        }
        if (x !== 1) {
          scaled.mult *= x
          parts.push(t("X{{value}} Mult ({{name}})", { value: x, name: t(joker.name) }))
        }
      }

      const jokerBonus = perCardJokerBonus(card, rules)
      if (jokerBonus.chips > 0) {
        scaled.chips += jokerBonus.chips
        parts.push(t(
          "+{{value}} Chips ({{name}})",
          { value: jokerBonus.chips, name: jokerBonus.sources.map((name) => t(name)).join(", ") },
        ))
      }
      if (jokerBonus.mult > 0) {
        scaled.mult += jokerBonus.mult
        parts.push(t(
          "+{{value}} Mult ({{name}})",
          { value: jokerBonus.mult, name: jokerBonus.sources.map((name) => t(name)).join(", ") },
        ))
      }

      // Lucky Card rolls its +20 Mult / $20 independently on each trigger.
      const lucky = rollLucky(card)
      if (lucky.mult > 0) {
        scaled.mult += lucky.mult
        parts.push(t("+{{value}} Mult (Lucky)", { value: lucky.mult }))
      }
      if (lucky.dollars > 0) {
        luckyDollars += lucky.dollars
        parts.push(t("+${{dollars}} (Lucky)", { dollars: lucky.dollars }))
      }
    }
    if (triggers > 1) parts.push(t("({{triggers}}x)", { triggers: triggers }))
    steps.push({ source: label, chips: scaled.chips, mult: scaled.mult, detail: parts.join(" · ") })
  }

  // Steel cards left in hand multiply the total Mult; they never score chips.
  for (const card of heldCards) {
    if (!enhancementKind(card).startsWith("steel")) continue
    for (let i = 0; i < heldRetrigger; i++) {
      const xMult = cardXMult(card, false)
      scaled.mult *= xMult
      steps.push({
        source: t("{{card}} (held)", { card: `${card.rank}${SUIT_SYMBOL[card.suit]}` }),
        chips: scaled.chips,
        mult: scaled.mult,
        detail: t("X{{value}} Mult", { value: xMult }),
      })
    }
  }

  // Jokers score in slot order, each contributing per its own effect.
  let jokerMult = 0
  const disabled = bossDisabledJoker(boss)
  for (const [jokerIndex, joker] of state.jokers.entries()) {
    if (disabled && joker.id === disabled.id) continue
    const effect = resolvedEffect(jokerIndex)
    if (!effect) continue
    const source = effect === joker.effect ? joker : state.jokers.find((item) => item.effect === effect) ?? joker
    if (joker.perishable && (joker.roundsHeld ?? 0) >= 5) continue
    let addChips = 0
    let addMult = 0
    let xMult = 1
    // Cases that already folded `xScaling` into xMult opt out of the generic pass.
    let xScalingConsumed = false
    const rules = handRules()
    // Counts follow the original: individual Jokers read the scoring cards,
    // while size checks (Half Joker, Square Joker) read the whole play.
    const faceCount = scoring.filter((card) => isFaceCard(card, rules)).length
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
        const count = scoring.filter((card) => suitGroup(card.suit, rules) === suitGroup(effect.suit, rules)).length
        addMult = effect.value * count
        break
      }
      case "suit-chips": {
        const count = scoring.filter((card) => suitGroup(card.suit, rules) === suitGroup(effect.suit, rules)).length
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
        const empty = Math.max(0, resolveLimits(state).jokerSlots - state.jokers.length)
        addMult = effect.value * empty
        break
      }
      case "discards-chips":
        addChips = effect.perDiscard * state.discardsLeft
        break
      case "deck-chips":
        addChips = effect.perCard * state.deckRemaining.length
        break
      case "deck-stone-chips": {
        const stones = state.fullDeck.filter((card) => isStoneCard(card)).length
        addChips = effect.perCard * stones
        break
      }
      case "deck-steel-xmult": {
        const steels = state.fullDeck.filter((card) => enhancementKind(card).startsWith("steel")).length
        if (steels > 0) xMult = 1 + effect.perCard * steels
        break
      }
      case "deck-erosion-mult": {
        const missing = Math.max(0, effect.threshold - state.fullDeck.length)
        addMult = effect.perCard * missing
        break
      }
      case "deck-enhanced-xmult": {
        const enhanced = state.fullDeck.filter((card) => Boolean(card.enhancement)).length
        if (enhanced >= effect.threshold) xMult = effect.value
        break
      }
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
      case "mult-decay-per-round":
      case "mult-growth-hand-discard":
      case "mult-growth-no-face":
      case "mult-per-reroll":
        addMult = source.scaling ?? (effect.kind === "mult-decay-per-round" ? effect.start : 0)
        break
      case "chips-growth-hand":
      case "chips-growth-rank":
      case "chips-growth-suit-discard":
        addChips = source.scaling ?? 0
        break
      case "mult-growth-hand":
        if (hand.name === effect.hand) addMult = (source.scaling ?? 0) + effect.perPlay
        else addMult = source.scaling ?? 0
        break
      case "obelisk":
        // Only pays while the hand is not the run's favourite.
        if (hand.name !== mostPlayedHand()) {
          xMult = Math.max(1, source.xScaling ?? 1)
          xScalingConsumed = true
        }
        break
      case "xmult-decay-per-discard":
        xMult = Math.max(1, source.xScaling ?? effect.start)
        xScalingConsumed = true
        break
      case "xmult-vampire":
      case "xmult-per-sold":
      case "xmult-per-jack":
      case "xmult-destroyed-face":
      case "xmult-per-discards":
      case "xmult-growth-per-card":
        xMult = Math.max(1, source.xScaling ?? 1)
        xScalingConsumed = true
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
        if (faceCount > 0) xMult = effect.value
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
        if (new Set(scoring.map((card) => suitGroup(card.suit, rules))).size === 4) xMult = effect.value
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
      case "xmult-hand":
        if (hand.name === effect.hand) xMult = effect.value
        break
      case "xmult-held-suits": {
        const allOk = heldCards.every((card) => effect.suits.includes(card.suit))
        if (allOk) xMult = effect.value
        break
      }
      case "xmult-per-skip":
        if (state.skips > 0) xMult = 1 + effect.perSkip * state.skips
        break
      case "mult-at-zero-discards":
        if (state.discardsLeft === 0) addMult = effect.value
        break
      case "xmult-per-uncommon":
        for (const other of state.jokers) {
          if (other === joker) continue
          if (other.rarity === "Uncommon") xMult *= effect.value
        }
        break
      case "xmult-club-and-other": {
        // Seeing Double compares Club cards against any other suit in the scoring hand.
        const groups = scoring.map((card) => suitGroup(card.suit, rules))
        const club = suitGroup("C", rules)
        if (groups.includes(club) && groups.some((group) => group !== club)) xMult = effect.value
        break
      }
      case "xmult-interval":
        // Loyalty Card pays on every Nth hand played this run.
        if ((state.handsPlayed + 1) % effect.every === 0) xMult = effect.value
        break
      case "random-mult":
        addMult = Math.floor(Math.random() * (effect.max + 1))
        break
      case "flat-mult-chance-destroy":
        addMult = effect.value
        break
      case "chips-with-hand-size":
        addChips = effect.chips
        break
      case "money-face-chance":
        if (faceCount > 0) {
          for (let i = 0; i < faceCount; i++) if (Math.random() < 1 / effect.odds) luckyDollars += effect.dollars
        }
        break
      case "money-held-face-chance": {
        const faces = heldCards.filter((card) => isFaceCard(card, rules)).length
        for (let i = 0; i < faces; i++) if (Math.random() < 1 / effect.odds) luckyDollars += effect.dollars
        break
      }
      case "money-hand-match":
        if (joker.trackedHand === hand.name) luckyDollars += effect.dollars
        break
      case "money-on-boss-trigger":
        if (boss && boss.kind !== "extra-large") luckyDollars += effect.dollars
        break
      // Card-mutating Jokers record their edits for the caller to commit inside
      // the state update; previews simply drop them.
      case "hiker":
        for (const card of scoring) {
          pending.chips.set(card.id, (pending.chips.get(card.id) ?? 0) + effect.chips)
        }
        break
      case "midas-mask":
        for (const card of scoring) {
          if (!isFaceCard(card, rules)) continue
          if (pending.enhancements.has(card.id)) continue
          pending.enhancements.set(card.id, "Gold")
        }
        break
      case "xmult-vampire": {
        let enhanced = 0
        for (const card of scoring) {
          const next = pending.enhancements.get(card.id) ?? card.enhancement
          if (!next) continue
          enhanced += 1
          pending.enhancements.set(card.id, undefined)
        }
        if (enhanced > 0) {
          const scaled2 = (joker.xScaling ?? 1) + effect.perCard * enhanced
          joker.xScaling = scaled2
          xMult = scaled2
        }
        break
      }
      // Passive effects (money, hand size, rules) contribute nothing during scoring.
      case "money-per-round":
      case "money-per-round-scaling":
      case "money-per-planet":
      case "interest-per-5":
      case "money-per-discard-left":
      case "money-per-gold-card":
      case "round-money":
      case "hand-size":
      case "discards-per-round":
      case "stat-mods":
      case "hand-size-decay":
      case "retrigger-final-hand":
      case "retrigger-face":
      case "retrigger-low-rank":
      case "retrigger-first":
      case "retrigger-held":
      case "retrigger-plays":
      case "four-fingers":
      case "shortcut":
      case "smeared":
      case "all-cards-face":
      case "splash":
      case "double-probabilities":
      case "allow-duplicates":
      case "chance-tarot-rank":
      case "chance-level-hand":
      case "money-discard-rank":
      case "chance-destroy-self":
      case "suit-xmult":
      case "rank-suit-xmult":
      case "xmult-played-rank":
      case "free-planets":
      case "one-free-reroll":
      case "debt-limit":
      case "disable-boss":
      case "disable-boss-on-sell":
      case "create-tag-on-sell":
      case "duplicate-on-sell":
      case "prevent-death":
      case "passive":
      case "dna":
      case "sixth-sense":
      case "trading-card":
      case "vagabond":
      case "superposition":
        break
    }
    // x-mult growth hooks accumulate on the Joker and multiply here.
    if (!xScalingConsumed && source.xScaling && source.xScaling > 1) xMult *= source.xScaling
    if (addChips === 0 && addMult === 0 && xMult === 1) continue
    scaled.chips += addChips
    scaled.mult += addMult
    if (xMult !== 1) scaled.mult *= xMult
    jokerMult += addMult
    const parts: string[] = []
    if (addChips > 0) parts.push(t("+{{value}} Chips", { value: addChips }))
    if (addMult > 0) parts.push(t("+{{value}} Mult", { value: addMult }))
    if (xMult !== 1) parts.push(t("X{{value}} Mult", { value: xMult }))
    const label = source === joker ? t(joker.name) : `${t(joker.name)} → ${t(source.name)}`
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
    pending,
  }
}

/**
 * Updates every growth / decay Joker after a hand is played. Kept together so
 * the counter rules stay in one place instead of scattering across the flow.
 */
function updateJokersOnHandPlayed(draft: BalatroState, handName: string, played: PlayingCard[]) {
  const most = mostPlayedHand()
  for (const joker of draft.jokers) {
    const effect = joker.effect
    if (!effect) continue
    switch (effect.kind) {
      case "growth-on-hand":
        joker.scaling = (joker.scaling ?? 0) + effect.perPlay
        break
      case "mult-growth-hand-discard":
        joker.scaling = (joker.scaling ?? 0) + effect.onHand
        break
      case "mult-growth-no-face": {
        const rules = handRules()
        const faces = played.filter((card) => isFaceCard(card, rules)).length
        // Any face card resets the run of face-free hands.
        joker.scaling = faces > 0 ? 0 : (joker.scaling ?? 0) + effect.perHand
        break
      }
      case "chips-growth-hand":
        if (handName === effect.hand) joker.scaling = (joker.scaling ?? 0) + effect.perPlay
        break
      case "chips-growth-rank": {
        const count = played.filter((card) => card.rank === effect.rank).length
        if (count > 0) joker.scaling = (joker.scaling ?? 0) + effect.perPlay * count
        break
      }
      case "mult-growth-hand":
        if (handName === effect.hand) joker.scaling = (joker.scaling ?? 0) + effect.perPlay
        break
      case "obelisk":
        if (handName !== most) joker.xScaling = Math.round(((joker.xScaling ?? 1) + effect.perHand) * 100) / 100
        else joker.xScaling = 1
        break
      case "xmult-destroyed-face":
        // Counter is advanced when cards are destroyed, not when hands are played.
        break
      case "flat-mult-chance-destroy":
        break
    }
  }
}

/** Applies end-of-round decay: Popcorn, Turtle Bean, Rental, Perishable. */
function decayJokersOnRoundEnd(draft: BalatroState): string[] {
  const logs: string[] = []
  draft.jokers = draft.jokers.filter((joker) => {
    const effect = joker.effect
    if (!effect) return true
    joker.roundsHeld = (joker.roundsHeld ?? 0) + 1
    if (joker.rental) {
      draft.money -= 3
      logs.push(t("{{name}}: -$3 rent", { name: t(joker.name) }))
    }
    switch (effect.kind) {
      case "mult-decay-per-round": {
        const next = Math.max(0, (joker.scaling ?? effect.start) - effect.decay)
        joker.scaling = next
        if (next <= 0) {
          logs.push(t("{{name}}: melted away", { name: t(joker.name) }))
          return false
        }
        return true
      }
      case "hand-size-decay": {
        const next = Math.max(0, (joker.scaling ?? effect.start) - effect.decay)
        joker.scaling = next
        if (next <= 0) {
          logs.push(t("{{name}}: shrivelled away", { name: t(joker.name) }))
          return false
        }
        return true
      }
      case "flat-mult-chance-destroy": {
        if (Math.random() < 1 / effect.odds) {
          logs.push(t("{{name}}: destroyed", { name: t(joker.name) }))
          return false
        }
        return true
      }
    }
    return true
  })
  return logs
}

/**
 * Re-rolls the cards that "change every round": Ancient Joker's suit,
 * The Idol's card, Mail-In Rebate's rank, Castle's suit and To Do List's hand.
 */
function retargetJokers(draft: BalatroState) {
  const suits: Suit[] = ["S", "H", "C", "D"]
  const ranks: Rank[] = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"]
  const hands = draft.pokerHands.map((hand) => hand.name)
  const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!
  for (const joker of draft.jokers) {
    const kind = joker.effect?.kind
    if (kind === "suit-xmult" || kind === "chips-growth-suit-discard") joker.trackedSuit = pick(suits)
    if (kind === "rank-suit-xmult") {
      joker.trackedSuit = pick(suits)
      joker.trackedRank = pick(ranks)
    }
    if (kind === "money-discard-rank") joker.trackedRank = pick(ranks)
    if (kind === "money-hand-match") joker.trackedHand = pick(hands)
  }
}

/** Cerulean Bell keeps one card permanently selected while a panel is open. */
function isForcedSelect(): boolean {
  const blind = state.blinds[state.currentBlindIndex]
  if (blind?.kind !== "boss" || bossSuppressed(state)) return false
  return blind.effect?.kind === "forced-select" && state.phase === "playing"
}

/** Hologram grows every time a playing card joins the run's deck. */
function growOnCardAdded(draft: BalatroState) {
  for (const joker of draft.jokers) {
    const effect = joker.effect
    if (effect?.kind !== "xmult-growth-per-card") continue
    joker.xScaling = Math.round(((joker.xScaling ?? 1) + effect.perCard) * 100) / 100
  }
}

/** Jokers that react to a hand being scored: card generation and payouts. */
function applyJokerScoringEvents(
  draft: BalatroState,
  handName: string,
  played: PlayingCard[],
  firstHandOfRound: boolean,
  boss?: BossEffect,
) {
  const rules = handRules()
  const faceCount = played.filter((card) => isFaceCard(card, rules)).length
  for (const joker of draft.jokers) {
    const effect = joker.effect
    if (!effect) continue
    switch (effect.kind) {
      case "chance-tarot-rank": {
        if (draft.consumables.length >= resolveLimits(draft).consumableSlots) break
        const count = played.filter((card) => card.rank === effect.rank).length
        const odds = doubledOdds(effect.odds)
        let rolled = 0
        for (let i = 0; i < count; i++) if (Math.random() < 1 / odds) rolled += 1
        if (rolled === 0) break
        const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Tarot")
        for (let i = 0; i < rolled; i++) {
          if (draft.consumables.length >= resolveLimits(draft).consumableSlots) break
          const pick = pool[Math.floor(Math.random() * pool.length)]
          if (pick) draft.consumables.push({ ...pick, id: `${pick.id}-ball-${Date.now()}-${i}` })
        }
        break
      }
      case "chance-level-hand": {
        const stat = draft.pokerHands.find((entry) => entry.name === handName)
        if (!stat) break
        if (Math.random() >= 1 / doubledOdds(effect.odds)) break
        stat.level += 1
        stat.chips += stat.chipsPerLevel
        stat.mult += stat.multPerLevel
        break
      }
      case "money-face-chance": {
        for (let i = 0; i < faceCount; i++) {
          if (Math.random() < 1 / doubledOdds(effect.odds)) draft.money += effect.dollars
        }
        break
      }
      case "money-hand-match":
        if (joker.trackedHand === handName) draft.money += effect.dollars
        break
      case "money-on-boss-trigger":
        if (boss && !bossSuppressed(draft)) draft.money += effect.dollars
        break
      case "vagabond":
        if (draft.money <= 4 && draft.consumables.length < resolveLimits(draft).consumableSlots) {
          const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Tarot")
          const pick = pool[Math.floor(Math.random() * pool.length)]
          if (pick) draft.consumables.push({ ...pick, id: `${pick.id}-vagabond-${Date.now()}` })
        }
        break
      case "superposition": {
        const hasAce = played.some((card) => card.rank === "A")
        if (!hasAce || handName !== "Straight") break
        if (draft.consumables.length >= resolveLimits(draft).consumableSlots) break
        const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Tarot")
        const pick = pool[Math.floor(Math.random() * pool.length)]
        if (pick) draft.consumables.push({ ...pick, id: `${pick.id}-superpos-${Date.now()}` })
        break
      }
      case "dna":
        if (firstHandOfRound && played.length === 1 && played[0]) {
          const original = played[0]
          const copy: PlayingCard = {
            ...original,
            id: `${original.id}-dna-${Date.now()}`,
            effects: [...original.effects],
          }
          draft.fullDeck.push(copy)
          draft.hand.push(copy)
          growOnCardAdded(draft)
        }
        break
      case "sixth-sense":
        if (firstHandOfRound && played.length === 1 && played[0]?.rank === "6") {
          const target = played[0]
          draft.fullDeck = draft.fullDeck.filter((card) => card.id !== target.id)
          if (draft.consumables.length < resolveLimits(draft).consumableSlots) {
            const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Spectral")
            const pick = pool[Math.floor(Math.random() * pool.length)]
            if (pick) draft.consumables.push({ ...pick, id: `${pick.id}-sixth-${Date.now()}` })
          }
        }
        break
    }
  }
  runJokerHooks(draft, "hand-played", { handName, faceCount })
}

/** The most-played poker hand this run, used by Obelisk. */
function mostPlayedHand(): string {
  return state.pokerHands.reduce((best, hand) => (hand.played > best.played ? hand : best), state.pokerHands[0]!).name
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
  return (
    draft.hand.find((card) => card.id === id) ??
    draft.deckRemaining.find((card) => card.id === id) ??
    draft.fullDeck.find((card) => card.id === id)
  )
}

/** Mirrors a change made to a live card onto the run's persistent copy. */
function syncFullDeck(draft: BalatroState, card: PlayingCard) {
  const stored = draft.fullDeck.find((entry) => entry.id === card.id)
  if (!stored) return
  stored.rank = card.rank
  stored.suit = card.suit
  stored.chips = card.chips
  stored.enhancement = card.enhancement
  stored.edition = card.edition
  stored.seal = card.seal
  syncCardEffects(stored)
}

/**
 * Applies a consumable's effect, returning a short log line.
 * When `tempHand` is passed (Booster Pack picks), targets and hand-wide effects
 * act on that temporary hand and card edits do not touch the run's real deck.
 */
function applyConsumableEffect(
  draft: BalatroState,
  effect: ConsumableEffect | undefined,
  targetIds: string[],
  name: string,
  tempHand?: PlayingCard[],
): string | undefined {
  if (!effect) return undefined
  const temporary = tempHand !== undefined
  const hand = tempHand ?? draft.hand
  const syncCard = (card: PlayingCard) => {
    if (!temporary) syncFullDeck(draft, card)
  }
  const targets = targetIds
    .map((id) => (tempHand ? tempHand.find((card) => card.id === id) : findCard(draft, id)))
    .filter((card): card is PlayingCard => card !== undefined)

  switch (effect.kind) {
    case "level-hand": {
      const stat = draft.pokerHands.find((hand) => hand.name === effect.hand)
      if (!stat) return undefined
      stat.level += 1
      stat.chips += effect.chips
      stat.mult += effect.mult
      // Satellite remembers which Planets this run has used.
      const planet = Object.entries(PLANET_HANDS).find(([, hand]) => hand === effect.hand)?.[0]
      if (planet && !draft.planetsUsed.includes(planet)) draft.planetsUsed.push(planet)
      return t(
        "{{hand}} → lv.{{level}} ({{chips}}×{{mult}})",
        { hand: t(effect.hand), level: stat.level, chips: stat.chips, mult: stat.mult },
      )
    }
    case "enhance": {
      for (const card of targets) {
        card.enhancement = effect.enhancement
        syncCardEffects(card)
        syncCard(card)
      }
      return targets.length > 0 ? t(
        "{{label}} on {{cards}}",
        { label: t(effect.label), cards: targets.map(cardLabel).join(" ") },
      ) : undefined
    }
    case "change-suit": {
      for (const card of targets) {
        card.suit = effect.suit
        syncCard(card)
      }
      return targets.length > 0 ? t(
        "{{label}} on {{cards}}",
        { label: t(effect.label), cards: targets.map(cardLabel).join(" ") },
      ) : undefined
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
        syncCard(card)
        changed.push(cardLabel(card))
      }
      return changed.length > 0 ? t("rank up: {{cards}}", { cards: changed.join(" ") }) : undefined
    }
    case "destroy": {
      const ids = new Set(targets.map((card) => card.id))
      if (tempHand) {
        for (let i = tempHand.length - 1; i >= 0; i--) {
          if (ids.has(tempHand[i]!.id)) tempHand.splice(i, 1)
        }
      } else {
        draft.hand = draft.hand.filter((card) => !ids.has(card.id))
        draft.deckRemaining = draft.deckRemaining.filter((card) => !ids.has(card.id))
        draft.fullDeck = draft.fullDeck.filter((card) => !ids.has(card.id))
      }
      // Jokers that react to destroyed cards.
      if (targets.length > 0) runJokerHooks(draft, "card-destroyed")
      return targets.length > 0 ? t("destroyed {{cards}}", { cards: targets.map(cardLabel).join(" ") }) : undefined
    }
    case "copy-card": {
      // The first selected card becomes a copy of the second.
      if (targets.length < 2) return t("select 2 cards")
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
      syncCard(source)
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
        if (draft.consumables.length >= resolveLimits(draft).consumableSlots) break
        const pick = pool[Math.floor(Math.random() * pool.length)]
        if (!pick) break
        draft.consumables.push({ ...pick, id: `${pick.id}-gen-${Date.now()}-${i}` })
        created.push(t(pick.name))
      }
      return created.length > 0 ? t("created {{names}}", { names: created.join(", ") }) : t("no room")
    }
    case "create-joker": {
      if (draft.jokers.length >= resolveLimits(draft).jokerSlots) return t("no room")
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
      return t("created {{names}}", { names: t(pick.name) })
    }
    case "enhance-random": {
      const candidates = draft.jokers.filter((joker) => !joker.edition)
      if (candidates.length === 0) return t("no eligible Joker")
      if (Math.random() >= 0.25) return t("nothing happened")
      const target = candidates[Math.floor(Math.random() * candidates.length)]!
      const editions = ["Foil", "Holographic", "Polychrome"]
      target.edition = editions[Math.floor(Math.random() * editions.length)]!
      return `${t(target.name)} \u2192 ${t(target.edition)}`
    }
    case "add-seal": {
      for (const card of targets) {
        card.seal = effect.seal
        syncCardEffects(card)
        syncCard(card)
      }
      return targets.length > 0
        ? t("{{seal}} on {{cards}}", { seal: t(`${effect.seal} Seal`), cards: targets.map(cardLabel).join(" ") })
        : undefined
    }
    case "add-edition": {
      const candidates = draft.jokers.filter((joker) => !joker.edition)
      if (candidates.length === 0) return t("no eligible Joker")
      for (const joker of candidates) joker.edition = effect.edition
      return t(
        "{{label}} on {{cards}}",
        { label: t(effect.edition), cards: candidates.map((joker) => t(joker.name)).join(", ") },
      )
    }
    case "random-edition": {
      const editions = ["Foil", "Holographic", "Polychrome"]
      const edition = editions[Math.floor(Math.random() * editions.length)]!
      for (const card of targets) {
        card.edition = edition
        syncCardEffects(card)
        syncCard(card)
      }
      return targets.length > 0 ? t(
        "{{label}} on {{cards}}",
        { label: t(edition), cards: targets.map(cardLabel).join(" ") },
      ) : undefined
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
        draft.fullDeck.push({ ...copy, effects: [...copy.effects] })
        growOnCardAdded(draft)
        created.push(cardLabel(copy))
      }
      return created.length > 0 ? t(
        "copied {{card}} x{{count}}",
        { card: cardLabel(template), count: created.length },
      ) : t("deck is full")
    }
    case "copy-joker": {
      if (draft.jokers.length === 0) return t("no Joker to copy")
      const source = draft.jokers[Math.floor(Math.random() * draft.jokers.length)]!
      const copy = { ...source, id: `${source.id}-copy-${Date.now()}` }
      draft.jokers = [copy]
      return t("kept only a copy of {{source}}", { source: t(source.name) })
    }
    case "negative-joker": {
      const candidates = draft.jokers.filter((joker) => !joker.edition)
      if (candidates.length === 0) return t("no eligible Joker")
      const target = candidates[Math.floor(Math.random() * candidates.length)]!
      target.edition = "Negative"
      draft.handSize = Math.max(1, draft.handSize + effect.jokerSlots)
      return t("{{name}} → {{edition}} · hand size {{handSize}}", {
        name: t(target.name),
        edition: t("Negative"),
        handSize: resolveLimits(draft).handSize,
      })
    }
    case "convert-all-suit": {
      for (const card of hand) {
        card.suit = effect.suit
        syncCard(card)
      }
      return t("all hand cards → {{value}}", { value: t(effect.suit) })
    }
    case "convert-all-rank": {
      for (const card of hand) {
        card.rank = effect.rank
        card.chips = RANK_CHIPS[effect.rank]
        syncCard(card)
      }
      return t("all hand cards → {{value}}", { value: t(effect.rank) })
    }
    case "level-all-hands": {
      for (const stat of draft.pokerHands) {
        stat.level += 1
        stat.chips += stat.chipsPerLevel
        stat.mult += stat.multPerLevel
      }
      return t("every poker hand +1 level")
    }
    case "destroy-random": {
      const removed: string[] = []
      for (let i = 0; i < effect.count && hand.length > 0; i++) {
        const index = Math.floor(Math.random() * hand.length)
        const [card] = hand.splice(index, 1)
        if (card) {
          if (!temporary) {
            draft.fullDeck = draft.fullDeck.filter((entry) => entry.id !== card.id)
            draft.deckRemaining = draft.deckRemaining.filter((entry) => entry.id !== card.id)
          }
          removed.push(cardLabel(card))
        }
      }
      // Immolate pays out after clearing cards.
      if (effect.dollars) draft.money += effect.dollars
      if (removed.length > 0) runJokerHooks(draft, "card-destroyed")
      const reward = effect.dollars ? ` (+$${effect.dollars})` : ""
      return removed.length > 0
        ? t("destroyed {{cards}}{{reward}}", { cards: removed.join(" "), reward: reward })
        : t("no cards in hand{{reward}}", { reward: reward })
    }
    case "create-spectral": {
      if (draft.consumables.length >= resolveLimits(draft).consumableSlots) return t("no room")
      const pool = CONSUMABLE_POOL.filter((item) => item.kind === "Spectral")
      const pick = pool[Math.floor(Math.random() * pool.length)]
      if (!pick) return undefined
      draft.consumables.push({ ...pick, id: `${pick.id}-gen-${Date.now()}` })
      return t("created {{names}}", { names: t(pick.name) })
    }
    case "create-legendary": {
      if (draft.jokers.length >= resolveLimits(draft).jokerSlots) return t("no room")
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
      return t("created {{item}}{{note}}", { item: t(pick.name), note: zeroMoney ? t(" · money set to $0") : "" })
    }
  }
}

/** Applies a bought Voucher's permanent upgrade, returning a summary line. */
function applyVoucher(draft: BalatroState, effect: VoucherEffect | undefined, name: string): string {
  if (!effect) return name
  switch (effect.kind) {
    case "joker-slot":
      draft.jokerSlots += effect.amount
      return t("+{{amount}} Joker slot", { amount: effect.amount })
    case "consumable-slot":
      draft.consumableSlots += effect.amount
      return t("+{{amount}} consumable slot", { amount: effect.amount })
    case "hand-size":
      draft.handSize += effect.amount
      return t("+{{amount}} hand size", { amount: effect.amount })
    case "hands-per-round":
      draft.maxHands += effect.amount
      return t("+{{amount}} hand per round", { amount: effect.amount })
    case "discards-per-round":
      draft.maxDiscards += effect.amount
      return t("+{{amount}} discard per round", { amount: effect.amount })
    case "shop-slots":
      draft.shopSlots += effect.amount
      return t("+{{amount}} shop slot", { amount: effect.amount })
    case "reroll-discount":
      draft.rerollDiscount += effect.amount
      return t("rerolls cost ${{amount}} less", { amount: effect.amount })
    case "interest-cap":
      draft.interestCap = effect.amount
      return t("interest cap ${{amount}}", { amount: effect.amount })
    case "planet-mult":
      draft.planetXMult = effect.value
      return t("Planets give X{{value}} Mult", { value: effect.value })
    case "shop-enhancements":
      draft.shopEnhancements = true
      return t("shop playing cards may be enhanced")
    case "discount":
      draft.shopDiscount = effect.percent
      return t("{{percent}}% off shop", { percent: effect.percent })
    case "shop-rate": {
      const key = effect.rate === "playing_card" ? "playingCard" : effect.rate
      // Merchant / Tycoon replace the base rate rather than stacking.
      const base = key === "tarot" ? 4 : key === "planet" ? 4 : 4
      draft.shopRates[key] = base * effect.value
      return t("{{rate}} cards appear {{value}}X more often", { rate: t(effect.rate), value: effect.value })
    }
    case "edition-rate":
      draft.editionRate = effect.value
      return t("edition cards appear {{value}}X more often", { value: effect.value })
    case "spectral-in-arcana":
      draft.spectralInArcana = true
      return t("Spectral cards may appear in Arcana Packs")
    case "telescope":
      draft.telescope = true
      return t("Celestial Packs guarantee your most played Planet")
    case "boss-reroll":
      draft.bossRerolls = effect.free
      return effect.free < 0 ? t("Boss Blind can be rerolled freely") : t(
        "{{free}} Boss reroll per Ante",
        { free: effect.free },
      )
    case "ease-ante": {
      draft.ante = Math.max(1, draft.ante - effect.amount)
      if (effect.hands) draft.maxHands = Math.max(1, draft.maxHands - effect.hands)
      if (effect.discards) draft.maxDiscards = Math.max(0, draft.maxDiscards - effect.discards)
      const costs = [
        effect.hands ? t("-{{hands}} hand", { hands: effect.hands }) : "",
        effect.discards ? t("-{{discards}} discard", { discards: effect.discards }) : "",
      ]
      return t(
        "-{{amount}} Ante{{costs}}",
        { amount: effect.amount, costs: costs.some(Boolean) ? `, ${costs.filter(Boolean).join(", ")}` : "" },
      )
    }
    case "none":
      return t("nothing happened")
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
    allowDuplicates: draft.jokers.some((joker) => joker.effect?.kind === "allow-duplicates"),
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
      return t("+${{gained}} ({{count}} skips)", { gained: gained, count: draft.skips })
    }
    case "money-per-unused-discard": {
      const gained = draft.unusedDiscards * effect.perDiscard
      draft.money += gained
      return t("+${{gained}} ({{count}} unused discards)", { gained: gained, count: draft.unusedDiscards })
    }
    case "money-per-played-hand": {
      const gained = draft.handsPlayed * effect.perHand
      draft.money += gained
      return t("+${{gained}} ({{count}} hands)", { gained: gained, count: draft.handsPlayed })
    }
    case "double-money": {
      const gained = Math.min(effect.max, Math.max(0, draft.money))
      draft.money += gained
      return `+$${gained}`
    }
    case "free-jokers": {
      const space = Math.max(0, resolveLimits(draft).jokerSlots - draft.jokers.length)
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
      return count > 0 ? t("{{count}} free Joker(s)", { count: count }) : t("no room for Jokers")
    }
    case "free-reroll":
      draft.rerollFree = true
      return t("next shop rerolls start at $0")
    case "free-shop":
      draft.shopFree = true
      return t("next shop items are free")
    case "extra-voucher":
      draft.extraVoucher = true
      return t("next shop gains a Voucher")
    case "free-joker-rarity":
      draft.freeJokerRarity = effect.rarity
      return t("next shop has a free {{rarity}} Joker", { rarity: t(effect.rarity) })
    case "free-joker-edition":
      draft.freeJokerEdition = effect.edition
      return t("next shop Joker is free and {{edition}}", { edition: t(effect.edition) })
    case "hand-size-next":
      draft.nextHandSizeBonus += effect.amount
      return t("+{{amount}} hand size next round", { amount: effect.amount })
    case "free-pack":
      return t(
        "free {{mega}}{{packKind}} Pack next shop",
        { mega: effect.mega ? t("Mega ") : "", packKind: t(effect.packKind) },
      )
    case "reroll-boss":
      return t("Boss Blind rerolled")
    case "money-after-boss":
      return t("+${{amount}} after defeating the Boss", { amount: effect.amount })
    case "upgrade-hand":
      return t("poker hand upgraded {{levels}} level(s)", { levels: effect.levels })
    case "copy-next-tag":
      return t("next Tag is copied")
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
  if (!boss || bossSuppressed(state)) return false
  switch (boss.kind) {
    case "debuff-suit":
      return card.suit === boss.suit
    case "debuff-face":
      return FACE_RANKS.has(card.rank)
    case "clear-by-sell":
      // Every card is debuffed until a Joker is sold.
      return true
    default:
      return false
  }
}

/** Bosses that shut off a Joker for a hand: Crimson Heart picks one at random. */
function bossDisabledJoker(boss: BossEffect | undefined): JokerCard | undefined {
  if (!boss || boss.kind !== "joker-disabled" || bossSuppressed(state)) return undefined
  if (state.jokers.length === 0) return undefined
  return state.jokers[Math.floor(Math.random() * state.jokers.length)]
}

/**
 * Checks the active Boss Blind's play restriction. Returns an error message when
 * the play should be refused, or undefined when it is allowed.
 */
function bossPlayError(boss: BossEffect | undefined, cards: PlayingCard[], handName: string, state: BalatroState): string | undefined {
  if (!boss || bossSuppressed(state)) return undefined
  switch (boss.kind) {
    case "require-exact-cards":
      if (cards.length !== boss.count) return t(
        "{{blind}}: must play exactly {{count}} cards",
        { blind: t(String(state.blinds[state.currentBlindIndex]?.name)), count: boss.count },
      )
      return undefined
    case "no-repeat-hand":
      if (state.bossHandsPlayed.includes(handName)) return t(
        "{{blind}}: {{hand}} was already played this round",
        { blind: t(String(state.blinds[state.currentBlindIndex]?.name)), hand: t(handName) },
      )
      return undefined
    case "one-hand-type":
      if (state.bossOnlyHand && state.bossOnlyHand !== handName) {
        return t(
          "{{blind}}: only {{hand}} is allowed this round",
          { blind: t(String(state.blinds[state.currentBlindIndex]?.name)), hand: t(state.bossOnlyHand) },
        )
      }
      return undefined
    default:
      return undefined
  }
}

/** Applies round-setup Boss effects when a blind is selected. */
function applyBossSetup(draft: BalatroState, boss: BossEffect | undefined) {
  if (!boss || bossSuppressed(draft) || boss.kind !== "joker-flip") return
  // Amber Acorn shuffles the Joker row so slot order stops matching intent.
  const shuffled = [...draft.jokers]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const card = shuffled[i]!
    shuffled[i] = shuffled[j]!
    shuffled[j] = card
  }
  draft.jokers = shuffled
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
    const run: BalatroSave = JSON.parse(JSON.stringify(save))
    const upgradeLegacyCreditCard = (joker: JokerCard) => {
      if (joker.name === "Credit Card" && joker.effect?.kind === "round-money") joker.effect = { kind: "debt-limit", amount: 20 }
    }
    run.jokers.forEach(upgradeLegacyCreditCard)
    for (const item of [...run.shopItems, ...(run.activePack?.options ?? [])]) if (item.joker) upgradeLegacyCreditCard(item.joker)
    setState({ ...createInitialState(), ...run })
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
        draft.maxAnte = 8
        draft.round = 1
        draft.sortMode = "rank"
        draft.rerollCost = 5
        draft.money = baseMoney
        draft.score = 0
        draft.handsLeft = maxHands
        draft.maxHands = maxHands
        draft.discardsLeft = maxDiscards
        draft.maxDiscards = maxDiscards
        draft.roundHands = maxHands
        draft.roundDiscards = maxDiscards
        draft.jokerSlots = jokerSlots
        draft.consumableSlots = consumableSlots
        draft.handSize = handSize
        draft.blinds = createBlinds(1)
        draft.currentBlindIndex = 0
        draft.targetScore = draft.blinds[0].target
        draft.hand = []
        draft.fullDeck = createFullDeck(deckId)
        draft.deckRemaining = [...draft.fullDeck]
        draft.jokers = createStarterJokers()
        draft.consumables = createStarterConsumables(deckId)
        draft.tags = []
        draft.skips = 0
        draft.unusedDiscards = 0
        draft.handsPlayed = 0
        draft.discardsUsed = 0
        draft.jacksDiscarded = 0
        draft.planetsUsed = []
        draft.bossDisabled = false
        draft.mrBonesUsed = false
        draft.roundsSinceShop = 0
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
        retargetJokers(draft)
      }),
    )
    const deckName = deck?.name ?? deckId
    const stake = STAKES.find((s) => s.id === stakeId)?.name ?? stakeId
    pushMessage("dealer", formatLog(t(
      "New Run started — **{{deck}}** · **{{stake}}**",
      { deck: t(deckName), stake: t(stake) },
    )))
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
        // Boss suppression only lasts while the Boss Blind is up (Luchador / Mr. Bones).
        if (blind.kind !== "boss") draft.bossDisabled = false
        draft.score = 0
        draft.targetScore = blind.target
        const limits = resolveLimits(draft)
        draft.handsLeft = limits.hands
        draft.discardsLeft = limits.discards
        if (blind.kind === "boss") {
          draft.bossHandsPlayed = []
          draft.bossOnlyHand = undefined
          applyBossSetup(draft, blind.effect)
        }
        // Jokers that fire when a Blind is selected.
        hookLogs = runJokerHooks(draft, "blind-select")
        draft.roundHands = draft.handsLeft
        draft.roundDiscards = draft.discardsLeft
        draft.deckRemaining = shuffleCards(draft.fullDeck.map((card) => ({ ...card, effects: [...card.effects] })))
        draft.hand = []
        draft.jacksDiscarded = 0
        draft.mrBonesUsed = false
        drawOrder = drawUpToHandSize(draft)
      }),
    )
    const blind = state.blinds[state.currentBlindIndex]
    if (!blind) return
    pushDivider(t("Ante {{ante}}/{{max}} · {{blind}}", { ante: state.ante, max: state.maxAnte, blind: t(blind.name) }))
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
      formatLog(
        t("Skipped **{{blind}}**{{rest}}", {
          blind: t(blind.name),
          rest: tag
            ? t(" → gained Tag: **{{tag}}** ({{description}}){{effect}}", {
                tag: t(tag.name),
                description: t(tag.description),
                effect,
              })
            : "",
        }),
      ),
    )
    return true
  },

  /** Director's Cut / Retcon: swaps the Boss Blind for a different one for $10. */
  rerollBoss(price = 10): { ok: boolean; reason?: string } {
    if (state.phase !== "blinds") return { ok: false, reason: t("Blinds are already locked in") }
    // The original only reveals the Boss once the Small and Big Blinds are done.
    if (state.currentBlindIndex !== 2) return { ok: false, reason: t("Boss Blind is not up yet") }
    if (state.bossRerolls === 0) return { ok: false, reason: t("Needs Director's Cut") }
    if (state.bossRerolls > 0 && state.bossRerollsUsed >= state.bossRerolls) {
      return { ok: false, reason: t("No Boss rerolls left this Ante") }
    }
    if (!canSpend(state, price)) return { ok: false, reason: t("Need ${{cost}}", { cost: price }) }
    const current = state.blinds.find((blind) => blind.kind === "boss")
    if (!current) return { ok: false, reason: t("No Boss Blind") }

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
    pushMessage("dealer", formatLog(t(
      "Rerolled Boss Blind → **{{blind}}** (-${{price}}) · Money: **${{money}}**",
      { blind: t(nextName), price: price, money: state.money },
    )))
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
    // Cerulean Bell forces the first card to stay selected.
    const forced = isForcedSelect()
    setState("cardSelect", {
      mode,
      selectedIds: forced ? [state.hand[0]!.id] : [],
      cursor: 0,
    })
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
    // Cerulean Bell locks the forced card in place: it can never be deselected.
    if (isForcedSelect() && entry.id === state.hand[0]?.id && sel.selectedIds.includes(entry.id)) return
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
    if (state.animating) return { ok: false, error: t("Animation in progress") }
    if (state.phase !== "playing") return { ok: false, error: t("Not in a blind") }
    if (state.handsLeft <= 0) return { ok: false, error: t("No hands remaining") }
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

    pushMessage("user", t(
      "/play {{cards}} · {{name}}",
      { cards: played.map(cardLabel).join(" "), name: t(handEval.name) },
    ))

    const firstHandOfRound = state.handsPlayed === 0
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
          draft.fullDeck = draft.fullDeck.filter((c) => !shatteredIds.has(c.id))
        }
        // Blue Seal: create the Planet for the played hand (if there is room).
        for (let i = 0; i < blueSeals; i++) {
          if (draft.consumables.length >= resolveLimits(draft).consumableSlots) break
          const target = PLANET_NAME_BY_HAND[handEval.name]
          const planet = target ? CONSUMABLE_POOL.find((item) => item.name === target) : undefined
          if (!planet) break
          draft.consumables.push({ ...planet, id: `${planet.id}-blue-${Date.now()}-${i}` })
        }
        // Permanent card edits from Hiker / Midas Mask / Vampire.
        commitCardChanges(draft, handEval.pending)
        // Growth Jokers update once per hand played.
        updateJokersOnHandPlayed(draft, handEval.name, played)
        // Seltzer retriggers for a limited number of hands, then disappears.
        for (const joker of draft.jokers) {
          if (joker.effect?.kind !== "retrigger-plays") continue
          const left = (joker.scaling ?? joker.effect.count) - 1
          joker.scaling = left
        }
        draft.jokers = draft.jokers.filter(
          (joker) => joker.effect?.kind !== "retrigger-plays" || (joker.scaling ?? 0) > 0,
        )
        // Scoring-event Jokers that create cards or pay out.
        applyJokerScoringEvents(draft, handEval.name, played, firstHandOfRound, boss)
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
            case "ox": {
              if (handEval.name === mostPlayedHand()) draft.money = 0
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
          const interest = greenDeck ? 0 : Math.min(Math.floor(draft.interestCap / 5), Math.max(0, Math.floor(draft.money / 5)))
          // Cash-out Tags (e.g. Investment) trigger when the Boss dies.
          const tagBonus = applyTagsOnCashOut(draft)
          const total = blindReward + handsBonus + discardsBonus + interest + tagBonus.money
          draft.money += blindReward + handsBonus + discardsBonus + interest
          cashOutSummary = { blindReward, handsBonus, discardsBonus, interest, total }
          if (tagBonus.logs.length > 0) cashOutSummary.tagLogs = tagBonus.logs
          // Jokers that fire at the end of a round.
          const roundEndLogs = runJokerHooks(draft, "round-end")
          // Per-round decay (Popcorn, Turtle Bean, Rent) runs after payouts.
          roundEndLogs.push(...decayJokersOnRoundEnd(draft))
          // Rocket grows its payout every time a Boss Blind falls.
          if (blind?.kind === "boss") {
            for (const joker of draft.jokers) {
              if (joker.effect?.kind === "money-per-round-scaling") joker.scaling = (joker.scaling ?? 0) + joker.effect.increase
              if (joker.effect?.kind === "xmult-per-sold") joker.xScaling = 1
              if (joker.effect?.kind === "xmult-per-jack") {
                joker.xScaling = 1
                draft.jacksDiscarded = 0
              }
            }
          }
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
                description: t(
                  "{{description}} · Free ({{rarity}} Tag)",
                  { description: t(pick.description), rarity: t(rarity) },
                ),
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
          // Mr. Bones survives one losing hand at 25% of the target, then play
          // simply ends: the Blind counts as defeated and the shop opens.
          const bones = draft.jokers.find((entry) => entry.effect?.kind === "prevent-death")
          if (bones && !draft.mrBonesUsed && draft.score >= draft.targetScore * 0.25) {
            draft.mrBonesUsed = true
            draft.jokers = draft.jokers.filter((entry) => entry !== bones)
            const blind = draft.blinds[draft.currentBlindIndex]
            if (blind) blind.status = "defeated"
            draft.phase = "shop"
            draft.rerollCost = 5
            draft.shopItems = createShopItems(shopSeed++, shopConfigFor(draft))
          } else {
            draft.phase = "gameover"
            ended = true
          }
        }
        if (draft.phase === "playing") drawUpToHandSize(draft)
        else resetRoundPiles(draft)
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
    if (goldSealMoney > 0) notices.push(t("Gold Seal +${{goldSealMoney}}", { goldSealMoney: goldSealMoney }))
    if (shattered.length > 0) notices.push(t(
      "Glass shattered: {{cards}}",
      { cards: shattered.map(cardLabel).join(" ") },
    ))
    const full = notices.length > 0 ? `${result}\n\n*${notices.join(" · ")}*` : result
    if (!cashOutSummary) {
      await streamMessages({ steps: revealSteps(full), final: full, follow: after })
      if (phase === "playing") await streamNewHand()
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
    if (state.animating) return { ok: false, error: t("Animation in progress") }
    if (state.phase !== "playing") return { ok: false, error: t("Not in a blind") }
    if (state.discardsLeft <= 0) return { ok: false, error: t("No discards remaining") }
    const picked = pickCards(indices, state.hand.length, "discard")
    if ("error" in picked) return { ok: false, error: picked.error }
    const unique = picked.indices

    const discarded = unique.map((i) => state.hand[i - 1])
    const discardedIds = new Set(discarded.map((c) => c.id))
    pushMessage("user", t("/discard {{cards}}", { cards: discarded.map(cardLabel).join(" ") }))

    let purpleSeals = 0
    let hookLogs: string[] = []
    const firstDiscard = state.discardsUsed === 0
    setState(
      produce((draft) => {
        draft.cardSelect = undefined
        draft.discardsLeft -= 1
        draft.discardsUsed += 1
        if (firstDiscard) draft.handsPlayed
        // Growth Jokers gain a stack for each discard.
        for (const joker of draft.jokers) {
          const effect = joker.effect
          if (!effect) continue
          if (effect.kind === "growth-on-discard") {
            joker.scaling = (joker.scaling ?? 0) + effect.perDiscard
          } else if (effect.kind === "mult-growth-hand-discard") {
            joker.scaling = (joker.scaling ?? 0) + effect.onDiscard
          } else if (effect.kind === "xmult-decay-per-discard") {
            joker.xScaling = Math.round(Math.max(1, (joker.xScaling ?? effect.start) - effect.decay) * 100) / 100
          } else if (effect.kind === "chips-growth-suit-discard" && joker.trackedSuit) {
            const count = discarded.filter((card) => card.suit === joker.trackedSuit).length
            if (count > 0) joker.scaling = (joker.scaling ?? 0) + effect.perCard * count
          } else if (effect.kind === "xmult-per-jack") {
            const jacks = discarded.filter((card) => card.rank === "J").length
            if (jacks > 0) {
              draft.jacksDiscarded += jacks
              joker.xScaling = Math.round((1 + effect.perJack * draft.jacksDiscarded) * 100) / 100
            }
          } else if (effect.kind === "xmult-per-discards") {
            if (draft.discardsUsed % effect.every === 0) {
              joker.xScaling = Math.round((joker.xScaling ?? 1) * (1 + effect.value) * 100) / 100
            }
          } else if (effect.kind === "trading-card" && firstDiscard && discarded.length === 1) {
            draft.money += 3
            draft.fullDeck = draft.fullDeck.filter((card) => card.id !== discarded[0]!.id)
            draft.deckRemaining = draft.deckRemaining.filter((card) => card.id !== discarded[0]!.id)
          } else if (effect.kind === "money-discard-rank" && joker.trackedRank) {
            const count = discarded.filter((card) => card.rank === joker.trackedRank).length
            if (count > 0) {
              draft.money += effect.dollars * count
            }
          }
        }
        hookLogs = runJokerHooks(draft, "discard", {
          faceCount: discarded.filter((card) => FACE_RANKS.has(card.rank)).length,
        })
        // Purple Seal: create a Tarot when this card is discarded (if there is room).
        purpleSeals = discarded.filter((card) => sealKind(card).startsWith("purple")).length
        for (let i = 0; i < purpleSeals; i++) {
          if (draft.consumables.length >= resolveLimits(draft).consumableSlots) break
          const tarot = CONSUMABLE_POOL[Math.floor(Math.random() * CONSUMABLE_POOL.length)]!
          draft.consumables.push({ ...tarot, id: `${tarot.id}-purple-${draft.discardsLeft}-${i}` })
        }
        draft.hand = draft.hand.filter((c) => !discardedIds.has(c.id))
        drawUpToHandSize(draft)
      }),
    )
    const sealNote = purpleSeals > 0 ? t(" · Purple Seal → +{{count}} Tarot", { count: purpleSeals }) : ""
    const hookNote = hookLogs.length > 0 ? ` · ${hookLogs.join(" · ")}` : ""
    pushMessage("dealer", formatDiscardResult(discarded, state.discardsLeft) + sealNote + hookNote)
    await streamNewHand()
    return { ok: true }
  },

  preview(indices: number[], verb: "play" | "discard") {
    if (verb === "discard" && state.discardsLeft <= 0) return { error: t("No discards remaining") }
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
    if (state.phase !== "shop") return { ok: false, reason: t("Shop is not open") }
    const items = state.shopItems.filter((item) => !item.sold)
    const unique = [...new Set(indices)].filter((i) => i >= 1 && i <= items.length)
    if (unique.length === 0) return { ok: false, reason: t("Select 1 to {{length}}", { length: items.length }) }
    let result: { ok: boolean; openedPack?: boolean; reason?: string } = {
      ok: false,
      reason: t("Nothing bought"),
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
    if (!item) return { ok: false, reason: t("Item not found") }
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
          draft.fullDeck.push({ ...target.playingCard, id: `${target.playingCard.id}-deck-${Date.now()}` })
          growOnCardAdded(draft)
        } else if (target.kind === "voucher" && target.voucher) {
          voucherLog = applyVoucher(draft, target.voucher, target.name)
          if (!draft.boughtVouchers.includes(target.name)) draft.boughtVouchers.push(target.name)
        } else if (target.kind === "booster" && target.packKind) {
          const tempHand =
            target.packKind === "Arcana" || target.packKind === "Spectral"
              ? sortCards(
                  shuffleCards(createDeck())
                    .slice(0, 8)
                    .map((card, index) => ({ ...card, id: `${target.id}-temp-${index}` })),
                  draft.sortMode,
                )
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
          runJokerHooks(draft, "pack-open")
        }
      }),
    )

    const base = t("Bought **{{name}}** (-${{paid}})", { name: t(item.name), paid: paid })
    const bought = voucherLog ? t("{{bought}} · {{voucher}}", { bought: base, voucher: voucherLog }) : base
    pushMessage("dealer", formatLog(t("{{bought}} · Money: **${{money}}**", { bought: bought, money: state.money })))
    setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    return { ok: true, openedPack }
  },

  rerollShop(): { ok: boolean; reason?: string } {
    // D6 Tag and Chaos the Clown make a reroll free without raising the price.
    const chaos = state.jokers.some((joker) => joker.effect?.kind === "one-free-reroll")
    const free = state.rerollFree || chaos
    // Reroll Surplus / Glut permanently discount every reroll.
    const base = Math.max(0, state.rerollCost - state.rerollDiscount)
    const cost = free ? 0 : base
    if (!canSpend(state, cost)) return { ok: false, reason: t("Need ${{cost}}", { cost: cost }) }
    setState(
      produce((draft) => {
        draft.money -= cost
        draft.rerollFree = false
        // Chaos the Clown is spent once its free reroll is used.
        if (chaos) {
          draft.jokers = draft.jokers.filter((joker) => joker.effect?.kind !== "one-free-reroll")
        }
        // The free reroll leaves the price where the shop opened it.
        if (!free) draft.rerollCost += 1
        for (const joker of draft.jokers) {
          if (joker.effect?.kind === "mult-per-reroll") {
            joker.scaling = (joker.scaling ?? 0) + joker.effect.perReroll
          }
        }
        runJokerHooks(draft, "shop-reroll")
        const refreshed = createShopItems(shopSeed++, shopConfigFor(draft))
        const kept = draft.shopItems.filter((i) => i.section !== "card")
        draft.shopItems = [...refreshed.filter((i) => i.section === "card"), ...kept]
      }),
    )
    const label = cost === 0 ? t("Rerolled Shop (free)") : t("Rerolled Shop (-${{cost}})", { cost: cost })
    pushMessage("dealer", formatLog(t("{{bought}} · Money: **${{money}}**", { bought: label, money: state.money })))
    setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    return { ok: true }
  },

  nextRoundFromShop() {
    setState(
      produce((draft) => {
        draft.activePack = undefined
        draft.discardsUsed = 0
        draft.bossDisabled = false
        draft.nextHandSizeBonus = 0
        runJokerHooks(draft, "shop-exit")
        retargetJokers(draft)
        // After Endless the next Ante's blinds are already built while the current blind is still
        // "current"; /next then only reveals them instead of skipping past Small Blind.
        if (draft.blinds[draft.currentBlindIndex]?.status !== "current") {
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
        }
        draft.phase = "blinds"
      }),
    )
  },

  /** Victory: carry the same run into Ante 9+ instead of ending it. */
  endlessMode() {
    if (state.phase !== "victory") return { ok: false, reason: t("Run is over") }
    setState(
      produce((draft) => {
        draft.maxAnte += 8
        draft.phase = "shop"
        draft.round += 1
        draft.ante += 1
        draft.currentBlindIndex = 0
        draft.blinds = createBlinds(draft.ante)
        draft.targetScore = draft.blinds[0]!.target
        draft.discardsUsed = 0
        draft.bossDisabled = false
        draft.bossRerollsUsed = 0
        draft.rerollCost = 5
        draft.shopItems = createShopItems(shopSeed++, shopConfigFor(draft))
      }),
    )
    pushDivider(t("Ante {{ante}}/{{max}} · Endless", { ante: state.ante, max: state.maxAnte }))
    return { ok: true }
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
    let effectLog: string | undefined
    let hookLogs: string[] = []
    setState(
      produce((draft) => {
        if (!draft.activePack) return
        if (opt.kind === "joker" && opt.joker && draft.jokers.length < resolveLimits(draft).jokerSlots) {
          draft.jokers.push(opt.joker)
        } else if (opt.kind === "playing_card" && opt.playingCard) {
          // Standard packs add the chosen card straight into the deck.
          draft.deckRemaining.push({ ...opt.playingCard, id: `${opt.playingCard.id}-${Date.now()}` })
          draft.fullDeck.push({ ...opt.playingCard, id: `${opt.playingCard.id}-deck-${Date.now()}` })
          growOnCardAdded(draft)
        } else if (opt.consumable) {
          // Tarot, Planet and Spectral picks are used immediately inside the pack.
          effectLog = applyConsumableEffect(
            draft,
            opt.consumable.effect,
            targetCardIds ?? [],
            opt.consumable.name,
            draft.activePack.tempHand,
          )
          hookLogs = runJokerHooks(draft, "consumable-used")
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

    const suffix = targetCardIds?.length ? t(" on {{length}} card(s)", { length: targetCardIds.length }) : ""
    const log = effectLog ? ` · ${effectLog}` : opt.consumable ? ` (${t(opt.description)})` : ""
    const hookNote = hookLogs.length > 0 ? ` · ${hookLogs.join(" · ")}` : ""
    pushMessage("dealer", formatLog(t("Pack: used/took **{{name}}**{{suffix}}", { name: itemName(opt), suffix: suffix }) + log + hookNote))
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
    pushMessage("dealer", formatLog(t(
      "Skipped **{{blind}}**{{rest}}",
      { blind: t(name), rest: hookLogs.length > 0 ? ` · ${hookLogs.join(" · ")}` : "" },
    )))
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
    if (!joker || joker.eternal) return
    // Invisible Joker only duplicates after two full rounds.
    if (joker.effect?.kind === "duplicate-on-sell" && (joker.roundsHeld ?? 0) < 2) return
    let log: string | undefined
    setState(
      produce((draft) => {
        draft.jokers.splice(index, 1)
        draft.money += joker.sellValue
        const effect = joker.effect
        if (!effect) return
        switch (effect.kind) {
          case "disable-boss-on-sell":
            draft.bossDisabled = true
            log = t("Boss Blind disabled")
            break
          case "create-tag-on-sell": {
            const tag = TAG_POOL.find((entry) => entry.name === effect.tag)
            if (tag) {
              draft.tags.push({ ...tag, triggered: false })
              log = t("gained {{tag}}", { tag: t(tag.name) })
            }
            break
          }
          case "duplicate-on-sell": {
            if (draft.jokers.length >= resolveLimits(draft).jokerSlots || draft.jokers.length === 0) break
            const pick = draft.jokers[Math.floor(Math.random() * draft.jokers.length)]!
            draft.jokers.push({
              ...pick,
              id: `${pick.id}-copy-${Date.now()}`,
              hooks: pick.hooks ? [...pick.hooks] : undefined,
            })
            log = t("duplicated {{item}}", { item: t(pick.name) })
            break
          }
          case "xmult-per-sold":
            break
          default:
            break
        }
        // Campfire grows whenever any card is sold.
        for (const other of draft.jokers) {
          if (other.effect?.kind === "xmult-per-sold") {
            other.xScaling = Math.round(((other.xScaling ?? 1) + other.effect.perSold) * 100) / 100
          }
        }
        // Verdant Leaf lifts once any Joker is sold.
        if (draft.blinds[draft.currentBlindIndex]?.effect?.kind === "clear-by-sell") {
          draft.bossDisabled = true
        }
        runJokerHooks(draft, "joker-sold")
      }),
    )
    pushMessage(
      "dealer",
      formatLog(t(
        "Sold Joker **{{name}}** (+${{sellValue}}){{log}} · Money: **${{money}}**",
        { name: t(joker.name), sellValue: joker.sellValue, log: log ? ` · ${log}` : "", money: state.money },
      )),
    )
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
    pushMessage("dealer", formatLog(t(
      "Used **{{name}}**{{log}}{{hookNote}}",
      { name: t(used.name), log: log ? ` · ${log}` : ` (${t(used.description)})`, hookNote: hookNote },
    )))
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
    pushMessage("dealer", formatLog(t(
      "Sold **{{name}}** (+${{sellValue}}) · Money: **${{money}}**",
      { name: t(item.name), sellValue: item.sellValue, money: state.money },
    )))
    if (state.phase === "shop") {
      setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    }
  },
}

export function cardLabel(card: PlayingCard): string {
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`
}
