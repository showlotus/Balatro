import { parseSlashHead } from "../../../prompt/parse"
import { balatroStore, parseIndices } from "./store"

export function isPlayCommand(text: string) {
  const head = parseSlashHead(text)
  return head?.name === "play" || head?.name === "balatro:play"
}

export function promptPlayHand(text: string, handSize: number): string | undefined {
  const head = parseSlashHead(text)
  if (!head || (head.name !== "play" && head.name !== "balatro:play")) return
  const indices = parseIndices(head.arguments, handSize)
  if (!indices?.length) return
  const preview = balatroStore.preview(indices, "play")
  if ("error" in preview) return
  return preview.score?.name
}
