import { describe, expect, test } from "bun:test"
import { balatroStore } from "../../src/feature-plugins/game/balatro/store"
import type { ConsumableCard, ShopItem } from "../../src/feature-plugins/game/balatro/types"
import { cards, joker, snapshot, startPlaying } from "./helpers"

function shopJoker(id: string, price = 3): ShopItem {
  return {
    id,
    section: "card",
    kind: "joker",
    name: "Joker",
    description: "+4 Mult",
    price,
    joker: joker("Joker", { kind: "flat-mult", value: 4 }, { sellValue: 1 }),
  }
}

function shopConsumable(id: string, price = 3): ShopItem {
  return {
    id,
    section: "card",
    kind: "tarot",
    name: "The Hermit",
    description: "Doubles money",
    price,
    consumable: { id: `${id}-card`, name: "The Hermit", kind: "Tarot", description: "Doubles money", sellValue: 1 },
  }
}

function shopState(items: ShopItem[], overrides: Partial<ReturnType<typeof snapshot>> = {}) {
  balatroStore.startNewRun("red", "white")
  const state = snapshot()
  state.phase = "shop"
  state.money = 20
  state.shopItems = items
  balatroStore.restore({ ...state, ...overrides })
}

function consumable(id: string): ConsumableCard {
  return { id, name: "The Hermit", kind: "Tarot", description: "Doubles money", sellValue: 1 }
}

describe("shop purchases", () => {
  test("buyIndices buys several items in order and spends their prices", () => {
    shopState([shopJoker("a", 3), shopJoker("b", 4)])
    const result = balatroStore.buyIndices([1, 2])
    expect(result).toEqual({ ok: true, openedPack: false })
    expect(balatroStore.state.money).toBe(13)
    expect(balatroStore.state.jokers).toHaveLength(2)
    expect(balatroStore.state.shopItems.every((item) => item.sold)).toBe(true)
  })

  test("buyIndices stops at the first item that cannot be bought", () => {
    shopState([shopJoker("a", 3), shopJoker("b", 4)], { money: 5 })
    const result = balatroStore.buyIndices([1, 2])
    expect(result).toEqual({ ok: false, reason: "Need $4" })
    expect(balatroStore.state.money).toBe(2)
    expect(balatroStore.state.jokers).toHaveLength(1)
    expect(balatroStore.state.shopItems[0]!.sold).toBe(true)
    expect(balatroStore.state.shopItems[1]!.sold).toBeUndefined()
  })

  test("buyIndices stops and opens the pack after buying a Booster Pack", () => {
    const pack: ShopItem = {
      id: "arcana-pack",
      section: "booster",
      kind: "booster",
      name: "Arcana Pack",
      description: "Choose 1 of up to 3 Tarot cards",
      price: 4,
      packKind: "Arcana",
      chooseCount: 1,
    }
    shopState([pack, shopJoker("b", 3)], { money: 20 })
    const result = balatroStore.buyIndices([1, 2])
    expect(result).toEqual({ ok: true, openedPack: true })
    expect(balatroStore.state.phase).toBe("pack")
    expect(balatroStore.state.activePack?.name).toBe("Arcana Pack")
    expect(balatroStore.state.money).toBe(16)
    expect(balatroStore.state.shopItems[0]!.sold).toBe(true)
    expect(balatroStore.state.shopItems[1]!.sold).toBeUndefined()
    expect(balatroStore.state.jokers).toHaveLength(0)
  })

  test("buyShopItem refuses when money or slots run out", () => {
    shopState([shopJoker("a", 5)], { money: 2 })
    expect(balatroStore.buyShopItem("a")).toEqual({ ok: false, reason: "Need $5" })
    expect(balatroStore.state.money).toBe(2)
    expect(balatroStore.state.shopItems[0]!.sold).toBeUndefined()
    expect(balatroStore.state.jokers).toHaveLength(0)

    shopState([shopJoker("b", 1)], {
      money: 20,
      jokers: Array.from({ length: 5 }, (_, index) => joker(`J${index}`, { kind: "flat-mult", value: 1 })),
    })
    expect(balatroStore.buyShopItem("b")).toEqual({ ok: false, reason: "Joker slots full" })

    shopState([shopConsumable("c", 1)], {
      money: 20,
      consumables: [consumable("x"), consumable("y")],
    })
    expect(balatroStore.buyShopItem("c")).toEqual({ ok: false, reason: "Consumable slots full" })
  })
})

describe("Joker and consumable management", () => {
  test("moveJoker swaps Jokers in place and ignores moves past the ends", () => {
    startPlaying({
      hand: cards("AS"),
      jokers: [
        joker("A", { kind: "flat-mult", value: 1 }),
        joker("B", { kind: "flat-mult", value: 2 }),
        joker("C", { kind: "flat-mult", value: 3 }),
      ],
    })
    balatroStore.moveJoker(0, 1)
    expect(balatroStore.state.jokers.map((entry) => entry.name)).toEqual(["B", "A", "C"])
    balatroStore.moveJoker(0, -1)
    expect(balatroStore.state.jokers.map((entry) => entry.name)).toEqual(["B", "A", "C"])
    balatroStore.moveJoker(2, 1)
    expect(balatroStore.state.jokers.map((entry) => entry.name)).toEqual(["B", "A", "C"])
    balatroStore.moveJoker(2, -1)
    expect(balatroStore.state.jokers.map((entry) => entry.name)).toEqual(["B", "C", "A"])
  })

  test("sellJoker pays the sell value and writes the sale line", () => {
    startPlaying({
      hand: cards("AS"),
      money: 10,
      jokers: [
        joker("Joker", { kind: "flat-mult", value: 4 }, { sellValue: 3 }),
        joker("Crafty Joker", { kind: "flat-mult", value: 2 }, { sellValue: 2 }),
      ],
    })
    balatroStore.sellJoker(0)
    expect(balatroStore.state.jokers.map((entry) => entry.name)).toEqual(["Crafty Joker"])
    expect(balatroStore.state.money).toBe(13)
    expect(balatroStore.state.messages.at(-1)?.markdown).toContain("Sold Joker **Joker** (+$3)")
    expect(balatroStore.state.messages.at(-1)?.markdown).toContain("Money: **$13**")
  })

  test("selling a Joker fires its on-sell effect", () => {
    startPlaying({
      hand: cards("AS"),
      money: 5,
      jokers: [joker("Luchador", { kind: "disable-boss-on-sell" }, { sellValue: 2 })],
    })
    balatroStore.sellJoker(0)
    expect(balatroStore.state.jokers).toHaveLength(0)
    expect(balatroStore.state.money).toBe(7)
    expect(balatroStore.state.bossDisabled).toBe(true)
    expect(balatroStore.state.messages.at(-1)?.markdown).toContain("Boss Blind disabled")
  })

  test("sellConsumable removes the card, pays its sell value and writes the line", () => {
    startPlaying({
      hand: cards("AS"),
      money: 10,
      consumables: [
        { id: "hermit", name: "The Hermit", kind: "Tarot", description: "Doubles money", sellValue: 2 },
        { id: "mercury", name: "Mercury", kind: "Planet", description: "Level up Pair", sellValue: 1 },
      ],
    })
    balatroStore.sellConsumable(0)
    expect(balatroStore.state.consumables.map((entry) => entry.id)).toEqual(["mercury"])
    expect(balatroStore.state.money).toBe(12)
    expect(balatroStore.state.messages.at(-1)?.markdown).toContain("Sold **The Hermit** (+$2)")
    balatroStore.sellConsumable(5)
    expect(balatroStore.state.money).toBe(12)
  })
})

describe("card selection and sorting", () => {
  test("opens the selector, moves the cursor with wrap-around and toggles cards up to the cap", () => {
    startPlaying({ hand: cards("AS AH AD AC KS KH") })
    balatroStore.openCardSelect("play")
    expect(balatroStore.state.cardSelect?.mode).toBe("play")
    expect(balatroStore.state.cardSelect?.cursor).toBe(0)
    expect(balatroStore.state.cardSelect?.selectedIds).toHaveLength(0)

    balatroStore.moveCardSelectCursor(-1)
    expect(balatroStore.state.cardSelect?.cursor).toBe(5)
    balatroStore.moveCardSelectCursor(1)
    expect(balatroStore.state.cardSelect?.cursor).toBe(0)

    for (let index = 0; index < 6; index++) balatroStore.toggleCardSelectAt(index)
    const hand = balatroStore.state.hand
    expect(balatroStore.state.cardSelect?.selectedIds).toEqual(hand.slice(0, 5).map((entry) => entry.id))
    balatroStore.toggleCardSelectAt(0)
    expect(balatroStore.state.cardSelect?.selectedIds).toHaveLength(4)

    balatroStore.closeCardSelect()
    expect(balatroStore.state.cardSelect).toBeUndefined()
    balatroStore.openCardSelect("buy")
    expect(balatroStore.state.cardSelect).toBeUndefined()
  })

  test("toggleSortMode re-sorts the hand and keeps the selector cursor on the same card", () => {
    startPlaying({ hand: cards("2S AS 10H KH 3C") })
    balatroStore.openCardSelect("play")
    const trackedId = balatroStore.state.hand[0]!.id

    balatroStore.toggleSortMode()
    expect(balatroStore.state.sortMode).toBe("suit")
    expect(balatroStore.state.hand.map((entry) => `${entry.rank}${entry.suit}`)).toEqual([
      "AS",
      "2S",
      "KH",
      "10H",
      "3C",
    ])
    expect(balatroStore.state.hand[balatroStore.state.cardSelect!.cursor]!.id).toBe(trackedId)

    balatroStore.toggleSortMode()
    expect(balatroStore.state.sortMode).toBe("rank")
    expect(balatroStore.state.hand.map((entry) => `${entry.rank}${entry.suit}`)).toEqual([
      "AS",
      "KH",
      "10H",
      "3C",
      "2S",
    ])
    expect(balatroStore.state.hand[balatroStore.state.cardSelect!.cursor]!.id).toBe(trackedId)
  })

  test("toggleSortMode only works in a live Playing run with cards in hand", () => {
    balatroStore.startNewRun("red", "white")
    balatroStore.toggleSortMode()
    expect(balatroStore.state.sortMode).toBe("rank")

    startPlaying({ hand: cards("2S AS 10H KH 3C") })
    balatroStore.restore(Object.assign(snapshot(), { animating: true }))
    balatroStore.toggleSortMode()
    expect(balatroStore.state.sortMode).toBe("rank")

    startPlaying({ hand: [] })
    balatroStore.toggleSortMode()
    expect(balatroStore.state.sortMode).toBe("rank")
  })

  test("openConsumeTarget sets the selector limit from the consumable", () => {
    startPlaying({
      hand: cards("AS AH AD"),
      consumables: [
        {
          id: "empress",
          name: "The Empress",
          kind: "Tarot",
          description: "Enhances up to 2 selected cards into Mult cards",
          sellValue: 1,
          targetCount: 2,
        },
      ],
    })
    expect(balatroStore.openConsumeTarget(0)).toBe(true)
    expect(balatroStore.state.cardSelect?.mode).toBe("consume")
    expect(balatroStore.state.cardSelect?.consumeIndex).toBe(0)
    expect(balatroStore.state.cardSelect?.consumeLimit).toBe(2)
    expect(balatroStore.state.cardSelect?.selectedIds).toHaveLength(0)
    balatroStore.toggleCardSelectAt(0)
    balatroStore.toggleCardSelectAt(1)
    balatroStore.toggleCardSelectAt(2)
    expect(balatroStore.state.cardSelect?.selectedIds).toHaveLength(2)

    expect(balatroStore.openConsumeTarget(9)).toBe(false)
    balatroStore.startNewRun("red", "white")
    expect(balatroStore.openConsumeTarget(0)).toBe(false)
  })
})
