import { createSignal } from "solid-js"
import { logo } from "../logo"

const STRIDE = 5
const BASE_HUE_SPEED = 18
const HUE_GRADIENT = 18
const WAVE_AMPLITUDE = 22
const WAVE_SPEED = 1.05
const WAVE_FREQUENCY = 0.9
const DRIFT_AMPLITUDE = 6
const DRIFT_SPEED = 0.31
const DRIFT_FREQUENCY = 0.45

const hueOffset = Math.random() * 360
const phaseOffset = Math.random() * Math.PI * 2
const driftOffset = Math.random() * Math.PI * 2

export const LOGO_LEFT = Math.ceil((logo.left[0]?.length ?? 0) / STRIDE)
export const LOGO_COUNT = LOGO_LEFT + Math.ceil((logo.right[0]?.length ?? 0) / STRIDE)
export const [logoPhase, setLogoPhase] = createSignal(0)

export function logoHue(index: number, time: number) {
  const hue =
    hueOffset +
    time * BASE_HUE_SPEED +
    index * HUE_GRADIENT +
    WAVE_AMPLITUDE * Math.sin(time * WAVE_SPEED - index * WAVE_FREQUENCY + phaseOffset) +
    DRIFT_AMPLITUDE * Math.sin(time * DRIFT_SPEED + index * DRIFT_FREQUENCY + driftOffset)
  return ((hue % 360) + 360) % 360
}
