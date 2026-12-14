import {
  BoxRenderable,
  TextAttributes,
  TextRenderable,
  type BorderCharacters,
  type BorderSides,
  type MarkdownBlock,
  type RGBA,
  type RenderContext,
} from "@opentui/core"
import { stringWidth } from "../../../util/string-width"
import type { ComponentTheme } from "../../../theme/component"
import { tint } from "../../../theme/color"
import { t } from "../../../i18n"
import { type GameColors, colorizeText, solidText } from "./colors"

const PADDING = 1
const FLEXIBLE = ["Effects", "Effect", "Source", "效果", "来源"]
const FIXED_WIDTHS: Record<string, number> = {
  "#": 4,
  Step: 4,
  步骤: 4,
  Card: 4,
  卡牌: 4,
  Chips: 6,
  筹码: 6,
  Mult: 5,
  倍率: 5,
}
const ROLES: Record<string, keyof GameColors> = { Chips: "chips", Mult: "mult", 筹码: "chips", 倍率: "mult" }
const BLANK = "—"
const JOINTS: BorderCharacters = {
  topLeft: "┌",
  topRight: "┐",
  bottomLeft: "└",
  bottomRight: "┘",
  horizontal: "─",
  vertical: "│",
  topT: "┴",
  bottomT: "┬",
  leftT: "┤",
  rightT: "├",
  cross: "┼",
}

export function renderGameTable(block: MarkdownBlock, ctx: RenderContext, theme: ComponentTheme, colors: () => GameColors) {
  if (block.kind !== "table") return undefined
  const rows = block.children.map((row) => row.children.map((cell) => cell.text))
  const header = rows[0]
  if (!header || header.length === 0) return undefined
  const widths = header.map((title, col) => {
    const measured = Math.max(...rows.map((row) => stringWidth(row[col] ?? "")))
    return Math.max(measured, FIXED_WIDTHS[title] ?? 0)
  })
  const named = header.findIndex((title) => FLEXIBLE.includes(title))
  const flex = named >= 0 ? named : widths.indexOf(Math.max(...widths))
  const palette = colors()
  const fade = (color: RGBA) => tint(color, theme.background.base, 0.5)
  const fadedPalette = Object.fromEntries(
    (Object.keys(palette) as (keyof GameColors)[]).map((key) => [key, fade(palette[key])]),
  ) as unknown as GameColors
  const playedLabel = t("Played")

  const table = new BoxRenderable(ctx, { flexDirection: "column", width: "100%", flexShrink: 0 })
  rows.forEach((cells, r) => {
    const body = r > 0
    const played = body && cells.includes(playedLabel)
    const rowPalette = played ? fadedPalette : palette
    const indexed = header[0] === "#" || header[0] === "Step" || header[0] === "步骤"
    const marker = body && header[0] === "#" ? cells[0] : undefined
    const current = marker === "▶"
    const selected = marker === "●"
    const row = new BoxRenderable(ctx, { flexDirection: "row", width: "100%" })
    cells.forEach((text, c) => {
      const last = c === header.length - 1
      const wide = c === flex
      const sides: BorderSides[] = ["top", "left"]
      if (last) sides.push("right")
      if (r === rows.length - 1) sides.push("bottom")
      const cell = new BoxRenderable(ctx, {
        width: wide ? undefined : widths[c] + PADDING * 2 + (last ? 2 : 1),
        border: sides,
        borderColor: theme.border.base,
        customBorderChars: {
          ...JOINTS,
          topLeft: r === 0 ? (c === 0 ? "┌" : "┬") : c === 0 ? "├" : "┼",
          bottomLeft: c === 0 ? "└" : "┴",
        },
        paddingLeft: PADDING,
        paddingRight: PADDING,
        flexGrow: wide ? 1 : 0,
        flexShrink: wide ? 1 : 0,
      })
      const rawIndexColor =
        c === 0 && body && indexed
          ? current
            ? theme.text.base
            : selected
              ? theme.text.action.primary.selected
              : theme.text.muted
          : undefined
      const indexColor = rawIndexColor && played ? fade(rawIndexColor) : rawIndexColor
      const role = ROLES[header[c] ?? ""]
      const solid = body && role && text !== BLANK ? rowPalette[role] : undefined
      const cursorColor = current ? theme.text.action.primary.selected : undefined
      const fallback = played ? fade(theme.text.base) : cursorColor
      cell.add(
        new TextRenderable(ctx, {
          content: indexColor
            ? solidText(text, indexColor)
            : solid
              ? solidText(text, solid)
              : body
                ? colorizeText(text, rowPalette, fallback)
                : text,
          width: "100%",
          wrapMode: wide ? "word" : "none",
          textAlign: wide ? "left" : "center",
          fg: body ? undefined : theme.text.muted,
          attributes: body ? undefined : TextAttributes.BOLD,
        }),
      )
      row.add(cell)
    })
    table.add(row)
  })
  return table
}
