export type Suit = "S" | "H" | "C" | "D"

export type Rank = "A" | "K" | "Q" | "J" | "10" | "9" | "8" | "7" | "6" | "5" | "4" | "3" | "2"

export type SortMode = "rank" | "suit"

export type GamePhase = "idle" | "blinds" | "playing" | "shop" | "pack" | "victory" | "gameover"

export interface PlayingCard {
  id: string
  rank: Rank
  suit: Suit
  chips: number
  enhancement?: string
  edition?: string
  seal?: string
  effects: string[]
}

export interface JokerCard {
  id: string
  name: string
  rarity: "Common" | "Uncommon" | "Rare" | "Legendary"
  edition?: string
  description: string
  sellValue: number
}

export interface ConsumableCard {
  id: string
  name: string
  kind: "Tarot" | "Planet" | "Spectral"
  description: string
  sellValue: number
  targetCount?: number
}

export interface TagItem {
  id: string
  name: string
  description: string
}

export interface PokerHandStat {
  name: string
  level: number
  chips: number
  mult: number
  played: number
}

export interface DeckDef {
  id: string
  name: string
  description: string
}

export interface StakeDef {
  id: string
  name: string
  description: string
}

export interface BlindInfo {
  kind: "small" | "big" | "boss"
  name: string
  target: number
  reward: number
  skipTag?: TagItem
  bossEffect?: string
  status: "upcoming" | "current" | "defeated" | "skipped"
}

export interface ShopItem {
  id: string
  section: "card" | "voucher" | "booster"
  kind: "joker" | "tarot" | "planet" | "voucher" | "booster"
  name: string
  description: string
  price: number
  sold?: boolean
  packKind?: "Arcana" | "Celestial" | "Buffoon" | "Standard" | "Spectral"
  chooseCount?: number
  joker?: JokerCard
  consumable?: ConsumableCard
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
  mode: "play" | "discard" | "buy"
  selectedIds: string[]
  cursor: number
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
