import { describe, expect, test } from "bun:test"
import { balatroStore } from "../../src/feature-plugins/game/balatro/store"
import { CONSUMABLE_POOL, JOKER_POOL } from "../../src/feature-plugins/game/balatro/data"
import type { ConsumableCard } from "../../src/feature-plugins/game/balatro/types"
import { card, joker, startPlaying } from "./helpers"

/** Looks up a consumable by name, failing loudly when the pool no longer has it. */
function consumable(name: string): ConsumableCard {
  const found = CONSUMABLE_POOL.find((item) => item.name === name)
  if (!found) throw new Error(`consumable ${name} is missing from the pool`)
  return { ...found, id: `test-${name}` }
}

/** Puts a single consumable in slot 0 and returns it. */
function withConsumable(name: string, extra: Partial<Parameters<typeof startPlaying>[0]> = {}) {
  const item = consumable(name)
  startPlaying({ hand: [card("A", "S"), card("K", "H")], consumables: [item], consumableSlots: 5, ...extra })
  return item
}

describe("consumable pool integrity", () => {
  test("every consumable carries an effect", () => {
    for (const item of CONSUMABLE_POOL) {
      expect(item.effect).toBeDefined()
    }
  })

  test("pool sizes match the original card sets", () => {
    expect(CONSUMABLE_POOL.filter((item) => item.kind === "Tarot")).toHaveLength(22)
    expect(CONSUMABLE_POOL.filter((item) => item.kind === "Planet")).toHaveLength(12)
    expect(CONSUMABLE_POOL.filter((item) => item.kind === "Spectral")).toHaveLength(18)
  })

  test("targeted consumables declare a target count", () => {
    for (const item of CONSUMABLE_POOL) {
      const kind = item.effect?.kind
      if (kind === "enhance" || kind === "change-suit" || kind === "upgrade-rank" || kind === "destroy") {
        expect(item.targetCount).toBeGreaterThan(0)
      }
    }
  })
})

describe("Planets level up poker hands", () => {
  test("Jupiter raises Flush to level 2 with the original increments", () => {
    withConsumable("Jupiter")
    const before = balatroStore.state.pokerHands.find((hand) => hand.name === "Flush")!
    expect(before).toMatchObject({ level: 1, chips: 35, mult: 4 })

    balatroStore.useConsumable(0)

    const after = balatroStore.state.pokerHands.find((hand) => hand.name === "Flush")!
    expect(after).toMatchObject({ level: 2, chips: 50, mult: 6 })
  })

  test("Eris upgrades Flush Five", () => {
    withConsumable("Eris")
    balatroStore.useConsumable(0)
    expect(balatroStore.state.pokerHands.find((hand) => hand.name === "Flush Five")).toMatchObject({
      level: 2,
      chips: 210,
      mult: 19,
    })
  })

  test("the consumable leaves the slot after use", () => {
    withConsumable("Jupiter")
    balatroStore.useConsumable(0)
    expect(balatroStore.state.consumables).toHaveLength(0)
  })
})

describe("Tarots that enhance cards", () => {
  test("The Empress asks for targets before firing", () => {
    withConsumable("The Empress")
    const result = balatroStore.useConsumable(0)
    expect(result).toMatchObject({ ok: false, needsTarget: true })
    // Nothing was consumed yet.
    expect(balatroStore.state.consumables).toHaveLength(1)
  })

  test("The Empress turns both targets into Mult cards", () => {
    withConsumable("The Empress")
    const [first, second] = balatroStore.state.hand
    balatroStore.useConsumable(0, [first!.id, second!.id])
    expect(balatroStore.state.hand[0]?.enhancement).toBe("Mult")
    expect(balatroStore.state.hand[1]?.enhancement).toBe("Mult")
    expect(balatroStore.state.hand[0]?.effects[0]?.type).toBe("enhancement")
  })

  test("Justice applies Glass", () => {
    withConsumable("Justice")
    const target = balatroStore.state.hand[0]!
    balatroStore.useConsumable(0, [target.id])
    expect(balatroStore.state.hand[0]?.enhancement).toBe("Glass")
  })
})

describe("Tarots that change suit or rank", () => {
  test("The Star converts targets to Diamonds", () => {
    withConsumable("The Star")
    const ids = balatroStore.state.hand.map((entry) => entry.id)
    balatroStore.useConsumable(0, ids)
    expect(balatroStore.state.hand.every((entry) => entry.suit === "D")).toBe(true)
  })

  test("Strength raises rank by one and updates chips", () => {
    withConsumable("Strength", { hand: [card("9", "S"), card("K", "H")] })
    const ids = balatroStore.state.hand.map((entry) => entry.id)
    balatroStore.useConsumable(0, ids)
    expect(balatroStore.state.hand[0]).toMatchObject({ rank: "10", chips: 10 })
    expect(balatroStore.state.hand[1]).toMatchObject({ rank: "A", chips: 11 })
  })

  test("Death copies the second card onto the first", () => {
    withConsumable("Death", { hand: [card("2", "S"), card("A", "H")] })
    const [first, second] = balatroStore.state.hand
    balatroStore.useConsumable(0, [first!.id, second!.id])
    expect(balatroStore.state.hand[0]).toMatchObject({ rank: "A", suit: "H" })
  })
})

describe("Tarots that act without targets", () => {
  test("The Hermit doubles money up to $20", () => {
    withConsumable("The Hermit", { money: 10 })
    balatroStore.useConsumable(0)
    expect(balatroStore.state.money).toBe(20)
  })

  test("The Hermit caps the gain at $20", () => {
    withConsumable("The Hermit", { money: 100 })
    balatroStore.useConsumable(0)
    expect(balatroStore.state.money).toBe(120)
  })

  test("The Hanged Man destroys its targets", () => {
    withConsumable("The Hanged Man", { hand: [card("A", "S"), card("K", "H"), card("Q", "D")] })
    const ids = balatroStore.state.hand.slice(0, 2).map((entry) => entry.id)
    balatroStore.useConsumable(0, ids)
    expect(balatroStore.state.hand).toHaveLength(1)
    expect(balatroStore.state.hand[0]?.rank).toBe("Q")
  })

  test("The Emperor creates Tarots when there is room", () => {
    withConsumable("The Emperor")
    balatroStore.useConsumable(0)
    expect(balatroStore.state.consumables).toHaveLength(2)
    expect(balatroStore.state.consumables.every((item) => item.kind === "Tarot")).toBe(true)
  })

  test("The High Priestess creates Planets", () => {
    withConsumable("The High Priestess")
    balatroStore.useConsumable(0)
    expect(balatroStore.state.consumables.every((item) => item.kind === "Planet")).toBe(true)
  })

  test("Judgement creates a Joker", () => {
    withConsumable("Judgement")
    balatroStore.useConsumable(0)
    expect(balatroStore.state.jokers).toHaveLength(1)
  })

  test("Temperance pays out the other Jokers' sell value", () => {
    withConsumable("Temperance", {
      money: 10,
      jokers: [joker("A", { kind: "flat-mult", value: 1 }, { sellValue: 5 }), joker("B", { kind: "flat-mult", value: 1 }, { sellValue: 3 })],
    })
    balatroStore.useConsumable(0)
    expect(balatroStore.state.money).toBe(18)
  })
})

describe("Spectral cards", () => {
  test("Talisman adds a Gold Seal", () => {
    withConsumable("Talisman")
    const target = balatroStore.state.hand[0]!
    balatroStore.useConsumable(0, [target.id])
    expect(balatroStore.state.hand[0]?.seal).toBe("Gold")
  })

  test("Deja Vu adds a Red Seal", () => {
    withConsumable("Deja Vu")
    const target = balatroStore.state.hand[0]!
    balatroStore.useConsumable(0, [target.id])
    expect(balatroStore.state.hand[0]?.seal).toBe("Red")
  })

  test("Cryptid creates two copies in the deck", () => {
    withConsumable("Cryptid", { deck: [] })
    const target = balatroStore.state.hand[0]!
    balatroStore.useConsumable(0, [target.id])
    expect(balatroStore.state.deckRemaining).toHaveLength(2)
  })

  test("Sigil converts the whole hand to one suit", () => {
    withConsumable("Sigil")
    balatroStore.useConsumable(0)
    expect(new Set(balatroStore.state.hand.map((entry) => entry.suit)).size).toBe(1)
  })

  test("Ouija converts the whole hand to one rank", () => {
    withConsumable("Ouija")
    balatroStore.useConsumable(0)
    expect(new Set(balatroStore.state.hand.map((entry) => entry.rank)).size).toBe(1)
  })

  test("Hex adds Polychrome to every Joker", () => {
    withConsumable("Hex", {
      jokers: [joker("A", { kind: "flat-mult", value: 1 }), joker("B", { kind: "flat-mult", value: 1 })],
    })
    balatroStore.useConsumable(0)
    expect(balatroStore.state.jokers.every((entry) => entry.edition === "Polychrome")).toBe(true)
  })

  test("Ankh keeps only a single copy of one Joker", () => {
    withConsumable("Ankh", {
      jokers: [joker("A", { kind: "flat-mult", value: 1 }), joker("B", { kind: "flat-mult", value: 1 })],
    })
    balatroStore.useConsumable(0)
    expect(balatroStore.state.jokers).toHaveLength(1)
  })

  test("Black Hole upgrades every poker hand", () => {
    withConsumable("Black Hole")
    balatroStore.useConsumable(0)
    expect(balatroStore.state.pokerHands.every((hand) => hand.level === 2)).toBe(true)
  })

  test("Immolate destroys five cards and pays $20", () => {
    const hand = ["2S", "3S", "4S", "5S", "6S", "7S", "8S"].map((token) =>
      card(token.slice(0, -1) as never, token.slice(-1) as never),
    )
    withConsumable("Immolate", { hand, money: 0 })
    balatroStore.useConsumable(0)
    expect(balatroStore.state.hand).toHaveLength(2)
    expect(balatroStore.state.money).toBeGreaterThanOrEqual(20)
  })

  test("Wraith creates a Joker and zeroes the money", () => {
    withConsumable("Wraith", { money: 37 })
    balatroStore.useConsumable(0)
    expect(balatroStore.state.money).toBe(0)
    expect(balatroStore.state.jokers).toHaveLength(1)
  })
})

describe("joker pool integrity", () => {
  test("names are unique", () => {
    const names = JOKER_POOL.map((entry) => entry.name)
    expect(new Set(names).size).toBe(names.length)
  })

  test("every Joker has an effect", () => {
    for (const entry of JOKER_POOL) expect(entry.effect).toBeDefined()
  })
})
