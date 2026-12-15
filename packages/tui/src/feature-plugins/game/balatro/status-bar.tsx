import { createMemo, createSignal, onCleanup, onMount, Show } from "solid-js"
import { useConfig, useNewDesigns } from "../../../config"
import { usePromptRef } from "../../../context/prompt"
import { parseSlashHead } from "../../../prompt/parse"
import { useRoute } from "../../../context/route"
import { useTheme } from "../../../context/theme"
import { t } from "../../../i18n"
import { gameColors, moneyColor } from "./colors"
import { formatNumber } from "./formatter"
import { activeSessionID } from "./session"
import { balatroStore, cardLabel, limits, parseIndices } from "./store"

const SELECTION_COMMANDS: Record<string, "play" | "discard"> = {
  play: "play",
  discard: "discard",
}

/**
 * One-line tips on Home, mirroring the in-game tutorials the original shows.
 * They cycle in a fixed order; `{suit}` is the slot where the current suit
 * takes the place of the letter it replaces.
 */
const SUIT_SLOT = "{suit}"
const HOME_TIPS = [
  `Poker hands sc${SUIT_SLOT}re Chips × Mult`,
  `Beat each Blind bef${SUIT_SLOT}re your Hands run out`,
  `Skip a Blind t${SUIT_SLOT} get a Tag`,
  `Jokers trigger left t${SUIT_SLOT} right`,
  `Beat the B${SUIT_SLOT}ss to raise the Ante`,
  `Steel cards multiply Mult when h${SUIT_SLOT}lding`,
  `Glass cards sc${SUIT_SLOT}re X2 Mult but may shatter`,
  `$1 Interest f${SUIT_SLOT}r $5 held`,
  `Vouchers restock after a B${SUIT_SLOT}ss Blind`,
  `Every sh${SUIT_SLOT}p holds two Booster Packs`,
]

const TIP_INTERVAL = 5000
const TYPE_INTERVAL = 28
const SUITS = ["♠", "♥", "♣", "♦"] as const

/**
 * Types the current tip out one character at a time, then holds the finished
 * line for the rest of the cycle. The timer only runs while Home is on screen.
 */
function useHomeTips(active: () => boolean) {
  const [index, setIndex] = createSignal(0)
  const [typed, setTyped] = createSignal(0)
  const tip = createMemo(() => t(HOME_TIPS[index() % HOME_TIPS.length]!).split(SUIT_SLOT))
  // The suit advances in step with the tip, so both cycle in a fixed order.
  const suit = createMemo(() => SUITS[index() % SUITS.length]!)
  const length = createMemo(() => tip().reduce((sum, part) => sum + part.length, 0) + tip().length - 1)
  const parts = createMemo(() => {
    let left = typed()
    const out: (string | null)[] = []
    for (const segment of tip()) {
      if (left <= 0) break
      out.push(segment.slice(0, left))
      left -= segment.length
      if (left <= 0) break
      // The slot itself takes one character, same as the letter it replaces.
      out.push(null)
      left -= 1
    }
    return out
  })

  onMount(() => {
    const typing = setInterval(() => {
      if (!active()) return
      // Hold the finished line once every character is out.
      if (typed() >= length()) return
      setTyped((current) => current + 1)
    }, TYPE_INTERVAL)
    const rotating = setInterval(() => {
      if (!active()) return
      setIndex((current) => current + 1)
      setTyped(0)
    }, TIP_INTERVAL)
    onCleanup(() => {
      clearInterval(typing)
      clearInterval(rotating)
    })
  })

  return { tip: parts, suit }
}

export function BalatroStatusBar(props: { sessionID?: string }) {
  const theme = useTheme()
  const route = useRoute()
  const state = balatroStore.state
  const newDesigns = useNewDesigns()
  const { tip: homeTip, suit: homeSuit } = useHomeTips(() => route.data.type === "home")
  const homeColors = () => gameColors(theme, newDesigns())
  const suitColor = () => (homeSuit() === "♥" || homeSuit() === "♦" ? homeColors().red : homeColors().black)
  const summary = () => {
    const jokerNames =
      state.jokers.length > 0
        ? state.jokers.map((j, i) => `${i + 1}. ${t(j.name)}`).join(" · ")
        : t("None")
    const consumableNames =
      state.consumables.length > 0
        ? state.consumables.map((c, i) => `${i + 1}. ${t(c.name)}`).join(" · ")
        : t("None")
    const jokers = t("Jokers ({{count}}/{{max}}): {{names}}", {
      count: state.jokers.length,
      max: limits().jokerSlots,
      names: jokerNames,
    })
    const consumables = t("Consumables ({{count}}/{{max}}): {{names}}", {
      count: state.consumables.length,
      max: limits().consumableSlots,
      names: consumableNames,
    })
    return `${jokers}  |  ${consumables}`
  }

  const blinds = () => {
    if (state.phase !== "blinds") return
    const blind = state.blinds[state.currentBlindIndex]
    if (!blind) return
    return t("Ante {{ante}}/{{max}} · {{blind}} · Target {{target}} · /blinds to choose", {
      ante: state.ante,
      max: state.maxAnte,
      blind: t(blind.name),
      target: formatNumber(blind.target),
    })
  }

  return (
    <>
      <Show when={route.data.type === "home"}>
        <box flexShrink={1} minWidth={0}>
          <text fg={theme.text.muted} wrapMode="none">
            {homeTip().map((part) =>
              part === null ? <span style={{ fg: suitColor() }}>{homeSuit()}</span> : part,
            )}
          </text>
        </box>
      </Show>
      <Show when={route.data.type !== "home" && props.sessionID !== undefined && activeSessionID() === props.sessionID && balatroStore.isActive()}>
        <box flexShrink={blinds() ? 0 : 1} minWidth={0}>
          <text fg={blinds() ? theme.text.base : theme.text.muted} wrapMode="none">
            {blinds() ?? summary()}
          </text>
        </box>
      </Show>
    </>
  )
}

export function BalatroPromptInfo() {
  const theme = useTheme()
  const newDesigns = useNewDesigns()
  const config = useConfig()
  const prompt = usePromptRef()
  const route = useRoute()
  const state = balatroStore.state
  const sequenceInput = () => config.data.game?.sequence_input === true
  const colors = () => gameColors(theme, newDesigns())
  const [ready, setReady] = createSignal(false)
  onMount(() => setReady(true))
  const sessionID = () => (route.data.type === "session" ? route.data.sessionID : undefined)

  const hint = createMemo(() => {
    if (!ready() || state.phase !== "playing") return
    const head = parseSlashHead(prompt.current?.current.text ?? "")
    const verb = head ? SELECTION_COMMANDS[head.name] : undefined
    if (!head || !verb) return
    if (!sequenceInput()) {
      if (head.arguments.trim() !== "") return
      return {
        text: t("Up to 5 cards · Enter opens the card selector"),
        error: false,
      }
    }
    const indices = parseIndices(head.arguments, state.hand.length)
    if (indices === undefined) return { text: t("Usage: /{{command}} 1 2 3", { command: head.name }), error: true }
    if (indices.length === 0)
      return {
        text: t("Up to 5 cards · Enter opens the card selector"),
        error: false,
      }
    const preview = balatroStore.preview(indices, verb)
    if ("error" in preview) return { text: t(String(preview.error)), error: true }
    const cards = preview.cards.map(cardLabel).join(" ")
    if (!preview.score) {
      return {
        text: t("Discard {{cards}} · {{left}}/{{max}} left", {
          cards,
          left: state.discardsLeft - 1,
          max: limits().roundDiscards,
        }),
        error: false,
      }
    }
    const { name, totalChips, totalMult, gained } = preview.score
    return {
      text: t("Play {{cards}} · {{hand}} · {{chips}} × {{mult}} = +{{score}}", {
        cards,
        hand: t(String(name)),
        chips: formatNumber(totalChips),
        mult: formatNumber(totalMult),
        score: formatNumber(gained),
      }),
      error: false,
    }
  })

  const round = () => {
    const blind = state.blinds[state.currentBlindIndex]
    const ante = t("Ante {{ante}}/{{max}}", { ante: state.ante, max: state.maxAnte })
    const stats = {
      ante,
      handsLeft: state.handsLeft,
      maxHands: limits().roundHands,
      discardsLeft: state.discardsLeft,
      maxDiscards: limits().roundDiscards,
      score: formatNumber(state.score),
      target: formatNumber(state.targetScore),
      money: state.money,
    }
    switch (state.phase) {
      case "playing":
        return blind
          ? t(
              "{{ante}} · {{blind}} · Hands {{handsLeft}}/{{maxHands}} · Discards {{discardsLeft}}/{{maxDiscards}} · {{score}}/{{target}} · ${{money}}",
              { ...stats, blind: t(blind.name) },
            )
          : t(
              "{{ante}} · Hands {{handsLeft}}/{{maxHands}} · Discards {{discardsLeft}}/{{maxDiscards}} · {{score}}/{{target}} · ${{money}}",
              stats,
            )
      case "blinds":
        return blind
          ? t("{{ante}} · {{blind}} · Target {{target}}", {
              ante,
              blind: t(blind.name),
              target: formatNumber(blind.target),
            })
          : ante
      case "shop":
        return t("{{ante}} · Shop · ${{money}}", stats)
      case "pack":
        return state.activePack
          ? t("{{ante}} · Pack: {{name}}", { ante, name: t(state.activePack.name) })
          : t("{{ante}} · Pack", stats)
      case "gameover":
        return t("{{ante}} · Game Over", stats)
      case "victory":
        return t("{{ante}} · Victory", stats)
      default:
        return undefined
    }
  }

  const line = () => {
    const current = hint()
    if (current) return { node: withMoney(current.text ?? ""), error: current.error }
    const summary = round()
    if (summary) return { node: withStats(summary), error: false }
    return undefined
  }

  const withMoney = (text: string) =>
    text.split(/(\$[\d,]+)/g).map((part, index) =>
      index % 2 === 1 ? <span style={{ fg: moneyColor(theme) }}>{part}</span> : part,
    )

  const gold = (text: string) => <span style={{ fg: colors().money }}>{text}</span>
  const target = (text: string) => <span style={{ fg: colors().target }}>{text}</span>
  const blue = (text: string) => <span style={{ fg: colors().chips }}>{text}</span>
  const slash = (text: string) => <span style={{ fg: colors().slash }}>{text}</span>

  const withStats = (text: string) => {
    const label = (word: string) => `${t(word)} `
    return text.split(" · ").map((part, index) => {
      const separator = index > 0 ? " · " : ""
      if (part.startsWith(label("Ante"))) return [separator, gold(part)]
      if (part.startsWith(label("Hands"))) return [separator, blue(part)]
      if (part.startsWith(label("Discards")) || part.startsWith(label("Target")))
        return [separator, target(part)]
      const ratio = part.match(/^([\d,.]+[KMBT]?)(\/.+)$/)
      if (ratio)
        return [
          separator,
          <span style={{ fg: colors().score }}>{ratio[1]}</span>,
          slash("/"),
          target(ratio[2].slice(1)),
        ]
      if (part.startsWith("$")) return [separator, gold(part)]
      return [separator, part]
    })
  }

  return (
    <Show when={sessionID() !== undefined && activeSessionID() === sessionID() ? line() : undefined}>
      {(current) => (
        <text
          flexShrink={0}
          wrapMode="none"
          fg={current().error ? theme.text.feedback.warning.base : theme.text.muted}
        >
          {current().node}
        </text>
      )}
    </Show>
  )
}
