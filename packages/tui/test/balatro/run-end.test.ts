import { describe, expect, test } from "bun:test"
import { formatRunEnd } from "../../src/feature-plugins/game/balatro/formatter"
import { balatroStore } from "../../src/feature-plugins/game/balatro/store"
import { snapshot } from "./helpers"

describe("run end summary", () => {
  test("victory bubble shows the Deck and Stake names rather than their ids", () => {
    balatroStore.startNewRun("yellow", "white")
    const state = snapshot()
    state.maxAnte = 8
    const end = formatRunEnd(true, state)
    expect(end.title).toBe("YOU WIN! Ante 8 Cleared")
    expect(end.body).toContain("- Deck: **Yellow Deck** · Stake: **White Stake**")
    expect(end.body).not.toContain("**yellow**")
    expect(end.body).not.toContain("**white**")
  })
})
