import { describe, expect, test } from "bun:test"
import { selectionSlash } from "../../src/feature-plugins/game/balatro/commands"

describe("selection slash metadata", () => {
  test("omits arguments when sequence input is off", () => {
    for (const name of ["play", "discard", "buy"] as const) {
      expect(selectionSlash(name, false)).toEqual({ name })
      expect(selectionSlash(name, false)).not.toHaveProperty("arguments")
    }
  })

  test("accepts arguments when sequence input is on", () => {
    for (const name of ["play", "discard", "buy"] as const) {
      expect(selectionSlash(name, true)).toEqual({ name, arguments: true })
    }
  })
})
