import type {
  BlindInfo,
  BossEffect,
  CardEffectTag,
  ConsumableCard,
  DeckDef,
  JokerCard,
  JokerEffect,
  JokerHook,
  PackOption,
  PlayingCard,
  PokerHandStat,
  Rank,
  ShopItem,
  StakeDef,
  Suit,
  TagItem,
  VoucherEffect,
} from "./types"

export const DECKS: DeckDef[] = [
  { id: "red", name: "Red Deck", description: "+1 discard every round", starting: { discards: 1 } },
  { id: "blue", name: "Blue Deck", description: "+1 hand every round", starting: { hands: 1 } },
  { id: "yellow", name: "Yellow Deck", description: "Start with extra $10", starting: { money: 10 } },
  {
    id: "green",
    name: "Green Deck",
    description: "$2 per remaining Hand and $1 per remaining Discard at end of round; no Interest",
    starting: { moneyPerHand: 2, moneyPerDiscard: 1, noInterest: true },
  },
  { id: "black", name: "Black Deck", description: "+1 Joker slot, -1 hand every round", starting: { hands: -1, jokerSlots: 1 } },
  { id: "magic", name: "Magic Deck", description: "Start run with Crystal Ball voucher and 2 copies of The Fool" },
  { id: "nebula", name: "Nebula Deck", description: "Start run with Telescope voucher, -1 consumable slot", starting: { consumableSlots: -1 } },
  { id: "ghost", name: "Ghost Deck", description: "Spectral cards may appear in the shop; start with a Hex card" },
  { id: "abandoned", name: "Abandoned Deck", description: "Start run with no Face Cards in your deck" },
  { id: "checkered", name: "Checkered Deck", description: "Start run with only Spades and Hearts", starting: { twoSuits: true } },
  { id: "erratic", name: "Erratic Deck", description: "Every card's rank and suit is randomized", starting: { randomRanks: true } },
  {
    id: "plasma",
    name: "Plasma Deck",
    description: "Balance Chips and Mult when calculating score; required score scales faster",
    starting: { plasma: true },
  },
  { id: "painted", name: "Painted Deck", description: "+2 hand size, -1 Joker slot", starting: { handSize: 2, jokerSlots: -1 } },
  { id: "zodiac", name: "Zodiac Deck", description: "Start with Tarot Merchant, Planet Merchant and Overstock vouchers" },
  { id: "anaglyph", name: "Anaglyph Deck", description: "After defeating each Boss Blind, gain a Double Tag" },
]

export const STAKES: StakeDef[] = [
  { id: "white", name: "White Stake", description: "Base difficulty" },
  { id: "red", name: "Red Stake", description: "Small Blind gives no reward money" },
  { id: "blue", name: "Blue Stake", description: "-1 Discard" },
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

// Base Chips × Mult and per-level gains match the original game.
export function createPokerHands(): PokerHandStat[] {
  return [
    { name: "Flush Five", level: 1, chips: 160, mult: 16, chipsPerLevel: 50, multPerLevel: 3, played: 0 },
    { name: "Flush House", level: 1, chips: 140, mult: 14, chipsPerLevel: 40, multPerLevel: 4, played: 0 },
    { name: "Five of a Kind", level: 1, chips: 120, mult: 12, chipsPerLevel: 35, multPerLevel: 3, played: 0 },
    { name: "Straight Flush", level: 1, chips: 100, mult: 8, chipsPerLevel: 40, multPerLevel: 4, played: 0 },
    { name: "Four of a Kind", level: 1, chips: 60, mult: 7, chipsPerLevel: 30, multPerLevel: 3, played: 0 },
    { name: "Full House", level: 1, chips: 40, mult: 4, chipsPerLevel: 25, multPerLevel: 2, played: 0 },
    { name: "Flush", level: 1, chips: 35, mult: 4, chipsPerLevel: 15, multPerLevel: 2, played: 0 },
    { name: "Straight", level: 1, chips: 30, mult: 4, chipsPerLevel: 30, multPerLevel: 3, played: 0 },
    { name: "Three of a Kind", level: 1, chips: 30, mult: 3, chipsPerLevel: 20, multPerLevel: 2, played: 0 },
    { name: "Two Pair", level: 1, chips: 20, mult: 2, chipsPerLevel: 20, multPerLevel: 1, played: 0 },
    { name: "Pair", level: 1, chips: 10, mult: 2, chipsPerLevel: 15, multPerLevel: 1, played: 0 },
    { name: "High Card", level: 1, chips: 5, mult: 1, chipsPerLevel: 10, multPerLevel: 1, played: 0 },
  ]
}

const ANTE_TARGETS = [300, 800, 2000, 5000, 11000, 20000, 35000, 50000]

function blindBase(ante: number): number {
  if (ante < 1) return 100
  if (ante <= ANTE_TARGETS.length) return ANTE_TARGETS[ante - 1]!
  const last = ANTE_TARGETS[ANTE_TARGETS.length - 1]!
  const k = 0.75
  const c = ante - ANTE_TARGETS.length
  const d = 1 + 0.2 * c
  const amount = Math.floor(last * (1.6 + Math.pow(k * c, d)) ** c)
  const step = 10 ** Math.floor(Math.log10(amount) - 1)
  return amount - (amount % step)
}

// All 24 original Tags, with effect data for the ones this build implements.
export const TAG_POOL: TagItem[] = [
  { id: "tag_boss", name: "Boss Tag", description: "Rerolls the Boss Blind", effect: { kind: "reroll-boss" } },
  {
    id: "tag_buffoon",
    name: "Buffoon Tag",
    description: "Gives a free Mega Buffoon Pack",
    effect: { kind: "free-pack", packKind: "Buffoon", mega: true },
  },
  {
    id: "tag_charm",
    name: "Charm Tag",
    description: "Gives a free Mega Arcana Pack",
    effect: { kind: "free-pack", packKind: "Arcana", mega: true },
  },
  { id: "tag_coupon", name: "Coupon Tag", description: "Initial cards and booster packs in next shop are free", effect: { kind: "free-shop" } },
  { id: "tag_d_six", name: "D6 Tag", description: "Rerolls in next shop start at $0", effect: { kind: "free-reroll" } },
  { id: "tag_double", name: "Double Tag", description: "Gives a copy of the next selected Tag", effect: { kind: "copy-next-tag" } },
  {
    id: "tag_economy",
    name: "Economy Tag",
    description: "Doubles your money (Max of $40)",
    effect: { kind: "double-money", max: 40 },
  },
  {
    id: "tag_ethereal",
    name: "Ethereal Tag",
    description: "Gives a free Spectral Pack",
    effect: { kind: "free-pack", packKind: "Spectral", mega: false },
  },
  { id: "tag_foil", name: "Foil Tag", description: "Next base edition shop Joker is free and becomes Foil", effect: { kind: "free-joker-edition", edition: "Foil" } },
  {
    id: "tag_garbage",
    name: "Garbage Tag",
    description: "Gives $1 per unused discard this run",
    effect: { kind: "money-per-unused-discard", perDiscard: 1 },
  },
  {
    id: "tag_handy",
    name: "Handy Tag",
    description: "Gives $1 per played hand this run",
    effect: { kind: "money-per-played-hand", perHand: 1 },
  },
  { id: "tag_holo", name: "Holographic Tag", description: "Next base edition shop Joker is free and becomes Holographic", effect: { kind: "free-joker-edition", edition: "Holographic" } },
  {
    id: "tag_investment",
    name: "Investment Tag",
    description: "After defeating the Boss Blind, gain $25",
    effect: { kind: "money-after-boss", amount: 25 },
  },
  { id: "tag_juggle", name: "Juggle Tag", description: "+3 hand size next round", effect: { kind: "hand-size-next", amount: 3 } },
  {
    id: "tag_meteor",
    name: "Meteor Tag",
    description: "Gives a free Mega Celestial Pack",
    effect: { kind: "free-pack", packKind: "Celestial", mega: true },
  },
  { id: "tag_negative", name: "Negative Tag", description: "Next base edition shop Joker is free and becomes Negative", effect: { kind: "free-joker-edition", edition: "Negative" } },
  { id: "tag_orbital", name: "Orbital Tag", description: "Upgrade a poker hand by 1 level", effect: { kind: "upgrade-hand", levels: 1 } },
  { id: "tag_polychrome", name: "Polychrome Tag", description: "Next base edition shop Joker is free and becomes Polychrome", effect: { kind: "free-joker-edition", edition: "Polychrome" } },
  { id: "tag_rare", name: "Rare Tag", description: "Shop has a free Rare Joker", effect: { kind: "free-joker-rarity", rarity: "Rare" } },
  {
    id: "tag_skip",
    name: "Speed Tag",
    description: "Gives $5 per skipped Blind this run",
    effect: { kind: "money-per-skip", perSkip: 5 },
  },
  {
    id: "tag_standard",
    name: "Standard Tag",
    description: "Gives a free Mega Standard Pack",
    effect: { kind: "free-pack", packKind: "Standard", mega: true },
  },
  {
    id: "tag_top_up",
    name: "Top-up Tag",
    description: "Create up to 2 Common Jokers (Must have room)",
    effect: { kind: "free-jokers", count: 2 },
  },
  {
    id: "tag_uncommon",
    name: "Uncommon Tag",
    description: "Shop has a free Uncommon Joker",
    effect: { kind: "free-joker-rarity", rarity: "Uncommon" },
  },
  { id: "tag_voucher", name: "Voucher Tag", description: "Adds one Voucher to the next shop", effect: { kind: "extra-voucher" } },
]

function pickTag(pool: TagItem[]): TagItem {
  return pool[Math.floor(Math.random() * pool.length)]!
}

function pickBoss(exclude?: string): { name: string; description: string; effect: BossEffect } {
  const pool = exclude ? BOSS_POOL.filter((boss) => boss.name !== exclude) : BOSS_POOL
  return pool[Math.floor(Math.random() * pool.length)]!
}

/**
 * Builds one Ante's Blinds. `previousBoss` keeps a reroll from handing out the
 * same Boss again.
 */
export function createBlinds(ante: number, previousBoss?: string): BlindInfo[] {
  const base = blindBase(ante)
  const smallTag = pickTag(TAG_POOL)
  const bigTag = pickTag(TAG_POOL)
  const boss = pickBoss(previousBoss)
  const bossTarget = boss.effect.kind === "extra-large" ? Math.round(base * 2 * boss.effect.multiplier) : base * 2
  return [
    {
      kind: "small",
      name: "Small Blind",
      target: base,
      reward: 3,
      skipTag: smallTag,
      status: "current",
    },
    {
      kind: "big",
      name: "Big Blind",
      target: Math.round(base * 1.5),
      reward: 4,
      skipTag: bigTag,
      status: "upcoming",
    },
    {
      kind: "boss",
      name: boss.name,
      target: bossTarget,
      reward: 5,
      bossEffect: boss.description,
      effect: boss.effect,
      status: "upcoming",
    },
  ]
}

// Boss Blinds whose effects translate to a terminal build. Bosses that depend on
// face-down cards or per-card visuals are left out until those systems exist.
export const BOSS_POOL: { name: string; description: string; effect: BossEffect }[] = [
  { name: "The Hook", description: "Discards 2 random cards per hand played", effect: { kind: "discard-random", count: 2 } },
  { name: "The Wall", description: "Extra large blind", effect: { kind: "extra-large", multiplier: 2 } },
  { name: "The Club", description: "All Club cards are debuffed", effect: { kind: "debuff-suit", suit: "C" } },
  { name: "The Goad", description: "All Spade cards are debuffed", effect: { kind: "debuff-suit", suit: "S" } },
  { name: "The Head", description: "All Heart cards are debuffed", effect: { kind: "debuff-suit", suit: "H" } },
  { name: "The Window", description: "All Diamond cards are debuffed", effect: { kind: "debuff-suit", suit: "D" } },
  { name: "The Plant", description: "All face cards are debuffed", effect: { kind: "debuff-face" } },
  { name: "The Psychic", description: "Must play 5 cards", effect: { kind: "require-exact-cards", count: 5 } },
  { name: "The Eye", description: "No repeat hand types this round", effect: { kind: "no-repeat-hand" } },
  { name: "The Mouth", description: "Play only 1 hand type this round", effect: { kind: "one-hand-type" } },
  { name: "The Needle", description: "Play only 1 hand", effect: { kind: "limit-hands", count: 1 } },
  { name: "The Flint", description: "Base Chips and Mult are halved", effect: { kind: "halve-base" } },
  { name: "The Manacle", description: "-1 Hand Size", effect: { kind: "hand-size", amount: -1 } },
  { name: "The Water", description: "Start with 0 discards", effect: { kind: "zero-discards" } },
  { name: "The Tooth", description: "Lose $1 per card played", effect: { kind: "money-per-card", amount: -1 } },
  { name: "The Arm", description: "Decrease level of played poker hand", effect: { kind: "delevel-hand" } },
  // Blind effects that still work in a text UI: they alter drawing, scoring or Jokers.
  { name: "The Fish", description: "Cards drawn are face down after each hand played (-1 hand size)", effect: { kind: "hand-size", amount: -1 } },
  { name: "The House", description: "First hand is drawn face down (-2 hand size)", effect: { kind: "hand-size", amount: -2 } },
  { name: "The Mark", description: "All face cards are debuffed", effect: { kind: "debuff-face" } },
  { name: "The Ox", description: "Playing your most played hand sets money to $0", effect: { kind: "ox" } },
  { name: "The Pillar", description: "Cards played earlier this Ante are debuffed (-1 hand)", effect: { kind: "limit-hands", count: 3 } },
  { name: "The Serpent", description: "After Play or Discard, always draw 3 cards (hand size 3)", effect: { kind: "draw-three" } },
  { name: "The Wheel", description: "1 in 7 cards are drawn face down (hand size 6)", effect: { kind: "hand-size", amount: -2 } },
  { name: "Amber Acorn", description: "Flips and shuffles all Joker cards (Joker order is shuffled)", effect: { kind: "joker-flip" } },
  { name: "Cerulean Bell", description: "Forces 1 card to always be selected", effect: { kind: "forced-select" } },
  { name: "Crimson Heart", description: "One random Joker is disabled each hand", effect: { kind: "joker-disabled" } },
  { name: "Verdant Leaf", description: "All cards debuffed until 1 Joker is sold", effect: { kind: "clear-by-sell" } },
  { name: "Violet Vessel", description: "Very large blind", effect: { kind: "extra-large", multiplier: 3 } },
]

// All 22 Tarots plus the 9 Planet cards, with the effects they apply.
export const CONSUMABLE_POOL: ConsumableCard[] = [
  // Planets level up a poker hand.
  { id: "con-pluto", name: "Pluto", kind: "Planet", description: "Level up High Card", sellValue: 1, effect: { kind: "level-hand", hand: "High Card", chips: 10, mult: 1 } },
  { id: "con-mercury", name: "Mercury", kind: "Planet", description: "Level up Pair", sellValue: 1, effect: { kind: "level-hand", hand: "Pair", chips: 15, mult: 1 } },
  { id: "con-uranus", name: "Uranus", kind: "Planet", description: "Level up Two Pair", sellValue: 1, effect: { kind: "level-hand", hand: "Two Pair", chips: 20, mult: 1 } },
  { id: "con-venus", name: "Venus", kind: "Planet", description: "Level up Three of a Kind", sellValue: 1, effect: { kind: "level-hand", hand: "Three of a Kind", chips: 20, mult: 2 } },
  { id: "con-saturn", name: "Saturn", kind: "Planet", description: "Level up Straight", sellValue: 1, effect: { kind: "level-hand", hand: "Straight", chips: 30, mult: 3 } },
  { id: "con-jupiter", name: "Jupiter", kind: "Planet", description: "Level up Flush", sellValue: 1, effect: { kind: "level-hand", hand: "Flush", chips: 15, mult: 2 } },
  { id: "con-earth", name: "Earth", kind: "Planet", description: "Level up Full House", sellValue: 1, effect: { kind: "level-hand", hand: "Full House", chips: 25, mult: 2 } },
  { id: "con-mars", name: "Mars", kind: "Planet", description: "Level up Four of a Kind", sellValue: 1, effect: { kind: "level-hand", hand: "Four of a Kind", chips: 30, mult: 3 } },
  { id: "con-neptune", name: "Neptune", kind: "Planet", description: "Level up Straight Flush", sellValue: 1, effect: { kind: "level-hand", hand: "Straight Flush", chips: 40, mult: 4 } },
  { id: "con-planet-x", name: "Planet X", kind: "Planet", description: "Level up Five of a Kind", sellValue: 1, effect: { kind: "level-hand", hand: "Five of a Kind", chips: 35, mult: 3 } },
  { id: "con-ceres", name: "Ceres", kind: "Planet", description: "Level up Flush House", sellValue: 1, effect: { kind: "level-hand", hand: "Flush House", chips: 40, mult: 4 } },
  { id: "con-eris", name: "Eris", kind: "Planet", description: "Level up Flush Five", sellValue: 1, effect: { kind: "level-hand", hand: "Flush Five", chips: 50, mult: 3 } },
  // Tarots that enhance selected cards.
  { id: "con-magician", name: "The Magician", kind: "Tarot", description: "Enhances 2 selected cards to Lucky", sellValue: 1, targetCount: 2, effect: { kind: "enhance", enhancement: "Lucky", label: "Lucky" } },
  { id: "con-empress", name: "The Empress", kind: "Tarot", description: "Enhances 2 selected cards to Mult (+4 Mult)", sellValue: 1, targetCount: 2, effect: { kind: "enhance", enhancement: "Mult", label: "Mult (+4 Mult)" } },
  { id: "con-hierophant", name: "The Hierophant", kind: "Tarot", description: "Enhances 2 selected cards to Bonus (+30 Chips)", sellValue: 1, targetCount: 2, effect: { kind: "enhance", enhancement: "Bonus", label: "Bonus (+30 Chips)" } },
  { id: "con-tower", name: "The Tower", kind: "Tarot", description: "Enhances 1 selected card to Stone", sellValue: 1, targetCount: 1, effect: { kind: "enhance", enhancement: "Stone", label: "Stone (+50 Chips)" } },
  { id: "con-devil", name: "The Devil", kind: "Tarot", description: "Enhances 1 selected card to Gold", sellValue: 1, targetCount: 1, effect: { kind: "enhance", enhancement: "Gold", label: "Gold ($3 held)" } },
  { id: "con-justice", name: "Justice", kind: "Tarot", description: "Enhances 1 selected card to Glass", sellValue: 1, targetCount: 1, effect: { kind: "enhance", enhancement: "Glass", label: "Glass (X2 Mult)" } },
  { id: "con-lovers", name: "The Lovers", kind: "Tarot", description: "Enhances 1 selected card to Wild", sellValue: 1, targetCount: 1, effect: { kind: "enhance", enhancement: "Wild", label: "Wild (any suit)" } },
  { id: "con-chariot", name: "The Chariot", kind: "Tarot", description: "Enhances 1 selected card to Steel", sellValue: 1, targetCount: 1, effect: { kind: "enhance", enhancement: "Steel", label: "Steel (X1.5 held)" } },
  // Tarots that change suit.
  { id: "con-star", name: "The Star", kind: "Tarot", description: "Converts up to 3 selected cards to Diamonds", sellValue: 1, targetCount: 3, effect: { kind: "change-suit", suit: "D", label: "Diamonds" } },
  { id: "con-moon", name: "The Moon", kind: "Tarot", description: "Converts up to 3 selected cards to Clubs", sellValue: 1, targetCount: 3, effect: { kind: "change-suit", suit: "C", label: "Clubs" } },
  { id: "con-sun", name: "The Sun", kind: "Tarot", description: "Converts up to 3 selected cards to Hearts", sellValue: 1, targetCount: 3, effect: { kind: "change-suit", suit: "H", label: "Hearts" } },
  { id: "con-world", name: "The World", kind: "Tarot", description: "Converts up to 3 selected cards to Spades", sellValue: 1, targetCount: 3, effect: { kind: "change-suit", suit: "S", label: "Spades" } },
  // Tarots that act without a target.
  { id: "con-strength", name: "Strength", kind: "Tarot", description: "Increases rank of up to 2 selected cards by 1", sellValue: 1, targetCount: 2, effect: { kind: "upgrade-rank" } },
  { id: "con-death", name: "Death", kind: "Tarot", description: "Select 2 cards, the left card becomes a copy of the right", sellValue: 1, targetCount: 2, effect: { kind: "copy-card" } },
  { id: "con-hangedman", name: "The Hanged Man", kind: "Tarot", description: "Destroys up to 2 selected cards", sellValue: 1, targetCount: 2, effect: { kind: "destroy" } },
  { id: "con-hermit", name: "The Hermit", kind: "Tarot", description: "Doubles money (Max of $20)", sellValue: 1, effect: { kind: "money-double", max: 20 } },
  { id: "con-temperance", name: "Temperance", kind: "Tarot", description: "Gives the total sell value of all Jokers (Max of $50)", sellValue: 1, effect: { kind: "money-per-sell", multiplier: 1 } },
  { id: "con-emperor", name: "The Emperor", kind: "Tarot", description: "Creates up to 2 random Tarot cards", sellValue: 1, effect: { kind: "create-tarots", count: 2 } },
  { id: "con-priestess", name: "The High Priestess", kind: "Tarot", description: "Creates up to 2 random Planet cards", sellValue: 1, effect: { kind: "create-planets", count: 2 } },
  { id: "con-judgement", name: "Judgement", kind: "Tarot", description: "Creates a random Joker", sellValue: 1, effect: { kind: "create-joker" } },
  { id: "con-wheel", name: "The Wheel of Fortune", kind: "Tarot", description: "1 in 4 chance to add Foil, Holo or Polychrome to a random Joker", sellValue: 1, effect: { kind: "enhance-random" } },
  { id: "con-fool", name: "The Fool", kind: "Tarot", description: "Creates the last Tarot or Planet used", sellValue: 1, effect: { kind: "create-tarots", count: 1 } },
  // Spectral cards: powerful, usually with a cost.
  { id: "con-talisman", name: "Talisman", kind: "Spectral", description: "Add a Gold Seal to 1 selected card", sellValue: 2, targetCount: 1, effect: { kind: "add-seal", seal: "Gold" } },
  { id: "con-deja-vu", name: "Deja Vu", kind: "Spectral", description: "Add a Red Seal to 1 selected card", sellValue: 2, targetCount: 1, effect: { kind: "add-seal", seal: "Red" } },
  { id: "con-trance", name: "Trance", kind: "Spectral", description: "Add a Blue Seal to 1 selected card", sellValue: 2, targetCount: 1, effect: { kind: "add-seal", seal: "Blue" } },
  { id: "con-medium", name: "Medium", kind: "Spectral", description: "Add a Purple Seal to 1 selected card", sellValue: 2, targetCount: 1, effect: { kind: "add-seal", seal: "Purple" } },
  { id: "con-aura", name: "Aura", kind: "Spectral", description: "Add Foil, Holo or Polychrome to 1 selected card", sellValue: 2, targetCount: 1, effect: { kind: "random-edition" } },
  { id: "con-cryptid", name: "Cryptid", kind: "Spectral", description: "Create 2 copies of 1 selected card", sellValue: 2, targetCount: 1, effect: { kind: "copy-card-count", count: 2 } },
  { id: "con-sigil", name: "Sigil", kind: "Spectral", description: "Converts all cards in hand to a single random suit", sellValue: 2, effect: { kind: "convert-all-suit", suit: "S" } },
  { id: "con-ouija", name: "Ouija", kind: "Spectral", description: "Converts all cards in hand to a single rank", sellValue: 2, effect: { kind: "convert-all-rank", rank: "K" } },
  { id: "con-ectoplasm", name: "Ectoplasm", kind: "Spectral", description: "Add Negative to a random Joker, -1 hand size", sellValue: 2, effect: { kind: "negative-joker", jokerSlots: -1 } },
  { id: "con-ankh", name: "Ankh", kind: "Spectral", description: "Create a copy of a random Joker, destroy all others", sellValue: 2, effect: { kind: "copy-joker" } },
  { id: "con-hex", name: "Hex", kind: "Spectral", description: "Add Polychrome to a random Joker, destroy all other Jokers", sellValue: 2, effect: { kind: "add-edition", edition: "Polychrome" } },
  { id: "con-familiar", name: "Familiar", kind: "Spectral", description: "Destroy 1 random card in hand, add 3 random enhanced face cards", sellValue: 2, effect: { kind: "destroy-random", count: 1 } },
  { id: "con-grim", name: "Grim", kind: "Spectral", description: "Destroy 1 random card in hand, add 2 enhanced Aces", sellValue: 2, effect: { kind: "destroy-random", count: 1 } },
  { id: "con-incantation", name: "Incantation", kind: "Spectral", description: "Destroy 1 random card in hand, add 4 enhanced numbered cards", sellValue: 2, effect: { kind: "destroy-random", count: 1 } },
  { id: "con-immolate", name: "Immolate", kind: "Spectral", description: "Destroy 5 random cards in hand, gain $20", sellValue: 2, effect: { kind: "destroy-random", count: 5, dollars: 20 } },
  { id: "con-black-hole", name: "Black Hole", kind: "Spectral", description: "Upgrade every poker hand by 1 level", sellValue: 2, effect: { kind: "level-all-hands" } },
  { id: "con-the-soul", name: "The Soul", kind: "Spectral", description: "Creates a Legendary Joker", sellValue: 2, effect: { kind: "create-legendary", dollars: 0 } },
  { id: "con-wraith", name: "Wraith", kind: "Spectral", description: "Creates a random Rare Joker, sets money to $0", sellValue: 2, effect: { kind: "create-legendary", dollars: -1 } },
]

// The standard 52-card deck: every card is plain, exactly like the original.
// Enhancements and editions only arrive via Tarot cards or deck-specific rules.
export function createDeck(): PlayingCard[] {
  const suits: Suit[] = ["S", "H", "C", "D"]
  const ranks: Rank[] = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"]
  const cards: PlayingCard[] = []
  let idx = 1
  for (const suit of suits) {
    for (const rank of ranks) {
      cards.push({
        id: `c-${idx++}`,
        rank,
        suit,
        chips: RANK_CHIPS[rank],
        effects: [],
      })
    }
  }
  return cards
}

// Every deck starts with an empty Joker area; only a few decks hand out cards.
export function createStarterJokers(): JokerCard[] {
  return []
}

export function createStarterConsumables(deckId?: string): ConsumableCard[] {
  // Magic Deck starts with two copies of The Fool.
  if (deckId === "magic") {
    const fool = CONSUMABLE_POOL.find((item) => item.name === "The Fool")!
    return [
      { ...fool, id: "con-fool-start-1" },
      { ...fool, id: "con-fool-start-2" },
    ]
  }
  // Ghost Deck starts with a Hex.
  if (deckId === "ghost") {
    return [
      {
        id: "con-hex-start",
        name: "Hex",
        kind: "Spectral",
        description: "Add Polychrome to a random Joker, destroy all other Jokers",
        sellValue: 1,
      },
    ]
  }
  return []
}

// Jokers with their original costs, rarities and scoring effects.
export const JOKER_POOL: {
  name: string
  rarity: JokerCard["rarity"]
  cost: number
  description: string
  effect: JokerEffect
  hooks?: JokerHook[]
}[] = [
  { name: "Joker", rarity: "Common", cost: 2, description: "+4 Mult", effect: { kind: "flat-mult", value: 4 } },
  {
    name: "Jolly Joker",
    rarity: "Common",
    cost: 3,
    description: "+8 Mult if played hand contains a Pair",
    effect: { kind: "hand-mult", hand: "Pair", value: 8 },
  },
  {
    name: "Sly Joker",
    rarity: "Common",
    cost: 3,
    description: "+50 Chips if played hand contains a Pair",
    effect: { kind: "hand-chips", hand: "Pair", value: 50 },
  },
  {
    name: "Half Joker",
    rarity: "Common",
    cost: 5,
    description: "+20 Mult if played hand contains 3 or fewer cards",
    effect: { kind: "small-hand-mult", maxSize: 3, value: 20 },
  },
  {
    name: "Greedy Joker",
    rarity: "Common",
    cost: 5,
    description: "Played cards with Diamond suit give +3 Mult when scored",
    effect: { kind: "suit-mult", suit: "D", value: 3 },
  },
  {
    name: "Lusty Joker",
    rarity: "Common",
    cost: 5,
    description: "Played cards with Heart suit give +3 Mult when scored",
    effect: { kind: "suit-mult", suit: "H", value: 3 },
  },
  {
    name: "Wrathful Joker",
    rarity: "Common",
    cost: 5,
    description: "Played cards with Spade suit give +3 Mult when scored",
    effect: { kind: "suit-mult", suit: "S", value: 3 },
  },
  {
    name: "Gluttonous Joker",
    rarity: "Common",
    cost: 5,
    description: "Played cards with Club suit give +3 Mult when scored",
    effect: { kind: "suit-mult", suit: "C", value: 3 },
  },
  {
    name: "Scary Face",
    rarity: "Common",
    cost: 4,
    description: "Played face cards give +30 Chips when scored",
    effect: { kind: "face-chips", value: 30 },
  },
  {
    name: "Smiley Face",
    rarity: "Common",
    cost: 4,
    description: "Played face cards give +5 Mult when scored",
    effect: { kind: "face-mult", value: 5 },
  },
  {
    name: "Fibonacci",
    rarity: "Uncommon",
    cost: 8,
    description: "Each played Ace, 2, 3, 5 or 8 gives +8 Mult when scored",
    effect: { kind: "rank-mult", ranks: ["A", "2", "3", "5", "8"], value: 8 },
  },
  {
    name: "Odd Todd",
    rarity: "Common",
    cost: 4,
    description: "Played cards with odd rank give +31 Chips when scored",
    effect: { kind: "rank-chips", ranks: ["A", "9", "7", "5", "3"], value: 31 },
  },
  {
    name: "Even Steven",
    rarity: "Common",
    cost: 4,
    description: "Played cards with even rank give +4 Mult when scored",
    effect: { kind: "rank-mult", ranks: ["10", "8", "6", "4", "2"], value: 4 },
  },
  {
    name: "Scholar",
    rarity: "Common",
    cost: 4,
    description: "Played Aces give +20 Chips and +4 Mult when scored",
    effect: { kind: "rank-chips-mult", ranks: ["A"], chips: 20, mult: 4 },
  },
  {
    name: "Walkie Talkie",
    rarity: "Common",
    cost: 4,
    description: "Each played 10 or 4 gives +10 Chips and +4 Mult when scored",
    effect: { kind: "rank-chips-mult", ranks: ["10", "4"], chips: 10, mult: 4 },
  },
  {
    name: "Banner",
    rarity: "Common",
    cost: 5,
    description: "+30 Chips for each remaining discard",
    effect: { kind: "discards-chips", perDiscard: 30 },
  },
  {
    name: "Blue Joker",
    rarity: "Common",
    cost: 5,
    description: "+2 Chips for each remaining card in deck",
    effect: { kind: "deck-chips", perCard: 2 },
  },
  {
    name: "Abstract Joker",
    rarity: "Common",
    cost: 4,
    description: "+3 Mult for each Joker card",
    effect: { kind: "joker-count-mult", perJoker: 3 },
  },
  {
    name: "Cavendish",
    rarity: "Common",
    cost: 4,
    description: "X3 Mult",
    effect: { kind: "xmult", value: 3 },
  },
  {
    name: "Clever Joker",
    rarity: "Common",
    cost: 4,
    description: "+80 Chips if played hand contains Two Pair",
    effect: { kind: "hand-chips", hand: "Two Pair", value: 80 },
  },
  {
    name: "Crafty Joker",
    rarity: "Common",
    cost: 4,
    description: "+80 Chips if played hand contains a Flush",
    effect: { kind: "hand-chips", hand: "Flush", value: 80 },
  },
  {
    name: "Devious Joker",
    rarity: "Common",
    cost: 4,
    description: "+100 Chips if played hand contains a Straight",
    effect: { kind: "hand-chips", hand: "Straight", value: 100 },
  },
  {
    name: "Wily Joker",
    rarity: "Common",
    cost: 4,
    description: "+100 Chips if played hand contains Three of a Kind",
    effect: { kind: "hand-chips", hand: "Three of a Kind", value: 100 },
  },
  {
    name: "Mad Joker",
    rarity: "Common",
    cost: 4,
    description: "+10 Mult if played hand contains Two Pair",
    effect: { kind: "hand-mult", hand: "Two Pair", value: 10 },
  },
  {
    name: "Zany Joker",
    rarity: "Common",
    cost: 4,
    description: "+12 Mult if played hand contains Three of a Kind",
    effect: { kind: "hand-mult", hand: "Three of a Kind", value: 12 },
  },
  {
    name: "Crazy Joker",
    rarity: "Common",
    cost: 4,
    description: "+12 Mult if played hand contains a Straight",
    effect: { kind: "hand-mult", hand: "Straight", value: 12 },
  },
  {
    name: "Droll Joker",
    rarity: "Common",
    cost: 4,
    description: "+10 Mult if played hand contains a Flush",
    effect: { kind: "hand-mult", hand: "Flush", value: 10 },
  },
  // Rarity-2 Jokers whose effects fit the existing effect kinds.
  {
    name: "Arrowhead",
    rarity: "Uncommon",
    cost: 7,
    description: "Played cards with Spade suit give +50 Chips when scored",
    effect: { kind: "suit-chips", suit: "S", value: 50 },
  },
  {
    name: "Onyx Agate",
    rarity: "Uncommon",
    cost: 7,
    description: "Played cards with Club suit give +7 Mult when scored",
    effect: { kind: "suit-mult", suit: "C", value: 7 },
  },
  {
    name: "Rough Gem",
    rarity: "Uncommon",
    cost: 7,
    description: "Played cards with Diamond suit give +50 Chips when scored",
    effect: { kind: "suit-chips", suit: "D", value: 50 },
  },
  {
    name: "Bloodstone",
    rarity: "Uncommon",
    cost: 7,
    description: "Played cards with Heart suit give +50 Chips when scored",
    effect: { kind: "suit-chips", suit: "H", value: 50 },
  },
  // Growth Jokers: their counter rises as the run plays out.
  { name: "Green Joker", rarity: "Common", cost: 4, description: "+1 Mult per hand played, -1 per discard", effect: { kind: "mult-growth-hand-discard", onHand: 1, onDiscard: -1 } },
  { name: "Ride the Bus", rarity: "Common", cost: 6, description: "+1 Mult per consecutive hand without a face card", effect: { kind: "mult-growth-no-face", perHand: 1 } },
  { name: "Ice Cream", rarity: "Common", cost: 5, description: "+5 Chips per hand played", effect: { kind: "growth-on-hand", perPlay: 5 } },
  { name: "Red Card", rarity: "Common", cost: 5, description: "+3 Mult per skipped Booster Pack", effect: { kind: "growth-on-skip", perSkip: 3 } },
  { name: "Lucky Cat", rarity: "Uncommon", cost: 6, description: "+1 Mult per Lucky Card trigger", effect: { kind: "growth-on-discard", perDiscard: 1 } },
  // Copy Jokers: they borrow their neighbour's effect.
  { name: "Blueprint", rarity: "Rare", cost: 10, description: "Copies the ability of the Joker to the right", effect: { kind: "copy-right" } },
  { name: "Brainstorm", rarity: "Rare", cost: 10, description: "Copies the ability of the leftmost Joker", effect: { kind: "copy-left" } },

  // ---- Batch 4: economy and money scaling ----
  { name: "Bull", rarity: "Uncommon", cost: 6, description: "+2 Chips for each $1 you have", effect: { kind: "money-chips", perDollar: 2 } },
  { name: "Bootstraps", rarity: "Uncommon", cost: 7, description: "+2 Mult for every $5 you have", effect: { kind: "money-mult", perDollar: 0.4 } },
  { name: "Golden Joker", rarity: "Common", cost: 6, description: "Earn $4 at end of round", effect: { kind: "money-per-round", value: 4 } },
  { name: "Golden Ticket", rarity: "Common", cost: 5, description: "Played Gold cards earn $4 when scored", effect: { kind: "money-per-gold-card", value: 4 } },
  { name: "Joker Stencil", rarity: "Uncommon", cost: 8, description: "+1 Mult per empty Joker slot", effect: { kind: "empty-slots-mult", value: 1 } },

  // ---- Batch 5: held-card and trigger Jokers ----
  { name: "Shoot the Moon", rarity: "Common", cost: 5, description: "Each Queen held in hand gives +13 Mult", effect: { kind: "held-queen-mult", value: 13 } },
  { name: "Baron", rarity: "Rare", cost: 8, description: "Each King held in hand gives X1.5 Mult", effect: { kind: "held-king-xmult", value: 1.5 } },
  { name: "Raised Fist", rarity: "Common", cost: 5, description: "Adds double the lowest held card's rank to Mult", effect: { kind: "held-card-rank-mult", value: 2 } },
  { name: "Flower Pot", rarity: "Uncommon", cost: 6, description: "X3 Mult if played hand has all four suits", effect: { kind: "all-suits-xmult", value: 3 } },
  { name: "Card Sharp", rarity: "Uncommon", cost: 6, description: "X3 Mult if this hand type was already played this round", effect: { kind: "repeat-hand-xmult", value: 3 } },
  { name: "Acrobat", rarity: "Uncommon", cost: 6, description: "X3 Mult on the final hand of the round", effect: { kind: "final-hand-xmult", value: 3 } },
  { name: "Photograph", rarity: "Common", cost: 5, description: "First played face card gives X2 Mult", effect: { kind: "first-face-xmult", value: 2 } },
  { name: "Square Joker", rarity: "Common", cost: 4, description: "+4 Chips if played hand has exactly 4 cards", effect: { kind: "four-card-chips", value: 4 } },
  { name: "Swashbuckler", rarity: "Common", cost: 4, description: "Adds the sell value of all other Jokers to Mult", effect: { kind: "joker-sell-mult" } },
  { name: "Supernova", rarity: "Common", cost: 5, description: "Adds times this hand was played to Mult", effect: { kind: "hand-played-count-mult" } },

  // ---- Batch 6: passive modifiers ----
  { name: "Juggler", rarity: "Common", cost: 4, description: "+1 hand size", effect: { kind: "hand-size", amount: 1 } },
  { name: "Drunkard", rarity: "Common", cost: 4, description: "+1 discard each round", effect: { kind: "discards-per-round", amount: 1 } },
  { name: "Credit Card", rarity: "Common", cost: 1, description: "Go up to -$20 in debt", effect: { kind: "debt-limit", amount: 20 } },

  // ---- Batch 7: hook Jokers (fire outside scoring) ----
  {
    name: "Burglar",
    rarity: "Uncommon",
    cost: 6,
    description: "When Blind is selected, gain +3 Hands and lose all discards",
    effect: { kind: "hand-size", amount: 0 },
    hooks: [{ on: "blind-select", kind: "gain-hands", amount: 3, loseDiscards: true }],
  },
  {
    name: "Riff-raff",
    rarity: "Common",
    cost: 6,
    description: "When Blind is selected, create 2 Common Jokers",
    effect: { kind: "hand-size", amount: 0 },
    hooks: [{ on: "blind-select", kind: "create-joker", count: 2 }],
  },
  {
    name: "Cartomancer",
    rarity: "Uncommon",
    cost: 6,
    description: "Create a Tarot card when Blind is selected",
    effect: { kind: "hand-size", amount: 0 },
    hooks: [{ on: "blind-select", kind: "create-tarot" }],
  },
  {
    name: "Ceremonial Dagger",
    rarity: "Uncommon",
    cost: 6,
    description: "When Blind is selected, destroy the Joker to the right and add its Mult",
    effect: { kind: "growth-on-hand", perPlay: 0 },
    hooks: [{ on: "blind-select", kind: "destroy-right", gainMult: 2 }],
  },
  {
    name: "Cloud 9",
    rarity: "Uncommon",
    cost: 7,
    description: "Earn $1 for each 9 in your full deck at end of round",
    effect: { kind: "round-money", value: 0 },
    hooks: [{ on: "round-end", kind: "gain-money-per-rank", rank: "9", amount: 1 }],
  },
  {
    name: "Egg",
    rarity: "Common",
    cost: 4,
    description: "Gains $3 of sell value at end of round",
    effect: { kind: "round-money", value: 0 },
    hooks: [{ on: "round-end", kind: "grow-sell-value", amount: 3 }],
  },
  {
    name: "Gift Card",
    rarity: "Uncommon",
    cost: 6,
    description: "Add $1 of sell value to every Joker at end of round",
    effect: { kind: "round-money", value: 0 },
    hooks: [{ on: "round-end", kind: "grow-all-sell-value", amount: 1 }],
  },
  {
    name: "Fortune Teller",
    rarity: "Common",
    cost: 6,
    description: "Gains +1 Mult per Tarot used this run",
    effect: { kind: "growth-on-hand", perPlay: 0 },
    hooks: [{ on: "consumable-used", kind: "grow-mult", amount: 1 }],
  },
  {
    name: "Constellation",
    rarity: "Uncommon",
    cost: 6,
    description: "Gains X0.1 Mult every time a Planet is used",
    effect: { kind: "xmult", value: 1 },
    hooks: [{ on: "consumable-used", kind: "grow-xmult", amount: 1.1 }],
  },
  {
    name: "Glass Joker",
    rarity: "Uncommon",
    cost: 6,
    description: "Gains X0.75 Mult for every Glass Card destroyed",
    effect: { kind: "xmult", value: 1 },
    hooks: [{ on: "card-destroyed", kind: "grow-xmult", amount: 1.75 }],
  },

  // ---- Batch 8: hand-conditional x-Mult and deck-wide passives ----
  { name: "The Duo", rarity: "Rare", cost: 8, description: "X2 Mult if played hand contains a Pair", effect: { kind: "xmult-hand", hand: "Pair", value: 2 } },
  { name: "The Trio", rarity: "Rare", cost: 8, description: "X3 Mult if played hand contains Three of a Kind", effect: { kind: "xmult-hand", hand: "Three of a Kind", value: 3 } },
  { name: "The Family", rarity: "Rare", cost: 8, description: "X4 Mult if played hand contains Four of a Kind", effect: { kind: "xmult-hand", hand: "Four of a Kind", value: 4 } },
  { name: "The Order", rarity: "Rare", cost: 8, description: "X3 Mult if played hand contains a Straight", effect: { kind: "xmult-hand", hand: "Straight", value: 3 } },
  { name: "The Tribe", rarity: "Rare", cost: 8, description: "X2 Mult if played hand contains a Flush", effect: { kind: "xmult-hand", hand: "Flush", value: 2 } },
  { name: "Blackboard", rarity: "Uncommon", cost: 6, description: "X3 Mult if all cards held in hand are Spades or Clubs", effect: { kind: "xmult-held-suits", suits: ["S", "C"], value: 3 } },
  { name: "Triboulet", rarity: "Legendary", cost: 20, description: "Played Kings and Queens each give X2 Mult when scored", effect: { kind: "xmult-played-rank", ranks: ["K", "Q"], value: 2 } },
  { name: "Seeing Double", rarity: "Uncommon", cost: 6, description: "X2 Mult if played hand has a scoring Club card and a scoring card of another suit", effect: { kind: "xmult-club-and-other", value: 2 } },
  { name: "Driver's License", rarity: "Rare", cost: 7, description: "X3 Mult if you have at least 16 Enhanced cards in your full deck", effect: { kind: "deck-enhanced-xmult", threshold: 16, value: 3 } },
  { name: "Stone Joker", rarity: "Uncommon", cost: 6, description: "Gives +25 Chips for each Stone Card in your full deck", effect: { kind: "deck-stone-chips", perCard: 25 } },
  { name: "Steel Joker", rarity: "Uncommon", cost: 7, description: "Gives X0.2 Mult for each Steel Card in your full deck", effect: { kind: "deck-steel-xmult", perCard: 0.2 } },
  { name: "Erosion", rarity: "Uncommon", cost: 6, description: "+4 Mult for each card below 52 in your full deck", effect: { kind: "deck-erosion-mult", threshold: 52, perCard: 4 } },
  { name: "Mystic Summit", rarity: "Common", cost: 5, description: "+15 Mult when 0 discards remain", effect: { kind: "mult-at-zero-discards", value: 15 } },
  { name: "Throwback", rarity: "Uncommon", cost: 6, description: "X0.25 Mult for each Blind skipped this run", effect: { kind: "xmult-per-skip", perSkip: 0.25 } },
  { name: "Baseball Card", rarity: "Rare", cost: 8, description: "Uncommon Jokers each give X1.5 Mult", effect: { kind: "xmult-per-uncommon", value: 1.5 } },
  { name: "Ancient Joker", rarity: "Rare", cost: 8, description: "Each played card with the tracked suit gives X1.5 Mult when scored; suit changes at end of round", effect: { kind: "suit-xmult", value: 1.5 } },
  { name: "The Idol", rarity: "Uncommon", cost: 6, description: "Each played tracked rank of the tracked suit gives X2 Mult when scored; card changes every round", effect: { kind: "rank-suit-xmult", value: 2 } },
  { name: "Misprint", rarity: "Common", cost: 4, description: "+0 to +23 Mult", effect: { kind: "random-mult", max: 23 } },

  // ---- Batch 9: growth and decay ----
  { name: "Popcorn", rarity: "Common", cost: 5, description: "+20 Mult, -4 Mult per round played", effect: { kind: "mult-decay-per-round", start: 20, decay: 4 } },
  { name: "Ramen", rarity: "Uncommon", cost: 6, description: "X2 Mult, loses X0.01 Mult per card discarded", effect: { kind: "xmult-decay-per-discard", start: 2, decay: 0.01 } },
  { name: "Flash Card", rarity: "Uncommon", cost: 5, description: "+2 Mult per reroll in the shop", effect: { kind: "mult-per-reroll", perReroll: 2 } },
  { name: "Spare Trousers", rarity: "Uncommon", cost: 6, description: "+2 Mult if played hand contains Two Pair", effect: { kind: "mult-growth-hand", hand: "Two Pair", perPlay: 2 } },
  { name: "Runner", rarity: "Common", cost: 5, description: "Gains +15 Chips if played hand contains a Straight", effect: { kind: "chips-growth-hand", hand: "Straight", perPlay: 15 } },
  { name: "Wee Joker", rarity: "Rare", cost: 8, description: "Gains +8 Chips when each played 2 is scored", effect: { kind: "chips-growth-rank", rank: "2", perPlay: 8 } },
  { name: "Hologram", rarity: "Uncommon", cost: 7, description: "X1 Mult, gains X0.25 Mult every time a playing card is added to your deck", effect: { kind: "xmult-growth-per-card", perCard: 0.25 } },
  { name: "Vampire", rarity: "Uncommon", cost: 7, description: "X1 Mult, gains X0.1 Mult per scoring Enhanced card and removes its Enhancement", effect: { kind: "xmult-vampire", perCard: 0.1 } },
  { name: "Campfire", rarity: "Rare", cost: 9, description: "X1 Mult, gains X0.25 Mult for each card sold; resets when a Boss Blind is defeated", effect: { kind: "xmult-per-sold", perSold: 0.25 } },
  { name: "Hit the Road", rarity: "Rare", cost: 8, description: "Gains X0.5 Mult for every Jack discarded this round", effect: { kind: "xmult-per-jack", perJack: 0.5 } },
  { name: "Yorick", rarity: "Legendary", cost: 20, description: "Gains X1 Mult for every 23 cards discarded", effect: { kind: "xmult-per-discards", every: 23, value: 1 } },
  { name: "Canio", rarity: "Legendary", cost: 20, description: "Gains X1 Mult when a face card is destroyed", effect: { kind: "xmult-destroyed-face", perCard: 1 } },
  { name: "Obelisk", rarity: "Rare", cost: 8, description: "Gains X0.2 Mult per consecutive hand without your most played poker hand", effect: { kind: "obelisk", perHand: 0.2 } },
  { name: "Loyalty Card", rarity: "Uncommon", cost: 5, description: "X4 Mult every 5 hands played", effect: { kind: "xmult-interval", every: 5, value: 4 } },
  { name: "Rocket", rarity: "Uncommon", cost: 6, description: "Earn $1 at end of round; payout rises by $2 when a Boss Blind is defeated", effect: { kind: "money-per-round-scaling", base: 1, increase: 2 } },
  { name: "Gros Michel", rarity: "Common", cost: 5, description: "+15 Mult, 1 in 6 chance this card is destroyed at end of round", effect: { kind: "flat-mult-chance-destroy", value: 15, odds: 6 } },
  { name: "Castle", rarity: "Uncommon", cost: 6, description: "Gains +3 Chips per discarded card of the tracked suit; suit changes every round", effect: { kind: "chips-growth-suit-discard", perCard: 3 } },

  // ---- Batch 10: retriggers and hand-evaluation rules ----
  { name: "Dusk", rarity: "Uncommon", cost: 5, description: "Retrigger all played cards on the final hand of the round", effect: { kind: "retrigger-final-hand" } },
  { name: "Sock and Buskin", rarity: "Uncommon", cost: 6, description: "Retrigger all played face cards", effect: { kind: "retrigger-face" } },
  { name: "Hack", rarity: "Uncommon", cost: 6, description: "Retrigger each played 2, 3, 4 or 5", effect: { kind: "retrigger-low-rank" } },
  { name: "Hanging Chad", rarity: "Common", cost: 4, description: "Retrigger the first played card 2 additional times", effect: { kind: "retrigger-first", count: 2 } },
  { name: "Seltzer", rarity: "Uncommon", cost: 6, description: "Retrigger all played cards for the next 10 hands", effect: { kind: "retrigger-plays", count: 10 } },
  { name: "Mime", rarity: "Uncommon", cost: 5, description: "Retrigger all held-in-hand card abilities", effect: { kind: "retrigger-held" } },
  { name: "Pareidolia", rarity: "Uncommon", cost: 5, description: "All cards are considered face cards", effect: { kind: "all-cards-face" } },
  { name: "Smeared Joker", rarity: "Uncommon", cost: 7, description: "Hearts and Diamonds count as the same suit, Spades and Clubs as the same suit", effect: { kind: "smeared" } },
  { name: "Shortcut", rarity: "Uncommon", cost: 7, description: "Allows Straights to be made with gaps of 1 rank", effect: { kind: "shortcut" } },
  { name: "Four Fingers", rarity: "Uncommon", cost: 7, description: "Flushes and Straights can be made with 4 cards", effect: { kind: "four-fingers" } },
  { name: "Splash", rarity: "Common", cost: 3, description: "Every played card counts in scoring", effect: { kind: "splash" } },
  { name: "Oops! All 6s", rarity: "Uncommon", cost: 4, description: "Doubles all listed probabilities", effect: { kind: "double-probabilities" } },
  { name: "Showman", rarity: "Uncommon", cost: 5, description: "Joker, Tarot, Planet and Spectral cards may appear multiple times", effect: { kind: "allow-duplicates" } },

  // ---- Batch 11: card generation and scoring events ----
  { name: "8 Ball", rarity: "Common", cost: 5, description: "1 in 4 chance for each played 8 to create a Tarot card when scored", effect: { kind: "chance-tarot-rank", rank: "8", odds: 4 } },
  { name: "Business Card", rarity: "Common", cost: 4, description: "Played face cards have a 1 in 2 chance to give $2 when scored", effect: { kind: "money-face-chance", dollars: 2, odds: 2 } },
  { name: "Reserved Parking", rarity: "Common", cost: 6, description: "Each face card held in hand has a 1 in 2 chance to give $1", effect: { kind: "money-held-face-chance", dollars: 1, odds: 2 } },
  { name: "Space Joker", rarity: "Uncommon", cost: 5, description: "1 in 4 chance to upgrade the level of the played poker hand", effect: { kind: "chance-level-hand", odds: 4 } },
  { name: "Séance", rarity: "Uncommon", cost: 6, description: "If the poker hand is a Straight Flush, create a random Spectral card", effect: { kind: "passive" }, hooks: [{ on: "hand-played", kind: "create-spectral-if-straight-flush" }] },
  { name: "Superposition", rarity: "Common", cost: 4, description: "Create a Tarot card if the poker hand contains an Ace and a Straight", effect: { kind: "superposition" } },
  { name: "Trading Card", rarity: "Uncommon", cost: 6, description: "If the first discard of the round has only 1 card, destroy it and earn $3", effect: { kind: "trading-card" } },
  { name: "Sixth Sense", rarity: "Uncommon", cost: 6, description: "If the first hand of the round is a single 6, destroy it and create a Spectral card", effect: { kind: "sixth-sense" } },
  { name: "DNA", rarity: "Rare", cost: 8, description: "If the first hand of the round has only 1 card, add a permanent copy to the deck and draw it", effect: { kind: "dna" } },
  { name: "Vagabond", rarity: "Rare", cost: 8, description: "Create a Tarot card if the hand is played with $4 or less", effect: { kind: "vagabond" } },
  { name: "Hallucination", rarity: "Common", cost: 4, description: "1 in 2 chance to create a Tarot card when a Booster Pack is opened", effect: { kind: "passive" }, hooks: [{ on: "pack-open", kind: "chance-tarot", odds: 2 }] },
  { name: "Hiker", rarity: "Uncommon", cost: 5, description: "Every played card permanently gains +5 Chips when scored", effect: { kind: "hiker", chips: 5 } },
  { name: "Midas Mask", rarity: "Uncommon", cost: 7, description: "All played face cards become Gold cards when scored", effect: { kind: "midas-mask" } },
  { name: "Burnt Joker", rarity: "Rare", cost: 8, description: "Upgrade the level of the first discarded poker hand each round", effect: { kind: "passive" }, hooks: [{ on: "discard", kind: "level-discarded-hand" }] },
  { name: "Mail-In Rebate", rarity: "Common", cost: 4, description: "Earn $5 for each discarded tracked rank; rank changes every round", effect: { kind: "money-discard-rank", dollars: 5 } },

  // ---- Batch 12: economy, hand size and Boss utilities ----
  { name: "Satellite", rarity: "Uncommon", cost: 6, description: "Earn $1 at end of round per unique Planet card used this run", effect: { kind: "money-per-planet", value: 1 } },
  { name: "To the Moon", rarity: "Uncommon", cost: 5, description: "Earn an extra $1 of interest for every $5 you have at end of round", effect: { kind: "interest-per-5", value: 1 } },
  { name: "Delayed Gratification", rarity: "Common", cost: 4, description: "Earn $2 per discard if no discards are used by the end of the round", effect: { kind: "money-per-discard-left", value: 2 } },
  { name: "Faceless Joker", rarity: "Common", cost: 4, description: "Earn $5 if 3 or more face cards are discarded at the same time", effect: { kind: "passive" }, hooks: [{ on: "discard", kind: "money-if-faces", faces: 3, dollars: 5, oncePerRound: true }] },
  { name: "Matador", rarity: "Uncommon", cost: 7, description: "Earn $8 when the played hand triggers the Boss Blind ability", effect: { kind: "money-on-boss-trigger", dollars: 8 } },
  { name: "To Do List", rarity: "Common", cost: 4, description: "Earn $4 if the poker hand matches the listed hand; changes at end of round", effect: { kind: "money-hand-match", dollars: 4 } },
  { name: "Astronomer", rarity: "Uncommon", cost: 8, description: "All Planet cards and Celestial Packs in the shop are free", effect: { kind: "free-planets" } },
  { name: "Chaos the Clown", rarity: "Common", cost: 4, description: "1 free reroll per shop", effect: { kind: "one-free-reroll" } },
  { name: "Stuntman", rarity: "Rare", cost: 7, description: "+250 Chips, -2 hand size", effect: { kind: "chips-with-hand-size", chips: 250, handSize: 2 } },
  { name: "Troubadour", rarity: "Uncommon", cost: 6, description: "+2 hand size, -1 hand each round", effect: { kind: "stat-mods", handSize: 2, hands: -1 } },
  { name: "Merry Andy", rarity: "Uncommon", cost: 7, description: "+3 discards each round, -1 hand size", effect: { kind: "stat-mods", discards: 3, handSize: -1 } },
  { name: "Turtle Bean", rarity: "Uncommon", cost: 6, description: "+5 hand size, reduces by 1 every round", effect: { kind: "hand-size-decay", start: 5, decay: 1 } },
  { name: "Chicot", rarity: "Legendary", cost: 20, description: "Disables the effect of every Boss Blind", effect: { kind: "disable-boss" } },
  { name: "Luchador", rarity: "Uncommon", cost: 5, description: "Sell this card to disable the current Boss Blind", effect: { kind: "disable-boss-on-sell" } },
  { name: "Diet Cola", rarity: "Uncommon", cost: 6, description: "Sell this card to create a free Double Tag", effect: { kind: "create-tag-on-sell", tag: "Double Tag" } },
  { name: "Invisible Joker", rarity: "Rare", cost: 8, description: "After 2 rounds, sell this card to duplicate a random Joker", effect: { kind: "duplicate-on-sell" } },
  { name: "Mr. Bones", rarity: "Uncommon", cost: 5, description: "Prevents Death if chips scored are at least 25% of the required chips; self destructs", effect: { kind: "prevent-death" } },
  { name: "Perkeo", rarity: "Legendary", cost: 20, description: "Creates a Negative copy of 1 random consumable at the end of the shop", effect: { kind: "passive" }, hooks: [{ on: "shop-exit", kind: "negative-consumable" }] },
  { name: "Marble Joker", rarity: "Uncommon", cost: 6, description: "Adds one Stone card to the deck when a Blind is selected", effect: { kind: "passive" }, hooks: [{ on: "blind-select", kind: "add-stone" }] },
  { name: "Certificate", rarity: "Uncommon", cost: 6, description: "When a round begins, add a random playing card with a random seal to your hand", effect: { kind: "passive" }, hooks: [{ on: "blind-select", kind: "add-sealed-card" }] },
  { name: "Madness", rarity: "Uncommon", cost: 7, description: "When Small or Big Blind is selected, gain X0.5 Mult and destroy a random Joker", effect: { kind: "passive" }, hooks: [{ on: "blind-select", kind: "gain-xmult-destroy-random", amount: 0.5 }] },
]

// Vouchers cost $10 in the original and permanently upgrade the run.
// All 32 Vouchers. `requires` mirrors the original chain: a Voucher only
// enters the shop pool once its prerequisite has been bought.
export interface VoucherDef {
  name: string
  description: string
  effect: VoucherEffect
  requires?: string
}

export const VOUCHER_POOL: VoucherDef[] = [
  { name: "Overstock", description: "+1 card slot available in shop", effect: { kind: "shop-slots", amount: 1 } },
  { name: "Overstock Plus", description: "+1 card slot available in shop", effect: { kind: "shop-slots", amount: 1 }, requires: "Overstock" },
  { name: "Clearance Sale", description: "All cards and packs in shop are 25% off", effect: { kind: "discount", percent: 25 } },
  { name: "Liquidation", description: "All cards and packs in shop are 50% off", effect: { kind: "discount", percent: 50 }, requires: "Clearance Sale" },
  { name: "Hone", description: "Foil, Holographic and Polychrome cards appear 2X more often", effect: { kind: "edition-rate", value: 2 } },
  { name: "Glow Up", description: "Foil, Holographic and Polychrome cards appear 4X more often", effect: { kind: "edition-rate", value: 4 }, requires: "Hone" },
  { name: "Reroll Surplus", description: "Rerolls cost $2 less", effect: { kind: "reroll-discount", amount: 2 } },
  { name: "Reroll Glut", description: "Rerolls cost $2 less", effect: { kind: "reroll-discount", amount: 2 }, requires: "Reroll Surplus" },
  { name: "Crystal Ball", description: "+1 consumable slot", effect: { kind: "consumable-slot", amount: 1 } },
  { name: "Omen Globe", description: "Spectral cards may appear in any of the Arcana Packs", effect: { kind: "spectral-in-arcana" }, requires: "Crystal Ball" },
  { name: "Telescope", description: "Celestial Packs always contain the Planet card for your most played poker hand", effect: { kind: "telescope" } },
  { name: "Observatory", description: "Planet cards in consumable area give X1.5 Mult", effect: { kind: "planet-mult", value: 1.5 }, requires: "Telescope" },
  { name: "Grabber", description: "+1 hand per round", effect: { kind: "hands-per-round", amount: 1 } },
  { name: "Nacho Tong", description: "+1 hand per round", effect: { kind: "hands-per-round", amount: 1 }, requires: "Grabber" },
  { name: "Wasteful", description: "+1 discard per round", effect: { kind: "discards-per-round", amount: 1 } },
  { name: "Recyclomancy", description: "+1 discard per round", effect: { kind: "discards-per-round", amount: 1 }, requires: "Wasteful" },
  { name: "Tarot Merchant", description: "Tarot cards appear 2X more frequently in the shop", effect: { kind: "shop-rate", rate: "tarot", value: 2 } },
  { name: "Tarot Tycoon", description: "Tarot cards appear 4X more frequently in the shop", effect: { kind: "shop-rate", rate: "tarot", value: 4 }, requires: "Tarot Merchant" },
  { name: "Planet Merchant", description: "Planet cards appear 2X more frequently in the shop", effect: { kind: "shop-rate", rate: "planet", value: 2 } },
  { name: "Planet Tycoon", description: "Planet cards appear 4X more frequently in the shop", effect: { kind: "shop-rate", rate: "planet", value: 4 }, requires: "Planet Merchant" },
  { name: "Seed Money", description: "Raise the interest cap to $50", effect: { kind: "interest-cap", amount: 50 } },
  { name: "Money Tree", description: "Raise the interest cap to $100", effect: { kind: "interest-cap", amount: 100 }, requires: "Seed Money" },
  { name: "Blank", description: "Does nothing?", effect: { kind: "none" } },
  { name: "Antimatter", description: "+1 Joker slot", effect: { kind: "joker-slot", amount: 1 }, requires: "Blank" },
  { name: "Magic Trick", description: "Playing cards can be purchased from the shop", effect: { kind: "shop-rate", rate: "playing_card", value: 4 } },
  { name: "Illusion", description: "Playing cards in shop may have an Enhancement, Edition and/or a Seal", effect: { kind: "shop-enhancements" }, requires: "Magic Trick" },
  { name: "Hieroglyph", description: "-1 Ante, -1 hand each round", effect: { kind: "ease-ante", amount: 1, hands: 1 } },
  { name: "Petroglyph", description: "-1 Ante, -1 discard each round", effect: { kind: "ease-ante", amount: 1, discards: 1 }, requires: "Hieroglyph" },
  { name: "Director's Cut", description: "Reroll Boss Blind 1 time per Ante, $10 per roll", effect: { kind: "boss-reroll", free: 1 } },
  { name: "Retcon", description: "Reroll Boss Blind unlimited times, $10 per roll", effect: { kind: "boss-reroll", free: -1 }, requires: "Director's Cut" },
  { name: "Paint Brush", description: "+1 hand size", effect: { kind: "hand-size", amount: 1 } },
  { name: "Palette", description: "+1 hand size", effect: { kind: "hand-size", amount: 1 }, requires: "Paint Brush" },
]

/** Shop stock: `slots` cards drawn by weight, one Voucher and `packSlots` packs. */
export interface ShopConfig {
  rates: { joker: number; tarot: number; planet: number; playingCard: number; spectral: number }
  slots: number
  packSlots: number
  /** Bought Voucher names, so the Voucher slot never repeats one. */
  boughtVouchers: string[]
  /** Illusion: shop playing cards may carry Enhancement / Edition / Seal. */
  enhancements: boolean
  editionRate: number
  /** Telescope: Celestial Packs guarantee the most-played hand's Planet. */
  telescope: boolean
  /** Omen Globe: Arcana Packs may hold Spectral cards. */
  spectralInArcana: boolean
  /** The very first shop of a run always stocks a Buffoon Pack. */
  firstShop: boolean
  /** Showman: cards may repeat within one shop. */
  allowDuplicates?: boolean
}

/** Picks `count` distinct entries from `pool` without replacement. */
function sample<T>(pool: readonly T[], count: number): T[] {
  const copy = [...pool]
  const picked: T[] = []
  while (picked.length < count && copy.length > 0) {
    const index = Math.floor(Math.random() * copy.length)
    picked.push(copy.splice(index, 1)[0]!)
  }
  return picked
}

/** Draws one shop slot's type from the appearance weights. */
function rollShopKind(rates: ShopConfig["rates"]): "joker" | "tarot" | "planet" | "playing_card" | "spectral" {
  const entries: [ReturnType<typeof rollShopKind>, number][] = [
    ["joker", rates.joker],
    ["tarot", rates.tarot],
    ["planet", rates.planet],
    ["playing_card", rates.playingCard],
    ["spectral", rates.spectral],
  ]
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0)
  if (total <= 0) return "joker"
  let roll = Math.random() * total
  for (const [kind, weight] of entries) {
    roll -= weight
    if (roll <= 0) return kind
  }
  return "joker"
}

function consumableShopItem(item: ConsumableCard, seed: number, index: number, section: "card" | "booster" = "card"): ShopItem {
  return {
    id: `shop-${item.kind.toLowerCase()}-${seed}-${index}`,
    section,
    kind: item.kind === "Tarot" ? "tarot" : "planet",
    name: item.name,
    description: item.description,
    price: item.kind === "Planet" ? 3 : 3,
    consumable: { ...item, id: `${item.id}-${seed}-${index}` },
  }
}

function playingCardShopItem(card: PlayingCard, seed: number, index: number): ShopItem {
  const tags = [card.enhancement, card.edition, card.seal].filter(Boolean).join(" · ")
  return {
    id: `shop-card-${seed}-${index}`,
    section: "card",
    kind: "playing_card",
    name: `${card.rank}${SUIT_SYMBOL[card.suit]}${tags ? ` [${tags}]` : ""}`,
    description: card.effects.length > 0 ? card.effects.map(effectLabel).join(" · ") : `+${card.chips} Chips`,
    price: 6,
    playingCard: card,
  }
}

function jokerShopItem(entry: (typeof JOKER_POOL)[number], seed: number, index: number): ShopItem {
  return {
    id: `shop-joker-${seed}-${index}`,
    section: "card",
    kind: "joker",
    name: entry.name,
    description: entry.description,
    price: entry.cost,
    joker: {
      id: `j-${entry.name.replace(/\s+/g, "-").toLowerCase()}-${seed}-${index}`,
      name: entry.name,
      rarity: entry.rarity,
      description: entry.description,
      sellValue: Math.max(1, Math.floor(entry.cost / 2)),
      effect: entry.effect,
      hooks: entry.hooks,
    },
  }
}

/**
 * Builds one shop's stock. Mirrors the original: each card slot rolls its type
 * from the appearance weights, then one Voucher and two random Booster Packs.
 */
export function createShopItems(seed: number, config: ShopConfig): ShopItem[] {
  const items: ShopItem[] = []
  const jokerPool = JOKER_POOL.filter((entry) => entry.rarity !== "Legendary")
  const tarotPool = CONSUMABLE_POOL.filter((item) => item.kind === "Tarot")
  const planetPool = CONSUMABLE_POOL.filter((item) => item.kind === "Planet")
  const spectralPool = CONSUMABLE_POOL.filter((item) => item.kind === "Spectral")

  // Fill the card slots, re-rolling when a pool runs dry.
  let index = 0
  let guard = 0
  while (items.length < config.slots && guard++ < 40) {
    const kind = rollShopKind(config.rates)
    index++
    if (kind === "joker") {
      if (items.some((item) => item.kind === "joker" && jokerPool.length === 1)) continue
      const picked = sample(jokerPool, 1)[0]
      if (!picked) continue
      // Showman lifts the one-copy-per-shop rule for Jokers.
      const taken = new Set(items.filter((item) => item.kind === "joker").map((item) => item.name))
      if (!config.allowDuplicates && taken.has(picked.name)) continue
      items.push(jokerShopItem(picked, seed, index))
    } else if (kind === "tarot") {
      const picked = sample(tarotPool, 1)[0]
      if (picked) items.push(consumableShopItem(picked, seed, index))
    } else if (kind === "planet") {
      const picked = sample(planetPool, 1)[0]
      if (picked) items.push(consumableShopItem(picked, seed, index))
    } else if (kind === "spectral") {
      const picked = sample(spectralPool, 1)[0]
      if (picked) items.push(consumableShopItem(picked, seed, index))
    } else {
      items.push(playingCardShopItem(rollShopCard(config.enhancements, config.editionRate), seed, index))
    }
  }

  // One Voucher from the pool whose prerequisite is already owned.
  const owned = new Set(config.boughtVouchers)
  const voucherPool = VOUCHER_POOL.filter(
    (voucher) => !owned.has(voucher.name) && (!voucher.requires || owned.has(voucher.requires)),
  )
  const voucher = sample(voucherPool.length > 0 ? voucherPool : VOUCHER_POOL, 1)[0]
  if (voucher) {
    items.push({
      id: `shop-voucher-${seed}`,
      section: "voucher",
      kind: "voucher",
      name: voucher.name,
      description: voucher.description,
      price: 10,
      voucher: voucher.effect,
    })
  }

  // Two Booster Packs, weighted like get_pack(). The first shop forces Buffoon.
  const packs = config.firstShop ? [rollPack("Buffoon")] : []
  while (packs.length < config.packSlots) packs.push(rollPack())
  packs.forEach((pack, position) => {
    items.push({
      id: `shop-pack-${seed}-${position}`,
      section: "booster",
      kind: "booster",
      name: pack.name,
      description: pack.description,
      price: pack.price,
      packKind: pack.kind,
      chooseCount: pack.choose,
    })
  })
  return items
}


// Long and short text for every enhancement, edition and seal.
const ENHANCEMENT_INFO: Record<string, { label: string; short: string }> = {
  Bonus: { label: "Bonus (+30 Chips)", short: "Bonus +30c" },
  Mult: { label: "Mult (+4 Mult)", short: "Mult +4m" },
  Wild: { label: "Wild (any suit)", short: "Wild" },
  Glass: { label: "Glass (X2 Mult, 1 in 4 chance to destroy)", short: "Glass X2" },
  Steel: { label: "Steel (X1.5 Mult while held)", short: "Steel X1.5" },
  Stone: { label: "Stone (+50 Chips, no rank or suit)", short: "Stone +50c" },
  Gold: { label: "Gold ($3 if held at end of round)", short: "Gold $3" },
  Lucky: { label: "Lucky (1 in 5: +20 Mult, 1 in 15: $20)", short: "Lucky" },
}

const EDITION_INFO: Record<string, { label: string; short: string }> = {
  Foil: { label: "Foil (+50 Chips)", short: "Foil +50c" },
  Holographic: { label: "Holographic (+10 Mult)", short: "Holo +10m" },
  Polychrome: { label: "Polychrome (X1.5 Mult)", short: "Poly X1.5" },
  Negative: { label: "Negative (+1 Joker slot)", short: "Negative" },
}

const SEAL_INFO: Record<string, { label: string; short: string }> = {
  Red: { label: "Red Seal (Retrigger once)", short: "Red" },
  Blue: { label: "Blue Seal (Creates a Planet)", short: "Blue" },
  Gold: { label: "Gold Seal ($3 when scored)", short: "Gold" },
  Purple: { label: "Purple Seal (Creates a Tarot)", short: "Purple" },
}

/**
 * Rebuilds a card's effect tags from its enhancement / edition / seal fields.
 * Every place that mutates a card calls this so the tags never drift.
 */
export function syncCardEffects(card: PlayingCard): PlayingCard {
  const effects: CardEffectTag[] = []
  const enhancement = card.enhancement ? ENHANCEMENT_INFO[card.enhancement] : undefined
  if (enhancement) effects.push({ type: "enhancement", ...enhancement })
  const edition = card.edition ? EDITION_INFO[card.edition] : undefined
  if (edition) effects.push({ type: "edition", ...edition })
  const seal = card.seal ? SEAL_INFO[card.seal] : undefined
  if (seal) effects.push({ type: "seal", ...seal })
  card.effects = effects
  return card
}

/**
 * Renders one effect tag as `◆ Bonus +30c`. Mirrors `formatEffectTag` in
 * formatter.ts; kept local because that module already imports this one.
 */
function effectLabel(tag: CardEffectTag): string {
  const symbol: Record<CardEffectTag["type"], string> = {
    enhancement: "◆",
    edition: "✦",
    seal: "◉",
    debuff: "▽",
  }
  return `${symbol[tag.type]} ${tag.short}`
}

let packCardSeq = 1

function rollStandardCard(): PlayingCard {
  const suits: Suit[] = ["S", "H", "C", "D"]
  const ranks: Rank[] = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"]
  const suit = suits[Math.floor(Math.random() * suits.length)]!
  const rank = ranks[Math.floor(Math.random() * ranks.length)]!
  const card: PlayingCard = {
    id: `pack-card-${packCardSeq++}`,
    rank,
    suit,
    chips: RANK_CHIPS[rank],
    effects: [],
  }
  // 40% chance the card arrives already enhanced.
  if (Math.random() > 0.6) {
    const names = Object.keys(ENHANCEMENT_INFO)
    card.enhancement = names[Math.floor(Math.random() * names.length)]!
  }
  // Editions are rare, matching the original's low rate.
  if (Math.random() < 0.001) {
    const editions = ["Foil", "Holographic", "Polychrome"]
    card.edition = editions[Math.floor(Math.random() * editions.length)]!
  }
  // About 20% of cards carry a seal.
  if (Math.random() < 0.2) {
    const seals = Object.keys(SEAL_INFO)
    card.seal = seals[Math.floor(Math.random() * seals.length)]!
  }
  return syncCardEffects(card)
}

/** Rolls a shop playing card. Illusion raises the odds of enhancement and Edition. */
function rollShopCard(enhanced: boolean, editionRate: number): PlayingCard {
  // Without Illusion the shop only ever sells plain cards.
  if (!enhanced) {
    const suits: Suit[] = ["S", "H", "C", "D"]
    const ranks: Rank[] = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"]
    const suit = suits[Math.floor(Math.random() * suits.length)]!
    const rank = ranks[Math.floor(Math.random() * ranks.length)]!
    return { id: `shop-plain-${packCardSeq++}`, rank, suit, chips: RANK_CHIPS[rank], effects: [] }
  }
  const card = rollStandardCard()
  // Hone / Glow Up raise the Edition odds on top of the base rate.
  if (editionRate > 1 && !card.edition && Math.random() < 0.04 * editionRate) {
    const editions = ["Foil", "Holographic", "Polychrome"]
    card.edition = editions[Math.floor(Math.random() * editions.length)]!
  }
  return syncCardEffects(card)
}

/** A Booster Pack the shop can stock, mirroring the original's weights. */
interface PackDef {
  name: string
  kind: "Arcana" | "Celestial" | "Buffoon" | "Standard" | "Spectral"
  description: string
  price: number
  choose: number
  weight: number
}

const PACK_DEFS: PackDef[] = [
  { name: "Arcana Pack", kind: "Arcana", description: "Choose 1 of up to 3 Tarot cards to be used immediately", price: 4, choose: 1, weight: 1 },
  { name: "Jumbo Arcana Pack", kind: "Arcana", description: "Choose 1 of up to 5 Tarot cards to be used immediately", price: 6, choose: 1, weight: 1 },
  { name: "Mega Arcana Pack", kind: "Arcana", description: "Choose 2 of up to 5 Tarot cards to be used immediately", price: 8, choose: 2, weight: 0.25 },
  { name: "Celestial Pack", kind: "Celestial", description: "Choose 1 of up to 3 Planet cards to be used immediately", price: 4, choose: 1, weight: 1 },
  { name: "Jumbo Celestial Pack", kind: "Celestial", description: "Choose 1 of up to 5 Planet cards to be used immediately", price: 6, choose: 1, weight: 1 },
  { name: "Mega Celestial Pack", kind: "Celestial", description: "Choose 2 of up to 5 Planet cards to be used immediately", price: 8, choose: 2, weight: 0.25 },
  { name: "Standard Pack", kind: "Standard", description: "Choose 1 of up to 3 playing cards to add to your deck", price: 4, choose: 1, weight: 1 },
  { name: "Jumbo Standard Pack", kind: "Standard", description: "Choose 1 of up to 5 playing cards to add to your deck", price: 6, choose: 1, weight: 1 },
  { name: "Mega Standard Pack", kind: "Standard", description: "Choose 2 of up to 5 playing cards to add to your deck", price: 8, choose: 2, weight: 0.25 },
  { name: "Buffoon Pack", kind: "Buffoon", description: "Choose 1 of up to 2 Joker cards", price: 4, choose: 1, weight: 0.6 },
  { name: "Jumbo Buffoon Pack", kind: "Buffoon", description: "Choose 1 of up to 4 Joker cards", price: 6, choose: 1, weight: 0.6 },
  { name: "Mega Buffoon Pack", kind: "Buffoon", description: "Choose 2 of up to 4 Joker cards", price: 8, choose: 2, weight: 0.15 },
  { name: "Spectral Pack", kind: "Spectral", description: "Choose 1 of up to 2 Spectral cards to be used immediately", price: 4, choose: 1, weight: 0.3 },
  { name: "Jumbo Spectral Pack", kind: "Spectral", description: "Choose 1 of up to 4 Spectral cards to be used immediately", price: 6, choose: 1, weight: 0.3 },
  { name: "Mega Spectral Pack", kind: "Spectral", description: "Choose 2 of up to 4 Spectral cards to be used immediately", price: 8, choose: 2, weight: 0.07 },
]

/** Picks a Booster Pack by weight, optionally constrained to one kind. */
function rollPack(kind?: PackDef["kind"]): PackDef {
  const pool = kind ? PACK_DEFS.filter((pack) => pack.kind === kind) : PACK_DEFS
  const total = pool.reduce((sum, pack) => sum + pack.weight, 0)
  let roll = Math.random() * total
  for (const pack of pool) {
    roll -= pack.weight
    if (roll <= 0) return pack
  }
  return pool[0]!
}

function createStandardPackOptions(count: number): PackOption[] {
  return Array.from({ length: count }, () => {
    const card = rollStandardCard()
    const tags = [card.enhancement, card.edition, card.seal].filter(Boolean).join(" · ")
    return {
      id: card.id,
      name: `${card.rank}${SUIT_SYMBOL[card.suit]}${tags ? ` [${tags}]` : ""}`,
      kind: "playing_card" as const,
      description: card.effects.length > 0 ? card.effects.map(effectLabel).join(" · ") : `+${card.chips} Chips`,
      playingCard: card,
    }
  })
}

/** Turns a Consumable pool entry into a pack option. */
function consumableOption(item: ConsumableCard, tag: string): PackOption {
  return {
    id: `pack-${tag}-${item.id}`,
    name: item.name,
    kind: item.kind === "Tarot" ? "tarot" : item.kind === "Planet" ? "planet" : "spectral",
    description: item.description,
    targetCount: item.targetCount,
    consumable: { ...item, id: `${item.id}-pack-${tag}` },
  }
}

/** Turns a Joker pool entry into a pack option. */
function jokerOption(entry: (typeof JOKER_POOL)[number], tag: string): PackOption {
  return {
    id: `pack-joker-${tag}-${entry.name.replace(/\s+/g, "-").toLowerCase()}`,
    name: entry.name,
    kind: "joker",
    description: entry.description,
    joker: {
      id: `j-pack-${tag}-${entry.name.replace(/\s+/g, "-").toLowerCase()}`,
      name: entry.name,
      rarity: entry.rarity,
      description: entry.description,
      sellValue: Math.max(1, Math.floor(entry.cost / 2)),
      effect: entry.effect,
      hooks: entry.hooks,
    },
  }
}

export interface PackConfig {
  /** Telescope: the most played poker hand, so Celestial Packs guarantee its Planet. */
  telescopeHand?: string
  /** Omen Globe: Arcana Packs may hold Spectral cards. */
  spectralInArcana?: boolean
}

export function createPackOptions(
  packKind: "Arcana" | "Celestial" | "Buffoon" | "Standard" | "Spectral",
  optionCount = 3,
  config: PackConfig = {},
): PackOption[] {
  const tag = `${packKind.toLowerCase()}-${Math.random().toString(36).slice(2, 8)}`
  if (packKind === "Standard") return createStandardPackOptions(optionCount)

  if (packKind === "Buffoon") {
    const pool = JOKER_POOL.filter((entry) => entry.rarity !== "Legendary")
    return sample(pool, optionCount).map((entry) => jokerOption(entry, tag))
  }

  const kind = packKind === "Celestial" ? "Planet" : packKind === "Spectral" ? "Spectral" : "Tarot"
  const pool = CONSUMABLE_POOL.filter((item) => item.kind === kind)
  const options = sample(pool, optionCount).map((item) => consumableOption(item, tag))

  // Telescope guarantees the Planet matching the most played poker hand.
  if (packKind === "Celestial" && config.telescopeHand) {
    const planet = pool.find((item) => item.effect?.kind === "level-hand" && item.effect.hand === config.telescopeHand)
    if (planet && !options.some((option) => option.name === planet.name)) {
      options[0] = consumableOption(planet, tag)
    }
  }
  // Omen Globe lets one Spectral card slip into an Arcana Pack.
  if (packKind === "Arcana" && config.spectralInArcana) {
    const spectral = CONSUMABLE_POOL.filter((item) => item.kind === "Spectral")
    const pick = sample(spectral, 1)[0]
    if (pick) options[options.length - 1] = consumableOption(pick, tag)
  }
  return options
}

