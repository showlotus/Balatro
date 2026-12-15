import { describe, expect, test } from "bun:test"
import { TAG_POOL } from "../../src/feature-plugins/game/balatro/data"
import { balatroStore } from "../../src/feature-plugins/game/balatro/store"
import { cards, snapshot, startPlaying } from "./helpers"

describe("run flow", () => {
  test("startNewRun resets the Endless cap, sort mode and reroll cost", () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "victory"
    state.ante = 8
    state.maxAnte = 8
    state.sortMode = "suit"
    state.rerollCost = 9
    balatroStore.restore(state)
    expect(balatroStore.endlessMode().ok).toBe(true)
    expect(balatroStore.state.maxAnte).toBe(16)

    balatroStore.startNewRun("blue", "white")
    expect(balatroStore.state.phase).toBe("blinds")
    expect(balatroStore.state.hasSave).toBe(true)
    expect(balatroStore.state.deckId).toBe("blue")
    expect(balatroStore.state.stakeId).toBe("white")
    expect(balatroStore.state.ante).toBe(1)
    expect(balatroStore.state.maxAnte).toBe(8)
    expect(balatroStore.state.sortMode).toBe("rank")
    expect(balatroStore.state.rerollCost).toBe(5)
  })

  test("a run loops through Small, Big and Boss Blinds and into the next Ante", async () => {
    balatroStore.startNewRun("red", "white")
    const winCurrentBlind = async () => {
      await balatroStore.selectCurrentBlind()
      const playing = snapshot()
      playing.targetScore = 1
      balatroStore.restore(playing)
      await balatroStore.playIndices([1])
    }

    await winCurrentBlind()
    expect(balatroStore.state.phase).toBe("shop")
    expect(balatroStore.state.blinds[0]!.status).toBe("defeated")
    expect(balatroStore.state.money).toBeGreaterThan(4)

    balatroStore.nextRoundFromShop()
    expect(balatroStore.state.phase).toBe("blinds")
    expect(balatroStore.state.currentBlindIndex).toBe(1)
    expect(balatroStore.state.blinds[1]!.status).toBe("current")
    expect(balatroStore.state.round).toBe(2)
    expect(balatroStore.state.targetScore).toBe(balatroStore.state.blinds[1]!.target)

    await winCurrentBlind()
    expect(balatroStore.state.phase).toBe("shop")
    expect(balatroStore.state.blinds[1]!.status).toBe("defeated")

    balatroStore.nextRoundFromShop()
    expect(balatroStore.state.currentBlindIndex).toBe(2)
    expect(balatroStore.state.blinds[2]!.status).toBe("current")
    expect(balatroStore.state.round).toBe(3)

    // Swap in a Boss with no play restriction so a single card settles it.
    const boss = snapshot()
    boss.blinds[2] = { kind: "boss", name: "The Hook", target: 600, reward: 5, status: "current" }
    balatroStore.restore(boss)
    await winCurrentBlind()
    expect(balatroStore.state.phase).toBe("shop")
    expect(balatroStore.state.blinds[2]!.status).toBe("defeated")
    expect(balatroStore.state.ante).toBe(1)

    balatroStore.nextRoundFromShop()
    expect(balatroStore.state.phase).toBe("blinds")
    expect(balatroStore.state.ante).toBe(2)
    expect(balatroStore.state.currentBlindIndex).toBe(0)
    expect(balatroStore.state.blinds[0]!.status).toBe("current")
    expect(balatroStore.state.round).toBe(4)
    expect(balatroStore.state.targetScore).toBe(balatroStore.state.blinds[0]!.target)
  })

  test("defeating the Ante 8 Boss wins the run, and Endless resumes at Ante 9's Small Blind", async () => {
    balatroStore.startNewRun("red", "white")
    const state = snapshot()
    state.phase = "blinds"
    state.ante = 8
    state.maxAnte = 8
    state.round = 24
    state.currentBlindIndex = 2
    state.blinds = [
      { kind: "small", name: "Small Blind", target: 1, reward: 3, status: "defeated" },
      { kind: "big", name: "Big Blind", target: 1, reward: 4, status: "defeated" },
      { kind: "boss", name: "The Hook", target: 1, reward: 5, status: "current" },
    ]
    balatroStore.restore(state)
    await balatroStore.selectCurrentBlind()
    const result = await balatroStore.playIndices([1])
    expect(result).toMatchObject({ ok: true, ended: true })
    expect(balatroStore.state.phase).toBe("victory")
    const victory = balatroStore.state.messages.find((message) => message.kind === "victory")
    expect(victory?.title).toBe("YOU WIN! Ante 8 Cleared")
    expect(victory?.markdown).toContain("- Deck: **Red Deck** · Stake: **White Stake**")

    expect(balatroStore.endlessMode()).toEqual({ ok: true })
    expect(balatroStore.state.phase).toBe("shop")
    expect(balatroStore.state.ante).toBe(9)
    expect(balatroStore.state.maxAnte).toBe(16)
    expect(balatroStore.state.round).toBe(25)
    expect(balatroStore.state.currentBlindIndex).toBe(0)
    expect(
      balatroStore.state.messages.some((message) => message.kind === "divider" && message.title === "Ante 9/16 · Endless"),
    ).toBe(true)

    balatroStore.nextRoundFromShop()
    expect(balatroStore.state.phase).toBe("blinds")
    expect(balatroStore.state.ante).toBe(9)
    expect(balatroStore.state.round).toBe(25)
    expect(balatroStore.state.currentBlindIndex).toBe(0)
    expect(balatroStore.state.blinds.map((blind) => blind.status)).toEqual(["current", "upcoming", "upcoming"])
    expect(balatroStore.state.blinds[0]!.kind).toBe("small")
  })

  test("running out of Hands ends the run in Game Over", async () => {
    startPlaying({ hand: cards("2S"), target: 999_999, handsLeft: 1 })
    const result = await balatroStore.playIndices([1])
    expect(result).toMatchObject({ ok: true, ended: true })
    expect(balatroStore.state.phase).toBe("gameover")
    expect(balatroStore.state.handsLeft).toBe(0)
    const over = balatroStore.state.messages.find((message) => message.kind === "gameover")
    expect(over?.title).toBe("GAME OVER")
  })

  test("skipping a Blind grants its Tag and advances, while Boss Blinds cannot be skipped", () => {
    balatroStore.startNewRun("red", "white")
    const tag = TAG_POOL.find((entry) => entry.name === "Economy Tag")!
    const state = snapshot()
    state.phase = "blinds"
    state.money = 10
    state.blinds[0] = { ...state.blinds[0]!, skipTag: tag, status: "current" }
    balatroStore.restore(state)

    expect(balatroStore.skipCurrentBlind()).toBe(true)
    expect(balatroStore.state.blinds[0]!.status).toBe("skipped")
    expect(balatroStore.state.currentBlindIndex).toBe(1)
    expect(balatroStore.state.blinds[1]!.status).toBe("current")
    expect(balatroStore.state.skips).toBe(1)
    expect(balatroStore.state.tags.some((entry) => entry.name === "Economy Tag")).toBe(true)
    expect(balatroStore.state.money).toBe(20)
    expect(balatroStore.state.messages.at(-1)?.markdown).toContain("Skipped **Small Blind**")

    const boss = snapshot()
    boss.phase = "blinds"
    boss.currentBlindIndex = 2
    boss.blinds[2] = { ...boss.blinds[2]!, status: "current" }
    balatroStore.restore(boss)
    expect(balatroStore.skipCurrentBlind()).toBe(false)
    expect(balatroStore.state.blinds[2]!.status).toBe("current")
    expect(balatroStore.state.currentBlindIndex).toBe(2)
  })
})
