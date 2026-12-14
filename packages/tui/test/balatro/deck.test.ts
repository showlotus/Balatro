import { describe, expect, test } from "bun:test"
import { deckPiles } from "../../src/feature-plugins/game/balatro/formatter"
import { balatroStore } from "../../src/feature-plugins/game/balatro/store"
import { snapshot } from "./helpers"

/** Seeds a playing round from the real full deck so deckPiles can match every card. */
function setupRound(target: number, handsLeft = 4) {
  balatroStore.startNewRun("red", "white")
  const state = snapshot()
  state.phase = "playing"
  state.currentBlindIndex = 0
  state.blinds[0] = { ...state.blinds[0]!, target, status: "current" }
  state.targetScore = target
  state.score = 0
  state.handsLeft = handsLeft
  state.discardsLeft = 3
  state.hand = state.fullDeck.slice(0, 8)
  state.deckRemaining = state.fullDeck.slice(8)
  balatroStore.restore(state)
}

describe("deck piles", () => {
  test("cards played during a blind are marked Played", async () => {
    setupRound(999_999)
    const played = balatroStore.state.hand.slice(0, 2)
    await balatroStore.playIndices([1, 2])
    const piles = deckPiles(balatroStore.state)
    for (const card of played) expect(piles.get(card.id)).toBe("Played")
    expect([...piles.values()].filter((pile) => pile === "Played")).toHaveLength(2)
  })

  test("round settlement clears the hand and returns every card to the deck", async () => {
    setupRound(1)
    await balatroStore.playIndices([1])
    const state = balatroStore.state
    expect(state.phase).toBe("shop")
    expect(state.hand).toHaveLength(0)
    expect(state.deckRemaining).toHaveLength(state.fullDeck.length)
    expect(state.deckRemaining.map((card) => card.id)).toEqual(state.fullDeck.map((card) => card.id))
    const piles = deckPiles(state)
    expect([...piles.values()].every((pile) => pile === "Draw")).toBe(true)
  })

  test("game over also clears the hand and resets the deck piles", async () => {
    setupRound(999_999, 1)
    await balatroStore.playIndices([1])
    const state = balatroStore.state
    expect(state.phase).toBe("gameover")
    expect(state.hand).toHaveLength(0)
    expect(state.deckRemaining).toHaveLength(state.fullDeck.length)
    const piles = deckPiles(state)
    expect([...piles.values()].every((pile) => pile === "Draw")).toBe(true)
  })
})
