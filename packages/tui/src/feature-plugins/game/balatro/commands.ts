import type { BalatroState } from "./types"

/**
 * Slash metadata for the selection commands. Argument input is opt-in: when it
 * is off, completing the command runs it directly instead of inserting `/play `.
 */
export function selectionSlash(
  name: "play" | "discard" | "buy",
  sequenceInput: boolean,
): { name: string; arguments?: true } {
  return sequenceInput ? { name, arguments: true } : { name }
}

/**
 * Whether a command can do anything in the given state. The plugin feeds this
 * into each command's `enabled`, so unusable commands disappear from the
 * slash autocomplete and the command palette instead of failing on trigger.
 */
export function canRunCommand(id: string, state: BalatroState): boolean {
  const active = state.phase !== "idle"
  const over = state.phase === "gameover"
  const ended = over || state.phase === "victory"
  // `animating` means a bubble is still being revealed; most actions must wait.
  const inBlind = state.phase === "playing" && !state.animating
  const inShop = state.phase === "shop" && !state.animating
  switch (id) {
    case "balatro.menu":
      return true
    case "balatro.play":
      return inBlind && state.handsLeft > 0 && state.hand.length > 0
    case "balatro.discard":
      return inBlind && state.discardsLeft > 0 && state.hand.length > 0
    case "balatro.buy":
      return inShop && state.shopItems.some((item) => !item.sold)
    case "balatro.reroll":
      return inShop
    // `/next` leaves the shop, or reopens the blind dialog while choosing one.
    case "balatro.next":
      return inShop || state.phase === "blinds"
    case "balatro.blinds":
      return active && !ended
    case "balatro.jokers":
      return active && !over && state.jokers.length > 0
    case "balatro.consumables":
      return active && !over && state.consumables.length > 0
    case "balatro.status":
      return active
    case "balatro.deck":
      return active
    case "balatro.endless":
      return state.phase === "victory"
    case "balatro.sort":
      return inBlind
    default:
      return true
  }
}
