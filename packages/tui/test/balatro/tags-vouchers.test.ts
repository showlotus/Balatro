import { describe, expect, test } from "bun:test"
import { balatroStore } from "../../src/feature-plugins/game/balatro/store"
import { BOSS_POOL, DECKS, TAG_POOL, VOUCHER_POOL, createDeck, createPackOptions, createShopItems } from "../../src/feature-plugins/game/balatro/data"
import { cards, snapshot, startPlaying } from "./helpers"

/** Puts a Tag on the current Blind's skip slot and skips it. */
function skipWithTag(tagName: string, extra: { money?: number; skips?: number; handsPlayed?: number; unusedDiscards?: number } = {}) {
  const tag = TAG_POOL.find((entry) => entry.name === tagName)
  if (!tag) throw new Error(`tag ${tagName} missing from the pool`)
  balatroStore.startNewRun("red", "white")
  const state = snapshot()
  state.phase = "blinds"
  state.currentBlindIndex = 0
  state.money = extra.money ?? 0
  state.skips = extra.skips ?? 0
  state.handsPlayed = extra.handsPlayed ?? 0
  state.unusedDiscards = extra.unusedDiscards ?? 0
  state.blinds = [
    { kind: "small", name: "Small Blind", target: 300, reward: 3, skipTag: tag, status: "current" },
    { kind: "big", name: "Big Blind", target: 450, reward: 4, status: "upcoming" },
    { kind: "boss", name: "Boss", target: 600, reward: 5, status: "upcoming" },
  ]
  balatroStore.restore(state)
  balatroStore.skipCurrentBlind()
}

describe("tag pool", () => {
  test("covers all 24 original tags", () => {
    expect(TAG_POOL).toHaveLength(24)
  })

  test("every tag has an effect and a unique name", () => {
    const names = TAG_POOL.map((entry) => entry.name)
    expect(new Set(names).size).toBe(names.length)
    for (const tag of TAG_POOL) expect(tag.effect).toBeDefined()
  })
})

describe("tags that pay out immediately", () => {
  test("Economy Tag doubles money up to $40", () => {
    skipWithTag("Economy Tag", { money: 10 })
    expect(balatroStore.state.money).toBe(20)
  })

  test("Economy Tag respects the $40 cap", () => {
    skipWithTag("Economy Tag", { money: 100 })
    expect(balatroStore.state.money).toBe(140)
  })

  test("Speed Tag pays per earlier skip, excluding this one", () => {
    skipWithTag("Speed Tag", { money: 0, skips: 2 })
    expect(balatroStore.state.money).toBe(10) // 2 earlier skips x $5
    expect(balatroStore.state.skips).toBe(3)
  })

  test("Handy Tag pays per hand already played", () => {
    skipWithTag("Handy Tag", { money: 0, handsPlayed: 7 })
    expect(balatroStore.state.money).toBe(7)
  })

  test("Garbage Tag pays per unused discard", () => {
    skipWithTag("Garbage Tag", { money: 0, unusedDiscards: 4 })
    expect(balatroStore.state.money).toBe(4)
  })

  test("Top-up Tag creates free Jokers", () => {
    skipWithTag("Top-up Tag")
    expect(balatroStore.state.jokers).toHaveLength(2)
  })
})

describe("tags that modify the next shop", () => {
  /**
   * Wins a blind after applying a pre-shop flag. Solid stores reject direct
   * top-level assignment, so the flag is written through restore().
   */
  async function reachShopWith(flag: (state: ReturnType<typeof snapshot>) => void, money = 30) {
    startPlaying({ hand: cards("AS AH"), target: 1, money })
    const state = snapshot()
    flag(state)
    balatroStore.restore(state)
    await balatroStore.playIndices([1, 2])
  }

  test("D6 Tag makes the first reroll free without raising the price", async () => {
    await reachShopWith((state) => {
      state.rerollFree = true
    })
    expect(balatroStore.state.rerollCost).toBe(5)

    const money = balatroStore.state.money
    balatroStore.rerollShop()
    expect(balatroStore.state.money).toBe(money) // free
    expect(balatroStore.state.rerollCost).toBe(5) // unchanged

    balatroStore.rerollShop()
    expect(balatroStore.state.money).toBe(money - 5)
    expect(balatroStore.state.rerollCost).toBe(6)
  })

  test("Coupon Tag makes cards free for one shop", async () => {
    await reachShopWith((state) => {
      state.shopFree = true
    }, 20)
    const item = balatroStore.state.shopItems.find((entry) => entry.section === "card" && !entry.sold)
    if (!item) throw new Error("shop had no card")
    const before = balatroStore.state.money
    const result = balatroStore.buyShopItem(item.id)
    expect(result.ok).toBe(true)
    expect(balatroStore.state.money).toBe(before)
  })

  test("Uncommon Tag adds a free Joker to the shop", async () => {
    await reachShopWith((state) => {
      state.freeJokerRarity = "Uncommon"
    })
    const free = balatroStore.state.shopItems.find((entry) => entry.price === 0 && entry.kind === "joker")
    expect(free).toBeDefined()
  })

  test("Voucher Tag adds an extra Voucher", async () => {
    await reachShopWith((state) => {
      state.extraVoucher = true
    })
    const vouchers = balatroStore.state.shopItems.filter((entry) => entry.section === "voucher")
    expect(vouchers.length).toBe(2)
  })
})
describe("tags that change the round", () => {
  test("Juggle Tag adds hand size for the next round", async () => {
    skipWithTag("Juggle Tag")
    expect(balatroStore.state.nextHandSizeBonus).toBe(3)
  })

  test("Investment Tag pays out after defeating the Boss", async () => {
    const tag = TAG_POOL.find((entry) => entry.name === "Investment Tag")!
    startPlaying({
      hand: cards("AS AH"),
      target: 1,
      money: 0,
      phase: "playing",
    })
    const state = snapshot()
    state.currentBlindIndex = 2
    state.blinds = [
      { kind: "small", name: "Small Blind", target: 1, reward: 3, status: "defeated" },
      { kind: "big", name: "Big Blind", target: 1, reward: 4, status: "defeated" },
      { kind: "boss", name: "The Hook", target: 1, reward: 5, status: "current" },
    ]
    state.tags = [{ ...tag, triggered: false }]
    balatroStore.restore(state)

    await balatroStore.playIndices([1, 2])
    const defeat = balatroStore.state.messages.find((message) => message.kind === "defeat")
    expect(defeat?.markdown).toContain("Investment Tag")
  })
})

describe("voucher pool", () => {
  test("covers all 32 original Vouchers", () => {
    expect(VOUCHER_POOL).toHaveLength(32)
  })

  test("every voucher has an effect and a unique name", () => {
    const names = VOUCHER_POOL.map((entry) => entry.name)
    expect(new Set(names).size).toBe(names.length)
    for (const voucher of VOUCHER_POOL) expect(voucher.effect).toBeDefined()
  })

  test("every requires chain points at a Voucher in the pool", () => {
    const names = new Set(VOUCHER_POOL.map((entry) => entry.name))
    for (const voucher of VOUCHER_POOL) {
      if (voucher.requires) expect(names.has(voucher.requires)).toBe(true)
    }
  })
})

describe("voucher effects", () => {
  /** Buys the named voucher from a one-item shop and returns the resulting state. */
  function buyVoucher(name: string, money = 50) {
    const voucher = VOUCHER_POOL.find((entry) => entry.name === name)
    if (!voucher) throw new Error(`voucher ${name} missing from the pool`)
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "shop"
    state.money = money
    state.shopItems = [
      {
        id: `test-voucher-${name}`,
        section: "voucher",
        kind: "voucher",
        name: voucher.name,
        description: voucher.description,
        price: 10,
        voucher: voucher.effect,
      },
    ]
    balatroStore.restore(state)
    balatroStore.buyShopItem(`test-voucher-${name}`)
    return balatroStore.state
  }

  test("Grabber adds a hand per round", () => {
    expect(buyVoucher("Grabber").maxHands).toBe(5)
  })

  test("Wasteful adds a discard per round", () => {
    expect(buyVoucher("Wasteful").maxDiscards).toBe(5) // Red Deck already has 4
  })

  test("Paint Brush adds hand size", () => {
    expect(buyVoucher("Paint Brush").handSize).toBe(9)
  })

  test("Antimatter adds a Joker slot", () => {
    expect(buyVoucher("Antimatter").jokerSlots).toBe(6)
  })

  test("Crystal Ball adds a consumable slot", () => {
    expect(buyVoucher("Crystal Ball").consumableSlots).toBe(3)
  })

  test("Reroll Surplus discounts rerolls", () => {
    expect(buyVoucher("Reroll Surplus").rerollDiscount).toBe(2)
  })

  test("Seed Money and Money Tree raise the interest cap", () => {
    expect(buyVoucher("Seed Money").interestCap).toBe(50)
    expect(buyVoucher("Money Tree").interestCap).toBe(100)
  })

  test("Clearance Sale and Liquidation discount the shop", () => {
    expect(buyVoucher("Clearance Sale").shopDiscount).toBe(25)
    expect(buyVoucher("Liquidation").shopDiscount).toBe(50)
  })

  test("Observatory raises the Planet multiplier", () => {
    expect(buyVoucher("Observatory").planetXMult).toBe(1.5)
  })

  test("Tarot and Planet Merchants raise the matching shop rate", () => {
    expect(buyVoucher("Tarot Merchant").shopRates.tarot).toBe(8)
    expect(buyVoucher("Planet Merchant").shopRates.planet).toBe(8)
    expect(buyVoucher("Tarot Tycoon").shopRates.tarot).toBe(16)
    expect(buyVoucher("Planet Tycoon").shopRates.planet).toBe(16)
  })

  test("Magic Trick unlocks playing cards in the shop", () => {
    expect(buyVoucher("Magic Trick").shopRates.playingCard).toBe(16)
  })

  test("Hone and Glow Up raise the edition rate", () => {
    expect(buyVoucher("Hone").editionRate).toBe(2)
    expect(buyVoucher("Glow Up").editionRate).toBe(4)
  })

  test("Omen Globe and Telescope set their pack flags", () => {
    expect(buyVoucher("Omen Globe").spectralInArcana).toBe(true)
    expect(buyVoucher("Telescope").telescope).toBe(true)
  })

  test("Director's Cut and Retcon grant Boss rerolls", () => {
    expect(buyVoucher("Director's Cut").bossRerolls).toBe(1)
    expect(buyVoucher("Retcon").bossRerolls).toBe(-1) // -1 = unlimited
  })

  test("Hieroglyph trades an Ante for one fewer hand", () => {
    const state = buyVoucher("Hieroglyph")
    expect(state.maxHands).toBe(3) // Red Deck 4 - 1
  })

  test("Petroglyph trades an Ante for one fewer discard", () => {
    const state = buyVoucher("Petroglyph")
    expect(state.maxDiscards).toBe(3) // Red Deck 4 - 1
  })

  test("bought Vouchers are recorded so the shop stops offering them", () => {
    expect(buyVoucher("Grabber").boughtVouchers).toContain("Grabber")
  })

  test("Director's Cut rerolls the Boss for $10 and spends the allowance", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "blinds"
    state.currentBlindIndex = 2
    state.money = 50
    state.bossRerolls = 1
    state.bossRerollsUsed = 0
    const before = state.blinds[2]!.name
    balatroStore.restore(state)

    const result = balatroStore.rerollBoss()
    expect(result.ok).toBe(true)
    expect(balatroStore.state.money).toBe(40)
    expect(balatroStore.state.bossRerollsUsed).toBe(1)
    expect(balatroStore.state.blinds[2]!.name).not.toBe(before)
  })

  test("Director's Cut refuses a second reroll in the same Ante", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "blinds"
    state.currentBlindIndex = 2
    state.money = 50
    state.bossRerolls = 1
    state.bossRerollsUsed = 0
    balatroStore.restore(state)

    expect(balatroStore.rerollBoss().ok).toBe(true)
    expect(balatroStore.bossRerollsLeft()).toBe(0)
    expect(balatroStore.rerollBoss()).toMatchObject({ ok: false, reason: "No Boss rerolls left this Ante" })
  })

  test("Retcon rerolls the Boss without limit", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "blinds"
    state.currentBlindIndex = 2
    state.money = 100
    state.bossRerolls = -1
    balatroStore.restore(state)

    expect(balatroStore.bossRerollsLeft()).toBe(-1)
    expect(balatroStore.rerollBoss().ok).toBe(true)
    expect(balatroStore.rerollBoss().ok).toBe(true)
    expect(balatroStore.state.money).toBe(80)
  })

  test("rerolling the Boss needs the money", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "blinds"
    state.currentBlindIndex = 2
    state.money = 5
    state.bossRerolls = 1
    balatroStore.restore(state)

    expect(balatroStore.rerollBoss()).toMatchObject({ ok: false, reason: "Need $10" })
    expect(balatroStore.state.money).toBe(5)
  })

  test("without the Voucher there is nothing to reroll", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "blinds"
    state.currentBlindIndex = 2
    state.money = 50
    balatroStore.restore(state)

    expect(balatroStore.bossRerollsLeft()).toBe(0)
    expect(balatroStore.rerollBoss()).toMatchObject({ ok: false, reason: "Needs Director's Cut" })
  })

  test("the Boss can only be rerolled once the other Blinds are done", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "blinds"
    state.currentBlindIndex = 0
    state.money = 50
    state.bossRerolls = 1
    balatroStore.restore(state)

    expect(balatroStore.rerollBoss()).toMatchObject({ ok: false, reason: "Boss Blind is not up yet" })
  })

  test("a shop discount actually lowers the price paid", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "shop"
    state.money = 50
    state.shopDiscount = 50
    state.shopItems = [
      {
        id: "discounted-joker",
        section: "card",
        kind: "joker",
        name: "Joker",
        description: "+4 Mult",
        price: 4,
        joker: { id: "discounted-joker-card", name: "Joker", rarity: "Common", description: "+4 Mult", sellValue: 1, effect: { kind: "flat-mult", value: 4 } },
      },
    ]
    balatroStore.restore(state)
    balatroStore.buyShopItem("discounted-joker")
    expect(balatroStore.state.money).toBe(48) // $4 at 50% off
  })

  test("reroll discount lowers the reroll cost", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "shop"
    state.money = 50
    state.rerollCost = 5
    state.rerollDiscount = 2
    balatroStore.restore(state)
    balatroStore.rerollShop()
    expect(balatroStore.state.money).toBe(47) // $5 - $2
  })
})

describe("interest", () => {
  test("pays $1 per $5 held, capped by the interest cap", async () => {
    startPlaying({ hand: cards("AS AH"), target: 1, money: 100 })
    await balatroStore.playIndices([1, 2])
    const defeat = balatroStore.state.messages.find((message) => message.kind === "defeat")
    expect(defeat?.markdown).toContain("| Interest | +$5 |") // cap 25 / 5
  })
})

describe("deck pool", () => {
  test("standard deck is 52 plain cards", () => {
    const deck = createDeck()
    expect(deck).toHaveLength(52)
    expect(deck.every((entry) => entry.effects.length === 0)).toBe(true)
  })

  test("every deck declares a name and description", () => {
    for (const deck of DECKS) {
      expect(deck.name.length).toBeGreaterThan(0)
      expect(deck.description.length).toBeGreaterThan(0)
    }
  })

  test("Abandoned Deck has no face cards", () => {
    balatroStore.startNewRun("abandoned", "white")
    const faces = balatroStore.state.deckRemaining.filter((entry) => ["J", "Q", "K"].includes(entry.rank))
    expect(faces).toHaveLength(0)
    expect(balatroStore.state.deckRemaining).toHaveLength(40)
  })

  test("Checkered Deck keeps only Spades and Hearts", () => {
    balatroStore.startNewRun("checkered", "white")
    const suits = new Set(balatroStore.state.deckRemaining.map((entry) => entry.suit))
    expect([...suits].sort()).toEqual(["H", "S"])
    expect(balatroStore.state.deckRemaining).toHaveLength(52)
  })

  test("Magic Deck starts with two The Fool cards", () => {
    balatroStore.startNewRun("magic", "white")
    expect(balatroStore.state.consumables.map((entry) => entry.name)).toEqual(["The Fool", "The Fool"])
  })

  test("Ghost Deck starts with a Hex", () => {
    balatroStore.startNewRun("ghost", "white")
    expect(balatroStore.state.consumables.map((entry) => entry.name)).toEqual(["Hex"])
  })

  test("every other deck starts empty", () => {
    for (const deck of DECKS) {
      if (deck.id === "magic" || deck.id === "ghost") continue
      balatroStore.startNewRun(deck.id, "white")
      expect(balatroStore.state.jokers).toHaveLength(0)
      expect(balatroStore.state.consumables).toHaveLength(0)
    }
  })

  test("deck starting stats match the original", () => {
    const cases: { id: string; money: number; hands: number; discards: number; handSize: number; jokers: number }[] = [
      { id: "red", money: 4, hands: 4, discards: 4, handSize: 8, jokers: 5 },
      { id: "blue", money: 4, hands: 5, discards: 3, handSize: 8, jokers: 5 },
      { id: "yellow", money: 14, hands: 4, discards: 3, handSize: 8, jokers: 5 },
      { id: "black", money: 4, hands: 3, discards: 3, handSize: 8, jokers: 6 },
      { id: "nebula", money: 4, hands: 4, discards: 3, handSize: 8, jokers: 5 },
      { id: "painted", money: 4, hands: 4, discards: 3, handSize: 10, jokers: 4 },
    ]
    for (const entry of cases) {
      balatroStore.startNewRun(entry.id, "white")
      const state = balatroStore.state
      expect({ money: state.money, hands: state.maxHands, discards: state.maxDiscards, handSize: state.handSize, jokers: state.jokerSlots }).toEqual({
        money: entry.money,
        hands: entry.hands,
        discards: entry.discards,
        handSize: entry.handSize,
        jokers: entry.jokers,
      })
    }
  })
})

describe("boss pool", () => {
  test("every boss declares an effect", () => {
    for (const boss of BOSS_POOL) expect(boss.effect).toBeDefined()
  })

  test("boss names are unique", () => {
    const names = BOSS_POOL.map((entry) => entry.name)
    expect(new Set(names).size).toBe(names.length)
  })
})

describe("shop generation", () => {
  /** The default shop config, matching a fresh run's state. */
  const config = {
    rates: { joker: 20, tarot: 4, planet: 4, playingCard: 0, spectral: 0 },
    slots: 2,
    packSlots: 2,
    boughtVouchers: [],
    enhancements: false,
    editionRate: 1,
    telescope: false,
    spectralInArcana: false,
    firstShop: false,
  }

  test("fills exactly the configured number of card slots", () => {
    const shop = createShopItems(1, config)
    expect(shop.filter((entry) => entry.section === "card")).toHaveLength(2)
  })

  test("never repeats a Joker within one shop", () => {
    // Jokers are the only type at a joker-only rate, so all slots draw Jokers.
    const jokersOnly = { ...config, slots: 3, rates: { ...config.rates, tarot: 0, planet: 0 } }
    const shop = createShopItems(1, jokersOnly)
    const names = shop.filter((entry) => entry.kind === "joker").map((entry) => entry.name)
    expect(names).toHaveLength(3)
    expect(new Set(names).size).toBe(3)
  })

  test("always stocks one Voucher and two Booster Packs", () => {
    const shop = createShopItems(1, config)
    expect(shop.filter((entry) => entry.section === "voucher")).toHaveLength(1)
    expect(shop.filter((entry) => entry.section === "booster")).toHaveLength(2)
  })

  test("the first shop of a run forces a Buffoon Pack", () => {
    const shop = createShopItems(1, { ...config, firstShop: true })
    const packs = shop.filter((entry) => entry.section === "booster")
    expect(packs.some((entry) => entry.packKind === "Buffoon")).toBe(true)
  })

  test("never offers a Voucher whose prerequisite is missing", () => {
    for (let seed = 0; seed < 30; seed++) {
      const shop = createShopItems(seed, config)
      const voucher = shop.find((entry) => entry.section === "voucher")
      const def = VOUCHER_POOL.find((entry) => entry.name === voucher?.name)
      // With nothing bought yet, only root Vouchers may appear.
      if (def) expect(def.requires).toBeUndefined()
    }
  })

  test("skips Vouchers the run already owns", () => {
    const owned = { ...config, boughtVouchers: VOUCHER_POOL.filter((entry) => !entry.requires).map((entry) => entry.name) }
    const shop = createShopItems(1, owned)
    const voucher = shop.find((entry) => entry.section === "voucher")
    // Only chained Vouchers remain, so the slot must hold one of those.
    expect(VOUCHER_POOL.find((entry) => entry.name === voucher?.name)?.requires).toBeDefined()
  })

  test("Illusion lets playing cards reach the shop", () => {
    const cardsOnly = {
      ...config,
      enhancements: true,
      rates: { joker: 0, tarot: 0, planet: 0, playingCard: 20, spectral: 0 },
    }
    const shop = createShopItems(1, cardsOnly)
    expect(shop.filter((entry) => entry.kind === "playing_card")).toHaveLength(2)
  })
})

describe("pack contents", () => {
  test("Buffoon Packs hold distinct Jokers", () => {
    const options = createPackOptions("Buffoon", 2)
    expect(options).toHaveLength(2)
    expect(options.every((option) => option.kind === "joker")).toBe(true)
    expect(new Set(options.map((option) => option.name)).size).toBe(2)
  })

  test("Arcana Packs draw Tarots and Celestial Packs draw Planets", () => {
    expect(createPackOptions("Arcana", 3).every((option) => option.kind === "tarot")).toBe(true)
    expect(createPackOptions("Celestial", 3).every((option) => option.kind === "planet")).toBe(true)
    expect(createPackOptions("Spectral", 2).every((option) => option.kind === "spectral")).toBe(true)
  })

  test("Telescope guarantees the most played hand's Planet", () => {
    const options = createPackOptions("Celestial", 3, { telescopeHand: "Flush" })
    expect(options.some((option) => option.name === "Jupiter")).toBe(true)
  })

  test("Omen Globe slips a Spectral card into an Arcana Pack", () => {
    const options = createPackOptions("Arcana", 3, { spectralInArcana: true })
    expect(options.some((option) => option.kind === "spectral")).toBe(true)
  })
})
