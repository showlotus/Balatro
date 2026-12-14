import { describe, expect, test } from "bun:test"
import { formatHandMessage } from "../../src/feature-plugins/game/balatro/formatter"
import { balatroStore } from "../../src/feature-plugins/game/balatro/store"
import { cards, startPlaying } from "./helpers"

describe("redrawn hand bubbles", () => {
  test("playing cards still emits a fresh hand bubble after the result", async () => {
    startPlaying({ hand: cards("AS AH 2S 3H 4S"), deck: cards("5C 6D 7H 8S"), target: 999_999 })
    await balatroStore.playIndices([1, 2])
    const messages = balatroStore.state.messages
    const hand = messages.at(-1)!
    const result = messages.at(-2)!
    expect(result.kind).toBeUndefined()
    expect(result.markdown).toContain("**Played Pair**")
    expect(hand.kind).toBe("hand")
    expect(hand.markdown).toBe(formatHandMessage(balatroStore.state))
  })

  test("discarding still emits a fresh hand bubble after the result line", async () => {
    startPlaying({
      hand: cards("AS AH 2S 3H 4S 5C 6D 7H"),
      deck: cards("8S 9C"),
      target: 999_999,
    })
    const before = balatroStore.state.deckRemaining.length
    await balatroStore.discardIndices([1, 2])
    const messages = balatroStore.state.messages
    const hand = messages.at(-1)!
    const result = messages.at(-2)!
    expect(result.markdown).toContain("**Discarded**")
    expect(hand.kind).toBe("hand")
    expect(hand.markdown).toBe(formatHandMessage(balatroStore.state))
    expect(balatroStore.state.deckRemaining.length).toBe(before - 2)
  })

  test("a round-ending play does not emit a hand bubble", async () => {
    startPlaying({ hand: cards("AS AH"), target: 1 })
    await balatroStore.playIndices([1, 2])
    expect(balatroStore.state.phase).toBe("shop")
    expect(balatroStore.state.messages.some((message) => message.kind === "hand")).toBe(false)
    expect(balatroStore.state.messages.at(-1)?.kind).toBe("shop")
  })
})
