import type {
  BlindInfo,
  ConsumableCard,
  DeckDef,
  JokerCard,
  PackOption,
  PlayingCard,
  PokerHandStat,
  Rank,
  ShopItem,
  StakeDef,
  Suit,
  TagItem,
} from "./types"

export const DECKS: DeckDef[] = [
  { id: "red", name: "Red Deck", description: "+1 discard every round" },
  { id: "blue", name: "Blue Deck", description: "+1 hand every round" },
  { id: "yellow", name: "Yellow Deck", description: "Start with extra $10" },
  { id: "green", name: "Green Deck", description: "$2 per remaining Hand, $1 per remaining Discard; no Interest" },
  { id: "black", name: "Black Deck", description: "+1 Joker slot, -1 hand every round" },
  { id: "magic", name: "Magic Deck", description: "Start run with Crystal Ball voucher and 2 copies of The Fool" },
  { id: "nebula", name: "Nebula Deck", description: "Start run with Telescope voucher, -1 consumable slot" },
  { id: "ghost", name: "Ghost Deck", description: "Spectral cards may appear in the shop; start with a Hex card" },
  { id: "abandoned", name: "Abandoned Deck", description: "Start run with no Face Cards in your deck" },
]

export const STAKES: StakeDef[] = [
  { id: "white", name: "White Stake", description: "Base difficulty" },
  { id: "red", name: "Red Stake", description: "Small Blind gives no reward money" },
  { id: "blue", name: "Blue Stake", description: "-1 Discard (applies White + Red + Green + Black + Blue rules)" },
]

export const SUIT_SYMBOL: Record<Suit, string> = {
  S: "♠",
  H: "♥",
  C: "♣",
  D: "♦",
}

export const SUIT_ORDER: Record<Suit, number> = {
  S: 0,
  H: 1,
  C: 2,
  D: 3,
}

export const RANK_ORDER: Record<Rank, number> = {
  A: 14,
  K: 13,
  Q: 12,
  J: 11,
  "10": 10,
  "9": 9,
  "8": 8,
  "7": 7,
  "6": 6,
  "5": 5,
  "4": 4,
  "3": 3,
  "2": 2,
}

export const RANK_CHIPS: Record<Rank, number> = {
  A: 11,
  K: 10,
  Q: 10,
  J: 10,
  "10": 10,
  "9": 9,
  "8": 8,
  "7": 7,
  "6": 6,
  "5": 5,
  "4": 4,
  "3": 3,
  "2": 2,
}

export function createMockPokerHands(): PokerHandStat[] {
  return [
    { name: "Straight Flush", level: 1, chips: 100, mult: 8, played: 0 },
    { name: "Four of a Kind", level: 1, chips: 60, mult: 7, played: 0 },
    { name: "Full House", level: 1, chips: 40, mult: 4, played: 0 },
    { name: "Flush", level: 2, chips: 50, mult: 6, played: 1 },
    { name: "Straight", level: 1, chips: 30, mult: 4, played: 0 },
    { name: "Three of a Kind", level: 1, chips: 30, mult: 3, played: 0 },
    { name: "Two Pair", level: 1, chips: 20, mult: 2, played: 0 },
    { name: "Pair", level: 1, chips: 10, mult: 2, played: 0 },
    { name: "High Card", level: 1, chips: 5, mult: 1, played: 0 },
  ]
}

export function createMockBlinds(ante: number): BlindInfo[] {
  const base = ante * 300
  const skipTags: TagItem[] = [
    { id: `tag-uncommon-${ante}`, name: "Uncommon Tag", description: "Next shop has a free Uncommon Joker" },
    { id: `tag-econ-${ante}`, name: "Economy Tag", description: "Doubles your money (Max of $40)" },
  ]
  return [
    {
      kind: "small",
      name: "Small Blind",
      target: base,
      reward: 3,
      skipTag: skipTags[0],
      status: "current",
    },
    {
      kind: "big",
      name: "Big Blind",
      target: Math.round(base * 1.5),
      reward: 4,
      skipTag: skipTags[1],
      status: "upcoming",
    },
    {
      kind: "boss",
      name: ante % 2 === 1 ? "The Hook" : "The Wall",
      target: base * 2,
      reward: 5,
      bossEffect: ante % 2 === 1 ? "Discards 2 random cards per hand played" : "Extra large blind",
      status: "upcoming",
    },
  ]
}

export function createMockDeck(): PlayingCard[] {
  const suits: Suit[] = ["S", "H", "C", "D"]
  const ranks: Rank[] = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"]
  const cards: PlayingCard[] = []
  let idx = 1
  for (const suit of suits) {
    for (const rank of ranks) {
      const effects: string[] = []
      let enhancement: string | undefined
      let edition: string | undefined
      let seal: string | undefined
      if (rank === "A" && suit === "S") {
        enhancement = "Mult"
        edition = "Polychrome"
        seal = "Red Seal"
        effects.push("Mult (+4 Mult)", "Polychrome (X1.5 Mult)", "Red Seal (Retrigger once)")
      } else if (rank === "K" && suit === "H") {
        enhancement = "Glass"
        effects.push("Glass (X2 Mult, 1 in 4 chance to destroy)")
      } else if (rank === "10" && suit === "C") {
        edition = "Foil"
        effects.push("Foil (+50 Chips)")
      }
      cards.push({
        id: `c-${idx++}`,
        rank,
        suit,
        chips: RANK_CHIPS[rank],
        enhancement,
        edition,
        seal,
        effects,
      })
    }
  }
  return cards
}

export function createStarterJokers(): JokerCard[] {
  return [
    {
      id: "j-jolly",
      name: "Jolly Joker",
      rarity: "Common",
      description: "+8 Mult if played hand contains a Pair",
      sellValue: 2,
    },
    {
      id: "j-blueprint",
      name: "Blueprint",
      rarity: "Rare",
      edition: "Foil",
      description: "Copies ability of Joker to the right · Foil (+50 Chips)",
      sellValue: 5,
    },
  ]
}

export function createStarterConsumables(): ConsumableCard[] {
  return [
    {
      id: "con-jupiter",
      name: "Jupiter",
      kind: "Planet",
      description: "Level up Flush (+15 Chips, +2 Mult)",
      sellValue: 1,
    },
  ]
}

export function createMockShopItems(seed = 1): ShopItem[] {
  return [
    {
      id: `shop-joker-${seed}-1`,
      section: "card",
      kind: "joker",
      name: "Half Joker",
      description: "+20 Mult if played hand contains 3 or fewer cards",
      price: 5,
      joker: {
        id: `j-half-${seed}`,
        name: "Half Joker",
        rarity: "Common",
        description: "+20 Mult if played hand contains 3 or fewer cards",
        sellValue: 2,
      },
    },
    {
      id: `shop-tarot-${seed}-2`,
      section: "card",
      kind: "tarot",
      name: "The Empress",
      description: "Enhances 2 selected cards to Mult Cards (+4 Mult)",
      price: 3,
      consumable: {
        id: `con-empress-${seed}`,
        name: "The Empress",
        kind: "Tarot",
        description: "Enhances 2 selected cards to Mult Cards (+4 Mult)",
        sellValue: 1,
        targetCount: 2,
      },
    },
    {
      id: `shop-voucher-${seed}`,
      section: "voucher",
      kind: "voucher",
      name: "Overstock",
      description: "+1 card slot available in shop",
      price: 10,
    },
    {
      id: `shop-pack-arcana-${seed}`,
      section: "booster",
      kind: "booster",
      name: "Arcana Pack",
      description: "Choose 1 of up to 3 Tarot cards to be used immediately",
      price: 4,
      packKind: "Arcana",
      chooseCount: 1,
    },
    {
      id: `shop-pack-buffoon-${seed}`,
      section: "booster",
      kind: "booster",
      name: "Buffoon Pack",
      description: "Choose 1 of up to 2 Joker cards",
      price: 4,
      packKind: "Buffoon",
      chooseCount: 1,
    },
  ]
}

export function createMockPackOptions(packKind: "Arcana" | "Celestial" | "Buffoon" | "Standard" | "Spectral"): PackOption[] {
  if (packKind === "Arcana") {
    return [
      {
        id: "pack-empress",
        name: "The Empress",
        kind: "tarot",
        description: "Enhances 2 selected cards to Mult Cards (+4 Mult)",
        targetCount: 2,
      },
      {
        id: "pack-hermit",
        name: "The Hermit",
        kind: "tarot",
        description: "Doubles money (Max of $20)",
      },
      {
        id: "pack-justice",
        name: "Justice",
        kind: "tarot",
        description: "Enhances 1 selected card into a Glass Card (X2 Mult)",
        targetCount: 1,
      },
    ]
  }
  return [
    {
      id: "pack-joker-1",
      name: "Greedy Joker",
      kind: "joker",
      description: "Played cards with Diamond suit give +3 Mult when scored",
      joker: {
        id: `j-greedy-${Date.now()}`,
        name: "Greedy Joker",
        rarity: "Common",
        description: "Played cards with Diamond suit give +3 Mult when scored",
        sellValue: 2,
      },
    },
    {
      id: "pack-joker-2",
      name: "Zany Joker",
      kind: "joker",
      description: "+12 Mult if played hand contains a Three of a Kind",
      joker: {
        id: `j-zany-${Date.now()}`,
        name: "Zany Joker",
        rarity: "Common",
        description: "+12 Mult if played hand contains a Three of a Kind",
        sellValue: 2,
      },
    },
  ]
}
