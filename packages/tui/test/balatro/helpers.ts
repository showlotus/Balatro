import { balatroStore, setInstantReveal } from "../../src/feature-plugins/game/balatro/store"
import { syncCardEffects } from "../../src/feature-plugins/game/balatro/data"
import type { BalatroState, JokerCard, PlayingCard, Rank, Suit } from "../../src/feature-plugins/game/balatro/types"

// Scoring is synchronous in tests; the reveal animation would otherwise wait on timers.
setInstantReveal(true)

const RANK_CHIPS: Record<Rank, number> = {
  A: 11,
  K: 10,
  Q: 10,
  J: 10,
  "10": 10,
  "9": 9,
  "8": 8,
  "7": 7,
  "6": 6,
  "5": 5,
  "4": 4,
  "3": 3,
  "2": 2,
}

let seq = 0

/** Builds a playing card with a unique id, optionally enhanced / editioned / sealed. */
export function card(
  rank: Rank,
  suit: Suit,
  extra: { enhancement?: string; edition?: string; seal?: string } = {},
): PlayingCard {
  return syncCardEffects({ id: `test-card-${seq++}`, rank, suit, chips: RANK_CHIPS[rank], effects: [], ...extra })
}

/** Builds several cards from compact "AS KH" notation. */
export function cards(notation: string): PlayingCard[] {
  return notation.split(/\s+/).map((token) => {
    const suit = token.slice(-1) as Suit
    const rank = token.slice(0, -1) as Rank
    return card(rank, suit)
  })
}

/** Builds a Joker that carries only the given effect (and optional hooks/scaling). */
export function joker(
  name: string,
  effect: JokerCard["effect"],
  extra: Partial<JokerCard> = {},
): JokerCard {
  return { id: `test-joker-${seq++}`, name, rarity: "Common", description: name, sellValue: 2, effect, ...extra }
}

/**
 * Clones the live store state so a test can mutate it freely.
 * Solid stores reject direct top-level assignment, so write changes back with
 * `balatroStore.restore(state)` rather than mutating the live state object.
 */
export function snapshot(): BalatroState {
  return JSON.parse(JSON.stringify(balatroStore.snapshot())) as BalatroState
}

/**
 * Puts the store into a mid-round "playing" state with the given hand and Jokers.
 * Returns the state that was restored, so tests can assert on it after an action.
 */
export function startPlaying(input: {
  hand: PlayingCard[]
  jokers?: JokerCard[]
  held?: PlayingCard[]
  money?: number
  handsLeft?: number
  discardsLeft?: number
  deck?: PlayingCard[]
  deckId?: string
  stakeId?: string
  target?: number
  consumables?: BalatroState["consumables"]
  consumableSlots?: number
  phase?: BalatroState["phase"]
}): BalatroState {
  balatroStore.startNewRun(input.deckId ?? "red", input.stakeId ?? "white")
  const state = snapshot()
  state.phase = input.phase ?? "playing"
  state.currentBlindIndex = 0
  state.score = 0
  state.targetScore = input.target ?? 999_999
  state.handsLeft = input.handsLeft ?? 4
  state.discardsLeft = input.discardsLeft ?? 3
  state.money = input.money ?? 10
  state.blinds = [
    { kind: "small", name: "Small Blind", target: input.target ?? 999_999, reward: 3, status: "current" },
    { kind: "big", name: "Big Blind", target: 1, reward: 4, status: "upcoming" },
    { kind: "boss", name: "Boss", target: 1, reward: 5, status: "upcoming" },
  ]
  state.hand = input.hand
  state.deckRemaining = input.deck ?? []
  state.jokers = input.jokers ?? []
  state.consumables = input.consumables ?? []
  state.consumableSlots = input.consumableSlots ?? 5
  balatroStore.restore(state)
  return state
}

/** Puts the store into the Blind-select phase so `selectCurrentBlind` can be exercised. */
export function startBlindSelect(input: { jokers?: JokerCard[]; deck?: PlayingCard[]; boss?: BalatroState["blinds"][number] }) {
  balatroStore.startNewRun("red", "white")
  const state = snapshot()
  state.phase = "blinds"
  state.currentBlindIndex = input.boss ? 2 : 0
  state.blinds = [
    { kind: "small", name: "Small Blind", target: 300, reward: 3, status: "current" },
    { kind: "big", name: "Big Blind", target: 450, reward: 4, status: "upcoming" },
    input.boss ?? { kind: "boss", name: "Boss", target: 600, reward: 5, status: "upcoming" },
  ]
  state.jokers = input.jokers ?? []
  state.deckRemaining = input.deck ?? []
  balatroStore.restore(state)
  return state
}

/**
 * Plays the first `playCount` cards of the hand (all of them by default) and
 * returns the resulting score. Cards beyond `playCount` stay in hand, which is
 * what held-card effects like Steel and Baron check.
 */
export function previewScore(
  hand: PlayingCard[],
  jokers: JokerCard[] = [],
  extra: Partial<Parameters<typeof startPlaying>[0]> & { playCount?: number } = {},
) {
  const { playCount = hand.length, ...stateExtra } = extra
  startPlaying({ hand, jokers, ...stateExtra })
  const result = balatroStore.preview(
    Array.from({ length: playCount }, (_, index) => index + 1),
    "play",
  )
  if ("error" in result) throw new Error(`preview failed: ${result.error}`)
  return result.score!
}

/** Uses the consumable in slot 0 with the given target card ids. */
export function useConsumable(targetIds?: string[]) {
  return balatroStore.useConsumable(0, targetIds)
}
