import { parseSlashHead } from "../../../prompt/parse"
import { balatroStore, parseIndices } from "./store"

export function isPlayCommand(text: string) {
  const head = parseSlashHead(text)
  return head?.name === "play"
}

export function promptPlayHand(text: string, handSize: number): string | undefined {
  const head = parseSlashHead(text)
  if (head?.name !== "play") return
  const indices = parseIndices(head.arguments, handSize)
  if (!indices?.length) return
  const preview = balatroStore.preview(indices, "play")
  if ("error" in preview) return
  return preview.score?.name
}
