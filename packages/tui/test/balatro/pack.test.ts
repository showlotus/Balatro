import { describe, expect, test } from "bun:test"
import { CONSUMABLE_POOL } from "../../src/feature-plugins/game/balatro/data"
import { balatroStore } from "../../src/feature-plugins/game/balatro/store"
import type { ActivePack, JokerCard, PackOption, PlayingCard } from "../../src/feature-plugins/game/balatro/types"
import { card, joker, snapshot } from "./helpers"

/** Builds a pack option from a real consumable pool entry. */
function consumableOption(name: string): PackOption {
  const item = CONSUMABLE_POOL.find((entry) => entry.name === name)
  if (!item) throw new Error(`consumable ${name} is missing from the pool`)
  return {
    id: `pack-${item.id}`,
    name: item.name,
    kind: item.kind === "Tarot" ? "tarot" : item.kind === "Planet" ? "planet" : "spectral",
    description: item.description,
    targetCount: item.targetCount,
    consumable: { ...item, id: `${item.id}-pack` },
  }
}

function startPack(input: {
  packKind: ActivePack["packKind"]
  options: PackOption[]
  remainingPicks?: number
  tempHand?: PlayingCard[]
  jokers?: JokerCard[]
  money?: number
}) {
  balatroStore.startNewRun("red", "white")
  const state = snapshot()
  state.phase = "pack"
  state.money = input.money ?? 10
  state.jokers = input.jokers ?? []
  state.consumables = []
  state.activePack = {
    name: `${input.packKind} Pack`,
    packKind: input.packKind,
    remainingPicks: input.remainingPicks ?? 1,
    options: input.options,
    tempHand: input.tempHand ?? [],
  }
  balatroStore.restore(state)
}

describe("Booster Pack consumable picks", () => {
  test("Celestial Pack planets level the hand immediately", () => {
    const jupiter = consumableOption("Jupiter")
    startPack({ packKind: "Celestial", options: [jupiter] })
    const before = balatroStore.state.pokerHands.find((hand) => hand.name === "Flush")!
    expect(before).toMatchObject({ level: 1, chips: 35, mult: 4 })

    expect(balatroStore.pickPackOption(jupiter.id)).toEqual({ ok: true, done: true })
    const state = balatroStore.state
    expect(state.pokerHands.find((hand) => hand.name === "Flush")).toMatchObject({ level: 2, chips: 50, mult: 6 })
    expect(state.planetsUsed).toContain("Jupiter")
    expect(state.phase).toBe("shop")
    expect(state.activePack).toBeUndefined()
    const message = state.messages.at(-1)!
    expect(message.markdown).toContain("Jupiter")
    expect(message.markdown).toContain("Flush → lv.2 (50×6)")
  })

  test("a pack consumable fires consumable-used Joker hooks", () => {
    const jupiter = consumableOption("Jupiter")
    const constellation = joker("Constellation", { kind: "xmult", value: 1 }, {
      hooks: [{ on: "consumable-used", kind: "grow-xmult", amount: 1.1 }],
    })
    startPack({ packKind: "Celestial", options: [jupiter], jokers: [constellation] })
    balatroStore.pickPackOption(jupiter.id)
    expect(balatroStore.state.jokers[0]?.xScaling).toBe(1.1)
    expect(balatroStore.state.messages.at(-1)?.markdown).toContain("Constellation: X1.1 Mult")
  })

  test("non-target Tarot picks resolve their effect", () => {
    const hermit = consumableOption("The Hermit")
    startPack({ packKind: "Arcana", options: [hermit], money: 10 })
    balatroStore.pickPackOption(hermit.id)
    expect(balatroStore.state.money).toBe(20)
  })

  test("Mega Arcana Picks enhance the temporary hand without touching the run deck", () => {
    const first = { ...card("A", "S"), id: "c-1" }
    const second = { ...card("K", "H"), id: "c-2" }
    const third = card("Q", "D")
    const empress = consumableOption("The Empress")
    const hermit = consumableOption("The Hermit")
    startPack({
      packKind: "Arcana",
      remainingPicks: 2,
      options: [empress, hermit],
      tempHand: [first, second, third],
      money: 10,
    })

    expect(balatroStore.pickPackOption(empress.id)).toEqual({ ok: true, needsTarget: true })
    expect(balatroStore.state.activePack?.pendingOption?.id).toBe(empress.id)

    expect(balatroStore.pickPackOption(empress.id, [first.id, second.id])).toEqual({ ok: true, done: false })
    let state = balatroStore.state
    expect(state.phase).toBe("pack")
    expect(state.activePack?.remainingPicks).toBe(1)
    expect(state.activePack?.pendingOption).toBeUndefined()
    expect(state.activePack?.tempHand[0]?.enhancement).toBe("Mult")
    expect(state.activePack?.tempHand[1]?.enhancement).toBe("Mult")
    expect(state.activePack?.tempHand[0]?.effects.some((effect) => effect.type === "enhancement")).toBe(true)
    expect(state.activePack?.tempHand[2]?.enhancement).toBeUndefined()
    // Temporary hand ids can collide with deck ids; edits must stay in the pack.
    expect(state.fullDeck.find((entry) => entry.id === "c-1")?.enhancement).toBeUndefined()
    expect(state.fullDeck.find((entry) => entry.id === "c-2")?.enhancement).toBeUndefined()
    expect(state.messages.at(-1)?.markdown).toContain("on 2 card(s)")

    balatroStore.pickPackOption(hermit.id)
    state = balatroStore.state
    expect(state.money).toBe(20)
    expect(state.phase).toBe("shop")
    expect(state.activePack).toBeUndefined()
  })

  test("targeted destruction removes temporary cards only", () => {
    const first = { ...card("A", "S"), id: "c-1" }
    const second = card("K", "H")
    const hanged = consumableOption("The Hanged Man")
    const hermit = consumableOption("The Hermit")
    startPack({
      packKind: "Arcana",
      remainingPicks: 2,
      options: [hanged, hermit],
      tempHand: [first, second],
    })

    expect(balatroStore.pickPackOption(hanged.id, [first.id])).toEqual({ ok: true, done: false })
    const state = balatroStore.state
    expect(state.activePack?.tempHand.map((entry) => entry.id)).toEqual([second.id])
    expect(state.fullDeck).toHaveLength(52)
    expect(state.fullDeck.some((entry) => entry.id === "c-1")).toBe(true)
  })

  test("hand-wide Spectral cards act on the temporary hand", () => {
    const tempHand = [card("A", "H"), card("K", "D")]
    const sigil = consumableOption("Sigil")
    const blackHole = consumableOption("Black Hole")
    startPack({
      packKind: "Spectral",
      remainingPicks: 2,
      options: [sigil, blackHole],
      tempHand,
    })

    balatroStore.pickPackOption(sigil.id)
    const state = balatroStore.state
    expect(state.activePack?.tempHand.every((entry) => entry.suit === "S")).toBe(true)
    // c-14 is the Ace of Hearts in the run deck; temp-hand edits must not convert it.
    expect(state.fullDeck.find((entry) => entry.id === "c-14")?.suit).toBe("H")
  })

  test("opening an Arcana booster creates a temporary hand with unique ids", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "shop"
    state.money = 10
    state.shopItems = [
      {
        id: "test-arcana-pack",
        section: "booster",
        kind: "booster",
        name: "Arcana Pack",
        description: "Choose 1 of 3 Tarot cards",
        price: 4,
        packKind: "Arcana",
        chooseCount: 1,
      },
    ]
    balatroStore.restore(state)
    const bought = balatroStore.buyShopItem("test-arcana-pack")
    expect(bought.openedPack).toBe(true)
    const pack = balatroStore.state.activePack!
    expect(pack.tempHand).toHaveLength(8)
    const ids = pack.tempHand.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(8)
    const deckIds = new Set(balatroStore.state.fullDeck.map((entry) => entry.id))
    expect(ids.some((id) => deckIds.has(id))).toBe(false)
    expect(pack.options).toHaveLength(3)
  })
})
