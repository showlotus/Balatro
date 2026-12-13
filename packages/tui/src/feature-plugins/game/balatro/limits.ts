import type { BalatroState, BossEffect, JokerCard, JokerEffect } from "./types"

export interface RunLimits {
  handSize: number
  hands: number
  discards: number
  jokerSlots: number
  consumableSlots: number
  roundHands: number
  roundDiscards: number
}

export function slotEffect(jokers: JokerCard[], index: number): JokerEffect | undefined {
  let effect = jokers[index]?.effect
  for (let guard = 0; effect && (effect.kind === "copy-left" || effect.kind === "copy-right") && guard < 8; guard++) {
    index = effect.kind === "copy-left" ? index - 1 : index + 1
    const target = jokers[index]
    if (!target) return undefined
    effect = target.effect
  }
  return effect
}

export function bossSuppressed(state: BalatroState): boolean {
  if (state.bossDisabled) return true
  return state.jokers.some((joker) => joker.effect?.kind === "disable-boss")
}

function activeBoss(state: BalatroState): BossEffect | undefined {
  const blind = state.blinds[state.currentBlindIndex]
  if (state.phase !== "playing" || blind?.kind !== "boss" || bossSuppressed(state)) return undefined
  return blind.effect
}

export function resolveLimits(state: BalatroState): RunLimits {
  const limits = {
    handSize: state.handSize,
    hands: state.maxHands,
    discards: state.maxDiscards,
    jokerSlots: state.jokerSlots,
    consumableSlots: state.consumableSlots,
  }
  state.jokers.forEach((joker, index) => {
    if (joker.perishable && (joker.roundsHeld ?? 0) >= 5) return
    const effect = slotEffect(state.jokers, index)
    switch (effect?.kind) {
      case "hand-size":
        limits.handSize += effect.amount
        break
      case "discards-per-round":
        limits.discards += effect.amount
        break
      case "stat-mods":
        limits.handSize += effect.handSize ?? 0
        limits.hands += effect.hands ?? 0
        limits.discards += effect.discards ?? 0
        limits.jokerSlots += effect.jokerSlots ?? 0
        break
      case "hand-size-decay": {
        const source = effect === joker.effect ? joker : (state.jokers.find((item) => item.effect === effect) ?? joker)
        limits.handSize += source.scaling ?? effect.start
        break
      }
    }
  })
  const boss = activeBoss(state)
  switch (boss?.kind) {
    case "hand-size":
      limits.handSize += boss.amount
      break
    case "zero-discards":
      limits.discards = 0
      break
    case "limit-hands":
      limits.hands = boss.count
      break
    case "draw-three":
      limits.handSize = 3
      break
  }
  if (state.phase === "playing") limits.handSize += state.nextHandSizeBonus
  const hands = Math.max(1, limits.hands)
  const discards = Math.max(0, limits.discards)
  return {
    handSize: Math.max(1, limits.handSize),
    hands,
    discards,
    jokerSlots: Math.max(0, limits.jokerSlots),
    consumableSlots: Math.max(0, limits.consumableSlots),
    roundHands: state.roundHands ?? hands,
    roundDiscards: state.roundDiscards ?? discards,
  }
}
