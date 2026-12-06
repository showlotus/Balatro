import { MouseButton, RGBA, TextAttributes, hsvToRgb } from "@opentui/core"
import { useRenderer, useTerminalDimensions } from "@opentui/solid"
import { rgbToOklch } from "@opencode/theme/tui"
import { For, batch, createEffect, createMemo, createSignal, onCleanup, type JSX } from "solid-js"
import { useConfig } from "../config"
import { useTheme } from "../context/theme"
import { tint } from "../theme/color"
import { coast, intensityAt } from "./tab-pulse"
import { logo } from "../logo"

const mark = logo.left.map((line) => line.slice(0, 4))
const STRIDE = 5
const LEFT = Math.ceil((logo.left[0]?.length ?? 0) / STRIDE)
const COUNT = LEFT + Math.ceil((logo.right[0]?.length ?? 0) / STRIDE)
const FPS = 30
const HUE_DEGREES_PER_SECOND: [number, number] = [24, 72]
const RIPPLE_DURATION = 800
const RIPPLE_HEAD = 2
const RIPPLE_TAIL = 7
const RIGHT_COLUMN = (logo.left[0]?.length ?? 0) + 1
const GRID = {
  mark: [mark[0]?.length ?? 0, mark.length],
  stacked: [
    Math.max(logo.left[0]?.length ?? 0, logo.right[0]?.length ?? 0),
    logo.left.length + logo.right.length,
  ],
  wide: [RIGHT_COLUMN + (logo.right[0]?.length ?? 0), logo.left.length],
}

type Ripple = { x: number; y: number; elapsed: number; reach: number }

export function Logo() {
  const theme = useTheme()
  const dimensions = useTerminalDimensions()
  const renderer = useRenderer()
  const config = useConfig()
  const [hues, setHues] = createSignal(
    Array.from({ length: COUNT }, () => Math.random() * 360),
  )
  const [ripples, setRipples] = createSignal<Ripple[]>([])
  const speeds = hues().map(() => {
    const [slow, fast] = HUE_DEGREES_PER_SECOND
    return (slow + Math.random() * (fast - slow)) * (Math.random() < 0.5 ? -1 : 1)
  })
  const light = createMemo(() => {
    const base = theme.background.base
    return rgbToOklch(base.r, base.g, base.b).l > 0.5
  })
  const colors = createMemo(() => {
    const value = light() ? 0.7 : 1
    return hues().map((hue) => hsvToRgb(hue, 0.85, value))
  })
  const crest = createMemo(() => (light() ? RGBA.fromInts(0, 0, 0) : RGBA.fromInts(255, 255, 255)))
  const layout = createMemo(() =>
    dimensions().height < 12
      ? undefined
      : dimensions().width < 22
        ? "mark"
        : dimensions().width < 44
          ? "stacked"
          : "wide",
  )
  const animate = () => layout() !== undefined && (config.data.animations ?? true)

  createEffect(() => {
    if (!animate()) return
    const stop = renderer.onAnimationTick(FPS, (deltaTime) => {
      batch(() => {
        setHues((previous) =>
          previous.map((hue, index) => (hue + speeds[index]! * deltaTime * 0.001 + 360) % 360),
        )
        setRipples((current) => {
          if (current.length === 0) return current
          return current
            .map((ripple) => ({ ...ripple, elapsed: ripple.elapsed + deltaTime }))
            .filter((ripple) => ripple.elapsed < RIPPLE_DURATION)
        })
      })
    })
    onCleanup(stop)
  })

  const renderLine = (line: string, column: number, row: number, offset: number, bold: boolean): JSX.Element[] => {
    const attrs = bold ? TextAttributes.BOLD : undefined
    return Array.from(line).map((char, index) => {
      const color = () => colors()[offset + Math.floor(index / STRIDE)] ?? theme.text.base
          const flash = createMemo(() => {
            let level = 0
            for (const current of ripples()) {
              const progress = current.elapsed / RIPPLE_DURATION
              const distance = Math.hypot(column + index + 0.5 - current.x, row * 2 + 1 - current.y)
              const value =
                intensityAt(distance, coast(progress) * (current.reach + RIPPLE_TAIL), RIPPLE_HEAD, RIPPLE_TAIL) *
                (1 - progress)
              if (value > level) level = value
            }
            return level
          })
      const ink = () => {
        const level = flash()
        return level ? tint(color(), crest(), level) : color()
      }
      const shadow = () => tint(tint(theme.background.base, color(), 0.25), crest(), flash() * 0.3)
      if (char === "_") {
        return (
          <text fg={ink()} bg={shadow()} attributes={attrs} selectable={false}>
            {" "}
          </text>
        )
      }
      if (char === "^") {
        return (
          <text fg={ink()} bg={shadow()} attributes={attrs} selectable={false}>
            ▀
          </text>
        )
      }
      if (char === "~") {
        return (
          <text fg={shadow()} attributes={attrs} selectable={false}>
            ▀
          </text>
        )
      }
      if (char === ",") {
        return (
          <text fg={shadow()} attributes={attrs} selectable={false}>
            ▄
          </text>
        )
      }
      return (
        <text fg={ink()} attributes={attrs} selectable={false}>
          {char}
        </text>
      )
    })
  }

  return (
    <box
      onMouseUp={function (event) {
        const current = layout()
        if (event.button !== MouseButton.LEFT || !current || !animate()) return
        const [columns, rows] = GRID[current]
        const column = event.x - this.screenX
        const row = event.y - this.screenY
        if (column < 0 || column >= columns || row < 0 || row >= rows) return
        const x = column + 0.5
        const y = row * 2 + 1
        setRipples((current) => [
          ...current,
          {
            x,
            y,
            elapsed: 0,
            reach: Math.hypot(Math.max(x, columns - x), Math.max(y, rows * 2 - y)),
          },
        ])
      }}
    >
      {layout() === undefined ? null : layout() === "mark" ? (
        <For each={mark}>
          {(line, index) => <box flexDirection="row">{renderLine(line, 0, index(), 0, true)}</box>}
        </For>
      ) : layout() === "stacked" ? (
        <>
          <For each={logo.left}>
            {(line, index) => <box flexDirection="row">{renderLine(line, 0, index(), 0, false)}</box>}
          </For>
          <For each={logo.right}>
            {(line, index) => (
              <box flexDirection="row">{renderLine(line, 0, index() + logo.left.length, LEFT, true)}</box>
            )}
          </For>
        </>
      ) : (
        <For each={logo.left}>
          {(line, index) => (
            <box flexDirection="row" gap={1}>
              <box flexDirection="row">{renderLine(line, 0, index(), 0, false)}</box>
              <box flexDirection="row">{renderLine(logo.right[index()], RIGHT_COLUMN, index(), LEFT, true)}</box>
            </box>
          )}
        </For>
      )}
    </box>
  )
}
