export type Suit = "S" | "H" | "C" | "D"

export type Rank = "A" | "K" | "Q" | "J" | "10" | "9" | "8" | "7" | "6" | "5" | "4" | "3" | "2"

export type SortMode = "rank" | "suit"

export type GamePhase = "idle" | "blinds" | "playing" | "shop" | "pack" | "victory" | "gameover"

export type NewRunChoice = { deckId: string; stakeId: string }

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
  // Hand-conditional multipliers: The Duo / Trio / Family / Order / Tribe.
  | { kind: "xmult-hand"; hand: string; value: number }
  // Blackboard: X Mult while every card held in hand is one of these suits.
  | { kind: "xmult-held-suits"; suits: Suit[]; value: number }
  // Triboulet: every played King or Queen multiplies Mult.
  | { kind: "xmult-played-rank"; ranks: Rank[]; value: number }
  // Ancient Joker / The Idol: the tracked suit (and rank) changes each round.
  | { kind: "suit-xmult"; value: number }
  | { kind: "rank-suit-xmult"; value: number }
  // Run-state multipliers.
  | { kind: "xmult-per-skip"; perSkip: number }
  | { kind: "mult-at-zero-discards"; value: number }
  | { kind: "xmult-per-uncommon"; value: number }
  | { kind: "xmult-club-and-other"; value: number }
  | { kind: "xmult-interval"; every: number; value: number }
  | { kind: "random-mult"; max: number }
  // Chips tied to the current round, the draw pile or the whole owned deck.
  | { kind: "discards-chips"; perDiscard: number }
  | { kind: "deck-chips"; perCard: number }
  | { kind: "deck-stone-chips"; perCard: number }
  | { kind: "deck-steel-xmult"; perCard: number }
  | { kind: "deck-erosion-mult"; threshold: number; perCard: number }
  | { kind: "deck-enhanced-xmult"; threshold: number; value: number }
  // Held-card triggers.
  | { kind: "held-king-xmult"; value: number }
  // Growth effects: the Joker stores counters in `scaling` / `xScaling`.
  | { kind: "growth-on-hand"; perPlay: number; label?: string }
  | { kind: "growth-on-discard"; perDiscard: number; label?: string }
  | { kind: "growth-on-skip"; perSkip: number; label?: string }
  | { kind: "mult-decay-per-round"; start: number; decay: number }
  | { kind: "xmult-decay-per-discard"; start: number; decay: number }
  | { kind: "mult-growth-hand-discard"; onHand: number; onDiscard: number }
  | { kind: "mult-growth-no-face"; perHand: number }
  | { kind: "xmult-growth-per-card"; perCard: number }
  | { kind: "xmult-per-sold"; perSold: number }
  | { kind: "xmult-per-discards"; every: number; value: number }
  | { kind: "xmult-per-jack"; perJack: number }
  | { kind: "chips-growth-hand"; hand: string; perPlay: number }
  | { kind: "chips-growth-rank"; rank: Rank; perPlay: number }
  | { kind: "chips-growth-suit-discard"; perCard: number }
  | { kind: "mult-growth-hand"; hand: string; perPlay: number }
  | { kind: "mult-per-reroll"; perReroll: number }
  | { kind: "obelisk"; perHand: number }
  | { kind: "xmult-vampire"; perCard: number }
  | { kind: "xmult-destroyed-face"; perCard: number }
  // Retriggers: scoring reads these from the Joker's effect kind.
  | { kind: "retrigger-final-hand" }
  | { kind: "retrigger-face" }
  | { kind: "retrigger-low-rank" }
  | { kind: "retrigger-first"; count: number }
  | { kind: "retrigger-held" }
  | { kind: "retrigger-plays"; count: number }
  // Copy effects: use the effect of the Joker next to this one.
  | { kind: "copy-left" }
  | { kind: "copy-right" }
  // Money and end-of-round payouts.
  | { kind: "money-per-round"; value: number }
  | { kind: "money-per-round-scaling"; base: number; increase: number }
  | { kind: "money-per-planet"; value: number }
  | { kind: "interest-per-5"; value: number }
  | { kind: "money-per-discard-left"; value: number }
  | { kind: "money-per-gold-card"; value: number }
  | { kind: "money-mult"; perDollar: number }
  | { kind: "money-chips"; perDollar: number }
  | { kind: "money-held-face-chance"; dollars: number; odds: number }
  | { kind: "money-face-chance"; dollars: number; odds: number }
  | { kind: "chance-tarot-rank"; rank: Rank; odds: number }
  | { kind: "money-hand-match"; dollars: number }
  | { kind: "chance-level-hand"; odds: number }
  | { kind: "money-discard-rank"; dollars: number }
  | { kind: "money-on-boss-trigger"; dollars: number }
  | { kind: "chance-destroy-self"; odds: number }
  | { kind: "round-money"; value: number }
  // Hand-size and discard modifiers held passively.
  | { kind: "hand-size"; amount: number }
  | { kind: "discards-per-round"; amount: number }
  | { kind: "stat-mods"; handSize?: number; hands?: number; discards?: number; jokerSlots?: number }
  | { kind: "hand-size-decay"; start: number; decay: number }
  | { kind: "chips-with-hand-size"; chips: number; handSize: number }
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
  // Cards that permanently change while scoring.
  | { kind: "hiker"; chips: number }
  | { kind: "midas-mask" }
  | { kind: "flat-mult-chance-destroy"; value: number; odds: number }
  // First-hand and first-discard triggers.
  | { kind: "dna" }
  | { kind: "sixth-sense" }
  | { kind: "trading-card" }
  | { kind: "vagabond" }
  | { kind: "superposition" }
  // Hand-evaluation and scoring-rule modifiers.
  | { kind: "four-fingers" }
  | { kind: "shortcut" }
  | { kind: "smeared" }
  | { kind: "all-cards-face" }
  | { kind: "splash" }
  | { kind: "double-probabilities" }
  | { kind: "allow-duplicates" }
  // Shop and Boss utilities.
  | { kind: "free-planets" }
  | { kind: "one-free-reroll" }
  | { kind: "debt-limit"; amount: number }
  | { kind: "disable-boss" }
  | { kind: "disable-boss-on-sell" }
  | { kind: "create-tag-on-sell"; tag: string }
  | { kind: "duplicate-on-sell" }
  | { kind: "prevent-death" }
  | { kind: "passive" }

/** Passive triggers that fire outside of scoring. Each Joker may carry several;
 * `store.ts` calls them at the matching point in the run.
 */
export type JokerHook =
  /** Fires when a Blind is selected, before the hand is dealt. */
  | { on: "blind-select"; kind: "gain-hands"; amount: number; loseDiscards?: boolean }
  | { on: "blind-select"; kind: "create-joker"; count: number; rarity?: "Common" | "Uncommon" }
  | { on: "blind-select"; kind: "create-tarot" }
  | { on: "blind-select"; kind: "destroy-right"; gainMult: number }
  | { on: "blind-select"; kind: "add-stone" }
  | { on: "blind-select"; kind: "add-sealed-card" }
  | { on: "blind-select"; kind: "gain-xmult-destroy-random"; amount: number }
  | { on: "blind-select"; kind: "transfer-edition-to-right" }
  /** Fires at the end of a round, after cash out. */
  | { on: "round-end"; kind: "gain-money"; amount: number }
  | { on: "round-end"; kind: "gain-money-per-rank"; rank: Rank; amount: number }
  | { on: "round-end"; kind: "grow-sell-value"; amount: number }
  | { on: "round-end"; kind: "grow-all-sell-value"; amount: number }
  /** Fires when a Booster Pack is skipped. */
  | { on: "pack-skip"; kind: "grow-mult"; amount: number }
  /** Fires when a Booster Pack is opened, before choosing. */
  | { on: "pack-open"; kind: "chance-tarot"; odds: number }
  /** Fires when a consumable is used. */
  | { on: "consumable-used"; kind: "grow-mult"; amount: number }
  | { on: "consumable-used"; kind: "grow-xmult"; amount: number }
  /** Fires when a playing card is destroyed. */
  | { on: "card-destroyed"; kind: "grow-xmult"; amount: number }
  | { on: "card-destroyed"; kind: "add-xmult"; amount: number; faceOnly?: boolean }
  /** Fires when a card with a specific enhancement scores. */
  | { on: "gold-card-scored"; kind: "gain-money"; amount: number }
  /** Fires when a hand is played, after scoring. */
  | { on: "hand-played"; kind: "chance-level-hand"; odds: number }
  | { on: "hand-played"; kind: "create-spectral-if-straight-flush" }
  /** Fires when cards are discarded, after the draw. */
  | { on: "discard"; kind: "grow-mult"; amount: number }
  | { on: "discard"; kind: "gain-money"; amount: number }
  | { on: "discard"; kind: "level-discarded-hand" }
  | { on: "discard"; kind: "money-if-faces"; faces: number; dollars: number; oncePerRound?: boolean }
  /** Fires when the shop is left (Perkeo). */
  | { on: "shop-exit"; kind: "negative-consumable" }
  /** Fires when a Joker is sold. */
  | { on: "joker-sold"; kind: "copy-self" }
  /** Fires after the shop is rerolled. */
  | { on: "shop-reroll"; kind: "grow-mult"; amount: number }

/** Scoring rules granted by Jokers (Four Fingers, Shortcut, Smeared, Pareidolia, Splash). */
export interface HandRules {
  fourFingers: boolean
  shortcut: boolean
  smeared: boolean
  pareidolia: boolean
  splash: boolean
}

/** The hand type plus the exact cards that score for it. */
export interface HandParts {
  name: string
  scoring: PlayingCard[]
}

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
  /** Ancient Joker / Castle: the suit this Joker currently tracks. */
  trackedSuit?: Suit
  /** The Idol / Mail-In Rebate: the rank this Joker currently tracks. */
  trackedRank?: Rank
  /** To Do List: the poker hand this Joker pays for. */
  trackedHand?: string
  /** Black Stake+: Eternal Jokers cannot be sold or destroyed. */
  eternal?: boolean
  /** Orange Stake+: Perishable Jokers are debuffed after 5 rounds. */
  perishable?: boolean
  /** Gold Stake+: Rental Jokers cost $3 at the end of every round. */
  rental?: boolean
  /** Rounds the Joker has been held, used by Rental and Invisible Joker. */
  roundsHeld?: number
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
  // Draw-count and hand-size variants that read naturally in a terminal.
  | { kind: "draw-three" }
  | { kind: "faces-down" }
  | { kind: "ox" }
  | { kind: "pillar" }
  | { kind: "joker-disabled" }
  | { kind: "joker-flip" }
  | { kind: "forced-select" }
  | { kind: "zero-discards" }
  | { kind: "discard-random"; count: number }
  | { kind: "money-per-card"; amount: number }
  | { kind: "delevel-hand" }
  /** Verdant Leaf / Amber Acorn track a one-off condition cleared by selling. */
  | { kind: "clear-by-sell" }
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
  roundHands?: number
  roundDiscards?: number
  handSize: number
  jokerSlots: number
  consumableSlots: number
  sortMode: SortMode
  rerollCost: number
  blinds: BlindInfo[]
  currentBlindIndex: number
  hand: PlayingCard[]
  /** The draw pile for the current Blind; rebuilt from `fullDeck` on each Blind. */
  deckRemaining: PlayingCard[]
  /** Every card the run owns, including cards in hand or already played this round. */
  fullDeck: PlayingCard[]
  jokers: JokerCard[]
  consumables: ConsumableCard[]
  tags: TagItem[]
  /** Run-wide counters the money-per-X Tags read. */
  skips: number
  unusedDiscards: number
  handsPlayed: number
  /** Cards discarded this run (Yorick) and this round (Hit the Road). */
  discardsUsed: number
  jacksDiscarded: number
  /** Unique Planet names used this run, for Satellite. */
  planetsUsed: string[]
  /** True while Luchador / Chicot suppresses the current Boss Blind. */
  bossDisabled: boolean
  /** True after Mr. Bones absorbs a losing hand this round. */
  mrBonesUsed: boolean
  /** Invisible Joker / Rocket style per-round bookkeeping. */
  roundsSinceShop: number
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
