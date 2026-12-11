import { createSignal } from "solid-js"
import type { Plugin } from "@opencode/plugin/tui"
import { t } from "../../../i18n"
import { deletedSessions } from "./session"
import { balatroStore } from "./store"

const IDLE_MS = 5 * 60_000
const SLICE_MS = 5_000
const SAVE_MS = 30_000

type PlaytimeRecord = {
  version: number
  totalMs: number
  sessions: Record<string, number>
}

export const [sessionPlaytime, setSessionPlaytime] = createSignal(0)
export const [totalPlaytime, setTotalPlaytime] = createSignal(0)

export function formatPlaytime(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)
  const parts: string[] = []
  if (days > 0) parts.push(`${days}${t("d")}`)
  if (hours % 24 > 0) parts.push(`${hours % 24}${t("h")}`)
  if (minutes % 60 > 0 || parts.length === 0) parts.push(`${minutes % 60}${t("m")}`)
  return parts.join(" ")
}

const times = new Map<string, number>()
let write: ((mutation: (draft: PlaytimeRecord) => void) => Promise<void>) | undefined
let attached: string | undefined
let pending: { id: string | undefined; total: number; session: number } = { id: undefined, total: 0, session: 0 }
let focused = true
let lastActivity = 0
let lastTick = 0
let lastSave = 0
let counting = false

function inRun() {
  const phase = balatroStore.state.phase
  return phase === "blinds" || phase === "playing" || phase === "shop" || phase === "pack"
}

export function loadPlaytime(storage: Plugin.Context["storage"]) {
  const [store, update] = storage.store<PlaytimeRecord>("playtime", {
    initial: { version: 1, totalMs: 0, sessions: {} },
  })
  write = update
  setTotalPlaytime(store.totalMs ?? 0)
  for (const [id, ms] of Object.entries(store.sessions ?? {})) times.set(id, ms)
  if (attached !== undefined) setSessionPlaytime(times.get(attached) ?? 0)
}

export function attachPlaytime(sessionID: string) {
  void persistPlaytime()
  attached = sessionID
  pending = { id: sessionID, total: 0, session: 0 }
  lastTick = Date.now()
  setSessionPlaytime(times.get(sessionID) ?? 0)
}

export function detachPlaytime() {
  void persistPlaytime()
  attached = undefined
}

export function forgetPlaytime(sessionID: string) {
  times.delete(sessionID)
  void write?.((draft) => {
    delete draft.sessions[sessionID]
  }).catch(() => {})
}

export function playtimeActivity() {
  lastActivity = Date.now()
  focused = true
}

export function playtimeBlur() {
  focused = false
}

export function playtimeTick() {
  const now = Date.now()
  const elapsed = now - lastTick
  lastTick = now
  const id = attached
  const active = id !== undefined && focused && now - lastActivity <= IDLE_MS && inRun()
  if (id !== undefined && active) {
    const slice = Math.max(0, Math.min(elapsed, SLICE_MS))
    pending.total += slice
    pending.session += slice
    times.set(id, (times.get(id) ?? 0) + slice)
    setTotalPlaytime((current) => current + slice)
    setSessionPlaytime((current) => current + slice)
  }
  if (counting && !active) void persistPlaytime()
  counting = active
  if (now - lastSave >= SAVE_MS) {
    lastSave = now
    void persistPlaytime()
  }
}

export function persistPlaytime(): Promise<void> {
  const { id, total, session } = pending
  pending = { id, total: 0, session: 0 }
  if (!write || (total === 0 && session === 0)) return Promise.resolve()
  return write((draft) => {
    draft.totalMs = (draft.totalMs ?? 0) + total
    if (id !== undefined && !deletedSessions.has(id)) {
      draft.sessions[id] = (draft.sessions[id] ?? 0) + session
    }
  }).catch(() => {
    pending.total += total
    if (pending.id === id) pending.session += session
  })
}
