import { describe, expect, test } from "bun:test"
import { balatroStore } from "../../src/feature-plugins/game/balatro/store"
import { cards, joker, snapshot, startPlaying } from "./helpers"

describe("save and restore", () => {
  test("snapshot strips runtime state and restore brings the run back", () => {
    startPlaying({ hand: cards("AS AH"), money: 17 })
    const save = balatroStore.snapshot()
    expect(save).not.toHaveProperty("animating")
    expect(save).not.toHaveProperty("cardSelect")
    expect(save.messages.every((message) => !("streaming" in message))).toBe(true)
    const stored = JSON.parse(JSON.stringify(save))

    const dirty = snapshot()
    dirty.money = 0
    dirty.ante = 5
    dirty.hand = []
    balatroStore.restore(dirty)
    balatroStore.restore(stored)

    expect(balatroStore.state.phase).toBe("playing")
    expect(balatroStore.state.money).toBe(17)
    expect(balatroStore.state.ante).toBe(1)
    expect(balatroStore.state.hand.map((card) => `${card.rank}${card.suit}`)).toEqual(["AS", "AH"])
  })

  test("restore upgrades the legacy Credit Card save", () => {
    balatroStore.startNewRun("red", "white")
    const save = snapshot()
    save.jokers = [
      {
        id: "legacy-credit-card",
        name: "Credit Card",
        rarity: "Common",
        description: "Go up to -$20 in debt",
        sellValue: 1,
        effect: { kind: "round-money", value: 0 },
      },
    ]
    balatroStore.restore(save)
    expect(balatroStore.state.jokers[0]?.effect).toEqual({ kind: "debt-limit", amount: 20 })
  })

  test("abandonRun resets the run to the initial state", () => {
    startPlaying({
      hand: cards("AS AH"),
      money: 30,
      jokers: [joker("Joker", { kind: "flat-mult", value: 4 })],
    })
    balatroStore.abandonRun()

    expect(balatroStore.isActive()).toBe(false)
    expect(balatroStore.state.phase).toBe("idle")
    expect(balatroStore.state.hasSave).toBe(false)
    expect(balatroStore.state.deckId).toBe("red")
    expect(balatroStore.state.stakeId).toBe("white")
    expect(balatroStore.state.ante).toBe(1)
    expect(balatroStore.state.maxAnte).toBe(8)
    expect(balatroStore.state.money).toBe(4)
    expect(balatroStore.state.jokers).toHaveLength(0)
    expect(balatroStore.state.consumables).toHaveLength(0)
    expect(balatroStore.state.tags).toHaveLength(0)
    expect(balatroStore.state.messages).toHaveLength(0)
  })
})
