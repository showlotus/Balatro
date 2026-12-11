import { mergeRecords } from "./config"
import type { Info } from "./schema"

export const BALATRO_DEFAULTS: Info = {
  theme: { name: "opencode" },
  animations: true,
  keybinds: { "session.list": "ctrl+n", "session.first": "home,alt+home,kphome", "app.exit": "ctrl+c,ctrl+d" },
  session: { sidebar: "auto", scrollbar: true },
  tabs: { mode: "off" },
}

export function withBalatroDefaults(info: Info): Info {
  return mergeRecords(BALATRO_DEFAULTS, info) as Info
}
