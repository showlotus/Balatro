import { createSignal } from "solid-js"

export const [activeSessionID, setActiveSessionID] = createSignal<string | undefined>(undefined)
export const deletedSessions = new Set<string>()
