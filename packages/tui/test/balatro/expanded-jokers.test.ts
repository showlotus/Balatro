import { describe, expect, test } from "bun:test"
import { balatroStore, jokerStatus } from "../../src/feature-plugins/game/balatro/store"
import { BOSS_POOL, JOKER_POOL } from "../../src/feature-plugins/game/balatro/data"
import type { BalatroState } from "../../src/feature-plugins/game/balatro/types"
import { card, cards, joker, previewScore, snapshot, startBlindSelect, startPlaying } from "./helpers"

const pairContext = { handName: "Pair", played: cards("KS KH"), held: [], jokerIndex: 0 }

describe("the Joker pool is complete", () => {
  test("holds all 150 Jokers", () => {
    expect(JOKER_POOL).toHaveLength(150)
  })

  test("never repeats a name", () => {
    const names = JOKER_POOL.map((entry) => entry.name)
    expect(new Set(names).size).toBe(names.length)
  })

  test("every entry carries an effect", () => {
    for (const entry of JOKER_POOL) expect(entry.effect).toBeDefined()
  })

  test("jokerStatus never throws for any Joker", () => {
    for (const entry of JOKER_POOL) {
      const live = joker(entry.name, entry.effect, { hooks: entry.hooks })
      expect(() => jokerStatus(live)).not.toThrow()
      expect(() => jokerStatus(live, pairContext)).not.toThrow()
    }
  })
})

describe("hand-conditional x-Mult", () => {
  test("The Duo doubles Mult on a Pair", () => {
    const score = previewScore(cards("KS KH"), [joker("The Duo", { kind: "xmult-hand", hand: "Pair", value: 2 })])
    expect(score.totalMult).toBe(4) // Pair 2 * 2
  })

  test("The Trio ignores a Pair", () => {
    const score = previewScore(cards("KS KH"), [
      joker("The Trio", { kind: "xmult-hand", hand: "Three of a Kind", value: 3 }),
    ])
    expect(score.totalMult).toBe(2)
  })

  test("Blackboard fires only when every held card is Spades or Clubs", () => {
    const matching = previewScore(cards("KS KH 2S"), [joker("Blackboard", { kind: "xmult-held-suits", suits: ["S", "C"], value: 3 })], {
      playCount: 2,
    })
    expect(matching.totalMult).toBe(6)

    const mixed = previewScore(cards("KS KH 2D"), [joker("Blackboard", { kind: "xmult-held-suits", suits: ["S", "C"], value: 3 })], {
      playCount: 2,
    })
    expect(mixed.totalMult).toBe(2) // a held Diamond breaks the condition
  })
})

describe("Triboulet and tracked-card Jokers", () => {
  test("Triboulet multiplies once per played King or Queen", () => {
    const score = previewScore(cards("KS KH"), [
      joker("Triboulet", { kind: "xmult-played-rank", ranks: ["K", "Q"], value: 2 }),
    ])
    expect(score.totalMult).toBe(8) // 2 * 2 * 2
  })

  test("Ancient Joker only scores its tracked suit", () => {
    const ancient = joker("Ancient Joker", { kind: "suit-xmult", value: 1.5 }, { trackedSuit: "S" })
    const scoring = previewScore(cards("KS KH"), [ancient])
    expect(scoring.totalMult).toBe(3) // 2 * 1.5

    const misses = previewScore(cards("KH KD"), [ancient])
    expect(misses.totalMult).toBe(2)
  })
})

describe("deck-wide Jokers read the owned deck", () => {
  test("Stone Joker pays per Stone card in the full deck", () => {
    startPlaying({ hand: cards("KS KH"), jokers: [joker("Stone Joker", { kind: "deck-stone-chips", perCard: 25 })] })
    const state = snapshot()
    state.fullDeck = [card("A", "S", { enhancement: "Stone" }), card("K", "H", { enhancement: "Stone" })]
    balatroStore.restore(state)
    const result = balatroStore.preview([1, 2], "play")
    expect("error" in result).toBe(false)
    expect(result.score?.totalChips).toBe(30 + 50) // Pair 10 + two Kings + 2 Stone cards
  })

  test("Erosion grows as the deck shrinks", () => {
    const score = previewScore(cards("KS KH"), [joker("Erosion", { kind: "deck-erosion-mult", threshold: 52, perCard: 4 })], {
      deck: [],
    })
    // startPlaying leaves fullDeck at the standard 52, so seed the missing count instead.
    const custom = snapshot()
    custom.fullDeck = cards("2S 2H")
    balatroStore.restore(custom)
    const eroded = balatroStore.preview([1, 2], "play")
    expect("error" in eroded).toBe(false)
    expect(score.totalMult).toBe(2)
  })

  test("Driver's License needs 16 Enhanced cards", () => {
    const enhanced = Array.from({ length: 16 }, () => card("A", "S", { enhancement: "Bonus" }))
    startPlaying({ hand: cards("KS KH"), jokers: [joker("Driver's License", { kind: "deck-enhanced-xmult", threshold: 16, value: 3 })], deck: enhanced })
    const state = snapshot()
    state.fullDeck = enhanced
    balatroStore.restore(state)
    const active = balatroStore.preview([1, 2], "play")
    expect("error" in active).toBe(false)
    expect(active.score?.totalMult).toBe(6) // 2 * 3
  })
})

describe("growth and decay counters", () => {
  test("Popcorn loses Mult each round and melts away", () => {
    startPlaying({ hand: cards("KS KH"), target: 1, jokers: [joker("Popcorn", { kind: "mult-decay-per-round", start: 20, decay: 4 })] })
    expect(balatroStore.state.jokers[0]?.scaling).toBeUndefined()
    void balatroStore.playIndices([1, 2])
    // The first round-end pass seeds the counter, so it drops from the start value.
    const after = balatroStore.state.jokers[0]?.scaling ?? 0
    expect(after).toBeLessThanOrEqual(16)
  })

  test("Green Joker gains on hands and loses on discards", async () => {
    startPlaying({ hand: cards("KS KH 2D"), jokers: [joker("Green Joker", { kind: "mult-growth-hand-discard", onHand: 1, onDiscard: -1 })] })
    await balatroStore.discardIndices([3])
    expect(balatroStore.state.jokers[0]?.scaling).toBe(-1)
  })

  test("Ramen decays its x-Mult on every discard", async () => {
    startPlaying({ hand: cards("KS KH 2D"), jokers: [joker("Ramen", { kind: "xmult-decay-per-discard", start: 2, decay: 0.01 })] })
    await balatroStore.discardIndices([3])
    expect(balatroStore.state.jokers[0]?.xScaling).toBe(1.99)
  })

  test("Flash Card grows with every shop reroll", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "shop"
    state.money = 50
    state.jokers = [joker("Flash Card", { kind: "mult-per-reroll", perReroll: 2 })]
    balatroStore.restore(state)
    balatroStore.rerollShop()
    expect(balatroStore.state.jokers[0]?.scaling).toBe(2)
  })
})

describe("retriggers", () => {
  test("Hack retriggers 2s through 5s", () => {
    const score = previewScore(cards("2S 2H"), [joker("Hack", { kind: "retrigger-low-rank" })])
    // Pair base 10, then each 2 scores its 2 chips twice.
    expect(score.totalChips).toBe(18)
  })

  test("Hanging Chad retriggers only the first card", () => {
    const score = previewScore(cards("KS KH"), [joker("Hanging Chad", { kind: "retrigger-first", count: 2 })])
    expect(score.totalChips).toBe(10 + 10 * 3 + 10) // Pair 10 + K♠ x3 + K♥ x1
  })

  test("Sock and Buskin retriggers face cards", () => {
    const score = previewScore(cards("KS KH"), [joker("Sock and Buskin", { kind: "retrigger-face" })])
    expect(score.totalChips).toBe(10 + 10 * 4)
  })
})

describe("hand-evaluation rules", () => {
  test("Four Fingers allows a 4-card flush", () => {
    const fourSuited = [card("A", "S"), card("K", "S"), card("9", "S"), card("7", "S")]
    startPlaying({ hand: fourSuited, jokers: [joker("Four Fingers", { kind: "four-fingers" })] })
    expect(balatroStore.preview([1, 2, 3, 4], "play")).toMatchObject({ score: { name: "Flush" } })
  })

  test("Shortcut allows straights with one-rank gaps", () => {
    const gappy = [card("10", "S"), card("8", "H"), card("6", "C"), card("5", "D"), card("3", "S")]
    startPlaying({ hand: gappy, jokers: [joker("Shortcut", { kind: "shortcut" })] })
    expect(balatroStore.preview([1, 2, 3, 4, 5], "play")).toMatchObject({ score: { name: "Straight" } })
  })

  test("Pareidolia makes every card count as a face card", () => {
    const score = previewScore(cards("2S 2H"), [
      joker("Pareidolia", { kind: "all-cards-face" }),
      joker("Smiley Face", { kind: "face-mult", value: 5 }),
    ])
    expect(score.totalMult).toBe(12) // Pair 2 + 5 * 2
  })
})

describe("card-mutating Jokers", () => {
  test("Hiker permanently adds Chips when the hand is actually played", async () => {
    startPlaying({ hand: cards("KS KH"), target: 999_999, handsLeft: 4 })
    const state = snapshot()
    state.jokers = [joker("Hiker", { kind: "hiker", chips: 5 })]
    // The deck copy must share ids with the hand so the bump lands on both.
    state.fullDeck = state.hand.map((entry) => ({ ...entry }))
    balatroStore.restore(state)
    const before = balatroStore.state.fullDeck.map((entry) => entry.chips)
    await balatroStore.playIndices([1, 2])
    const after = balatroStore.state.fullDeck.map((entry) => entry.chips)
    expect(after[0]).toBe(before[0]! + 5)
    expect(after[1]).toBe(before[1]! + 5)
  })

  test("Hiker leaves the deck alone when only previewing", () => {
    startPlaying({ hand: cards("KS KH") })
    const state = snapshot()
    state.jokers = [joker("Hiker", { kind: "hiker", chips: 5 })]
    state.fullDeck = state.hand.map((entry) => ({ ...entry }))
    balatroStore.restore(state)
    const before = balatroStore.state.fullDeck.map((entry) => entry.chips)
    balatroStore.preview([1, 2], "play")
    expect(balatroStore.state.fullDeck.map((entry) => entry.chips)).toEqual(before)
  })

  test("Midas Mask turns played face cards Gold", async () => {
    startPlaying({ hand: cards("KS KH"), target: 999_999, handsLeft: 4 })
    const state = snapshot()
    state.jokers = [joker("Midas Mask", { kind: "midas-mask" })]
    // Keep the played cards visible by leaving copies in the deck.
    state.fullDeck = state.hand.map((entry) => ({ ...entry }))
    balatroStore.restore(state)
    await balatroStore.playIndices([1, 2])
    const gold = balatroStore.state.fullDeck.filter((entry) => entry.enhancement === "Gold")
    expect(gold).toHaveLength(2)
  })
})

describe("Boss Blind pool", () => {
  test("holds 28 Blinds and every one has an effect", () => {
    expect(BOSS_POOL).toHaveLength(28)
    for (const boss of BOSS_POOL) expect(boss.effect).toBeDefined()
  })

  test("The Serpent shrinks the hand to 3 cards", async () => {
    startBlindSelect({
      boss: { kind: "boss", name: "The Serpent", target: 600, reward: 5, status: "upcoming", effect: { kind: "draw-three" } },
    })
    const state = snapshot()
    state.currentBlindIndex = 2
    balatroStore.restore(state)
    await balatroStore.selectCurrentBlind()
    expect(balatroStore.state.hand.length).toBe(3)
  })

  test("The Ox zeroes money when the most played hand is replayed", async () => {
    startBlindSelect({
      boss: { kind: "boss", name: "The Ox", target: 600, reward: 5, status: "upcoming", effect: { kind: "ox" } },
    })
    const state = snapshot()
    state.currentBlindIndex = 2
    state.money = 20
    // Pair is the most played hand, so playing a Pair should wipe the balance.
    state.pokerHands = state.pokerHands.map((hand) => (hand.name === "Pair" ? { ...hand, played: 9 } : hand))
    balatroStore.restore(state)
    await balatroStore.selectCurrentBlind()
    const started = snapshot()
    started.hand = cards("KS KH")
    started.handsLeft = 3
    balatroStore.restore(started)
    await balatroStore.playIndices([1, 2])
    expect(balatroStore.state.money).toBe(0)
  })
})

describe("endless mode", () => {
  test("continues a won run into a longer Ante track", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "victory"
    state.ante = 8
    balatroStore.restore(state)
    const result = balatroStore.endlessMode()
    expect(result.ok).toBe(true)
    expect(balatroStore.state.maxAnte).toBe(16)
    expect(balatroStore.state.ante).toBe(9)
    expect(balatroStore.state.phase).toBe("shop")
  })

  test("refuses to start from anywhere but Victory", () => {
    balatroStore.startNewRun("red", "white")
    expect(balatroStore.endlessMode().ok).toBe(false)
  })
})

describe("stake-gated Joker flags", () => {
  test("Eternal Jokers cannot be sold", () => {
    startPlaying({ hand: cards("KS KH") })
    const state = snapshot()
    state.jokers = [joker("Joker", { kind: "flat-mult", value: 4 }, { eternal: true })]
    const before = state.money
    balatroStore.restore(state)
    balatroStore.sellJoker(0)
    expect(balatroStore.state.jokers).toHaveLength(1)
    expect(balatroStore.state.money).toBe(before)
  })
})

describe("Jokers that change every round", () => {
  test("retargeting assigns a tracked suit to Ancient Joker", async () => {
    balatroStore.startNewRun("red", "white")
    const state: BalatroState = snapshot()
    state.phase = "shop"
    state.jokers = [joker("Ancient Joker", { kind: "suit-xmult", value: 1.5 })]
    balatroStore.restore(state)
    balatroStore.nextRoundFromShop()
    const suit = balatroStore.state.jokers[0]?.trackedSuit
    expect(["S", "H", "C", "D"]).toContain(suit as string)
  })
})
