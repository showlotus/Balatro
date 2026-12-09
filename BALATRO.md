# Balatro 交互设计

> 状态：交互设计已定稿。对局流程已可完整跑通，规则层仍在用占位实现。
> 更新：2026-12-07

本文记录三类内容：**已确认**的结论、**提案**（已给出设计但未经确认）、**待确认**事项。名称与效果取自原版的本地化数据（ns2250225/Balatro 仓库的 `assets/data/loc_en.json`）。

## 1. 已确认的结论

1. **目标**：在 dsterm 的对话流里以聊天方式玩小丑牌。界面精简，适配 dsterm 现有的对话界面（气泡、对话框、输入框），不做全屏 TUI 游戏。
2. **输入**：玩家的动作全部通过内置斜杠命令触发。命令在本地执行，不发送给模型。
3. **展示**：游戏的展示内容统一用 Markdown 格式，由 dsterm 自带的 Markdown 渲染器显示。
4. **文案**：界面文案统一使用英文，不做中文展示。
5. **配色**：花色默认两色。Clubs 和 Spades 为黑色，Hearts 和 Diamonds 为红色。
6. **入口**：`/balatro` 菜单有四个选项：New Game、Continue、Help、Abandon。
7. **开局流程**：New Game → 选择牌组 → 为所选牌组选择挑战等级 → 进入游戏。
8. **手牌**：进入游戏后在对话流中以纵向表格展示当前手牌（每张牌一行，完整展示多效果介绍）；支持按点数（从大到小）或按花色（黑桃、红桃、梅花、方块，组内从大到小）排序，并提供单键快捷键 `tab`（输入框为空、无补全与弹窗时生效）快速切换。
9. **工作顺序**：先梳理清楚每个功能的触发动作与流转，再用假数据搭交互骨架，最后接入游戏逻辑。当前处于第二步。
10. **落地位置**：Balatro 仓库。早期在 dsterm 仓库的 `feat/balatro` 分支上开发，2026-12-04 起以独立的 Balatro 仓库为准。
11. **选牌**：支持在命令里直接写序号，也支持 question 式的多选。序号支持区间和混排，重叠取合集，超过 5 张拦下。详见 6.2。
12. **命令命名与 Agent 作用域**：独立版只有一个 `Balatro` Agent（`id: "balatro"`）。命令作用域仅放行游戏命令（屏蔽其他内置斜杠命令与命令面板噪音），命令名一律不带前缀（`/play`、`/discard`、`/jokers`、`/consumables`、`/status`、`/buy`、`/reroll`、`/next`、`/blinds` 等），`/balatro` 作为菜单入口单独保留。作用域内输入未知 `/xxx` 拦截并弹 `Unknown balatro command`。
13. **盲注选择**：用弹窗展示当前 Ante 的三个盲注，回合结束时自动打开，也可以用命令手动打开查看。列表按盲注分组，每个盲注下方是 Select 和 Skip。
14. **Boss Blind 不可跳过**：这是本项目自己的规则，原版可以跳过。
15. **跳过的奖励**：选择跳过时，要能看到会拿到的 Tag 的内容。
16. **已拿到的 Tag**：只展示在 sidebar 里（`sidebar.content` 槽位），不放进 status bar。
17. **常驻展示分工**：底部 status 栏（`prompt.footer.status`）单行展示小丑牌的数量与名称以及消耗牌的数量；sidebar（`sidebar.content`）分区块展示小丑牌详情、消耗牌详情、已拿到的 Tags 与牌型等级（各区块支持折叠，无内容时隐藏）。
18. **小丑牌管理**：只保留 `/jokers` 打开小丑牌列表弹窗，在弹窗内支持直接移动顺序和售出，不单独提供移动/售出的命令行快捷方式；售出需二次确认（连按两次快捷键，`Press <key> again to confirm`）。
19. **牌型等级**：展示在 sidebar 中（`sidebar.content` 槽位，支持折叠），列出各牌型等级、基础 Chips × Mult 与打出次数，不单独设 `/hands` 弹窗。
20. **商店**：打败盲注后自动结算，随后在对话流里发一条商店气泡（Markdown 表格），不再保留 `/cashout` 一步，也不提供手动打开商店的命令（无 `/shop`）。购买、重掷（Reroll）、进入下一轮都用命令：`/buy <序号>`、`/reroll`、`/next`；`/buy` 不带序号时打开购买面板。详见 7.1。
21. **补牌**：出牌或弃牌后，本轮未结束就自动从牌库补抽到手牌上限，并发最新的手牌气泡。详见 6.3。
22. **手牌状态**：当前手牌数与上限、剩余出牌和弃牌次数放在手牌气泡的表格下方，不重复放到常驻区域。详见 5.4。
23. **开卡包**：买下卡包后打开开卡包弹窗，选满或跳过后关闭弹窗，回到对话流里的商店气泡；Arcana / Spectral 包在弹窗顶部紧凑展示从牌堆抽出的临时手牌，选定需目标牌的消耗牌后原地切到临时手牌多选界面。详见 7.2。
24. **消耗牌管理**：只保留 `/consumables` 打开消耗牌列表弹窗，支持 `enter` 使用（需目标牌时切到 6.2 选牌界面）和 `backspace` / `delete` 二次确认售出，不单独提供使用/售出的命令行快捷方式。详见 7.4。
25. **开局弹窗**：`/balatro` 菜单、Choose Deck、Stake 统一使用列表对话框（`DialogSelect`）。
26. **无存档菜单**：没有存档时，隐藏 Continue 和 Abandon，只显示 New Game 和 Help。
27. **首批范围**：首批实现无依赖的 9 个牌组，挑战等级实现 White、Red、Blue Stake，其余随对应系统补齐。
28. **术语**：挑战等级在英文界面沿用原版 `Stake`。

## 2. 计划中的实现结构（提案）

- 以内置 feature plugin 的形式实现，代码放在 `packages/tui/src/feature-plugins/game/`，在 `plugin/builtins.ts` 注册。
- 所有游戏命令都声明 `arguments: true`，包括没有参数的命令，这样才能在本地执行。
- 游戏状态保存在 TUI 本地，不依赖 service。
- 存档：整个游戏状态去掉运行时字段（揭示动画、选牌面板）后，经插件 API 的 `context.storage` 存成本地 JSON，包含对话流里的游戏气泡。状态变化后的下一轮事件循环写入，同一轮里的多次变化合并成一次；揭示动画播放中不写，结束后写一次。
- 宿主侧的改动：
  - `routes/session/rows.ts` 把本地游戏消息并入对话流。
  - `routes/session/index.tsx` 增加游戏消息的渲染分支，并在输入框区域加一个分支来显示选牌面板，见 6.2。
  - `component/prompt/index.tsx` 在 `submitInner` 里加兜底：以 `/balatro` 开头又匹配不上命令的输入不发送，只弹 `Unknown Balatro command`。
- 游戏逻辑只产出状态和 Markdown 字符串，界面不含任何规则。

## 3. 已核实的事实

以下来自阅读 dsterm v0.2.0（TUI 与上游 opencode v2.4.3 一致）的源码，尚未实机运行验证。

| 事实 | 位置 |
|---|---|
| 带参数的斜杠命令在本地执行 `run(args)` 后直接返回，不调用 `session.prompt` 或 `session.command` | `packages/tui/src/component/prompt/index.tsx` 的 `submitInner` |
| 对话流里，插件能产生的内容只有用户气泡（纯文本）和通知行；富文本渲染只挂在助手消息上。游戏气泡需要宿主改动 | `routes/session/index.tsx`、`routes/session/message-parts.tsx` |
| `<markdown>` 的 `inlineHook` 可以给段落、标题、表格单元格里的文字片段设置颜色；`inlineHookFilter` 可限定只处理包含指定字符串的块 | `@opentui/core` 0.9.9 的 `Markdown.d.ts`，用例见 `ui/session-link.ts` |
| 可复用的宿主组件：`DialogSelect`、`DialogLayout`、`DialogHeader`、`DialogFooter`。可用的槽位：`session.composer.top`、`prompt.footer.status` | `packages/tui/src/ui/`、`plugin/context.tsx` |
| 默认键位里 `alt+` 组合只占用了 `alt+up` 和 `alt+down`；`tab` 仅在补全弹窗时绑定 `prompt.autocomplete.complete`，输入框为空且无补全/弹窗时未被占用 | `config/keybind.ts` |
| dsterm 的 service 是内存实现，`/synthetic` 是空实现，没有服务端插件机制 | `packages/service/src/server.ts` |
| question 表单（`FormPrompt`）出现时替换输入框显示。多选的按键是 `↑↓` 或 `jk` 移动、`return` 和 `space` 切换、`1`–`9` 切换第 N 项、`tab` 或 `→` 进入确认页后 `return` 提交、`esc` 取消。组件绑定表单队列和回复流程，游戏不能直接挂载 | `packages/tui/src/routes/session/form.tsx`、`packages/tui/src/routes/session/index.tsx` |
| dsterm 内置 46 个斜杠命令，没有以 `balatro` 开头的，但 `/status` 和 `/new` 已被占用。`parseSlashHead` 把第一个空白之前的整段当作命令名，冒号可用。斜杠补全按名称和描述模糊匹配，最多显示 10 条。`submitInner` 只对声明了 `arguments: true` 的命令本地执行，命令名是大小写敏感的精确匹配 | `packages/tui/src/prompt/parse.ts`、`packages/tui/src/component/prompt/` 下的 `index.tsx` 和 `autocomplete.tsx` |
| 宿主的列表对话框（`DialogSelect`）支持按 `category` 分组，小标题是一个字符串。每行可以带右侧文字和额外的小字行。标成 `disabled` 的选项会被从列表里过滤掉，不会只是变暗 | `packages/tui/src/ui/dialog-select.tsx` |
| dsterm 的 sidebar 有 `sidebar.content` 和 `sidebar.footer` 两个槽位可供插件使用；固定宽 46 列（内容区约 41 列），`session.sidebar` 默认 `auto`，仅在可用宽度 > 120 列时常驻显示，窄终端需 `<leader>b`（默认 `ctrl+x b`）以覆盖层打开 | `packages/plugin/src/tui/context.ts`、`packages/tui/src/ui/layout.ts`、`packages/tui/src/component/session-frame.tsx` |
| 列表对话框支持弹窗级的单键动作（`actions`，`selection: "none"` 时显示在底部按键提示里）和额外的按键绑定（`bindings`），每行可以用 `fg` 单独设颜色。把 `renderFilter` 设为 `false` 可以隐藏搜索框，隐藏后列表显示全部未标 `disabled` 的选项。插件的对话框接口 `show(render, onClose)` 是替换当前内容，所以弹窗可以不关、原地更新 | `packages/tui/src/ui/dialog-select.tsx`、`packages/tui/src/plugin/api.tsx` |

已知风险：

- `alt+` 组合在 macOS 上需要终端开启「将 Option 键作为 Meta 键」。
- `♠♥♦♣` 属于宽度不确定的字符，在某些终端里按两格渲染。Markdown 表格的列宽由渲染器计算，不受影响。
- 对话流设成 raw 模式时，游戏气泡会显示 Markdown 源码，与助手消息的行为一致。
- 窄终端（可用宽度 ≤ 120 列）默认不显示 sidebar，需要按 `<leader>b`（默认 `ctrl+x b`）临时展开查看已持有的 Tag。
- sidebar 以覆盖层打开时，会话层把 `escape` 和 `ctrl+c` 绑定到 Close sidebar，优先级是 10；游戏弹窗也用 `esc` 关闭。两者谁先触发需要实机验证，必要时让游戏弹窗在覆盖层打开时改用别的关闭键。

## 4. 整体流程草案（提案，待逐段确认）

界面状态：Not started → Blind select → Playing → Shop → 回到 Blind select。打败盲注后自动结算，没有单独的 Cash out 状态。

通用约定：

- 有结果的操作在对话流写入回显玩家的命令，以及一条或多条游戏气泡。只查看或中途取消的操作不写。
- 对话框通用键：`↑↓` 选择，`enter` 确认，`esc` 返回或关闭。
- 条件不满足时只弹一条提示，不改变任何状态。
- 揭示动画：出战时手牌气泡逐张出现；出牌结果和结算气泡的正文逐字出现、表格逐行出现，结算气泡揭完后停留片刻再发后续气泡。揭示期间输入框禁用，出牌、弃牌、选牌和排序快捷键不响应。弃牌、跳过、购买等其余气泡直接出现，不做揭示。

命令名统一用英文，不带前缀，在各段设计时确定。第二段见第 6 节，第三段（商店、卡包、小丑牌、消耗牌、通关）见第 7 节。

## 5. 第一段：入口 → 牌组 → 挑战等级 → 手牌

### 5.1 `/balatro` 菜单

已确认：四个选项 New Game、Continue、Help、Abandon。

提案：

- `/balatro` 打开菜单。菜单是唯一的游戏入口，不另设 New、Continue、Help、Abandon 的快捷命令。
- `↑↓` 选择，`enter` 确认，`esc` 关闭。有存档时光标默认在 Continue，否则在 New Game。

| 选项 | 有存档时 | 没有存档时 |
|---|---|---|
| New Game | 先确认 `Starting a new run abandons your current progress`，确认后进入 Choose Deck | 直接进入 Choose Deck |
| Continue | 回到存档状态：Blind select 时打开盲注弹窗，Playing 时重发手牌气泡，Shop 时不需要额外动作 | 隐藏 |
| Help | 打开说明对话框，`esc` 返回菜单 | 同左 |
| Abandon | 确认 `Abandon this run? Your save will be deleted`，确认后删除存档，对话流写 `Run abandoned` | 隐藏 |

### 5.2 选择牌组

已确认：New Game 之后选择牌组，每个牌组可以选择挑战等级。

提案：opencode 样式的列表对话框，标题 `Choose Deck`。光标所在的牌组在下方显示效果。`enter` 进入挑战等级，`esc` 返回菜单。

原版共 15 个牌组。「依赖」指效果牵涉的其他系统，决定哪些可以先做：

| Deck | Effect | Depends on |
|---|---|---|
| Red Deck | +1 discard every round | 无 |
| Blue Deck | +1 hand every round | 无 |
| Yellow Deck | Start with extra $10 | 无 |
| Black Deck | +1 Joker slot, -1 hand every round | 无 |
| Checkered Deck | Start with 26 Spades and 26 Hearts in deck | 无 |
| Abandoned Deck | Start with no Face Cards in your deck | 无 |
| Erratic Deck | All Ranks and Suits in deck are randomized | 无 |
| Painted Deck | +2 hand size, +2 Joker slots | 无 |
| Zodiac Deck | Start with 3 Jokers | 无 |
| Green Deck | $2 per remaining Hand and $1 per remaining Discard at end of round; no Interest | 结算 |
| Plasma Deck | Balance Chips and Mult when scoring; larger Blind size | Scoring |
| Anaglyph Deck | Gain a Double Tag after each Boss Blind | Tags |
| Ghost Deck | Spectral cards may appear in shop; start with a Hex card | Spectral |
| Magic Deck | Start with a voucher and 2 copies of a Tarot card | Vouchers |
| Nebula Deck | Start with a voucher; -1 consumable slot | Vouchers |

### 5.3 选择挑战等级

已确认：每个牌组可以选择挑战等级。

提案：列表对话框，标题 `Stake · Red Deck`。光标所在的等级在下方显示效果，高等级同时列出叠加的低等级效果。`enter` 开始游戏，`esc` 返回牌组列表。英文沿用原版的叫法 Stake。

原版共 8 个等级，高等级会叠加之前所有等级的效果：

| Stake | 新增效果 |
|---|---|
| White Stake | Base difficulty |
| Red Stake | Small Blind gives no reward money |
| Green Stake | Required score scales faster for each Ante |
| Black Stake | Shop can have Eternal Jokers (can't be sold or destroyed) |
| Blue Stake | -1 discard |
| Purple Stake | Required score scales even faster than Green |
| Orange Stake | Shop can have Perishable Jokers (debuffed after 5 rounds) |
| Gold Stake | Shop can have Rental Jokers (costs $3 per round) |

首批只实现 White、Red、Blue Stake。已实现的效果与原版一致：Red Stake 的 Small Blind 不给奖励金，Blue Stake 减 1 次弃牌。

### 5.4 手牌展示

已确认：

- 选完等级后进入游戏，在对话流中展示当前手牌。
- 支持按点数或按花色排序。
- 提供一个排序快捷键。
- 能查看每张牌的能力。

提案：选完等级后先写入 `New run` 气泡，随后打开盲注弹窗（见 6.1）。出战后写入手牌气泡。

```markdown
**New run** · Red Deck · White Stake

> Red Deck: +1 discard every round

*Shortcuts: `tab` sort · `/balatro` menu*
```

```markdown
**Hand** · 8 / 8 · sorted by rank

| # | Card | Chips | Effects |
|---|---|---|---|
| 1 | A♠ | 11 | Bonus Card (+30 Chips) · Gold Seal (earn $3 when scored) |
| 2 | A♥ | 11 |  |
| 3 | K♦ | 10 | Glass Card (×2 Mult, 1 in 4 chance to break) · Polychrome (×1.5 Mult) |
| 4 | Q♣ | 10 |  |
| 5 | J♣ | 10 |  |
| 6 | 9♦ | 9 |  |
| 7 | 4♠ | 4 |  |
| 8 | 2♥ | 2 |  |

*Ante 1 · Small Blind · Score 0 / 300 · Hand 8/8 · Hands 4 · Discards 3 · $4*
```

Markdown 元素的用法：

| 用途 | 元素 |
|---|---|
| 气泡标题 | 加粗一行，例如 `**Hand** · 8 cards · sorted by rank` |
| 手牌、结算、帮助 | 表格 |
| 牌组、等级、小丑牌的效果 | 引用块 |
| 按键和命令 | 行内代码 |
| 提示行 | 斜体 |

不使用 `#` 标题，因为它在 opencode 里字号很大，气泡会显得臃肿。

手牌气泡的规则：

- **排序（已确认）**：rank 从大到小；suit 按黑桃（♠ Spades）、红桃（♥ Hearts）、梅花（♣ Clubs）、方块（♦ Diamonds）分组，组内从大到小。排序方式记在存档里。
- **写入时机**：出战、Continue、之后每次手牌变化，都在对话流末尾追加一条新气泡，旧气泡是快照。按快捷键切换排序时，只更新最新一条手牌气泡。
- **多效果展示（已确认）**：纵向表格每张牌占一行，`Effects` 列完整列出该牌的所有 Enhancement、Edition、Seal 及 Debuffed 说明，用 `·` 分隔。

### 5.5 快捷键

| 快捷键 | 作用 | 生效条件 | 对应命令 |
|---|---|---|---|
| `tab` | 在 rank 和 suit 排序间快速切换，原地更新最新手牌气泡并弹提示 | 有进行中的游戏，且输入框为空、无补全菜单、无弹窗/选牌面板 | 无（只保留快捷键） |

平时按键行为不变（输入斜杠命令时 `tab` 照常补全，选牌面板里 `tab` 照常提交）。

### 5.6 花色配色

已确认：默认两色，Clubs 和 Spades 为黑色，Hearts 和 Diamonds 为红色。

提案（实现方式）：

| 花色 | 颜色 | 实现方式 |
|---|---|---|
| ♣ Clubs、♠ Spades | 黑色 | 不覆盖颜色，使用主题的默认文字色 |
| ♥ Hearts、♦ Diamonds | 红色 | 使用主题自带的红色 |

- 游戏逻辑仍然输出纯 Markdown，着色由展示层通过 `<markdown>` 的 `inlineHook` 完成，过滤条件只留 `♥` 和 `♦`。
- 「黑色」不使用纯黑，避免在深色主题下看不见。
- 红色取主题自带的颜色，浅色、深色、自定义主题都自动适配。

## 6. 第二段：对局循环

范围：盲注出战与跳过 → 选牌 → 出牌与弃牌 → 得分展示 → 结算或 Game Over。小丑牌、功能牌、商店、通关放到下一段。

本段的 6.1 盲注选择和 6.2 选牌已确认，6.3 到 6.8 是提案，已提交，未提出异议。

循环：Blind select → Playing → 自动结算 → 商店 → 下一个 Blind select。Hands 用完仍未达标则 Game over。Boss Blind 不可跳过，所以每个 Ante 都以打败 Boss 结束。

| 命令 | 生效状态 | 作用 | 下一步 |
|---|---|---|---|
| `/blinds` | 任何时候 | 打开盲注弹窗。Blind select 时可以操作，其余状态只读 | `esc` 关闭 |
| `/play <序号>` | Playing | 出牌，1 到 5 张 | 结果气泡和新手牌气泡；达标则自动结算并发结算气泡和商店气泡 |
| `/discard <序号>` | Playing | 弃牌，1 到 5 张 | 结果气泡和新手牌气泡 |

盲注的出战与跳过只在盲注弹窗里操作：不提供绕过弹窗的命令，避免避开唯一的决策界面。

### 6.1 盲注选择：出战与跳过

已确认：

- 用弹窗展示当前 Ante 的三个盲注。回合结束时自动打开，也可以用命令手动打开查看。
- 弹窗是列表，每个盲注一个小标题作为分组，下面放 Select 和 Skip 两项。
- Boss Blind 不可跳过。这是本项目自己的规则，原版可以跳过。
- 选择跳过时，要能看到会拿到的 Tag 的内容。

默认取舍，已提交，未提出异议：

- 自动打开的时机是每次进入 Blind select：开局选完等级后，以及每轮结束、离开商店后。
- 只有当前盲注的两行可以操作，后面盲注的两行变暗，回车无效。依据是原版截图（参考仓库的 `analysis/snapshots/s1_blind_select.png`）：每个盲注下方的 Select 只有当前的能点，Skip 是右上角单独一个按钮，只作用于当前盲注。
- 盲注信息不放进 sidebar。以后想加常驻总览可以单独加，不影响其他设计。

弹窗复用宿主的列表对话框，按 `category` 分组，不需要写新组件。后面盲注的行不能用 `disabled`，否则会从列表里消失，要用颜色变暗并在选中时忽略。

Ante 开始时：

```text
+----------------------------------------------------------+
| Blinds - Ante 1                                          |
|                                                          |
| Small Blind · Target 300 · Reward $3                     |
| > Select                                                 |
|   Skip                                  No Reward        |
| Big Blind · Target 450 · Reward $4                       |
|   Select                                                 |
|   Skip                                  Investment Tag   |
|     Investment Tag: After defeating the Boss Blind,      |
|     gain $25                                             |
| Boss Blind · ??? · Reward $5                             |
|   Select                                                 |
|                                                          |
| enter Confirm   esc Close                                |
+----------------------------------------------------------+
```

Ante 中段，Small Blind 已跳过，Big Blind 的 Tag 换了一个：

```text
+----------------------------------------------------------+
| Blinds - Ante 1                                          |
|                                                          |
| Small Blind · Target 300 · Reward $3                     |
|   Skipped                                                |
| Big Blind · Target 450 · Reward $4                       |
| > Select                                                 |
|   Skip                                  Handy Tag        |
|     Handy Tag: Gives $1 per played hand this run         |
|     (Will give $23)                                      |
| Boss Blind · ??? · Reward $5                             |
|   Select                                                 |
|                                                          |
| enter Confirm   esc Close                                |
+----------------------------------------------------------+
```

示意图为了对齐用了 ASCII，标题里的 `-` 实际是 `·`。变暗在示意图里看不出来：只有当前盲注的两行是正常亮度。

各部分的内容：

| 部分 | 内容 |
|---|---|
| 标题 | `Blinds · Ante 1` |
| 小标题 | 盲注名、`Target`、`Reward`。Boss 轮到之前显示 `???`，轮到后显示名字和真实目标 |
| `Select` 行 | 出战。Boss 的效果以灰字放在这一行下面 |
| `Skip` 行 | 右侧写跳过的奖励：Small Blind 是 `No Reward`，Big Blind 是 Tag 名。Tag 的效果和具体数值用灰字放在行下面 |
| 已处理的盲注 | 两项收起，只留一行 `Defeated` 或 `Skipped` |
| 按键 | `↑↓` 移动，`enter` 执行所在行，`esc` 关闭 |

规则：

- Big Blind 的 Tag 在每个 Ante 开始时生成，这个 Ante 里显示的始终是同一个。
- `Select`：弹窗关闭，对话流写一行 `**Small Blind** · Target 300 · Reward $3` 作为这一轮的标记，然后发手牌气泡。
- `Skip`：弹窗不关，原地更新，这个分组变成 `Skipped`，对话流写 `**Skipped** · Big Blind · Investment Tag`，下一个盲注变为可操作。
- 对局中用 `/blinds` 打开是只读查看，底部只有 `esc Close`，不写入对话流。
- 进入 Blind select 时弹窗自动打开：开局选完等级后、每轮结束离开商店后，以及重新进入处于 Blind select 的会话时。`esc` 关闭后用 `/blinds` 重新打开。
- 已拿到的 Tag 只展示在 sidebar 的 `sidebar.content` 槽位里（名称 + 简短效果/当前数值，无 Tag 时隐藏整个区块；窄终端可通过 `<leader>b` 展开查看）。

原版共 24 个 Tag，名称和效果取自原版数据。`#1#`、`#2#` 是数据里的数值占位，接入规则时再核对：

| Tag | Effect |
|---|---|
| D6 Tag | Rerolls in next shop start at $0 |
| Buffoon Tag | Gives a free Mega Buffoon Pack |
| Economy Tag | Doubles your money (Max of $#1#) |
| Top-up Tag | Create up to #1# Common Jokers (Must have room) |
| Ethereal Tag | Gives a free Spectral Pack |
| Juggle Tag | +#1# hand size next round |
| Standard Tag | Gives a free Mega Standard Pack |
| Charm Tag | Gives a free Mega Arcana Pack |
| Boss Tag | Rerolls the Boss Blind |
| Orbital Tag | Upgrade #1# by #2# levels |
| Polychrome Tag | Next base edition shop Joker is free and becomes Polychrome |
| Uncommon Tag | Shop has a free Uncommon Joker |
| Voucher Tag | Adds one Voucher to the next shop |
| Negative Tag | Next base edition shop Joker is free and becomes Negative |
| Speed Tag | Gives $#1# per skipped Blind this run (Will give $#2#) |
| Holographic Tag | Next base edition shop Joker is free and becomes Holographic |
| Rare Tag | Shop has a free Rare Joker |
| Foil Tag | Next base edition shop Joker is free and becomes Foil |
| Coupon Tag | Initial cards and booster packs in next shop are free |
| Garbage Tag | Gives $#1# per unused discard this run (Will give $#2#) |
| Handy Tag | Gives $#1# per played hand this run (Will give $#2#) |
| Double Tag | Gives a copy of the next selected Tag (Double Tag excluded) |
| Investment Tag | After defeating the Boss Blind, gain $#1# |
| Meteor Tag | Gives a free Mega Celestial Pack |

### 6.2 选牌

已确认：

- 选牌支持两种方式：在命令里直接写序号，或者用 question 式的多选。
- 序号支持区间，例如 `1-4` 选中序号 1 到 4 之间的所有牌，含两端。
- 支持多个区间，也支持区间和单个序号混排，例如 `1-3 5-9`、`1 3-5`。
- 多个区间或序号有重叠时取合集。
- 合并后超过 5 张时拦下。

出牌和弃牌共用这套规则，命令是 `/play` 和 `/discard`。序号指最新一条手牌气泡里 `#` 列的数字，所以排序变化后序号也随之变化。

#### 序号写法

除上面已确认的规则外，还有几条细则已提交，未提出异议：

- 空格和逗号都可以作分隔符。
- 区间可以反写，`4-1` 等同 `1-4`。
- 连字符两侧不能有空格。
- 回显写展开并排序后的序号。

| 写法 | 结果 |
|---|---|
| `1-4` | 选中 1、2、3、4 |
| `1-2 4-5` | 两个区间：1、2、4、5 |
| `1 3-5` | 单个序号和区间混排：1、3、4、5 |
| `1-2,5` | 逗号分隔：1、2、5 |
| `4-1` | 反写：1、2、3、4 |
| `1-4 2-3` | 重叠取合集：1、2、3、4 |
| `1 1` | 只算 1 这一张 |
| `1 - 4` | 拦下，连字符两侧不能有空格 |
| `1-3 5-9` | 合并后 8 张，拦下：`You can play up to 5 cards` |
| `5-9` | 手牌只有 8 张时拦下：`Card 9 is out of range (1-8)` |

被拦下时只弹提示，不写入对话流，状态不变。弃牌的提示相同，只是把 play 换成 discard。

#### question 式多选

已确认采用这种方式。面板的具体设计是提案，已提交，未提出异议：

- 触发：`/play` 或 `/discard` 不带参数时打开面板。
- 位置：照 question 表单的做法，出现时替换输入框，对话流不受影响。
- 标题行：`Play cards` 或 `Discard cards`，后面显示已选张数。出牌面板同时显示当前牌型。
- 每行是序号、选中标记和牌面，序号与手牌气泡的 `#` 列一致。

```text
 Play cards · 2 selected · Pair

 1. [ ] A♠
 2. [✓] A♥
 3. [✓] K♦
 4. [ ] Q♣
 5. [ ] J♣
 6. [ ] 9♦
 7. [ ] 4♠
 8. [ ] 2♥

 return toggle · tab play · esc cancel
```

按键照 question 表单的多选：

| 按键 | 作用 |
|---|---|
| `↑↓`、`jk` | 移动 |
| `return`、`space` | 切换当前牌 |
| `1`–`9` | 切换对应序号的牌 |
| `tab`、`→` | 提交，出牌或弃牌 |
| `esc` | 取消，回到输入框，不写入对话流 |

- 最多选 5 张，切第 6 张时底部提示 `You can play up to 5 cards`。
- 空选提交时底部提示 `Select 1 to 5 cards`，面板不关。
- 提交后对话流回显展开后的序号命令，例如 `/play 2 3`，之后的气泡和序号直出相同。
- 第 10 张以后的牌只能用方向键选，因为数字键只到 9。
- 与 question 表单不同的一处：`tab` 直接提交，不经过确认页。

实现上需要在宿主输入框区域的 `Switch` 里加一个分支来显示面板。

### 6.3 出牌与弃牌

自动补抽已确认；结果气泡的格式是提案，已提交，未提出异议。

- 先发结果气泡；随后若本轮未结束，自动从牌库补抽至手牌上限（牌库不足则抽完剩余全部），按当前排序方式重新排列，再发最新的手牌气泡。
- 出牌的结果气泡：

```markdown
**Played** · Pair · lvl. 1

> A♠ A♥

Chips 32 × Mult 2 = **64** · Score 64 / 300
```

- 弃牌的结果气泡：

```markdown
**Discarded** · 9♦ 4♠
```

- 得分达标时，出牌结果的末尾加 `Blind defeated`，随后自动结算，发结算气泡和商店气泡（见 6.6），不再补抽也不发手牌气泡；Hands 用完仍未达标则进入 Game Over，同样不再补抽。
- 小丑牌等加成接入后，出牌结果改为分步表格，见 7.3。

### 6.4 得分展示

提案：

- 得分与手牌状态出现在两处：每条出牌结果的 `Score` 行，以及手牌气泡表格下方的状态行（包含 `Score`、`Hand 当前/上限`、`Hands`、`Discards`、金钱）。手牌气泡的格式见 5.4 的示例。
- Boss 对局的状态行写 Boss 名称，并多一行引用块写效果。
- 得分与手牌状态不做常驻展示：status 栏只放小丑牌数量与名称及消耗牌数量，sidebar 放小丑牌详情、消耗牌详情、Tags 和牌型等级。对话流最底下一条气泡始终带有做下一个决定所需的全部信息。

### 6.5 牌型等级

已确认：

- 出牌结果的标题带牌型等级。
- 牌型等级列表展示在 sidebar 的 `sidebar.content` 槽位中（与 Tags 同区，支持点击折叠，无进行中对局时隐藏），紧凑列出各牌型的等级、基础 Chips × Mult 和本局打出次数（隐藏牌型解锁后显示）：

```text
▼ Poker Hands
  Flush        lv.3   65 × 7   (4)
  Pair         lv.2   25 × 3  (12)
  High Card    lv.1    5 × 1   (2)
```

### 6.6 结算

自动结算已确认；结算气泡的格式是提案，已提交，未提出异议。

- 打败盲注后自动结算并发结算气泡，不保留 `/cashout` 这一步。结算气泡之后自动发商店气泡，见 7.1。
- 结算气泡：

```markdown
**Cash Out** · Small Blind defeated

| Item | Amount |
|---|---|
| Reward | $3 |
| 1 hand left | +$1 |
| 2 discards left | +$2 |
| Interest | +$0 |
| **Total** | **+$6** |
```

- 离开商店后进入 Blind select，自动打开盲注弹窗。

### 6.7 Game Over

提案：

- Hands 用完仍未达标时，先发最后一条出牌结果，再发：

```markdown
**GAME OVER** · Defeated by Big Blind · Ante 1

*Score 120 / 450 · Red Deck · White Stake*

*`/balatro` start a new run*
```

- Game Over 后删除存档，回到未开始的状态，不记录成绩。

### 6.8 提示文案

条件不满足时只弹提示，不改变任何状态。选牌相关的提示见 6.2。

| 情况 | 提示 |
|---|---|
| 没有进行中的对局 | `No run in progress. Use /balatro` |
| 不在 Blind select 时用了 select 或 skip | `No blind to select` |
| 不在对局中用了 play 或 discard | `No blind in progress` |
| 没写序号或写了非数字 | `Enter opens the card selector` |
| 没有弃牌次数 | `No discards left` |
| 对 Boss Blind 用了 skip | `Boss Blind cannot be skipped` |
| Boss 的限制 | 由规则给出，例如 `The Psychic: you must play 5 cards` |

## 7. 第三段：商店、小丑牌、消耗牌与通关

范围：商店（货架、重掷、卡包、优惠券）→ 小丑牌与分步计分 → 消耗牌（Tarot / Planet / Spectral）→ 全局状态 → 通关与无尽模式。

本段 7.1 的商店流程和 7.3 的小丑牌管理已确认，其余是提案，已提交，未提出异议。数值依据原版数据：商店默认 2 个 Card 槽位、1 个 Voucher 槽位、2 个 Booster Pack 槽位；重掷基础费用 `$5`，每重掷一次 `+$1`；默认 5 个 Joker 槽位、2 个 Consumable 槽位；Ante 8 通关（`game_object.json`、`P_CENTERS.json`，槽位上限和重掷规则在 `assets/lua_bundle.js`）。

| 命令 | 生效状态 | 作用 | 下一步 |
|---|---|---|---|
| `/jokers` | 对局中且有 Joker | 打开 `Jokers` 列表弹窗，查看详情并直接移动顺序、售出 | `esc` 关闭 |
| `/consumables` | 对局中且有消耗牌 | 打开 `Consumables` 列表弹窗，查看详情并直接使用、售出 | `esc` 关闭 |
| `/status` | 对局中 | 打开只读总览对话框（Deck / Stake / Ante / Money / 剩余牌库 / Vouchers） | `esc` 关闭 |
| `/endless` | Victory | 进入无尽模式（Ante 9+，每 8 个 Ante 扩展一次上限） | 照常自动结算并进入商店 |
| `/buy <序号>` | Shop 且货架有未售商品 | 购买对应序号的商品，可以写多个；不带序号时打开购买面板 | 原地更新商店气泡；买下卡包时打开开卡包弹窗 |
| `/reroll` | Shop | 重掷商店的 Cards 分组 | 原地更新商店气泡 |
| `/next` | Shop 或 Blind select | 离开商店进入下一个 Blind select；在 Blind select 时重新打开盲注弹窗 | 打开盲注弹窗 |

命令按当前对局状态显示：当前阶段用不上的命令不会出现在斜杠补全和命令面板里，避免触发后只得到一条警告。判定集中在 `commands.ts` 的 `canRunCommand`。

### 7.1 商店（Shop）

已确认：

- 打败盲注后自动结算并进入 Shop，随后在对话流里发一条商店气泡；**不允许在游戏过程中主动打开**，不提供 `/shop` 命令。
- 商店气泡是一张 Markdown 表格，列出未售出的商品：序号、名称、类型（Card / Voucher / Booster）、价格和完整效果。钱不够或没有空卡槽的商品仍然列出，在效果后面注明买不了的原因。
- 购买、重掷、进入下一轮都用命令完成：`/buy`、`/reroll`、`/next`。购买和重掷后原地更新最新一条商店气泡，不追加新气泡。
- `/buy` 不带序号时打开购买面板。面板与 6.2 的选牌面板是同一套交互，列出未售出的商品和价格。
- 买下卡包时打开开卡包弹窗，见 7.2；选满或跳过后关闭弹窗，商店气泡仍在对话流里。

商店最初设计为不可关闭的分组弹窗，2026-12-04 确认改为对话流气泡加命令。

```markdown
**Shop** · Money: **$10** · Reroll: **$5**

| # | Item | Type | Price | Effect |
| :-: | :-- | :-: | :-: | :-- |
| 1 | Jolly Joker | Card | $3 | +8 Mult if played hand contains a Pair |
| 2 | The Empress | Card | $3 | Enhances 2 selected cards to Mult Cards · Unavailable: No room for consumables |
| 3 | Overstock | Voucher | $10 | +1 card slot available in shop |
| 4 | Arcana Pack | Booster | $4 | Choose 1 of up to 3 Tarot cards |
| 5 | Buffoon Pack | Booster | $4 | Choose 1 of up to 2 Joker cards |

*`/buy <序号>` buy · `/reroll` reroll · `/jokers` `/consumables` manage · `/next` next round*
```

规则：

- **购买**：`/buy <序号>` 买下对应序号的商品，这一行从商店气泡里移除，金钱和持有数同步更新。可以一次写多个序号，按顺序购买；被拦下或买下卡包时停止，买下卡包时打开开卡包弹窗，见 7.2。没有空卡槽（Joker 槽位已满买 Joker，或 Consumable 槽位已满买消耗牌）或钱不够时**禁止购买**，只弹提示、不扣钱。
- **重掷**：`/reroll` 只刷新 Cards 分组，Voucher 和 Booster Packs 不变。费用从 `$5` 起，每重掷一次 `+$1`，离开商店后重置。钱不够时弹提示。
- **腾卡槽 / 管理牌组**：`/jokers` 打开 `Jokers` 弹窗（7.3），`/consumables` 打开 `Consumables` 弹窗（7.4）；售出、调序、使用后金钱与槽位数同步更新，按 `esc` 关闭弹窗回到商店气泡。
- **进入下一轮**：`/next` 进入 Blind select 并自动打开盲注弹窗，不写入对话流。
- **中途退出**：存档停留在 Shop 状态，货架和重掷费用都保存在存档里；下次打开时商店气泡随对话流一起恢复，Continue 不需要额外动作。
- **对话流留痕**：购买和重掷成功时各写一条结果气泡，例如 `**Bought** · Jolly Joker · -$3`。进入下一轮和被拦下的操作不写。

提示文案：

| 情况 | 提示 |
|---|---|
| 钱不够 | `Not enough money` |
| Joker 槽位已满 | `Joker slots are full` |
| Consumable 槽位已满 | `No room for consumables` |

### 7.2 开卡包（Booster Packs）

已确认：

- 原版共 5 类卡包（Arcana、Celestial、Buffoon、Standard、Spectral），分 Normal（`$4`，选 1）、Jumbo（`$6`，选 1）、Mega（`$8`，选 2）。
- 在商店里买下卡包，或触发免费卡包的 Tag 时，打开开卡包弹窗（禁用 `esc` 直接关掉整个流程，只能选牌或按 `s` 跳过 `Skip Pack`）。选满张数或跳过后自动关闭弹窗，回到对话流里的商店气泡；买下时该商品已从商店气泡里移除。
- **无需临时手牌的卡包（Buffoon / Celestial / Standard）**：复用 `DialogSelect`，标题显示包名与剩余可选次数（如 `Buffoon Pack · Choose 1 of 2`），每行显示卡牌名、类型与灰字完整效果，`enter` 拿取/使用并写一条简短结果气泡。
- **需临时手牌的卡包（Arcana / Spectral）**：从牌堆随机抽一手牌（默认 8 张），分原地衔接的两步：
  - **Step 1（选包内卡牌）**：弹窗顶部（`description` 区）紧凑展示抽出的临时手牌（如 `Hand: A♠*  A♥  K♦*  Q♣  J♣  9♦  4♠  2♥`），列表展示包内塔罗/幻灵牌及效果。选无需目标手牌的牌直接生效；选需目标手牌的牌进入 Step 2。
  - **Step 2（选目标手牌）**：原地切换为临时手牌多选列表（每行带完整已有效果，沿用 6.2 按键：`↑↓` 移动、`space`/`return` 或 `1`–`9` 勾选、`tab` 确认、`esc` 返回 Step 1 重选）。确认后生效并写结果气泡；若 Mega 包还有剩余次数则回到 Step 1（临时手牌同步反映刚才的强化结果），否则关闭弹窗。

### 7.3 小丑牌（Jokers）与分步计分

- **常驻展示（已确认）**：
  - 底部 status 栏（`prompt.footer.status`）按生效顺序单行展示小丑牌数量与名称，并在末尾附带消耗牌数量，例如 `Jokers (2/5): 1. Jolly Joker · 2. Blueprint  |  Items (1/2)`。未开始对局时隐藏；小丑牌列表过长时自动截断名称，保留 `Items (x/y)` 可见。
  - Sidebar（`sidebar.content`）设可折叠的 `Jokers` 区块，按生效顺序列出每张小丑牌的名称、标记（Edition / Eternal / Perishable / Rental）与完整效果；无小丑牌时隐藏。
- **弹窗管理（已确认）**：`/jokers` 打开 `Jokers` 列表弹窗，按生效顺序列出所有小丑牌，每行左侧显示名称与标记（Edition / Eternal / Perishable / Rental），**右侧显示售出金额（如 `Sell $2`，Eternal 不可售）**，行下灰字显示完整效果。弹窗内支持直接操作：
  - `↑↓`：选择小丑牌
  - `←` / `→`（或 `shift+↑` / `shift+↓`）：向前/向后移动顺序，同时实时更新底部 status 栏顺序
  - `backspace` / `delete`：售出当前小丑牌（Playing、Shop 阶段可用；Eternal 不可售并弹提示）。采用与 opencode 删除会话一致的二次确认：首次按下时该行显示 `Press <key> again to confirm`，再次按下确认售出并写入结果气泡；移动光标或按 `esc` 自动取消待确认状态
  - `esc`：关闭弹窗
- 没有任何加成触发时，出牌结果保持 6.3 的单行格式；有牌面增强或小丑牌触发时，改为紧凑的分步表格：

```markdown
**Played** · Pair · lvl. 1

> A♠ A♥

| Source | Effect | Chips × Mult |
|---|---|---|
| Base (Pair) | — | 10 × 2 |
| A♠ *(Bonus)* | +11, +30 Chips | 51 × 2 |
| A♥ | +11 Chips | 62 × 2 |
| Jolly Joker | +8 Mult | 62 × 10 |
| **Total** | **+620** | **Score 620 / 300** |

*Blind defeated*
```

### 7.4 消耗牌（Consumables）

已确认：

- 包含 Tarot（22 张）、Planet（12 张）、Spectral（18 张）。
- **常驻展示**：底部 status 栏显示消耗牌数量（`Items (1/2)`）；sidebar（`sidebar.content`）设可折叠的 `Consumables` 区块，列出每张消耗牌的名称、类型与完整效果，无消耗牌时隐藏。
- **弹窗管理**：只保留 `/consumables` 打开 `Consumables` 列表弹窗，每行左侧显示名称与类型（Tarot / Planet / Spectral），**右侧显示售出金额（如 `Sell $1`）**，行下灰字显示完整效果：
  - `↑↓`：选择消耗牌
  - `enter`：使用当前消耗牌。无需目标手牌的（如 Planet、The Hermit）直接生效并写结果气泡；需要目标手牌的（如 The Empress）在 Playing 阶段原地切到 6.2 选牌界面选目标牌，`tab` 确认生效、`esc` 返回（不在 Playing 阶段时弹提示 `No hand to target`）
  - `backspace` / `delete`：售出当前消耗牌（与小丑牌一致，连按两次二次确认 `Press <key> again to confirm`，确认后写结果气泡）
  - `esc`：关闭弹窗

### 7.5 全局状态

- `/status` 打开只读对话框，汇总当前 Deck、Stake、Ante、Money、牌库剩余张数及已购买的 Vouchers，不写入对话流。已获得的 Tag 固定展示在 sidebar（见 6.1）。

### 7.6 通关与无尽模式（Victory & Endless）

- 打败 Ante 8 的 Boss Blind 后发通关气泡：

```markdown
**YOU WIN!** · Ante 8 cleared · Red Deck · White Stake

*`/endless` continue in Endless Mode · `/balatro` start a new run*
```

- `/endless` 进入无尽模式，照常自动结算、进商店，开始 Ante 9 的循环；新一轮通过 `/balatro` 菜单开启。

## 8. 实现状态与待办

### 已完成

规则层（数值对照原版 Lua 源码核对）：

- 标准牌组为 52 张纯牌，强化牌只通过 Standard 卡包或 Magic Trick / Illusion Voucher 获得
- Standard 卡包：40% 强化、20% 封蜡、约 0.1% Edition，选中的牌加入牌库
- Illusion Voucher：商店的游戏牌可能带强化 / Edition / Seal
- 消耗牌 52 张全部带效果：
  - 22 张 Tarot（强化/变花色/升点/销毁/复制/给钱/生成）
  - 12 张 Planet（按牌型升级，含 Flush Five / Flush House / Five of a Kind 的 Planet X / Ceres / Eris）
  - 18 张 Spectral（封蜡/版本/复制/全花色或全点数转换/全部牌型升级/销毁随机牌/生成）
- 牌型 12 种，含 Flush Five（160×16）、Flush House（140×14）、Five of a Kind（120×12）
- 牌型等级计分，等级增量按牌型区分；盲注目标用原版累进表（Ante 1-8 固定，9+ 按原版公式）
- 卡牌强化 8 种、Edition 5 种、Seal 4 种全部参与计分（含 Lucky 概率、Blue/Purple Seal 生成消耗牌、Glass 碎裂）
- 小丑牌 150 张全部实现，按槽位顺序结算，覆盖计分、成长/衰减、retrigger、手牌判定规则（Four Fingers / Shortcut / Smeared / Pareidolia / Splash）与被动钩子（盲注选中 / 回合结束 / 卡包打开 / 卡包跳过 / 消耗牌使用 / 弃牌 / 出牌 / 售出 / 商店 reroll）
- 完整牌库持久化：`fullDeck` 记录整局持有的牌，Standard 卡包、Tarot 强化、Hiker、Midas Mask、Cryptid 等永久改动不会再随盲注重置
- 可变目标小丑：Ancient Joker、The Idol、Castle、Mail-In Rebate、To Do List 每回合更新追踪的花色/点数/牌型
- 每轮衰减与一次性资源：Popcorn、Ramen、Turtle Bean、Gros Michel、Chaos the Clown、Invisible Joker、Campfire、Yorick
- 小丑成长型（`scaling` 计数器）与复制型（Blueprint / Brainstorm）
- 被动收益小丑（Golden Joker / Cloud 9 / Egg / Gift Card 等）在回合结束时结算
- Tag 24 种，分立即 / 下一商店 / 下一回合 / 结算四类时机
- Voucher 32 种全部实现，含 `requires` 前置链；商店只提供未购买且前置已满足的 Voucher
- Director's Cut / Retcon 可在 Boss Blind 出现后花 $10 重掷；前者每 Ante 1 次，后者不限次数，进新 Ante 时额度重置
- Boss Blind 全部 25 种（外加原版 3 张 Finisher 作为超大目标接入）：花色/人头禁用、出牌限制、基分减半、手牌数与抽牌数、弃牌、金钱清零、随机禁用小丑、强制选牌、Joker 顺序打乱、卖牌解除 debuff 等
- 15 个牌组（含 Checkered 双色、Erratic 随机、Plasma 平衡计分、Painted 手牌 +2）
- 牌组自带 Voucher：Magic（Crystal Ball）、Nebula（Telescope）、Zodiac（Tarot Merchant + Planet Merchant + Overstock）
- 需要目标牌的消耗牌自动切到选牌界面，按牌自身的 targetCount 限制选择数量

商店（对照 `functions__UI_definitions.lua:742` 与 `game.lua:1901-1984`）：

- 卡槽数量 = 2 + Overstock 加成，每格按出现率抽类型：小丑 20 / 塔罗 4 / 星球 4 / 游戏牌 0 / 幻灵 0
- Voucher 槽 1 个，从「未购买且前置满足」的池中抽取
- 卡包 2 个，按 `get_pack()` 权重抽（Arcana / Celestial / Standard 各 1，Buffoon 0.6，Spectral 0.3，Mega 变体 0.25）；每局首个商店强制 Buffoon
- 卡包内容从真实池随机抽：Arcana → Tarot、Celestial → Planet、Spectral → Spectral、Buffoon → Joker
- Telescope 保证 Celestial 卡包含最常出牌型的 Planet；Omen Globe 让 Arcana 卡包出现 Spectral

界面：

- 卡牌效果符号化：`◆` 强化 / `✦` Edition / `◉` Seal / `▽` debuff，分色显示
- 小丑触发状态：`jokerStatus` 返回 active / amount / reason，用于弹窗与 sidebar
- 分步计分表：逐牌、逐小丑列出，标注来源；复制型显示 `Blueprint → Green Joker`
- 钩子日志在结算气泡内显示

### 待办

按优先级排列：

| 优先级 | 项目 | 缺口 | 说明 |
|---|---|---|---|
| P3 | **小丑牌补齐** | 150 / 150 | 已完成 |
| P4 | **Boss Blind 补齐** | 28 / 28 | 已完成（面朝下相关效果改写为等价的终端规则） |
| P5 | **无尽模式** | 已完成 | `/endless` 从 Victory 进入，每 8 个 Ante 扩展一次上限 |
| P6 | **牌组补齐** | 15 / 16 | 缺 Challenge Deck（挑战模式专用，需先有挑战模式） |

### 测试

单元测试位于 `packages/tui/test/balatro/`，用 `bun test` 运行：

- `hands.test.ts` — 牌型判定（12 种 + 边界）
- `scoring.test.ts` — 计分（强化 / Edition / Seal / 小丑 / Plasma）
- `consumables.test.ts` — Tarot / Planet / Spectral 效果
- `tags-vouchers.test.ts` — Tag 与 Voucher 效果、商店生成、卡包内容、Boss 重掷
- `jokers.test.ts` — 小丑效果与 `jokerStatus`
- `expanded-jokers.test.ts` — 150 张小丑的完整性、条件 x-Mult、牌库计数、成长/衰减、retrigger、手牌规则、Boss 效果与无尽模式
