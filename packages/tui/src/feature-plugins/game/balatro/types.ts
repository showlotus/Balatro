export type Suit = "S" | "H" | "C" | "D"

export type Rank = "A" | "K" | "Q" | "J" | "10" | "9" | "8" | "7" | "6" | "5" | "4" | "3" | "2"

export type SortMode = "rank" | "suit"

export type GamePhase = "idle" | "blinds" | "playing" | "shop" | "pack" | "victory" | "gameover"

/**
 * A single visual effect line on a playing card. `type` drives the symbol and
 * color in tables, `short` keeps a table cell compact, `label` is the long form.
 */
export interface CardEffectTag {
  type: "enhancement" | "edition" | "seal" | "debuff"
  label: string
  short: string
}

export interface PlayingCard {
  id: string
  rank: Rank
  suit: Suit
  chips: number
  enhancement?: string
  edition?: string
  seal?: string
  effects: CardEffectTag[]
}

export type JokerEffect =
  | { kind: "flat-mult"; value: number }
  | { kind: "flat-chips"; value: number }
  | { kind: "xmult"; value: number }
  | { kind: "hand-mult"; hand: string; value: number }
  | { kind: "hand-chips"; hand: string; value: number }
  | { kind: "suit-mult"; suit: Suit; value: number }
  | { kind: "suit-chips"; suit: Suit; value: number }
  | { kind: "small-hand-mult"; maxSize: number; value: number }
  | { kind: "joker-count-mult"; perJoker: number }
  | { kind: "empty-slots-mult"; value: number }
  // Per-scored-card triggers: the value applies once per matching card.
  | { kind: "rank-mult"; ranks: Rank[]; value: number }
  | { kind: "rank-chips"; ranks: Rank[]; value: number }
  | { kind: "face-mult"; value: number }
  | { kind: "face-chips"; value: number }
  | { kind: "rank-chips-mult"; ranks: Rank[]; chips: number; mult: number }
  // Scales with game state rather than the played hand.
  | { kind: "discards-chips"; perDiscard: number }
  | { kind: "deck-chips"; perCard: number }
  // Held-card triggers.
  | { kind: "held-king-xmult"; value: number }
  // Growth effects: the Joker stores a counter in `scaling` that changes as the run plays.
  | { kind: "growth-on-hand"; perPlay: number; label?: string }
  | { kind: "growth-on-discard"; perDiscard: number; label?: string }
  | { kind: "growth-on-skip"; perSkip: number; label?: string }
  // Copy effects: use the effect of the Joker next to this one.
  | { kind: "copy-left" }
  | { kind: "copy-right" }
  // Money-doubling and money-per-X Jokers.
  | { kind: "money-per-round"; value: number }
  | { kind: "money-per-gold-card"; value: number }
  | { kind: "money-mult"; perDollar: number }
  | { kind: "money-chips"; perDollar: number }
  // Economy scaling: Mult/ Chips tied to the current balance.
  | { kind: "round-money"; value: number }
  // Hand-size and discard modifiers held passively.
  | { kind: "hand-size"; amount: number }
  | { kind: "discards-per-round"; amount: number }
  // Final-hand and single-trigger effects.
  | { kind: "final-hand-xmult"; value: number }
  | { kind: "first-face-xmult"; value: number }
  | { kind: "four-card-chips"; value: number }
  | { kind: "held-queen-mult"; value: number }
  | { kind: "held-card-rank-mult"; value: number }
  | { kind: "all-suits-xmult"; value: number }
  | { kind: "repeat-hand-xmult"; value: number }
  | { kind: "joker-sell-mult" }
  | { kind: "hand-played-count-mult" }

/**
 * Passive triggers that fire outside of scoring. Each Joker may carry several;
 * `store.ts` calls them at the matching point in the run.
 */
export type JokerHook =
  /** Fires when a Blind is selected, before the hand is dealt. */
  | { on: "blind-select"; kind: "gain-hands"; amount: number; loseDiscards?: boolean }
  | { on: "blind-select"; kind: "create-joker"; count: number }
  | { on: "blind-select"; kind: "create-tarot" }
  | { on: "blind-select"; kind: "destroy-right"; gainMult: number }
  /** Fires at the end of a round, after cash out. */
  | { on: "round-end"; kind: "gain-money"; amount: number }
  | { on: "round-end"; kind: "gain-money-per-rank"; rank: Rank; amount: number }
  | { on: "round-end"; kind: "grow-sell-value"; amount: number }
  | { on: "round-end"; kind: "grow-all-sell-value"; amount: number }
  /** Fires when a Booster Pack is skipped. */
  | { on: "pack-skip"; kind: "grow-mult"; amount: number }
  /** Fires when a consumable is used. */
  | { on: "consumable-used"; kind: "grow-mult"; amount: number }
  | { on: "consumable-used"; kind: "grow-xmult"; amount: number }
  /** Fires when a playing card is destroyed. */
  | { on: "card-destroyed"; kind: "grow-xmult"; amount: number }
  /** Fires when a card with a specific enhancement scores. */
  | { on: "gold-card-scored"; kind: "gain-money"; amount: number }

export interface JokerCard {
  id: string
  name: string
  rarity: "Common" | "Uncommon" | "Rare" | "Legendary"
  edition?: string
  description: string
  sellValue: number
  cost?: number
  effect?: JokerEffect
  /** Running counter for growth effects, e.g. hands played since this Joker was bought. */
  scaling?: number
  /** Multiplier accumulated by x-mult growth hooks, applied after flat bonuses. */
  xScaling?: number
  /** Passive triggers that fire at specific points in the run. */
  hooks?: JokerHook[]
}

// Tarot and Planet cards both act on the run, so one union covers both.
export type ConsumableEffect =
  // Tarot: apply an enhancement to the selected cards.
  | { kind: "enhance"; enhancement: string; label: string }
  // Tarot: change the suit of the selected cards.
  | { kind: "change-suit"; suit: Suit; label: string }
  // Tarot: raise the rank of the selected cards by one.
  | { kind: "upgrade-rank" }
  // Tarot: destroy the selected cards.
  | { kind: "destroy" }
  // Tarot: turn the first selected card into a copy of the second.
  | { kind: "copy-card" }
  // Tarot: no target needed.
  | { kind: "money-double"; max: number }
  | { kind: "money-per-sell"; multiplier: number }
  | { kind: "create-tarots"; count: number }
  | { kind: "create-planets"; count: number }
  | { kind: "create-joker" }
  | { kind: "enhance-random" }
  // Planet: level up a poker hand.
  | { kind: "level-hand"; hand: string; chips: number; mult: number }
  // Spectral: seals, editions and mass conversion.
  | { kind: "add-seal"; seal: string }
  | { kind: "add-edition"; edition: string }
  | { kind: "random-edition" }
  | { kind: "copy-card-count"; count: number }
  | { kind: "copy-joker" }
  | { kind: "negative-joker"; jokerSlots: number }
  | { kind: "convert-all-suit"; suit: Suit }
  | { kind: "convert-all-rank"; rank: Rank }
  | { kind: "level-all-hands" }
  | { kind: "destroy-random"; count: number; dollars?: number }
  | { kind: "create-spectral" }
  | { kind: "create-legendary"; dollars: number }

export interface ConsumableCard {
  id: string
  name: string
  kind: "Tarot" | "Planet" | "Spectral"
  description: string
  sellValue: number
  targetCount?: number
  effect?: ConsumableEffect
}

// Tags trigger at different points in the run, mirroring the original's contexts.
export type TagEffect =
  // Immediate on pickup.
  | { kind: "money-now"; amount: number }
  | { kind: "money-per-skip"; perSkip: number }
  | { kind: "money-per-unused-discard"; perDiscard: number }
  | { kind: "money-per-played-hand"; perHand: number }
  | { kind: "double-money"; max: number }
  | { kind: "free-jokers"; count: number }
  // Applies when the next shop opens.
  | { kind: "free-reroll" }
  | { kind: "free-shop" }
  | { kind: "extra-voucher" }
  | { kind: "free-joker-rarity"; rarity: "Uncommon" | "Rare" }
  | { kind: "free-joker-edition"; edition: string }
  // Applies when the blind is chosen or the round starts.
  | { kind: "hand-size-next"; amount: number }
  | { kind: "free-pack"; packKind: "Arcana" | "Celestial" | "Buffoon" | "Standard" | "Spectral"; mega: boolean }
  | { kind: "reroll-boss" }
  // Applies at cash out.
  | { kind: "money-after-boss"; amount: number }
  | { kind: "upgrade-hand"; levels: number }
  | { kind: "copy-next-tag" }

export interface TagItem {
  id: string
  name: string
  description: string
  effect?: TagEffect
  triggered?: boolean
}

export interface PokerHandStat {
  name: string
  level: number
  chips: number
  mult: number
  chipsPerLevel: number
  multPerLevel: number
  played: number
}

export interface DeckDef {
  id: string
  name: string
  description: string
  /** Starting-run modifiers, matching the original's Back:apply_to_run config. */
  starting?: {
    money?: number
    hands?: number
    discards?: number
    handSize?: number
    jokerSlots?: number
    consumableSlots?: number
    /** Checkered Deck turns every Club into a Spade and every Diamond into a Heart. */
    twoSuits?: boolean
    /** Erratic Deck randomizes every card's rank and suit. */
    randomRanks?: boolean
    /** Plasma Deck balances Chips and Mult when scoring. */
    plasma?: boolean
    /** Green Deck: money per remaining hand / discard, and no interest. */
    moneyPerHand?: number
    moneyPerDiscard?: number
    noInterest?: boolean
  }
}

export interface StakeDef {
  id: string
  name: string
  description: string
}

// Boss effects debuff the round in specific ways, mirroring the original's
// Blind:debuff_hand / debuff_card behaviour.
export type BossEffect =
  // Scoring restrictions: the hand scores nothing if the condition is met.
  | { kind: "debuff-suit"; suit: Suit }
  | { kind: "debuff-face" }
  | { kind: "require-exact-cards"; count: number }
  | { kind: "no-repeat-hand" }
  | { kind: "one-hand-type" }
  | { kind: "limit-hands"; count: number }
  | { kind: "halve-base" }
  // Round setup changes.
  | { kind: "hand-size"; amount: number }
  | { kind: "zero-discards" }
  | { kind: "discard-random"; count: number }
  | { kind: "money-per-card"; amount: number }
  | { kind: "delevel-hand" }
  // Target scaling only.
  | { kind: "extra-large"; multiplier: number }

export interface BlindInfo {
  kind: "small" | "big" | "boss"
  name: string
  target: number
  reward: number
  skipTag?: TagItem
  bossEffect?: string
  /** Structured effect that actually drives gameplay for Boss Blinds. */
  effect?: BossEffect
  status: "upcoming" | "current" | "defeated" | "skipped"
}

// Vouchers permanently modify the run. Effects apply the moment one is bought.
export type VoucherEffect =
  | { kind: "joker-slot"; amount: number }
  | { kind: "consumable-slot"; amount: number }
  | { kind: "hand-size"; amount: number }
  | { kind: "hands-per-round"; amount: number }
  | { kind: "discards-per-round"; amount: number }
  | { kind: "shop-slots"; amount: number }
  | { kind: "reroll-discount"; amount: number }
  | { kind: "interest-cap"; amount: number }
  | { kind: "planet-mult"; value: number }
  | { kind: "shop-enhancements" }
  | { kind: "discount"; percent: number }
  // Shop appearance rates, mirroring the original's joker_rate / tarot_rate / ...
  | { kind: "shop-rate"; rate: "tarot" | "planet" | "playing_card"; value: number }
  | { kind: "edition-rate"; value: number }
  // Pack contents and Boss-related conveniences.
  | { kind: "spectral-in-arcana" }
  | { kind: "telescope" }
  /** Director's Cut / Retcon: Boss rerolls per Ante. -1 means unlimited. */
  | { kind: "boss-reroll"; free: number }
  // Hieroglyph / Petroglyph: trade one Ante for one fewer hand or discard.
  | { kind: "ease-ante"; amount: number; hands?: number; discards?: number }
  | { kind: "none" }

export interface ShopItem {
  id: string
  section: "card" | "voucher" | "booster"
  kind: "joker" | "tarot" | "planet" | "voucher" | "booster" | "playing_card"
  name: string
  description: string
  price: number
  sold?: boolean
  packKind?: "Arcana" | "Celestial" | "Buffoon" | "Standard" | "Spectral"
  chooseCount?: number
  joker?: JokerCard
  consumable?: ConsumableCard
  voucher?: VoucherEffect
  playingCard?: PlayingCard
}

export interface PackOption {
  id: string
  name: string
  kind: "joker" | "tarot" | "planet" | "playing_card" | "spectral"
  description: string
  targetCount?: number
  joker?: JokerCard
  consumable?: ConsumableCard
  playingCard?: PlayingCard
}

export interface ActivePack {
  name: string
  packKind: "Arcana" | "Celestial" | "Buffoon" | "Standard" | "Spectral"
  remainingPicks: number
  options: PackOption[]
  tempHand: PlayingCard[]
  pendingOption?: PackOption
}

export interface GameMessage {
  id: string
  role: "user" | "dealer"
  kind?: "hand" | "shop" | "defeat" | "gameover" | "victory" | "divider"
  title?: string
  markdown: string
  streaming?: boolean
}

export interface CardSelectState {
  mode: "play" | "discard" | "buy" | "consume"
  selectedIds: string[]
  cursor: number
  /** When mode is "consume": which consumable slot is being used, and its target count. */
  consumeIndex?: number
  consumeLimit?: number
}

export interface BalatroState {
  phase: GamePhase
  hasSave: boolean
  deckId: string
  stakeId: string
  ante: number
  maxAnte: number
  round: number
  money: number
  score: number
  targetScore: number
  handsLeft: number
  maxHands: number
  discardsLeft: number
  maxDiscards: number
  handSize: number
  jokerSlots: number
  consumableSlots: number
  sortMode: SortMode
  rerollCost: number
  blinds: BlindInfo[]
  currentBlindIndex: number
  hand: PlayingCard[]
  deckRemaining: PlayingCard[]
  jokers: JokerCard[]
  consumables: ConsumableCard[]
  tags: TagItem[]
  /** Run-wide counters the money-per-X Tags read. */
  skips: number
  unusedDiscards: number
  handsPlayed: number
  /** One-shot shop modifiers set by Tags when they are picked up. */
  rerollFree: boolean
  shopFree: boolean
  extraVoucher: boolean
  freeJokerEdition?: string
  freeJokerRarity?: "Uncommon" | "Rare"
  nextHandSizeBonus: number
  /** Permanent run upgrades bought from Vouchers. */
  interestCap: number
  shopSlots: number
  rerollDiscount: number
  shopDiscount: number
  planetXMult: number
  /** Illusion Voucher: shop stock can include enhanced playing cards. */
  shopEnhancements: boolean
  /** Shop appearance weights, matching the original's *_rate fields. */
  shopRates: { joker: number; tarot: number; planet: number; playingCard: number; spectral: number }
  /** Hone / Glow Up: multiplier on Foil / Holo / Polychrome odds. */
  editionRate: number
  /** Vouchers already bought, so the shop never offers them twice. */
  boughtVouchers: string[]
  /** Omen Globe: Arcana Packs may hold Spectral cards. */
  spectralInArcana: boolean
  /** Telescope: Celestial Packs always include the most-played hand's Planet. */
  telescope: boolean
  /** Director's Cut / Retcon: Boss rerolls allowed per Ante. -1 means unlimited. */
  bossRerolls: number
  /** Boss rerolls already spent this Ante. */
  bossRerollsUsed: number
  /** Per-round Boss tracking: hand types already played, and the locked-in type. */
  bossHandsPlayed: string[]
  bossOnlyHand?: string
  pokerHands: PokerHandStat[]
  shopItems: ShopItem[]
  activePack?: ActivePack
  cardSelect?: CardSelectState
  animating: boolean
  messages: GameMessage[]
}

export type BalatroSave = Omit<BalatroState, "animating" | "cardSelect" | "messages"> & {
  messages: Omit<GameMessage, "streaming">[]
}
