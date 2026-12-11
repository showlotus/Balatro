import { TextAttributes, type BorderSides, type MarkdownOptions, type RGBA } from "@opentui/core"
import { useRenderer } from "@opentui/solid"
import { For, Show, createMemo } from "solid-js"
import { useNewDesigns } from "../../../config"
import { useLocal } from "../../../context/local"
import { useTheme, useThemes } from "../../../context/theme"
import { language, localizeText, t } from "../../../i18n"
import { EmptyBorder, SplitBorder } from "../../../ui/border"
import { GAME_COLORS_FILTER, colorizeText, createGameHook, gameColors, moneyColor } from "./colors"
import { formatHandMessage, formatShopMessage } from "./formatter"
import { renderGameTable } from "./game-table"
import { activeSessionID } from "./session"
import { balatroStore } from "./store"
import type { GameMessage } from "./types"

const DOUBLE_RULE = { ...EmptyBorder, horizontal: "═" }
const HEAVY_FRAME = {
  ...EmptyBorder,
  topLeft: "┏",
  topRight: "┓",
  bottomLeft: "┗",
  bottomRight: "┛",
  horizontal: "━",
  vertical: "┃",
}

type Frame = {
  color: RGBA
  border: BorderSides[]
  chars?: typeof EmptyBorder
  title?: boolean
  header?: string
}

function TranscriptDivider(props: { title?: string }) {
  const theme = useTheme()
  return (
    <box width="100%" flexDirection="row" alignItems="center">
      <box border={["top"]} borderColor={theme.border.base} flexGrow={1} />
      <box paddingLeft={1} paddingRight={1}>
        <text fg={theme.text.muted} wrapMode="none">
          {props.title ?? ""}
        </text>
      </box>
      <box border={["top"]} borderColor={theme.border.base} flexGrow={1} />
    </box>
  )
}

export function BalatroTranscript(props: { sessionID: string }) {
  const theme = useTheme()
  const local = useLocal()
  const { currentSyntax } = useThemes()
  const renderer = useRenderer()
  const newDesigns = useNewDesigns()
  const state = balatroStore.state
  const colors = () => gameColors(theme, newDesigns())
  const hook = createGameHook(colors)
  const table: MarkdownOptions["renderBlock"] = (block) => renderGameTable(block, renderer, theme, colors)
  const latestHandID = createMemo(() => {
    for (let index = state.messages.length - 1; index >= 0; index--) {
      const message = state.messages[index]
      if (message?.kind === "hand") return message.id
    }
    return undefined
  })
  const latestShopID = createMemo(() => {
    for (let index = state.messages.length - 1; index >= 0; index--) {
      const message = state.messages[index]
      if (message?.kind === "shop") return message.id
    }
    return undefined
  })

  const frame = (message: GameMessage): Frame | undefined => {
    switch (message.kind) {
      case "shop":
        return { color: moneyColor(theme), border: ["top", "bottom"], header: t("Shop") }
      case "defeat":
        return { color: moneyColor(theme), border: ["top", "bottom"], chars: DOUBLE_RULE, title: true }
      case "victory":
        return {
          color: theme.text.feedback.success.base,
          border: ["top", "bottom"],
          chars: DOUBLE_RULE,
          title: true,
        }
      case "gameover":
        return {
          color: theme.text.feedback.error.base,
          border: ["top", "bottom", "left", "right"],
          chars: HEAVY_FRAME,
          title: true,
        }
      default:
        return undefined
    }
  }

  return (
    <Show when={activeSessionID() === props.sessionID && state.messages.length > 0}>
      <box flexShrink={0} gap={1} marginTop={1}>
        <For each={state.messages}>
          {(msg) => {
            if (msg.kind === "divider") return <TranscriptDivider title={localizeText(msg.title ?? "", language())} />
            const style = () => frame(msg)
            const framed = () => style() !== undefined
            const accent = () => style()?.color
            const user = msg.role === "user"
            const text = createMemo(() => localizeText(msg.markdown, language()))
            const content = () => {
              if (msg.kind === "shop") {
                const selection = state.cardSelect
                if (selection?.mode === "buy" && msg.id === latestShopID()) {
                  return formatShopMessage(state, {
                    cursor: selection.cursor,
                    selectedIds: new Set(selection.selectedIds),
                  })
                }
                return text().replace(/^\*\*Shop\*\* · /, "")
              }
              if (msg.kind === "hand" && msg.id === latestHandID()) {
                const selection = state.cardSelect
                if (selection && selection.mode !== "buy") {
                  return formatHandMessage(state, state.hand, {
                    cursor: selection.cursor,
                    selectedIds: new Set(selection.selectedIds),
                  })
                }
              }
              return text()
            }
            return (
              <box
                flexShrink={0}
                width={framed() ? "100%" : undefined}
                {...(user ? SplitBorder : {})}
                border={style()?.border ?? (user ? ["left"] : undefined)}
                borderColor={accent() ?? (user ? local.agent.color(local.agent.current()?.id ?? "") : undefined)}
                customBorderChars={style()?.chars}
                backgroundColor={framed() || user ? theme.background.raised.base : undefined}
                paddingLeft={framed() || user ? 2 : 1}
                paddingRight={framed() || user ? 2 : 1}
                paddingTop={framed() || user ? 1 : undefined}
                paddingBottom={framed() || user ? 1 : undefined}
                gap={framed() ? 1 : undefined}
              >
                <Show when={style()?.header}>
                  <text fg={accent()} attributes={TextAttributes.BOLD}>
                    {style()?.header}
                  </text>
                </Show>
                <Show when={style()?.title && msg.title}>
                  <text fg={accent()} attributes={TextAttributes.BOLD} textAlign="center" width="100%">
                    {localizeText(msg.title ?? "", language())}
                  </text>
                </Show>
                <Show
                  when={msg.role === "dealer"}
                  fallback={
                    <text fg={theme.text.base} wrapMode="word">
                      <For each={colorizeText(text(), colors()).chunks}>
                          {(chunk) => <span style={{ fg: chunk.fg }}>{chunk.text}</span>}
                        </For>
                      </text>
                  }
                >
                <markdown
                  content={content()}
                  syntaxStyle={currentSyntax()}
                  conceal
                  streaming={msg.streaming === true}
                  inlineHook={hook}
                  inlineHookFilter={GAME_COLORS_FILTER}
                  renderBlock={table}
                />
                </Show>
              </box>
            )
          }}
        </For>
      </box>
    </Show>
  )
}
