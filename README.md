<p align="center">
  <img src="./logo-color.png" alt="balatro logo">
</p>

<p align="center"><i>Play Balatro in your terminal.</i></p>

`balatro` is a local, chat-style roguelike deckbuilder built on the
[opencode](https://github.com/sst/opencode) TUI. Runs happen inside normal sessions: the dealer
posts hand, shop, and settlement tables into the conversation, while the current run, Jokers,
consumables, and Tags stay visible in the sidebar and status bar.

Everything runs on your machine. There is no model, API key, or remote service involved.

<!-- <p align="center">
  <img src="./res/screen.png" alt="balatro gameplay screenshot" width="900">
</p> -->

<p align="center">
  <video src="./res/demo.mp4" alt="balatro gameplay demo" width="900" controls autoplay loop muted playsinline>
    <a href="./res/demo.mp4">Watch the gameplay demo</a>
  </video>
</p>

This is an early playable build. The run loop, economy, shop, Jokers, consumables, booster packs,
and save system work. The card pool is in place; of the original's eight stakes only White, Red,
and Blue are implemented, the Challenge Deck is missing, and some rule interactions are still
being filled in.

## Features

- Fifteen decks and three stakes, with deck and stake effects applied to each run.
- Small, Big, and Boss blinds, with skip Tags available on Small and Big blinds.
- Poker hand evaluation with Chip × Mult scoring and animated settlement tables.
- Jokers and Tarot / Planet / Spectral consumables, including reorder, use, and sell actions.
- A shop with cards, vouchers, booster packs, rerolls, and pack-opening flows.
- Per-session saves: one run per session, restored when you return to that session.
- Global session list, independent of the directory you start from.
- Theme-aware hand colors on the prompt border and sidebar hand-level dots.
- English and Simplified Chinese interfaces, switched at runtime from `/settings`.
- Card selector by default, with optional numbered card sequence input (`/play 1-4`, `/discard 1-2`, `/buy 1`) enabled from `/settings`.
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

Press `Enter` on the home screen, then pick a deck and a stake. The run starts in a new session
once the stake is chosen, so backing out leaves no empty session behind. Inside a run, the
`/balatro` command opens the game menu.

### Commands

| Command | Available | Action |
| --- | --- | --- |
| `/balatro` | Any time | Open the game menu: Continue Run, New Run, Help, Abandon Run. On the home screen it starts a new game instead |
| `/play` | Playing | Open the card selector to play 1–5 cards |
| `/discard` | Playing | Open the card selector to discard 1–5 cards |
| `/blinds` | Active run, before the run ends | View the blinds for the current Ante; select or skip while choosing a blind |
| `/buy` | Shop | Open the item selector |
| `/reroll` | Shop | Reroll the shop |
| `/next` | Shop / Blind select | Leave the shop, or reopen the blind dialog while choosing |
| `/jokers` | Active run before Game Over | Reorder or sell Jokers |
| `/consumables` | Active run before Game Over | Use or sell consumables |
| `/status` | Active run | View deck and stake, Ante and round, score, money, hands and discards, remaining deck cards, and play time |
| `/deck` | Active run | View every card in the deck, grouped by suit |
| `/endless` | Victory | Carry the won run into Endless Mode |

Commands that cannot act in the current state are hidden from slash completion and the command palette, so only usable entries are offered.

By default, `/play`, `/discard`, and `/buy` open their selector panels. Enable `Sequence input` in `/settings` (saved as `game.sequence_input` in `~/.config/balatro/cli.json`) to pass numbers directly after the command, such as `/play 1-4` or `/buy 1`, and enable previews under the composer while typing.

### Controls

- `Enter` confirms the focused item, or opens the deck picker on the home screen.
- `Shift+Tab` toggles hand sorting between rank and suit.
- In the card selector: `Tab`, `j` / `k`, and the arrow keys move between cards, `Shift+Tab` still
  toggles sorting, `Space` toggles a card, `Enter` confirms the primary action, `Ctrl+Enter`
  performs the alternate action, and `Esc` cancels. The footer shows the remaining keys for the
  current mode.
- Dialogs use arrow keys to move, `Enter` to confirm, and `Esc` to go back one screen: the deck
  and stake pickers return to the previous screen, other dialogs close.
- `Ctrl+N` switches to another game, `Ctrl+O` opens a recent game, and `Ctrl+P` opens the command
  palette; inside a run, `Ctrl+M` opens the game menu and `Ctrl+R` renames the game.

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
