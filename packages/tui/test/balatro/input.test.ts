import { describe, expect, test } from "bun:test"
import { balatroStore, parseIndices } from "../../src/feature-plugins/game/balatro/store"
import { cards, snapshot, startPlaying } from "./helpers"

describe("parseIndices", () => {
  test("parses the documented spellings", () => {
    expect(parseIndices(undefined, 8)).toEqual([])
    expect(parseIndices("", 8)).toEqual([])
    expect(parseIndices("1-4", 8)).toEqual([1, 2, 3, 4])
    expect(parseIndices("1-2 4-5", 8)).toEqual([1, 2, 4, 5])
    expect(parseIndices("1 3-5", 8)).toEqual([1, 3, 4, 5])
    expect(parseIndices("1-2,5", 8)).toEqual([1, 2, 5])
    expect(parseIndices("4-1", 8)).toEqual([1, 2, 3, 4])
    expect(parseIndices("1-4 2-3", 8)).toEqual([1, 2, 3, 4])
    expect(parseIndices("1 1", 8)).toEqual([1])
  })

  test("rejects malformed spellings", () => {
    expect(parseIndices("1 - 4", 8)).toBeUndefined()
    expect(parseIndices("abc", 8)).toBeUndefined()
    expect(parseIndices("1-2-3", 8)).toBeUndefined()
  })

  test("leaves out-of-range indices for pickCards to reject", () => {
    expect(parseIndices("5-9", 8)).toEqual([5, 6, 7, 8, 9])
    expect(parseIndices("1-3 5-9", 8)).toEqual([1, 2, 3, 5, 6, 7, 8, 9])
  })
})

describe("play and discard validation", () => {
  test("rejects more than five cards", async () => {
    startPlaying({ hand: cards("AS AH AD AC 2S 2H 2D 2C") })
    const tooMany = parseIndices("1-3 5-9", 8)!
    expect(await balatroStore.playIndices(tooMany)).toEqual({
      ok: false,
      error: "You can play up to 5 cards",
    })
    expect(await balatroStore.discardIndices([1, 2, 3, 4, 5, 6])).toEqual({
      ok: false,
      error: "You can discard up to 5 cards",
    })
    expect(balatroStore.state.hand).toHaveLength(8)
  })

  test("rejects out-of-range and empty picks", async () => {
    startPlaying({ hand: cards("AS AH AD AC 2S 2H 2D 2C") })
    expect(await balatroStore.playIndices(parseIndices("5-9", 8)!)).toEqual({
      ok: false,
      error: "Card 9 is out of range (1-8)",
    })
    expect(await balatroStore.playIndices([0])).toEqual({
      ok: false,
      error: "Card 0 is out of range (1-8)",
    })
    expect(await balatroStore.playIndices([])).toEqual({
      ok: false,
      error: "Select 1 to 5 cards",
    })
    expect(await balatroStore.discardIndices([])).toEqual({
      ok: false,
      error: "Select 1 to 5 cards",
    })
  })

  test("rejects plays and discards without resources or in the wrong phase", async () => {
    startPlaying({ hand: cards("AS AH"), handsLeft: 0 })
    expect(await balatroStore.playIndices([1])).toEqual({ ok: false, error: "No hands remaining" })

    startPlaying({ hand: cards("AS AH"), discardsLeft: 0 })
    expect(await balatroStore.discardIndices([1])).toEqual({ ok: false, error: "No discards remaining" })

    balatroStore.startNewRun("red", "white")
    expect(await balatroStore.playIndices([1])).toEqual({ ok: false, error: "Not in a blind" })
    expect(await balatroStore.discardIndices([1])).toEqual({ ok: false, error: "Not in a blind" })
  })

  test("rejects plays and discards while the reveal animation is running", async () => {
    startPlaying({ hand: cards("AS AH") })
    balatroStore.restore(Object.assign(snapshot(), { animating: true }))
    expect(await balatroStore.playIndices([1])).toEqual({ ok: false, error: "Animation in progress" })
    expect(await balatroStore.discardIndices([1])).toEqual({ ok: false, error: "Animation in progress" })
  })
})

describe("shop input validation", () => {
  test("rejects buying outside the shop and empty or unknown selections", () => {
    balatroStore.startNewRun("red", "white")
    expect(balatroStore.buyIndices([1])).toEqual({ ok: false, reason: "Shop is not open" })

    const state = snapshot()
    state.phase = "shop"
    state.shopItems = [
      {
        id: "shop-joker-1",
        section: "card",
        kind: "joker",
        name: "Joker",
        description: "+4 Mult",
        price: 3,
      },
      {
        id: "shop-joker-2",
        section: "card",
        kind: "joker",
        name: "Joker",
        description: "+4 Mult",
        price: 3,
      },
    ]
    balatroStore.restore(state)
    expect(balatroStore.buyIndices([])).toEqual({ ok: false, reason: "Select 1 to 2" })
    expect(balatroStore.buyIndices([3])).toEqual({ ok: false, reason: "Select 1 to 2" })
  })
})
