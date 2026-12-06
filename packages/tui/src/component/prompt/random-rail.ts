import { hsvToRgb, type RGBA } from "@opentui/core"
import { useRenderer } from "@opentui/solid"
import { rgbToOklch } from "@opencode/theme/tui"
import { createEffect, createMemo, createSignal, onCleanup } from "solid-js"
import { useConfig } from "../../config"
import { useTheme } from "../../context/theme"
import { LOGO_COUNT, logoHue, logoPhase } from "../logo-flow"

const FPS = 30
const TRANSITION_MS = 1800
const HOLD_MIN_MS = 3000
const HOLD_MAX_MS = 6000

function shortestHueDelta(from: number, to: number) {
  return ((to - from + 540) % 360) - 180
}

function easeInOutCubic(value: number) {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2
}

function randomHold() {
  return HOLD_MIN_MS + Math.random() * (HOLD_MAX_MS - HOLD_MIN_MS)
}

function randomIndex(current: number) {
  let index = Math.floor(Math.random() * LOGO_COUNT)
  while (LOGO_COUNT > 1 && index === current) index = Math.floor(Math.random() * LOGO_COUNT)
  return index
}

export function useRandomRailColor(): () => RGBA | undefined {
  const theme = useTheme()
  const config = useConfig()
  const renderer = useRenderer()
  const [index, setIndex] = createSignal(randomIndex(-1))
  const [progress, setProgress] = createSignal(1)
  const light = createMemo(() => {
    const base = theme.background.base
    return rgbToOklch(base.r, base.g, base.b).l > 0.5
  })
  const animate = () => config.data.animations ?? true
  let clock = 0
  let holdUntil = 800 + Math.random() * 800
  let transition: { from: number; to: number; startedAt: number } | undefined

  const start = () => {
    transition = { from: index(), to: randomIndex(index()), startedAt: clock }
    setProgress(0)
  }

  createEffect(() => {
    if (!animate()) return
    const stop = renderer.onAnimationTick(FPS, (deltaTime) => {
      clock += deltaTime
      if (transition) {
        const value = Math.min(1, (clock - transition.startedAt) / TRANSITION_MS)
        setProgress(value)
        if (value < 1) return
        setIndex(transition.to)
        transition = undefined
        holdUntil = clock + randomHold()
        return
      }
      if (clock >= holdUntil) start()
    })
    onCleanup(stop)
  })

  const color = () => {
    const time = logoPhase()
    const value = light() ? 0.7 : 1
    if (transition) {
      const from = logoHue(transition.from, time)
      const to = logoHue(transition.to, time)
      const delta = shortestHueDelta(from, to)
      return hsvToRgb((from + delta * easeInOutCubic(progress()) + 360) % 360, 0.85, value)
    }
    return hsvToRgb(logoHue(index(), time), 0.85, value)
  }

  return () => (animate() ? color() : undefined)
}
