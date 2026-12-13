import { StyledText, type RGBA, type MarkdownInlineHook, type MarkdownInlineSpan, type TextChunk } from "@opentui/core"
import type { ComponentTheme } from "../../../theme/component"

export interface GameColors {
  red: RGBA
  black: RGBA
  chips: RGBA
  mult: RGBA
  xmult: RGBA
  enhancement: RGBA
  edition: RGBA
  seal: RGBA
  money: RGBA
  score: RGBA
  target: RGBA
  slash: RGBA
  gain: RGBA
  hint: RGBA
}

/**
 * When the inline hook runs: only blocks whose source contains one of these.
 * The markdown engine caps the filter at 16 entries (a limit the bindings do
 * not surface), so the list stays coarse and leans on short shared prefixes.
 */
export const GAME_COLORS_FILTER = [
  "♠",
  "♥",
  "♦",
  "♣",
  "✦",
  "◆",
  "◉",
  "▽",
  "Chips",
  "Mult",
  "$",
  ":",
  "/",
  "筹码",
  "倍率",
]

const TOKEN =
  /([◆✦◉▽] [A-Za-z0-9 .$+×\u4e00-\u9fff]+|(?:[0-9JQKA]+)?[♠♥♦♣]|\+\d[\d,]* (?:Chips|筹码)|(?:Chips|筹码) \d[\d,]*|\+\d[\d,]* (?:Mult|倍率)|(?:Mult|倍率) \d[\d,]*|X\d[\d,]*(?:\.\d+)? (?:Mult|倍率)|[+-]?\$-?[\d,]+|= \+[\d,]+(?:\.\d+)?[KMBTQ]?|(?:Score|得分): [\d,]+(?:\.\d+)?[KMBTQ]?|\/[\d,]+(?:\.\d+)?[KMBTQ]?|(?:Target|目标): [\d,]+(?:\.\d+)?[KMBTQ]?|(?:Ante|底注) \d+\/\d+|(?:Hands|出牌): \d+\/\d+|(?:Discards|弃牌): \d+\/\d+|(?:Hand|手牌): \d+\/\d+|Sort: (?:Rank|Suit)|排序: (?:点数|花色)|Shift\+Tab|Ctrl\+G)/g
const SUIT = /[♠♥♦♣]/
const RED_SUITS = new Set(["♥", "♦"])
const SCORE_PREFIX = /^(?:Score|得分): /

export function gameColors(theme: ComponentTheme, newDesigns: boolean): GameColors {
  const step = newDesigns ? 400 : 200
  const blue = (theme.hue as Record<string, Record<typeof step, RGBA> | undefined>).blue?.[step]
  const red = theme.text.feedback.error.base
  const info = theme.text.feedback.info.base
  return {
    red,
    black: info,
    chips: blue ?? info,
    mult: red,
    xmult: theme.text.feedback.warning.base,
    enhancement: blue ?? info,
    edition: (theme.hue as Record<string, Record<typeof step, RGBA> | undefined>).purple?.[step] ?? theme.text.feedback.warning.base,
    seal: theme.text.feedback.error.base,
    money: moneyColor(theme),
    score: theme.text.base,
    target: red,
    slash: theme.text.muted,
    gain: theme.text.feedback.success.base,
    hint: info,
  }
}

export function moneyColor(theme: ComponentTheme) {
  return theme.markdown.strong
}

export function handColor(theme: ComponentTheme, name: string | undefined, newDesigns = false): RGBA | undefined {
  if (!name) return
  const step = newDesigns ? 400 : 200
  const alt = newDesigns ? 300 : 500
  const hues = theme.hue as Record<string, Record<number, RGBA> | undefined>
  const categorical = (index: number, level: number) => {
    if (theme.categorical.length === 0) return
    return (theme.categorical[index % theme.categorical.length] as Record<number, RGBA> | undefined)?.[level]
  }
  const hue = (key: string, level: number) => hues[key]?.[level]
  const same = (left: RGBA | undefined, right: RGBA | undefined) =>
    Boolean(left && right && left.r === right.r && left.g === right.g && left.b === right.b && left.a === right.a)
  switch (name) {
    case "High Card":
      return theme.text.base
    case "Pair":
      return hue("green", step) ?? categorical(2, step) ?? theme.text.feedback.success.base
    case "Two Pair":
      return hue("cyan", step) ?? hue("blue", alt) ?? categorical(0, step) ?? theme.text.feedback.info.base
    case "Three of a Kind":
      return hue("blue", step) ?? categorical(0, step) ?? theme.text.feedback.info.base
    case "Straight":
      return hue("yellow", step) ?? hue("orange", alt) ?? theme.text.feedback.warning.base
    case "Flush":
      return hue("orange", step) ?? categorical(3, step) ?? theme.text.feedback.warning.base
    case "Full House":
      return hue("purple", step) ?? categorical(1, step)
    case "Four of a Kind":
      return hue("red", step) ?? theme.text.feedback.error.base
    case "Straight Flush": {
      const pink = hue("pink", step)
      if (pink) return pink
      const gold = theme.markdown.strong
      if (gold && !same(gold, hue("orange", step))) return gold
      return hue("red", alt) ?? hue("purple", alt) ?? theme.text.base
    }
    // The rare hands rank above Straight Flush, so they share its standout color.
    case "Five of a Kind":
    case "Flush House":
    case "Flush Five": {
      const pink = hue("pink", step)
      if (pink) return pink
      return theme.markdown.strong ?? theme.text.feedback.warning.base
    }
    default:
      return theme.text.muted
  }
}

function tokenColor(token: string, colors: GameColors): RGBA {
  const suit = token.match(SUIT)?.[0]
  if (suit) return RED_SUITS.has(suit) ? colors.red : colors.black
  if (token.startsWith("= +")) return colors.gain
  if (token === "Shift+Tab" || token === "Ctrl+G") return colors.hint
  if (SCORE_PREFIX.test(token)) return colors.score
  if (token.startsWith("Target:") || token.startsWith("目标:") || token.startsWith("Discards") || token.startsWith("弃牌"))
    return colors.target
  if (token.startsWith("Hands") || token.startsWith("出牌")) return colors.chips
  if (
    token.startsWith("Ante") ||
    token.startsWith("底注") ||
    token.startsWith("Hand:") ||
    token.startsWith("手牌:") ||
    token.startsWith("Sort:") ||
    token.startsWith("排序:")
  )
    return colors.money
  if (/^[+-]?\$/.test(token)) return colors.money
  if (token.includes("Chips") || token.includes("筹码")) return colors.chips
  if (token.startsWith("◆")) return colors.enhancement
  if (token.startsWith("✦")) return colors.edition
  if (token.startsWith("◉")) return colors.seal
  if (token.startsWith("▽")) return colors.hint
  if (token.startsWith("X")) return colors.xmult
  return colors.mult
}

const SCALES: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }

function parseAmount(token: string): number | undefined {
  const match = /^([\d,]+(?:\.\d+)?)([KMBT]?)$/.exec(token)
  if (!match) return undefined
  return Number.parseFloat(match[1].replace(/,/g, "")) * (SCALES[match[2]] ?? 1)
}

function reachedTarget(scoreToken: string, lookahead: string): boolean {
  const match = /^[\s*]*\/([\d,]+(?:\.\d+)?[KMBT]?)/.exec(lookahead)
  if (!match) return false
  const score = parseAmount(scoreToken.replace(SCORE_PREFIX, ""))
  const target = parseAmount(match[1]!)
  return score !== undefined && target !== undefined && score >= target
}

function split(text: string, colors: GameColors, lookahead = ""): { text: string; fg?: RGBA }[] {
  const raw = text
    .split(TOKEN)
    .map((part, index) => ({ text: part, token: index % 2 === 1 }))
    .filter((part) => part.text.length > 0)
  return raw.flatMap((part, index) => {
    if (!part.token) return [{ text: part.text }]
    if (part.text.startsWith("/")) {
      return [
        { text: "/", fg: colors.slash },
        { text: part.text.slice(1), fg: colors.target },
      ]
    }
    const rest = raw.slice(index + 1)
    const ahead = (rest.length > 0 ? rest.map((p) => p.text).join("") + lookahead : lookahead) as string
    const fg =
      SCORE_PREFIX.test(part.text) && reachedTarget(part.text, ahead)
        ? colors.gain
        : tokenColor(part.text, colors)
    return [{ text: part.text, fg }]
  })
}

export function colorizeSpans(spans: MarkdownInlineSpan[], colors: GameColors): MarkdownInlineSpan[] {
  return spans.flatMap((span, spanIndex) => {
    const ahead = spans.slice(spanIndex + 1).map((next) => next.text).join("")
    return split(span.text, colors, ahead).map((part) => ({ ...span, ...part }))
  })
}

export function colorizeText(text: string, colors: GameColors, fallback?: RGBA): StyledText {
  const chunks: TextChunk[] = split(text, colors).map((part) => ({
    __isChunk: true,
    ...part,
    fg: part.fg ?? fallback,
  }))
  return new StyledText(chunks)
}

export function solidText(text: string, fg: RGBA, attributes?: number): StyledText {
  return new StyledText([{ __isChunk: true, text, fg, attributes }])
}

export function createGameHook(colors: () => GameColors): MarkdownInlineHook {
  return (spans) => colorizeSpans(spans, colors())
}
