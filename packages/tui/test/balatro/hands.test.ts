import { describe, expect, test } from "bun:test"
import { evaluateMockHand } from "../../src/feature-plugins/game/balatro/store"
import { card, cards } from "./helpers"

const name = (notation: string) => evaluateMockHand(cards(notation)).name

describe("poker hand detection", () => {
  test("detects every hand type", () => {
    expect(name("AS KS QS JS 10S")).toBe("Straight Flush")
    expect(name("AS AS AS AS AS")).toBe("Flush Five")
    expect(name("AS AH AC AD AS")).toBe("Five of a Kind")
    expect(name("AS AS AS KS KS")).toBe("Flush House")
    expect(name("AS AH AC AD 2S")).toBe("Four of a Kind")
    expect(name("9S 8H 7C 6D 5S")).toBe("Straight")
    expect(name("AS KS 9S 7S 2S")).toBe("Flush")
    expect(name("AS AH AC 7D 2S")).toBe("Three of a Kind")
    expect(name("AS AH KC KD 2S")).toBe("Two Pair")
    expect(name("AS AH KC 7D 2S")).toBe("Pair")
    expect(name("AS KH 9C 7D 2S")).toBe("High Card")
  })

  test("ranks flush five above five of a kind", () => {
    expect(name("AS AS AS AS AS")).toBe("Flush Five")
    expect(name("AS AH AC AD AS")).toBe("Five of a Kind")
  })

  test("ranks flush house above straight flush", () => {
    expect(name("AS AS AS KS KS")).toBe("Flush House")
    expect(name("AS KS QS JS 10S")).toBe("Straight Flush")
  })

  test("treats A-2-3-4-5 as a straight, and as a straight flush when suited", () => {
    expect(name("AS 2H 3C 4D 5S")).toBe("Straight")
    expect(name("AH 2H 3H 4H 5H")).toBe("Straight Flush")
  })

  test("requires exactly five cards for five of a kind", () => {
    expect(name("AS AH AC AD")).toBe("Four of a Kind")
    expect(name("AS AH AC AD AS")).toBe("Five of a Kind")
  })

  test("wild cards can complete a flush", () => {
    const wild = card("2", "H", { enhancement: "Wild" })
    const hand = [card("A", "S"), card("K", "S"), card("9", "S"), card("7", "S"), wild]
    expect(evaluateMockHand(hand).name).toBe("Flush")
  })

  test("stone cards never help form a pair", () => {
    const stone = card("A", "S", { enhancement: "Stone" })
    expect(evaluateMockHand([stone, card("A", "H")]).name).toBe("High Card")
    // Stone is excluded from rank counting, so two other aces still make a pair.
    expect(evaluateMockHand([stone, card("A", "H"), card("A", "D")]).name).toBe("Pair")
  })

  test("empty and single-card hands fall back to High Card", () => {
    expect(evaluateMockHand([]).name).toBe("High Card")
    expect(evaluateMockHand([card("A", "S")]).name).toBe("High Card")
  })
})

describe("hand base values", () => {
  test("matches the original Chips x Mult for every hand", () => {
    expect(evaluateMockHand(cards("AS AS AS AS AS"))).toMatchObject({ chips: 160, mult: 16 })
    expect(evaluateMockHand(cards("AS AS AS KS KS"))).toMatchObject({ chips: 140, mult: 14 })
    expect(evaluateMockHand(cards("AS AH AC AD AS"))).toMatchObject({ chips: 120, mult: 12 })
    expect(evaluateMockHand(cards("AS KS QS JS 10S"))).toMatchObject({ chips: 100, mult: 8 })
    expect(evaluateMockHand(cards("AS AH AC AD 2S"))).toMatchObject({ chips: 60, mult: 7 })
    expect(evaluateMockHand(cards("AS AH AC KS KH"))).toMatchObject({ chips: 40, mult: 4 })
    expect(evaluateMockHand(cards("AS KS 9S 7S 2S"))).toMatchObject({ chips: 35, mult: 4 })
    expect(evaluateMockHand(cards("9S 8H 7C 6D 5S"))).toMatchObject({ chips: 30, mult: 4 })
    expect(evaluateMockHand(cards("AS AH AC 7D 2S"))).toMatchObject({ chips: 30, mult: 3 })
    expect(evaluateMockHand(cards("AS AH KC KD 2S"))).toMatchObject({ chips: 20, mult: 2 })
    expect(evaluateMockHand(cards("AS AH KC 7D 2S"))).toMatchObject({ chips: 10, mult: 2 })
    expect(evaluateMockHand(cards("AS KH 9C 7D 2S"))).toMatchObject({ chips: 5, mult: 1 })
  })
})
