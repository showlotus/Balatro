import { describe, expect, test } from "bun:test"
import { canRunCommand } from "../../src/feature-plugins/game/balatro/commands"
import type { BalatroState } from "../../src/feature-plugins/game/balatro/types"
import { snapshot, startPlaying } from "./helpers"

/** A state where every phase-dependent resource is available. */
function ready(overrides: Partial<BalatroState> = {}): BalatroState {
  startPlaying({ hand: [], target: 999_999 })
  const state = snapshot()
  state.hand = []
  state.handsLeft = 4
  state.discardsLeft = 3
  state.shopItems = []
  state.jokers = []
  state.consumables = []
  state.cardSelect = undefined
  state.animating = false
  return { ...state, ...overrides }
}

/** Convenience: which commands are usable in a state. */
const allowed = (state: BalatroState) =>
  [
    "balatro.menu",
    "balatro.play",
    "balatro.discard",
    "balatro.buy",
    "balatro.reroll",
    "balatro.next",
    "balatro.blinds",
    "balatro.jokers",
    "balatro.consumables",
    "balatro.status",
    "balatro.deck",
    "balatro.endless",
    "balatro.sort",
  ].filter((id) => canRunCommand(id, state))

describe("phase gating", () => {
  test("the menu is always available", () => {
    for (const phase of ["idle", "blinds", "playing", "shop", "pack", "victory", "gameover"] as const) {
      expect(canRunCommand("balatro.menu", ready({ phase }))).toBe(true)
    }
  })

  test("play and discard need a blind in progress", () => {
    expect(allowed(ready({ phase: "playing", hand: [{ id: "c" } as never] }))).toContain("balatro.play")
    expect(allowed(ready({ phase: "blinds", hand: [{ id: "c" } as never] }))).not.toContain("balatro.play")
    expect(allowed(ready({ phase: "shop", hand: [{ id: "c" } as never] }))).not.toContain("balatro.discard")
  })

  test("shop commands need the shop", () => {
    const shop = ready({ phase: "shop", shopItems: [{ id: "s", sold: false } as never] })
    expect(canRunCommand("balatro.buy", shop)).toBe(true)
    expect(canRunCommand("balatro.reroll", shop)).toBe(true)
    expect(canRunCommand("balatro.next", shop)).toBe(true)

    const playing = ready({ phase: "playing" })
    expect(canRunCommand("balatro.buy", playing)).toBe(false)
    expect(canRunCommand("balatro.reroll", playing)).toBe(false)
  })

  test("/next also works while choosing a blind", () => {
    expect(canRunCommand("balatro.next", ready({ phase: "blinds" }))).toBe(true)
  })

  test("endless is only offered on victory", () => {
    expect(canRunCommand("balatro.endless", ready({ phase: "victory" }))).toBe(true)
    for (const phase of ["blinds", "playing", "shop", "gameover"] as const) {
      expect(canRunCommand("balatro.endless", ready({ phase }))).toBe(false)
    }
  })

  test("idle hides every run command", () => {
    expect(allowed(ready({ phase: "idle" }))).toEqual(["balatro.menu"])
  })

  test("gameover keeps the status view but drops the actions and blinds", () => {
    const commands = allowed(ready({ phase: "gameover" }))
    expect(commands).not.toContain("balatro.blinds")
    expect(commands).toContain("balatro.status")
    expect(commands).not.toContain("balatro.play")
    expect(commands).not.toContain("balatro.buy")
    expect(commands).not.toContain("balatro.endless")
  })
})

describe("resource gating", () => {
  const blind = () => ready({ phase: "playing", hand: [{ id: "c" } as never] })

  test("play hides when no hands remain", () => {
    expect(canRunCommand("balatro.play", { ...blind(), handsLeft: 1 })).toBe(true)
    expect(canRunCommand("balatro.play", { ...blind(), handsLeft: 0 })).toBe(false)
  })

  test("discard hides when no discards remain", () => {
    expect(canRunCommand("balatro.discard", { ...blind(), discardsLeft: 1 })).toBe(true)
    expect(canRunCommand("balatro.discard", { ...blind(), discardsLeft: 0 })).toBe(false)
  })

  test("play and discard hide with an empty hand", () => {
    const empty = ready({ phase: "playing", hand: [] })
    expect(canRunCommand("balatro.play", empty)).toBe(false)
    expect(canRunCommand("balatro.discard", empty)).toBe(false)
  })

  test("buy hides once every shop item is sold", () => {
    const sold = ready({ phase: "shop", shopItems: [{ id: "a", sold: true } as never] })
    expect(canRunCommand("balatro.buy", sold)).toBe(false)
    const mixed = ready({
      phase: "shop",
      shopItems: [{ id: "a", sold: true } as never, { id: "b", sold: false } as never],
    })
    expect(canRunCommand("balatro.buy", mixed)).toBe(true)
  })

  test("reroll stays available with an empty shelf because reroll restocks it", () => {
    expect(canRunCommand("balatro.reroll", ready({ phase: "shop", shopItems: [] }))).toBe(true)
  })

  test("joker and consumable managers stay available with empty rows until Game Over", () => {
    const base = ready({ phase: "playing", hand: [{ id: "c" } as never] })
    expect(canRunCommand("balatro.jokers", base)).toBe(true)
    expect(canRunCommand("balatro.consumables", base)).toBe(true)
    expect(canRunCommand("balatro.jokers", ready({ phase: "blinds" }))).toBe(true)
    expect(canRunCommand("balatro.consumables", ready({ phase: "blinds" }))).toBe(true)
    expect(canRunCommand("balatro.jokers", ready({ phase: "gameover" }))).toBe(false)
    expect(canRunCommand("balatro.consumables", ready({ phase: "gameover" }))).toBe(false)
  })
})

describe("timing gates", () => {
  test("a reveal animation blocks the acting commands", () => {
    const state = ready({
      phase: "playing",
      animating: true,
      hand: [{ id: "c" } as never],
      shopItems: [{ id: "s", sold: false } as never],
    })
    expect(canRunCommand("balatro.play", state)).toBe(false)
    expect(canRunCommand("balatro.discard", state)).toBe(false)
    expect(canRunCommand("balatro.buy", state)).toBe(false)
    expect(canRunCommand("balatro.reroll", state)).toBe(false)
    // Inspection commands stay usable while a bubble streams.
    expect(canRunCommand("balatro.status", state)).toBe(true)
    expect(canRunCommand("balatro.blinds", state)).toBe(true)
  })

  test("sort needs a blind in progress and no animation", () => {
    const base = ready({ phase: "playing", hand: [{ id: "c" } as never] })
    expect(canRunCommand("balatro.sort", base)).toBe(true)
    expect(canRunCommand("balatro.sort", { ...base, cardSelect: { mode: "play", selectedIds: [], cursor: 0 } })).toBe(true)
    expect(canRunCommand("balatro.sort", { ...base, animating: true })).toBe(false)
    expect(canRunCommand("balatro.sort", { ...base, phase: "shop" })).toBe(false)
  })
})

describe("unknown ids", () => {
  test("an unlisted command is treated as available", () => {
    expect(canRunCommand("balatro.something-new", ready({ phase: "idle" }))).toBe(true)
  })
})
