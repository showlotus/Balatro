import { createEffect } from "solid-js"
import { createStore, produce } from "solid-js/store"
import {
  createMockBlinds,
  createMockDeck,
  createMockPackOptions,
  createMockPokerHands,
  createMockShopItems,
  createStarterConsumables,
  createStarterJokers,
  DECKS,
  RANK_ORDER,
  STAKES,
  SUIT_ORDER,
  SUIT_SYMBOL,
} from "./mock-data"
import {
  formatBlindDefeated,
  formatDiscardResult,
  formatHandMessage,
  formatLog,
  formatPlayResult,
  formatRunEnd,
  formatShopMessage,
  shopUnavailableReason,
} from "./formatter"
import type {
  BalatroSave,
  BalatroState,
  CardSelectState,
  GameMessage,
  GamePhase,
  PlayingCard,
  ShopItem,
  SortMode,
} from "./types"

function sortCards(cards: PlayingCard[], mode: SortMode): PlayingCard[] {
  return [...cards].sort((a, b) => {
    if (mode === "suit") {
      const suitDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]
      if (suitDiff !== 0) return suitDiff
      return RANK_ORDER[b.rank] - RANK_ORDER[a.rank]
    }
    const rankDiff = RANK_ORDER[b.rank] - RANK_ORDER[a.rank]
    if (rankDiff !== 0) return rankDiff
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]
  })
}

function createShuffledDeck(): PlayingCard[] {
  const deck = createMockDeck()
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const card = deck[i]!
    deck[i] = deck[j]!
    deck[j] = card
  }
  return deck
}

function createInitialState(): BalatroState {
  return {
    phase: "idle",
    hasSave: false,
    deckId: DECKS[0].id,
    stakeId: STAKES[0].id,
    ante: 1,
    maxAnte: 8,
    round: 1,
    money: 4,
    score: 0,
    targetScore: 300,
    handsLeft: 4,
    maxHands: 4,
    discardsLeft: 3,
    maxDiscards: 3,
    handSize: 8,
    jokerSlots: 5,
    consumableSlots: 2,
    sortMode: "rank",
    rerollCost: 5,
    blinds: createMockBlinds(1),
    currentBlindIndex: 0,
    hand: [],
    deckRemaining: [],
    jokers: [],
    consumables: [],
    tags: [],
    pokerHands: createMockPokerHands(),
    shopItems: [],
    activePack: undefined,
    cardSelect: undefined,
    animating: false,
    messages: [],
  }
}

export function createInitialSave(): BalatroSave {
  const { animating, cardSelect, messages, ...rest } = createInitialState()
  return { ...rest, messages: [] }
}

let msgSeq = 1
const sessionTag = Date.now().toString(36)
function nextMsgId() {
  return `balatro-msg-${sessionTag}-${msgSeq++}`
}

let shopSeed = 1

export function evaluateMockHand(cards: PlayingCard[]): { name: string; chips: number; mult: number } {
  if (cards.length === 0) return { name: "High Card", chips: 5, mult: 1 }
  const suits = new Set(cards.map((c) => c.suit))
  const rankCounts = new Map<string, number>()
  for (const card of cards) {
    rankCounts.set(card.rank, (rankCounts.get(card.rank) ?? 0) + 1)
  }
  const counts = [...rankCounts.values()].sort((a, b) => b - a)
  if (cards.length === 5 && suits.size === 1) return { name: "Flush", chips: 50, mult: 6 }
  if (counts[0] === 4) return { name: "Four of a Kind", chips: 60, mult: 7 }
  if (counts[0] === 3 && counts[1] === 2) return { name: "Full House", chips: 40, mult: 4 }
  if (counts[0] === 3) return { name: "Three of a Kind", chips: 30, mult: 3 }
  if (counts[0] === 2 && counts[1] === 2) return { name: "Two Pair", chips: 20, mult: 2 }
  if (counts[0] === 2) return { name: "Pair", chips: 10, mult: 2 }
  return { name: "High Card", chips: 5, mult: 1 }
}

const [state, setState] = createStore<BalatroState>(createInitialState())

function pushMessage(role: "user" | "dealer", markdown: string, kind?: "hand") {
  setState(
    produce((draft) => {
      draft.messages.push({ id: nextMsgId(), role, kind, markdown })
    }),
  )
}

function pushDivider(title: string) {
  setState(
    produce((draft) => {
      draft.messages.push({ id: nextMsgId(), role: "dealer", kind: "divider", title, markdown: "" })
    }),
  )
}

function refreshLastMessage(draft: BalatroState, kind: "hand" | "shop", markdown: string) {
  for (let i = draft.messages.length - 1; i >= 0; i--) {
    if (draft.messages[i].kind === kind) {
      draft.messages[i].markdown = markdown
      return
    }
  }
  draft.messages.push({ id: nextMsgId(), role: "dealer", kind, markdown })
}

function refreshLastMessageAtEnd(draft: BalatroState, kind: "hand" | "shop", markdown: string) {
  let index = -1
  for (let i = draft.messages.length - 1; i >= 0; i--) {
    if (draft.messages[i].kind === kind) {
      index = i
      break
    }
  }
  if (index >= 0) draft.messages.splice(index, 1)
  draft.messages.push({ id: nextMsgId(), role: "dealer", kind, markdown })
}

const CHAR_DELAY = 10
const ROW_DELAY = 220
const DEAL_DELAY = 150
const SETTLE_HOLD = 400

type RevealStep = { content: string; delay: number }
type FollowMessage = Omit<GameMessage, "id">

let reveal:
  | {
      index: number
      steps: RevealStep[]
      final: string
      follow: FollowMessage[]
      hold: number
      done: () => void
      timer?: ReturnType<typeof setTimeout>
    }
  | undefined

function revealSteps(markdown: string): RevealStep[] {
  const steps: RevealStep[] = []
  let offset = 0
  const push = (length: number, delay: number) => {
    offset += length
    steps.push({ content: markdown.slice(0, offset), delay })
  }
  const lines = markdown.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (line.startsWith("|")) {
      const end = i === 0 || !lines[i - 1]!.startsWith("|") ? i + 1 : i
      push(lines.slice(i, end + 1).join("\n").length + (end < lines.length - 1 ? 1 : 0), ROW_DELAY)
      i = end
      continue
    }
    for (const char of line + (i < lines.length - 1 ? "\n" : "")) push(char.length, CHAR_DELAY)
  }
  return steps
}

function startReveal() {
  const current = reveal
  if (!current) return
  const step = current.steps.shift()
  if (!step) {
    if (current.hold > 0) {
      const hold = current.hold
      current.hold = 0
      current.timer = setTimeout(completeReveal, hold)
      return
    }
    completeReveal()
    return
  }
  current.timer = setTimeout(() => {
    setState("messages", current.index, "markdown", step.content)
    startReveal()
  }, step.delay)
}

function completeReveal() {
  const current = reveal
  if (!current) return
  reveal = undefined
  clearTimeout(current.timer)
  const follow = current.follow.map((message) => ({ id: nextMsgId(), ...message }))
  setState(
    produce((draft) => {
      draft.messages[current.index]!.markdown = current.final
      draft.messages[current.index]!.streaming = undefined
      draft.messages.push(...follow)
      draft.animating = false
    }),
  )
  current.done()
}

function flushReveal() {
  if (reveal) reveal.hold = 0
  completeReveal()
}

function streamMessages(input: {
  steps: RevealStep[]
  final: string
  message?: Pick<GameMessage, "kind" | "title">
  follow?: FollowMessage[]
  hold?: number
}) {
  if (input.steps[0]) input.steps[0].delay = 0
  const index = state.messages.length
  setState(
    produce((draft) => {
      draft.animating = true
      draft.messages.push({
        id: nextMsgId(),
        role: "dealer",
        ...input.message,
        markdown: "",
        streaming: true,
      })
    }),
  )
  return new Promise<void>((done) => {
    reveal = {
      index,
      steps: input.steps,
      final: input.final,
      follow: input.follow ?? [],
      hold: input.hold ?? 0,
      done,
    }
    startReveal()
  })
}

function drawUpToHandSize(draft: BalatroState) {
  const needed = Math.max(0, draft.handSize - draft.hand.length)
  if (needed === 0) return []
  const drawn = draft.deckRemaining.splice(0, needed)
  draft.hand = sortCards([...draft.hand, ...drawn], draft.sortMode)
  return drawn
}

function selectableItems(): { id: string }[] {
  return state.cardSelect?.mode === "buy" ? state.shopItems.filter((item) => !item.sold) : state.hand
}

export function parseIndices(input: string | undefined, max: number): number[] | undefined {
  if (!input?.trim()) return []
  const indices = new Set<number>()
  const firstInvalid = max + 1
  for (const part of input.trim().split(/[\s,]+/)) {
    const range = /^(\d+)-(\d+)$/.exec(part)
    if (!range) {
      if (!/^\d+$/.test(part)) return undefined
      indices.add(Number(part))
      continue
    }
    const [low, high] = [Number(range[1]), Number(range[2])].sort((a, b) => a - b)
    for (let i = low; i <= Math.max(low, Math.min(high, firstInvalid)); i++) indices.add(i)
  }
  return [...indices].sort((a, b) => a - b)
}

function pickCards(indices: number[], handSize: number, verb: "play" | "discard") {
  const unique = [...new Set(indices)].sort((a, b) => a - b)
  if (unique.length > 5) return { error: `You can ${verb} up to 5 cards` }
  const outside = unique.find((i) => i < 1 || i > handSize)
  if (outside !== undefined) return { error: `Card ${outside} is out of range (1-${handSize})` }
  if (unique.length === 0) return { error: "Select 1 to 5 cards" }
  return { indices: unique }
}

function scorePlayed(played: PlayingCard[]) {
  const hand = evaluateMockHand(played)
  const cardChips = played.reduce((sum, c) => sum + c.chips, 0)
  const jokerMult = state.jokers.length * 8
  const totalChips = hand.chips + cardChips
  const totalMult = hand.mult + jokerMult
  return { ...hand, jokerMult, totalChips, totalMult, gained: totalChips * totalMult }
}

export const balatroStore = {
  state,

  isActive() {
    return state.phase !== "idle"
  },

  snapshot(): BalatroSave {
    const { animating, cardSelect, messages, ...rest } = state
    return { ...rest, messages: messages.map(({ streaming, ...message }) => message) }
  },

  restore(save: BalatroSave) {
    flushReveal()
    setState({ ...createInitialState(), ...JSON.parse(JSON.stringify(save)) })
  },

  flush() {
    flushReveal()
  },

  persistTo(save: (run: BalatroSave) => Promise<void>) {
    let lastSave = JSON.stringify(this.snapshot())
    let queued = false
    createEffect(() => {
      if (state.animating) return
      if (queued || JSON.stringify(this.snapshot()) === lastSave) return
      queued = true
      setTimeout(() => {
        queued = false
        if (state.animating) return
        const run = this.snapshot()
        const json = JSON.stringify(run)
        if (json === lastSave) return
        lastSave = json
        void save(run)
      }, 0)
    })
  },

  startNewRun(deckId: string, stakeId: string) {
    flushReveal()
    const baseMoney = deckId === "yellow" ? 14 : 4
    const maxHands = deckId === "blue" ? 5 : deckId === "black" ? 3 : 4
    const maxDiscards = deckId === "red" ? 4 : stakeId === "blue" ? 2 : 3
    const jokerSlots = deckId === "black" ? 6 : 5
    const consumableSlots = deckId === "nebula" ? 1 : 2
    setState(
      produce((draft) => {
        draft.phase = "blinds"
        draft.hasSave = true
        draft.deckId = deckId
        draft.stakeId = stakeId
        draft.ante = 1
        draft.round = 1
        draft.money = baseMoney
        draft.score = 0
        draft.handsLeft = maxHands
        draft.maxHands = maxHands
        draft.discardsLeft = maxDiscards
        draft.maxDiscards = maxDiscards
        draft.jokerSlots = jokerSlots
        draft.consumableSlots = consumableSlots
        draft.blinds = createMockBlinds(1)
        draft.currentBlindIndex = 0
        draft.targetScore = draft.blinds[0].target
        draft.hand = []
        draft.deckRemaining = createShuffledDeck()
        draft.jokers = createStarterJokers()
        draft.consumables = createStarterConsumables()
        draft.tags = []
        draft.pokerHands = createMockPokerHands()
        draft.shopItems = []
        draft.activePack = undefined
        draft.cardSelect = undefined
        draft.messages = []
      }),
    )
    const deck = DECKS.find((d) => d.id === deckId)?.name ?? deckId
    const stake = STAKES.find((s) => s.id === stakeId)?.name ?? stakeId
    pushMessage("dealer", formatLog(`New Run started — **${deck}** · **${stake}**`))
  },

  abandonRun() {
    flushReveal()
    setState(createInitialState())
  },

  async selectCurrentBlind() {
    if (state.animating) return
    let drawOrder: PlayingCard[] = []
    setState(
      produce((draft) => {
        const blind = draft.blinds[draft.currentBlindIndex]
        if (!blind) return
        blind.status = "current"
        draft.phase = "playing"
        draft.score = 0
        draft.targetScore = blind.target
        draft.handsLeft = draft.maxHands
        draft.discardsLeft = draft.maxDiscards
        draft.deckRemaining = createShuffledDeck()
        draft.hand = []
        drawOrder = drawUpToHandSize(draft)
      }),
    )
    const blind = state.blinds[state.currentBlindIndex]
    if (!blind) return
    pushDivider(`Ante ${state.ante}/${state.maxAnte} · ${blind.name}`)
    await streamMessages({
      steps: drawOrder.map((_, count) => ({
        content: formatHandMessage(state, sortCards(drawOrder.slice(0, count + 1), state.sortMode)),
        delay: DEAL_DELAY,
      })),
      final: formatHandMessage(state),
      message: { kind: "hand" },
    })
  },

  skipCurrentBlind() {
    const blind = state.blinds[state.currentBlindIndex]
    if (!blind || blind.kind === "boss") return false
    const tag = blind.skipTag
    setState(
      produce((draft) => {
        draft.blinds[draft.currentBlindIndex].status = "skipped"
        if (tag) draft.tags.push(tag)
        draft.currentBlindIndex += 1
        if (draft.blinds[draft.currentBlindIndex]) {
          draft.blinds[draft.currentBlindIndex].status = "current"
          draft.targetScore = draft.blinds[draft.currentBlindIndex].target
        }
      }),
    )
    pushMessage(
      "dealer",
      formatLog(`Skipped **${blind.name}**${tag ? ` → gained Tag: **${tag.name}** (${tag.description})` : ""}`),
    )
    return true
  },

  toggleSortMode() {
    if (state.phase !== "playing" || state.animating || state.hand.length === 0) return
    const next: SortMode = state.sortMode === "rank" ? "suit" : "rank"
    const cursorId = state.cardSelect ? state.hand[state.cardSelect.cursor]?.id : undefined
    setState(
      produce((draft) => {
        draft.sortMode = next
        draft.hand = sortCards(draft.hand, next)
        if (draft.cardSelect && cursorId !== undefined) {
          const cursor = draft.hand.findIndex((card) => card.id === cursorId)
          if (cursor >= 0) draft.cardSelect.cursor = cursor
        }
        refreshLastMessage(draft, "hand", formatHandMessage(draft))
      }),
    )
  },

  openCardSelect(mode: CardSelectState["mode"]) {
    if (state.animating) return
    if (state.phase !== (mode === "buy" ? "shop" : "playing")) return
    setState("cardSelect", { mode, selectedIds: [], cursor: 0 })
  },

  closeCardSelect() {
    setState("cardSelect", undefined)
  },

  moveCardSelectCursor(delta: number) {
    const sel = state.cardSelect
    const count = selectableItems().length
    if (!sel || count === 0) return
    const next = (sel.cursor + delta + count) % count
    setState("cardSelect", "cursor", next)
  },

  toggleCardSelectAt(index: number) {
    const sel = state.cardSelect
    const entry = selectableItems()[index]
    if (!sel || !entry) return
    setState(
      produce((draft) => {
        if (!draft.cardSelect) return
        const exists = draft.cardSelect.selectedIds.includes(entry.id)
        if (exists) {
          draft.cardSelect.selectedIds = draft.cardSelect.selectedIds.filter((id) => id !== entry.id)
        } else if (draft.cardSelect.selectedIds.length < 5) {
          draft.cardSelect.selectedIds.push(entry.id)
        }
      }),
    )
  },

  async playIndices(indices: number[]): Promise<{ ok: boolean; ended?: boolean; error?: string }> {
    if (state.animating) return { ok: false, error: "Animation in progress" }
    if (state.phase !== "playing") return { ok: false, error: "Not in a blind" }
    if (state.handsLeft <= 0) return { ok: false, error: "No hands remaining" }
    const picked = pickCards(indices, state.hand.length, "play")
    if ("error" in picked) return { ok: false, error: picked.error }
    const unique = picked.indices

    const played = unique.map((i) => state.hand[i - 1])
    const playedIds = new Set(played.map((c) => c.id))
    const handEval = scorePlayed(played)
    const { jokerMult, totalChips, totalMult, gained } = handEval

    pushMessage("user", `/play ${played.map(cardLabel).join(" ")} · ${handEval.name}`)

    let ended = false
    let phase = state.phase as GamePhase
    let cashOutSummary: { blindReward: number; handsBonus: number; interest: number; total: number } | undefined

    setState(
      produce((draft) => {
        draft.cardSelect = undefined
        draft.handsLeft -= 1
        draft.score += gained
        draft.hand = draft.hand.filter((c) => !playedIds.has(c.id))
        const stat = draft.pokerHands.find((h) => h.name === handEval.name)
        if (stat) stat.played += 1

        if (draft.score >= draft.targetScore) {
          const blind = draft.blinds[draft.currentBlindIndex]
          if (blind) blind.status = "defeated"
          const blindReward = blind?.reward ?? 3
          const handsBonus = draft.handsLeft
          const interest = Math.min(5, Math.floor(draft.money / 5))
          const total = blindReward + handsBonus + interest
          draft.money += total
          cashOutSummary = { blindReward, handsBonus, interest, total }

          if (draft.ante >= draft.maxAnte && draft.currentBlindIndex === 2) {
            draft.phase = "victory"
            ended = true
          } else {
            draft.phase = "shop"
            draft.rerollCost = 5
            draft.shopItems = createMockShopItems(shopSeed++)
          }
        } else if (draft.handsLeft <= 0) {
          draft.phase = "gameover"
          ended = true
        } else {
          drawUpToHandSize(draft)
        }
        phase = draft.phase
      }),
    )

    const after: FollowMessage[] = []
    let shop: string | undefined
    if (phase === "victory") {
      const end = formatRunEnd(true, state)
      after.push({ role: "dealer", kind: "victory", title: end.title, markdown: end.body })
    } else if (phase === "gameover") {
      const end = formatRunEnd(false, state)
      after.push({ role: "dealer", kind: "gameover", title: end.title, markdown: end.body })
    } else if (phase === "shop") {
      shop = formatShopMessage(state)
    } else if (phase === "playing") {
      after.push({ role: "dealer", kind: "hand", markdown: formatHandMessage(state) })
    }

    const result = formatPlayResult({
      played,
      handName: handEval.name,
      baseChips: handEval.chips,
      baseMult: handEval.mult,
      jokerMult,
      totalChips,
      totalMult,
      gained,
      score: state.score,
      target: state.targetScore,
    })
    if (!cashOutSummary) {
      await streamMessages({ steps: revealSteps(result), final: result, follow: after })
      return { ok: true, ended }
    }

    const blindName = state.blinds[state.currentBlindIndex]?.name ?? "Blind"
    const defeated = formatBlindDefeated(blindName, cashOutSummary, state.money)
    await streamMessages({ steps: revealSteps(result), final: result })
    await streamMessages({
      steps: revealSteps(defeated.body),
      final: defeated.body,
      message: { kind: "defeat", title: defeated.title },
      follow: after,
      hold: SETTLE_HOLD,
    })
    if (shop) {
      await streamMessages({ steps: revealSteps(shop), final: shop, message: { kind: "shop" } })
    }

    return { ok: true, ended }
  },

  async discardIndices(indices: number[]): Promise<{ ok: boolean; error?: string }> {
    if (state.animating) return { ok: false, error: "Animation in progress" }
    if (state.phase !== "playing") return { ok: false, error: "Not in a blind" }
    if (state.discardsLeft <= 0) return { ok: false, error: "No discards remaining" }
    const picked = pickCards(indices, state.hand.length, "discard")
    if ("error" in picked) return { ok: false, error: picked.error }
    const unique = picked.indices

    const discarded = unique.map((i) => state.hand[i - 1])
    const discardedIds = new Set(discarded.map((c) => c.id))
    pushMessage("user", `/discard ${discarded.map(cardLabel).join(" ")}`)

    let drawn: PlayingCard[] = []
    setState(
      produce((draft) => {
        draft.cardSelect = undefined
        draft.discardsLeft -= 1
        draft.hand = draft.hand.filter((c) => !discardedIds.has(c.id))
        drawn = drawUpToHandSize(draft)
      }),
    )

    pushMessage("dealer", formatDiscardResult(discarded, state.discardsLeft))
    const pending = new Set(drawn.map((card) => card.id))
    const visible = () => state.hand.filter((card) => !pending.has(card.id))
    const steps: RevealStep[] = [{ content: formatHandMessage(state, visible()), delay: DEAL_DELAY }]
    for (const card of drawn) {
      pending.delete(card.id)
      steps.push({ content: formatHandMessage(state, visible()), delay: DEAL_DELAY })
    }
    await streamMessages({ steps, final: formatHandMessage(state), message: { kind: "hand" } })
    return { ok: true }
  },

  preview(indices: number[], verb: "play" | "discard") {
    if (verb === "discard" && state.discardsLeft <= 0) return { error: "No discards remaining" }
    const picked = pickCards(indices, state.hand.length, verb)
    if ("error" in picked) return { error: picked.error }
    const cards = picked.indices.map((i) => state.hand[i - 1])
    if (verb === "discard") return { cards }
    return { cards, score: scorePlayed(cards) }
  },

  canBuyShopItem(item: ShopItem): { allowed: boolean; reason?: string } {
    const reason = shopUnavailableReason(item, state)
    return reason ? { allowed: false, reason } : { allowed: true }
  },

  buyIndices(indices: number[]): { ok: boolean; openedPack?: boolean; reason?: string } {
    if (state.phase !== "shop") return { ok: false, reason: "Shop is not open" }
    const items = state.shopItems.filter((item) => !item.sold)
    const unique = [...new Set(indices)].filter((i) => i >= 1 && i <= items.length)
    if (unique.length === 0) return { ok: false, reason: `Select 1 to ${items.length}` }
    let result: { ok: boolean; openedPack?: boolean; reason?: string } = {
      ok: false,
      reason: "Nothing bought",
    }
    for (const index of unique) {
      result = this.buyShopItem(items[index - 1]!.id)
      if (!result.ok) break
      setState("cardSelect", undefined)
      if (result.openedPack) break
    }
    return result
  },

  buyShopItem(itemId: string): { ok: boolean; openedPack?: boolean; reason?: string } {
    const item = state.shopItems.find((i) => i.id === itemId)
    if (!item) return { ok: false, reason: "Item not found" }
    const check = this.canBuyShopItem(item)
    if (!check.allowed) return { ok: false, reason: check.reason }

    let openedPack = false
    setState(
      produce((draft) => {
        const target = draft.shopItems.find((i) => i.id === itemId)
        if (!target) return
        draft.money -= target.price
        target.sold = true
        if (target.kind === "joker" && target.joker) {
          draft.jokers.push(target.joker)
        } else if ((target.kind === "tarot" || target.kind === "planet") && target.consumable) {
          draft.consumables.push(target.consumable)
        } else if (target.kind === "booster" && target.packKind) {
          const tempHand =
            target.packKind === "Arcana" || target.packKind === "Spectral"
              ? sortCards(createMockDeck().slice(0, 8), draft.sortMode)
              : []
          draft.activePack = {
            name: target.name,
            packKind: target.packKind,
            remainingPicks: target.chooseCount ?? 1,
            options: createMockPackOptions(target.packKind),
            tempHand,
          }
          draft.phase = "pack"
          openedPack = true
        }
      }),
    )

    pushMessage("dealer", formatLog(`Bought **${item.name}** (-$${item.price}) · Money: **$${state.money}**`))
    setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    return { ok: true, openedPack }
  },

  rerollShop(): { ok: boolean; reason?: string } {
    if (state.money < state.rerollCost) return { ok: false, reason: `Need $${state.rerollCost}` }
    const cost = state.rerollCost
    setState(
      produce((draft) => {
        draft.money -= cost
        draft.rerollCost += 1
        const refreshed = createMockShopItems(shopSeed++)
        const kept = draft.shopItems.filter((i) => i.section !== "card")
        draft.shopItems = [...refreshed.filter((i) => i.section === "card"), ...kept]
      }),
    )
    pushMessage("dealer", formatLog(`Rerolled Shop (-$${cost}) · Money: **$${state.money}**`))
    setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    return { ok: true }
  },

  nextRoundFromShop() {
    setState(
      produce((draft) => {
        draft.activePack = undefined
        draft.round += 1
        if (draft.currentBlindIndex >= 2) {
          draft.ante += 1
          draft.blinds = createMockBlinds(draft.ante)
          draft.currentBlindIndex = 0
        } else {
          draft.currentBlindIndex += 1
          if (draft.blinds[draft.currentBlindIndex]) {
            draft.blinds[draft.currentBlindIndex].status = "current"
          }
        }
        draft.targetScore = draft.blinds[draft.currentBlindIndex]?.target ?? draft.targetScore
        draft.phase = "blinds"
      }),
    )
  },

  pickPackOption(optionId: string, targetCardIds?: string[]): { ok: boolean; needsTarget?: boolean; done?: boolean } {
    const pack = state.activePack
    if (!pack) return { ok: false }
    const opt = pack.options.find((o) => o.id === optionId)
    if (!opt) return { ok: false }
    if (opt.targetCount && (!targetCardIds || targetCardIds.length === 0)) {
      setState("activePack", "pendingOption", opt)
      return { ok: true, needsTarget: true }
    }

    let done = false
    setState(
      produce((draft) => {
        if (!draft.activePack) return
        if (opt.kind === "joker" && opt.joker && draft.jokers.length < draft.jokerSlots) {
          draft.jokers.push(opt.joker)
        } else if (opt.name === "The Hermit") {
          draft.money += Math.min(20, draft.money)
        }
        draft.activePack.pendingOption = undefined
        draft.activePack.remainingPicks -= 1
        draft.activePack.options = draft.activePack.options.filter((o) => o.id !== optionId)
        if (draft.activePack.remainingPicks <= 0) {
          draft.activePack = undefined
          draft.phase = "shop"
          done = true
        }
      }),
    )

    const suffix = targetCardIds?.length ? ` on ${targetCardIds.length} card(s)` : ""
    pushMessage("dealer", formatLog(`Pack: used/took **${opt.name}**${suffix}`))
    return { ok: true, done }
  },

  skipPack() {
    const name = state.activePack?.name ?? "Booster Pack"
    setState(
      produce((draft) => {
        draft.activePack = undefined
        draft.phase = "shop"
      }),
    )
    pushMessage("dealer", formatLog(`Skipped **${name}**`))
  },

  moveJoker(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= state.jokers.length) return
    setState(
      produce((draft) => {
        const [item] = draft.jokers.splice(index, 1)
        draft.jokers.splice(target, 0, item)
      }),
    )
  },

  sellJoker(index: number) {
    const joker = state.jokers[index]
    if (!joker) return
    setState(
      produce((draft) => {
        draft.jokers.splice(index, 1)
        draft.money += joker.sellValue
      }),
    )
    pushMessage("dealer", formatLog(`Sold Joker **${joker.name}** (+$${joker.sellValue}) · Money: **$${state.money}**`))
    if (state.phase === "shop") {
      setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    }
  },

  useConsumable(index: number) {
    const item = state.consumables[index]
    if (!item) return
    setState(
      produce((draft) => {
        draft.consumables.splice(index, 1)
        if (item.kind === "Planet") {
          const flush = draft.pokerHands.find((h) => h.name === "Flush")
          if (flush) {
            flush.level += 1
            flush.chips += 15
            flush.mult += 2
          }
        }
      }),
    )
    pushMessage("dealer", formatLog(`Used **${item.name}** (${item.description})`))
  },

  sellConsumable(index: number) {
    const item = state.consumables[index]
    if (!item) return
    setState(
      produce((draft) => {
        draft.consumables.splice(index, 1)
        draft.money += item.sellValue
      }),
    )
    pushMessage("dealer", formatLog(`Sold **${item.name}** (+$${item.sellValue}) · Money: **$${state.money}**`))
    if (state.phase === "shop") {
      setState(produce((draft) => refreshLastMessageAtEnd(draft, "shop", formatShopMessage(draft))))
    }
  },
}

export function cardLabel(card: PlayingCard): string {
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`
}
