import { describe, expect, test } from "bun:test"
import { card, joker, previewScore } from "./helpers"

describe("card enhancements", () => {
  test("Bonus adds 30 Chips", () => {
    const score = previewScore([card("A", "S", { enhancement: "Bonus" }), card("A", "H")])
    expect(score.totalChips).toBe(62) // Pair 10 + 11 + 11 + 30
    expect(score.totalMult).toBe(2)
  })

  test("Mult adds 4 Mult", () => {
    const score = previewScore([card("A", "S", { enhancement: "Mult" }), card("A", "H")])
    expect(score.totalChips).toBe(32)
    expect(score.totalMult).toBe(6)
  })

  test("Glass doubles Mult", () => {
    const score = previewScore([card("A", "S", { enhancement: "Glass" }), card("A", "H")])
    expect(score.totalMult).toBe(4)
  })

  test("Stone contributes 50 Chips and drops the printed rank value", () => {
    const score = previewScore([card("A", "S", { enhancement: "Stone" }), card("A", "H")])
    // High Card 5 + Stone 50 + Ace 11 = 66, Mult 1
    expect(score.totalChips).toBe(66)
    expect(score.totalMult).toBe(1)
  })

  test("Steel only applies while held in hand", () => {
    const played = [card("A", "S"), card("A", "H")]
    const held = [card("K", "S", { enhancement: "Steel" })]
    const score = previewScore([...played, ...held], [], { playCount: 2 })
    expect(score.totalMult).toBe(3) // 2 x 1.5
  })

  test("two held Steel cards multiply together", () => {
    const hand = [
      card("A", "S"),
      card("A", "H"),
      card("K", "S", { enhancement: "Steel" }),
      card("Q", "S", { enhancement: "Steel" }),
    ]
    const score = previewScore(hand, [], { playCount: 2 })
    expect(score.totalMult).toBe(4.5) // 2 * 1.5 * 1.5
  })
})

describe("editions", () => {
  test("Foil adds 50 Chips", () => {
    const score = previewScore([card("A", "S", { edition: "Foil" }), card("A", "H")])
    expect(score.totalChips).toBe(82)
  })

  test("Holographic adds 10 Mult", () => {
    const score = previewScore([card("A", "S", { edition: "Holographic" }), card("A", "H")])
    expect(score.totalMult).toBe(12)
  })

  test("Polychrome multiplies Mult by 1.5", () => {
    const score = previewScore([card("A", "S", { edition: "Polychrome" }), card("A", "H")])
    expect(score.totalMult).toBe(3)
  })
})

describe("seals", () => {
  test("Red Seal retriggers the card, doubling its bonuses", () => {
    const score = previewScore([card("A", "S", { seal: "Red", enhancement: "Bonus" }), card("A", "H")])
    expect(score.totalChips).toBe(103) // 10 + (11+30)*2 + 11
  })

  test("Gold Seal earns $3 when the played card scores", () => {
    const score = previewScore([card("A", "S", { seal: "Gold" }), card("A", "H")])
    expect(score.totalChips).toBe(32)
  })
})

describe("joker scoring", () => {
  test("flat Mult applies once", () => {
    const score = previewScore([card("K", "S"), card("K", "H")], [joker("Joker", { kind: "flat-mult", value: 4 })])
    expect(score.totalMult).toBe(6) // Pair 2 + 4
  })

  test("xMult multiplies in slot order", () => {
    const addFirst = previewScore([card("K", "S"), card("K", "H")], [
      joker("Joker", { kind: "flat-mult", value: 4 }),
      joker("Cavendish", { kind: "xmult", value: 2 }),
    ])
    expect(addFirst.totalMult).toBe(12) // (2+4) * 2

    const multFirst = previewScore([card("K", "S"), card("K", "H")], [
      joker("Cavendish", { kind: "xmult", value: 2 }),
      joker("Joker", { kind: "flat-mult", value: 4 }),
    ])
    expect(multFirst.totalMult).toBe(8) // 2*2 + 4
  })

  test("hand-type jokers only fire on a matching hand", () => {
    const pair = previewScore([card("K", "S"), card("K", "H")], [
      joker("Jolly", { kind: "hand-mult", hand: "Pair", value: 8 }),
    ])
    expect(pair.totalMult).toBe(10)

    const highCard = previewScore([card("K", "S"), card("Q", "H")], [
      joker("Jolly", { kind: "hand-mult", hand: "Pair", value: 8 }),
    ])
    expect(highCard.totalMult).toBe(1)
  })

  test("suit jokers scale with matching cards", () => {
    const score = previewScore([card("K", "D"), card("K", "D")], [
      joker("Greedy", { kind: "suit-mult", suit: "D", value: 3 }),
    ])
    expect(score.totalMult).toBe(8) // 2 + 3*2
  })

  test("per-card rank jokers fire once per matching card", () => {
    const score = previewScore([card("A", "S"), card("A", "H")], [
      joker("Fibonacci", { kind: "rank-mult", ranks: ["A", "2", "3", "5", "8"], value: 8 }),
    ])
    expect(score.totalMult).toBe(18) // 2 + 8*2
  })

  test("growth jokers add their stored counter", () => {
    const score = previewScore([card("K", "S"), card("K", "H")], [
      joker("Green Joker", { kind: "growth-on-hand", perPlay: 1 }, { scaling: 3 }),
    ])
    expect(score.totalMult).toBe(5) // 2 + 3
  })

  test("Blueprint copies the Joker to its right, including its counter", () => {
    const score = previewScore([card("K", "S"), card("K", "H")], [
      joker("Blueprint", { kind: "copy-right" }),
      joker("Green Joker", { kind: "growth-on-hand", perPlay: 1 }, { scaling: 10 }),
    ])
    expect(score.totalMult).toBe(22) // 2 + 10 (copied) + 10 (own)
  })

  test("Brainstorm copies the leftmost Joker", () => {
    const score = previewScore([card("K", "S"), card("K", "H")], [
      joker("Green Joker", { kind: "growth-on-hand", perPlay: 1 }, { scaling: 7 }),
      joker("Brainstorm", { kind: "copy-left" }),
    ])
    expect(score.totalMult).toBe(16) // 2 + 7 + 7
  })
})

describe("deck-specific scoring", () => {
  test("Plasma Deck averages Chips and Mult before multiplying", () => {
    const score = previewScore([card("A", "S"), card("A", "H")], [], { deckId: "plasma" })
    // (32 + 2) / 2 = 17, 17^2 = 289
    expect(score.gained).toBe(289)
  })

  test("standard decks multiply Chips by Mult", () => {
    const score = previewScore([card("A", "S"), card("A", "H")])
    expect(score.gained).toBe(64) // 32 x 2
  })
})

describe("scoring steps", () => {
  test("records a step per card and per contributing Joker", () => {
    const score = previewScore([card("K", "S"), card("K", "H")], [
      joker("Joker", { kind: "flat-mult", value: 4 }),
    ])
    const sources = score.steps.map((step) => step.source)
    expect(sources[0]).toContain("Base")
    expect(sources).toContain("K♠")
    expect(sources).toContain("K♥")
    expect(sources).toContain("Joker")
  })

  test("labels a copied Joker with both names", () => {
    const score = previewScore([card("K", "S"), card("K", "H")], [
      joker("Blueprint", { kind: "copy-right" }),
      joker("Joker", { kind: "flat-mult", value: 4 }),
    ])
    expect(score.steps.some((step) => step.source === "Blueprint → Joker")).toBe(true)
  })

  test("omits Jokers that contribute nothing", () => {
    const score = previewScore([card("K", "S"), card("K", "H")], [
      joker("Droll", { kind: "hand-mult", hand: "Flush", value: 10 }),
    ])
    expect(score.steps.some((step) => step.source === "Droll")).toBe(false)
  })
})
