<p></p>

<p align="center">
  <img src="./logo-color.png" alt="balatro logo">
</p>

<p align="center"><i>A Balatro-inspired deckbuilder that lives in your terminal.</i></p>

`balatro` is a local, chat-style roguelike deckbuilder built on the
[opencode](https://github.com/sst/opencode) TUI. Runs happen inside normal sessions: the dealer
posts hand, shop, and settlement tables into the conversation, while the current run, Jokers,
consumables, and Tags stay visible in the sidebar and status bar.

Everything runs on your machine. There is no model, API key, or remote service involved.

<p align="center">
  <img src="./res/screen.png" alt="balatro gameplay screenshot" width="900">
</p>

This is an early playable build. The run loop, economy, shop, Jokers, consumables, booster packs,
and save system work; the card pool and some rule interactions are still being filled in.

## Features

- Nine decks and three stakes, with deck and stake effects applied to each run.
- Small, Big, and Boss blinds, with skip Tags available on Small and Big blinds.
- Poker hand evaluation with Chip × Mult scoring and animated settlement tables.
- Jokers and Tarot / Planet / Spectral consumables, including reorder, use, and sell actions.
- A shop with cards, vouchers, booster packs, rerolls, and pack-opening flows.
- Per-session saves: one run per session, restored when you return to that session.
- Global session list, independent of the directory you start from.
- Theme-aware hand colors on the prompt border and sidebar hand-level dots.
- Command-only play: game actions are local slash commands and never sent to a model.

> The game is inspired by **Balatro**. This is an unofficial fan project and is not affiliated
> with Balatro's creators or publishers.

## Install

```bash
# run without installing
npx @showlotus/balatro

# or install globally (provides the `balatro` command)
npm install -g @showlotus/balatro
```

## Usage

```bash
balatro
```

Press `Enter` on the home screen to start a new run, then pick a deck and a stake. The `/balatro`
command opens the game menu at any time.

### Commands

| Command | Available | Action |
| --- | --- | --- |
| `/balatro` | Any time | Open the game menu: New Game, Continue, Help, Abandon |
| `/play` | Playing | Open the card selector to play 1–5 cards |
| `/discard` | Playing | Open the card selector to discard 1–5 cards |
| `/blinds` | Active run | View the blinds for the current Ante |
| `/buy` | Shop | Open the item selector |
| `/reroll` | Shop | Reroll the shop |
| `/next` | Shop / Blind select | Leave the shop, or reopen the blind dialog while choosing |
| `/jokers` | Active run, with at least one Joker | Reorder or sell Jokers |
| `/consumables` | Active run, with at least one consumable | Use or sell consumables |
| `/status` | Active run | View deck, stake, Ante, money, remaining cards, and vouchers |
| `/endless` | Victory | Carry the won run into Endless Mode |

Commands that cannot act in the current state are hidden from slash completion and the command palette, so only usable entries are offered.

### Controls

- `Enter` confirms the focused item or starts a new game.
- `Shift+Tab` toggles hand sorting between rank and suit.
- In the card selector: `←` / `→` move, `Tab` jumps to the next card, `Space` toggles a card,
  `Enter` confirms the primary action, `Ctrl+Enter` performs the alternate action, and `Esc`
  cancels. The footer always shows the exact keys for the current mode.
- Dialogs use arrow keys to move, `Enter` to confirm, and `Esc` to close.

## Saves and data

Each session stores one run locally. Leaving and reopening the session restores the hand, shop,
Jokers, consumables, Tags, and conversation history. Sessions are global rather than scoped to the
current directory.

Configuration lives under `~/.config/balatro`; local session state lives under the standard
`~/.local/state/balatro` directory.

## Platform support

Prebuilt binaries are published for every target below; npm installs the right one automatically.

| Platform | Architecture |
| -------- | ------------ |
| macOS | arm64 (Apple Silicon), x64 (Intel) |
| Linux (glibc) | arm64, x64 |
| Linux (musl) | arm64, x64 |
| Windows | x64 |

Windows on ARM runs the x64 build under emulation.

Installing on an unsupported platform fails with a clear
`balatro does not provide a binary for ...` message.

## Development

Requires [Bun](https://bun.sh).

```bash
bun install

# run the terminal app from source
cd packages/cli
bun run src/balatro.ts
```

Build, pack and publish live in `packages/cli/script/`:

```bash
cd packages/cli

# compile a standalone binary for the current platform
bun run script/build.ts --single --skip-install

# assemble npm tarballs into dist/npm
bun run script/pack.ts

# build + pack + publish to npm
bun run script/publish.ts
```

Releases are published by GitHub Actions when a `v*` tag is pushed (the tag must match the version
in the root `package.json`). To publish an alpha build locally:

```bash
bun run publish:alpha
```

The TUI is forked from opencode. The original Balatro interaction design notes live in
[BALATRO.md](BALATRO.md).

## License

[MIT](LICENSE)
