import { describe, expect, test } from "bun:test"
import { balatroStore, findCopyTarget, jokerStatus } from "../../src/feature-plugins/game/balatro/store"
import { JOKER_POOL } from "../../src/feature-plugins/game/balatro/data"
import { cards, joker, previewScore, startBlindSelect, startPlaying } from "./helpers"

const pairContext = { handName: "Pair", played: cards("KS KH"), held: [], jokerIndex: 0 }

describe("jokerStatus without a play context", () => {
  test("describes a flat Mult Joker", () => {
    expect(jokerStatus(joker("Joker", { kind: "flat-mult", value: 4 }))).toEqual({
      active: true,
      amount: "+4 Mult",
      reason: "",
    })
  })

  test("describes a hand-conditional Joker", () => {
    expect(jokerStatus(joker("Jolly", { kind: "hand-mult", hand: "Pair", value: 8 })).amount).toBe("+8 Mult (Pair)")
  })

  test("reports Jokers without an effect as inactive", () => {
    expect(jokerStatus(joker("Broken", undefined))).toMatchObject({ active: false })
  })

  test("never throws for any Joker in the pool", () => {
    for (const entry of JOKER_POOL) {
      const live = joker(entry.name, entry.effect, { hooks: entry.hooks })
      expect(() => jokerStatus(live)).not.toThrow()
      expect(() => jokerStatus(live, pairContext)).not.toThrow()
    }
  })
})

describe("jokerStatus with a play context", () => {
  test("hand-type Jokers report active only on a match", () => {
    const jolly = joker("Jolly", { kind: "hand-mult", hand: "Pair", value: 8 })
    expect(jokerStatus(jolly, pairContext)).toMatchObject({ active: true, amount: "+8 Mult", reason: "Pair" })

    const flushContext = { ...pairContext, handName: "Flush" }
    expect(jokerStatus(jolly, flushContext)).toMatchObject({ active: false, reason: "needs Pair" })
  })

  test("suit Jokers scale their amount by matching cards", () => {
    const greedy = joker("Greedy", { kind: "suit-mult", suit: "D", value: 3 })
    const context = { ...pairContext, played: cards("KD KD") }
    expect(jokerStatus(greedy, context)).toMatchObject({ active: true, amount: "+6 Mult", reason: "2 matching" })
  })

  test("suit Jokers stay inactive without a matching card", () => {
    const greedy = joker("Greedy", { kind: "suit-mult", suit: "D", value: 3 })
    expect(jokerStatus(greedy, pairContext)).toMatchObject({ active: false, reason: "no matching suit" })
  })

  test("small-hand Jokers check the played card count", () => {
    const half = joker("Half", { kind: "small-hand-mult", maxSize: 3, value: 20 })
    expect(jokerStatus(half, pairContext)).toMatchObject({ active: true, reason: "2 cards" })

    const fiveCardContext = { ...pairContext, handName: "Straight", played: cards("9S 8H 7C 6D 5S") }
    expect(jokerStatus(half, fiveCardContext)).toMatchObject({ active: false, reason: "needs ≤3 cards" })
  })

  test("held-King Jokers count the Kings left in hand", () => {
    const baron = joker("Baron", { kind: "held-king-xmult", value: 1.5 })
    const context = { ...pairContext, held: cards("KD KC") }
    expect(jokerStatus(baron, context)).toMatchObject({ active: true, amount: "X2.25 Mult", reason: "2 Kings held" })
  })

  test("growth Jokers report their accumulated counter", () => {
    const green = joker("Green Joker", { kind: "growth-on-hand", perPlay: 1 }, { scaling: 10 })
    expect(jokerStatus(green, pairContext)).toMatchObject({ active: true, amount: "+10 Mult" })
  })

  test("copy Jokers report the copied Joker's status", () => {
    startPlaying({
      hand: cards("KS KH"),
      jokers: [joker("Blueprint", { kind: "copy-right" }), joker("Green Joker", { kind: "growth-on-hand", perPlay: 1 }, { scaling: 10 })],
    })
    const blueprint = balatroStore.state.jokers[0]!
    expect(jokerStatus(blueprint, pairContext)).toMatchObject({
      active: true,
      amount: "+10 Mult",
      reason: "copies Green Joker",
    })
  })

  test("a copy Joker with nothing to copy stays inactive", () => {
    startPlaying({ hand: cards("KS KH"), jokers: [joker("Blueprint", { kind: "copy-right" })] })
    const blueprint = balatroStore.state.jokers[0]!
    expect(jokerStatus(blueprint, pairContext)).toMatchObject({ active: false, reason: "no Joker to copy" })
  })
})

describe("findCopyTarget", () => {
  test("resolves the neighbour in each direction", () => {
    startPlaying({
      hand: cards("KS KH"),
      jokers: [joker("A", { kind: "flat-mult", value: 1 }), joker("B", { kind: "flat-mult", value: 2 })],
    })
    expect(findCopyTarget(0, "copy-right")?.name).toBe("B")
    expect(findCopyTarget(1, "copy-left")?.name).toBe("A")
  })

  test("returns undefined past the ends of the row", () => {
    startPlaying({ hand: cards("KS KH"), jokers: [joker("A", { kind: "flat-mult", value: 1 })] })
    expect(findCopyTarget(0, "copy-left")).toBeUndefined()
    expect(findCopyTarget(0, "copy-right")).toBeUndefined()
  })
})

describe("Joker hooks", () => {
  test("Burglar gains hands and drops discards when a Blind is selected", async () => {
    startBlindSelect({ jokers: [joker("Burglar", { kind: "hand-size", amount: 0 }, {
      hooks: [{ on: "blind-select", kind: "gain-hands", amount: 3, loseDiscards: true }],
    })] })
    await balatroStore.selectCurrentBlind()
    expect(balatroStore.state.handsLeft).toBe(7)
    expect(balatroStore.state.discardsLeft).toBe(0)
  })

  test("Riff-raff creates two Jokers when a Blind is selected", async () => {
    startBlindSelect({ jokers: [joker("Riff-raff", { kind: "hand-size", amount: 0 }, {
      hooks: [{ on: "blind-select", kind: "create-joker", count: 2 }],
    })] })
    await balatroStore.selectCurrentBlind()
    expect(balatroStore.state.jokers).toHaveLength(3)
  })

  test("Ceremonial Dagger destroys the Joker to its right and gains Mult", async () => {
    startBlindSelect({
      jokers: [
        joker("Ceremonial Dagger", { kind: "growth-on-hand", perPlay: 0 }, {
          hooks: [{ on: "blind-select", kind: "destroy-right", gainMult: 2 }],
        }),
        joker("Joker", { kind: "flat-mult", value: 4 }),
      ],
    })
    await balatroStore.selectCurrentBlind()
    expect(balatroStore.state.jokers).toHaveLength(1)
    expect(balatroStore.state.jokers[0]?.scaling).toBe(2)
  })

  test("Egg grows its sell value at the end of a round", async () => {
    startPlaying({
      hand: cards("AS AH"),
      target: 1,
      jokers: [joker("Egg", { kind: "round-money", value: 0 }, {
        hooks: [{ on: "round-end", kind: "grow-sell-value", amount: 3 }],
      })],
    })
    const before = balatroStore.state.jokers[0]!.sellValue
    await balatroStore.playIndices([1, 2])
    expect(balatroStore.state.jokers[0]!.sellValue).toBe(before + 3)
  })

  test("Cloud 9 pays per 9 left in the deck", async () => {
    startPlaying({
      hand: cards("AS AH"),
      target: 1,
      money: 0,
      deck: cards("9S 9H 2D"),
      jokers: [joker("Cloud 9", { kind: "round-money", value: 0 }, {
        hooks: [{ on: "round-end", kind: "gain-money-per-rank", rank: "9", amount: 1 }],
      })],
    })
    await balatroStore.playIndices([1, 2])
    // Cash out also pays the blind reward and remaining-hand bonus, so assert the hook row instead.
    const defeat = balatroStore.state.messages.find((message) => message.kind === "defeat")
    expect(defeat?.markdown).toContain("Cloud 9: +$2")
  })

  test("skipping a pack grows a pack-skip Joker", () => {
    startPlaying({
      hand: cards("AS AH"),
      phase: "pack",
      jokers: [joker("Red Card", { kind: "growth-on-skip", perSkip: 3 }, {
        hooks: [{ on: "pack-skip", kind: "grow-mult", amount: 3 }],
      })],
    })
    balatroStore.state.activePack = undefined
    // skipPack only needs a pack name; seed one so the log reads naturally.
    balatroStore.skipPack()
    expect(balatroStore.state.jokers[0]?.scaling).toBe(3)
  })

  test("using a consumable grows a consumable-used Joker", () => {
    startPlaying({
      hand: cards("AS AH"),
      jokers: [joker("Fortune Teller", { kind: "growth-on-hand", perPlay: 0 }, {
        hooks: [{ on: "consumable-used", kind: "grow-mult", amount: 1 }],
      })],
      consumables: [{ id: "hermit", name: "The Hermit", kind: "Tarot", description: "Doubles money", sellValue: 1, effect: { kind: "money-double", max: 20 } }],
    })
    balatroStore.useConsumable(0)
    expect(balatroStore.state.jokers[0]?.scaling).toBe(1)
  })

  test("using a Planet grows a consumable-used x-mult Joker", () => {
    startPlaying({
      hand: cards("AS AH"),
      jokers: [joker("Constellation", { kind: "xmult", value: 1 }, {
        hooks: [{ on: "consumable-used", kind: "grow-xmult", amount: 1.1 }],
      })],
      consumables: [{ id: "jupiter", name: "Jupiter", kind: "Planet", description: "Level up Flush", sellValue: 1, effect: { kind: "level-hand", hand: "Flush", chips: 15, mult: 2 } }],
    })
    balatroStore.useConsumable(0)
    expect(balatroStore.state.jokers[0]?.xScaling).toBe(1.1)
  })

  test("destroying a card grows a card-destroyed Joker", () => {
    startPlaying({
      hand: cards("AS KH"),
      jokers: [joker("Glass Joker", { kind: "xmult", value: 1 }, {
        hooks: [{ on: "card-destroyed", kind: "grow-xmult", amount: 1.75 }],
      })],
      consumables: [{ id: "hanged", name: "The Hanged Man", kind: "Tarot", description: "Destroy", sellValue: 1, targetCount: 2, effect: { kind: "destroy" } }],
    })
    const target = balatroStore.state.hand[0]!
    balatroStore.useConsumable(0, [target.id])
    expect(balatroStore.state.jokers[0]?.xScaling).toBe(1.75)
  })
})

describe("growth counters", () => {
  test("a growth-on-hand Joker gains a stack per hand played", async () => {
    startPlaying({
      hand: cards("KS KH"),
      handsLeft: 4,
      jokers: [joker("Ice Cream", { kind: "growth-on-hand", perPlay: 5 })],
    })
    await balatroStore.playIndices([1, 2])
    expect(balatroStore.state.jokers[0]?.scaling).toBe(5)
  })

  test("a growth-on-discard Joker gains a stack per discard", async () => {
    startPlaying({
      hand: cards("KS KH 2D"),
      jokers: [joker("Lucky Cat", { kind: "growth-on-discard", perDiscard: 1 })],
    })
    await balatroStore.discardIndices([3])
    expect(balatroStore.state.jokers[0]?.scaling).toBe(1)
  })
})

describe("xScaling in scoring", () => {
  test("an xScaling Joker multiplies the final Mult", () => {
    const score = previewScore(cards("KS KH"), [
      joker("Constellation", { kind: "xmult", value: 1 }, { xScaling: 2 }),
    ])
    expect(score.totalMult).toBe(4) // Pair 2 * 2
  })
})
