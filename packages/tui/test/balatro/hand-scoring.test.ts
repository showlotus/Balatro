import { describe, expect, test } from "bun:test"
import { balatroStore, evaluateHandParts, jokerStatus, scoringCards } from "../../src/feature-plugins/game/balatro/store"
import type { HandRules, PlayingCard } from "../../src/feature-plugins/game/balatro/types"
import { card, cards, joker, previewScore, startPlaying } from "./helpers"

const labels = (list: PlayingCard[]) => list.map((entry) => `${entry.rank}${entry.suit}`).sort()

/** Hand rules with no Jokers held, so pure evaluation tests stay isolated. */
const PLAIN: HandRules = { fourFingers: false, shortcut: false, smeared: false, pareidolia: false, splash: false }
const FOUR_FINGERS: HandRules = { ...PLAIN, fourFingers: true }

const parts = (notation: string, rules: HandRules = PLAIN) => evaluateHandParts(cards(notation), rules)

describe("only the cards that make the hand score", () => {
  test("Pair scores just the two matching cards", () => {
    const result = parts("AS AH KD 9C 4S")
    expect(result.name).toBe("Pair")
    expect(labels(result.scoring)).toEqual(["AH", "AS"])
  })

  test("Two Pair scores both pairs and ignores the kicker", () => {
    const result = parts("AS AH KD KH 9C")
    expect(result.name).toBe("Two Pair")
    expect(labels(result.scoring)).toEqual(["AH", "AS", "KD", "KH"])
  })

  test("Three of a Kind scores only the trip", () => {
    const result = parts("QS QH QD 9C 4S")
    expect(result.name).toBe("Three of a Kind")
    expect(labels(result.scoring)).toEqual(["QD", "QH", "QS"])
  })

  test("Four of a Kind scores the four cards, not the kicker", () => {
    const result = parts("AS AH AD AC 9S")
    expect(result.name).toBe("Four of a Kind")
    expect(labels(result.scoring)).toEqual(["AC", "AD", "AH", "AS"])
  })

  test("Full House scores the trip and the pair", () => {
    const result = parts("AS AH AD KS KH")
    expect(result.name).toBe("Full House")
    expect(labels(result.scoring)).toEqual(["AD", "AH", "AS", "KH", "KS"])
  })

  test("Straight scores one card per rank", () => {
    const result = parts("9S 8H 7C 6D 5S")
    expect(result.name).toBe("Straight")
    expect(labels(result.scoring)).toEqual(["5S", "6D", "7C", "8H", "9S"])
  })

  test("a duplicate rank cannot form a five-card Straight", () => {
    // 9-9-8-7-6 only covers four distinct ranks, so the hand stays a Pair.
    const result = parts("9S 9H 8C 7D 6S")
    expect(result.name).toBe("Pair")
    expect(labels(result.scoring)).toEqual(["9H", "9S"])
  })

  test("Four Fingers lets a duplicate rank still make a Straight", () => {
    // 9-8-7-6 is four consecutive ranks, which is enough with Four Fingers.
    // Both nines score, matching the original's per-rank card list.
    const result = parts("9S 9H 8C 7D 6S", FOUR_FINGERS)
    expect(result.name).toBe("Straight")
    expect(result.scoring).toHaveLength(5)
  })

  test("an off-suit card never makes a Flush", () => {
    expect(parts("AS KS QS JS 9H").name).toBe("High Card")
    const flush = parts("AS KS QS JS 9S")
    expect(flush.name).toBe("Flush")
    expect(labels(flush.scoring)).toEqual(["9S", "AS", "JS", "KS", "QS"])
  })

  test("High Card scores only the highest card", () => {
    const result = parts("AS KH 9C 7D 4S")
    expect(result.name).toBe("High Card")
    expect(labels(result.scoring)).toEqual(["AS"])
  })

  test("the best rank group wins: a pair of Aces beats a pair of Kings", () => {
    const result = parts("AS AH KD KC 4S")
    expect(result.name).toBe("Two Pair")
    expect(labels(result.scoring)).toEqual(["AH", "AS", "KC", "KD"])
  })

  test("the wheel straight maps its Ace back to the right card", () => {
    const result = parts("AH 2H 3H 4H 5H")
    expect(result.name).toBe("Straight Flush")
    expect(labels(result.scoring)).toEqual(["2H", "3H", "4H", "5H", "AH"])
  })
})

describe("special hands keep their scoring set", () => {
  test("Five of a Kind scores all five cards", () => {
    const result = parts("AS AH AC AD AS")
    expect(result.name).toBe("Five of a Kind")
    expect(result.scoring).toHaveLength(5)
  })

  test("Flush Five scores all five cards", () => {
    const result = parts("AS AS AS AS AS")
    expect(result.name).toBe("Flush Five")
    expect(result.scoring).toHaveLength(5)
  })

  test("Flush House scores the trip and the pair inside the flush", () => {
    const result = parts("AS AS AS KS KS")
    expect(result.name).toBe("Flush House")
    expect(result.scoring).toHaveLength(5)
  })

  test("Straight Flush scores only cards inside the flush suit", () => {
    const result = parts("AS KS QS JS 10S")
    expect(result.name).toBe("Straight Flush")
    expect(labels(result.scoring)).toEqual(["10S", "AS", "JS", "KS", "QS"])
  })
})

describe("scoringCards folds in Stone cards and honors Splash", () => {
  test("a played Stone card always scores, even outside the hand type", () => {
    const stone = card("2", "S", { enhancement: "Stone" })
    const hand = [card("A", "H"), card("A", "D"), card("K", "C"), stone]
    startPlaying({ hand })
    const scoring = scoringCards(balatroStore.state.hand)
    expect(scoring).toHaveLength(3) // the Pair plus the Stone card
    expect(scoring.some((entry) => entry.id === stone.id)).toBe(true)
  })

  test("Splash makes every played card score", () => {
    startPlaying({ hand: cards("AS AH KD 9C 4S"), jokers: [joker("Splash", { kind: "splash" })] })
    expect(scoringCards(balatroStore.state.hand)).toHaveLength(5)
  })
})

describe("scoring math reflects the trimmed card set", () => {
  test("a Pair does not pick up Chips from kicker cards", () => {
    // Pair 10 + Ace 11 + Ace 11 = 32; the 9, 7 and 4 do not add in.
    const score = previewScore(cards("AS AH 9C 7D 4S"))
    expect(score.totalChips).toBe(32)
    expect(score.totalMult).toBe(2)
  })

  test("High Card only adds the single highest card", () => {
    const score = previewScore(cards("AS KH 9C 7D 4S"))
    expect(score.totalChips).toBe(16) // High Card 5 + Ace 11
    expect(score.totalMult).toBe(1)
  })

  test("an unused face card does not trigger face-card Jokers", () => {
    const score = previewScore(cards("5S 5H KC QD JD"), [
      joker("Scary Face", { kind: "face-chips", value: 30 }),
    ])
    // Only the pair of 5s scores, so the played-but-unused face cards add nothing.
    expect(score.totalChips).toBe(20)
  })

  test("suit Jokers only count scoring cards", () => {
    const score = previewScore(cards("KS KH 2D 3D 4D"), [
      joker("Greedy Joker", { kind: "suit-mult", suit: "D", value: 3 }),
    ])
    // The Diamonds are kickers in a Pair, so the Joker has nothing to count.
    expect(score.totalMult).toBe(2)
  })

  test("Flower Pot reads the scoring cards, which can cover four suits", () => {
    const score = previewScore(cards("AS AH KD KC 9C"), [
      joker("Flower Pot", { kind: "all-suits-xmult", value: 3 }),
    ])
    // Two Pair scores A♠ A♥ K♦ K♣ — four suits inside the scoring set.
    expect(score.totalMult).toBe(6)
  })

  test("Flower Pot ignores suits that only appear on unused kickers", () => {
    const score = previewScore(cards("AS AH KS KH 9D"), [
      joker("Flower Pot", { kind: "all-suits-xmult", value: 3 }),
    ])
    // Two Pair scores A♠ A♥ K♠ K♥ — only two suits; the 9♦ kicker does not count.
    expect(score.totalMult).toBe(2)
  })

  test("per-card Jokers only count cards in the hand", () => {
    const score = previewScore(cards("9S 9H 8C 7D 6S"), [
      joker("Odd Todd", { kind: "rank-chips", ranks: ["A", "9", "7", "5", "3"], value: 31 }),
    ])
    // A Pair scores just the two 9s, so Odd Todd fires twice.
    expect(score.name).toBe("Pair")
    expect(score.totalChips).toBe(10 + 9 + 9 + 31 + 31)
  })

  test("Splash makes kicker cards score again", () => {
    const without = previewScore(cards("AS AH 9C 7D 4S"))
    const withSplash = previewScore(cards("AS AH 9C 7D 4S"), [joker("Splash", { kind: "splash" })])
    expect(withSplash.totalChips).toBe(without.totalChips + 9 + 7 + 4)
  })
})

describe("preview and play agree on the hand", () => {
  test("the previewed hand name matches the thrown hand", async () => {
    startPlaying({ hand: cards("AS AH KD KC 4S"), target: 999_999 })
    const preview = balatroStore.preview([1, 2, 3, 4, 5], "play")
    expect("error" in preview).toBe(false)
    await balatroStore.playIndices([1, 2, 3, 4, 5])
    const played = balatroStore.state.messages.find((message) => message.markdown.includes("**Played"))
    expect(preview.score?.name).toBe("Two Pair")
    expect(played?.markdown).toContain("Two Pair")
  })

  test("the previewed score equals the points actually added", async () => {
    startPlaying({ hand: cards("AS AH 9C 7D 4S"), target: 999_999 })
    const preview = balatroStore.preview([1, 2, 3, 4, 5], "play")
    const before = balatroStore.state.score
    await balatroStore.playIndices([1, 2, 3, 4, 5])
    expect(preview.score).toBeDefined()
    expect(balatroStore.state.score - before).toBe(preview.score!.gained)
  })

  test("jokerStatus counts only the scoring cards", () => {
    startPlaying({ hand: cards("KS KH 2D 3D 4D") })
    const state = JSON.parse(JSON.stringify(balatroStore.snapshot()))
    state.jokers = [joker("Greedy Joker", { kind: "suit-mult", suit: "D", value: 3 })]
    balatroStore.restore(state)
    const status = balatroStore.state.jokers[0]!
    const ctx = { handName: "Pair", played: balatroStore.state.hand, held: [], jokerIndex: 0 }
    // The Diamonds are kickers, so the Joker stays inactive.
    expect(jokerStatus(status, ctx).active).toBe(false)
  })
})
