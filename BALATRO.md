# Balatro 交互设计

> 状态：交互设计已定稿。对局流程已可完整跑通，规则层已接入，剩余缺口见第 8 节的待办。
> 更新：2026-12-11

本文记录三类内容：**已确认**的结论、**提案**（已给出设计但未经确认）、**待确认**事项。名称与效果取自原版的本地化数据（ns2250225/Balatro 仓库的 `assets/data/loc_en.json`）。简体中文名称取自同目录的 `loc_zh-CN.json`；中文的效果描述是按本项目的英文描述翻译的，不是原版原句。

## 1. 已确认的结论

1. **目标**：在 dsterm 的对话流里以聊天方式玩小丑牌。界面精简，适配 dsterm 现有的对话界面（气泡、对话框、输入框），不做全屏 TUI 游戏。
2. **输入**：玩家的动作全部通过内置斜杠命令触发。命令在本地执行，不发送给模型。
3. **展示**：游戏的展示内容统一用 Markdown 格式，由 dsterm 自带的 Markdown 渲染器显示。
4. **文案**：界面文案以英文为默认，可以切换到简体中文（2026-12-10 确认）。在 `/settings` 第一行 `Language` 切换，选项固定显示 `English` / `Chinese`，保存后立即生效，不用重启。命令名、按键名、主题名和品牌名不翻译。详见第 8 节「多语言」。
5. **配色**：花色默认两色。Clubs 和 Spades 为黑色，Hearts 和 Diamonds 为红色。
6. **入口**：`/balatro`（或 `ctrl+m`）打开菜单，四个选项是 Continue Run、New Run、Help、Abandon Run；没有存档时只剩 New Run 和 Help。在 Home 上按回车会打开牌组选择，不必经过菜单。
7. **开局流程**：选择牌组 → 为所选牌组选择挑战等级 → 进入游戏。从 Home 开始时两个弹窗都叠在 Home 上，选定挑战等级后才新建对局、进入对话页并直接开局，中途退出不会留下空对局；从菜单的 New Run 开始时在当前对局里重开。`esc` 逐级后退：挑战等级 → 牌组 → 打开它的地方（Home 或菜单）。没有存档的对局页一定有牌组弹窗盖着，关掉就回 Home，所以对话页不会停在空白状态（2026-12-11 确认，见 5.2）。
8. **手牌**：进入游戏后在对话流中以纵向表格展示当前手牌（每张牌一行，完整展示多效果介绍）；支持按点数（从大到小）或按花色（黑桃、红桃、梅花、方块，组内从大到小）排序，并提供快捷键 `shift+tab` 切换（出牌阶段、揭示动画不在播放时生效，选牌面板打开时也可用；这是唯一的排序快捷键）。
9. **工作顺序**：先梳理清楚每个功能的触发动作与流转，再用假数据搭交互骨架，最后接入游戏逻辑。三步都已完成，剩余事项见第 8 节的待办。
10. **落地位置**：Balatro 仓库。早期在 dsterm 仓库的 `feat/balatro` 分支上开发，2026-12-04 起以独立的 Balatro 仓库为准。
11. **选牌**：默认用 question 式的多选面板；在 `/settings` 开启 `Sequence input` 后也可以在命令里直接写序号。序号支持区间和混排，重叠取合集，超过 5 张拦下。详见 6.2。
12. **命令命名与 Agent 作用域**：独立版只有一个 `Balatro` Agent（`id: "balatro"`）。命令作用域仅放行游戏命令（屏蔽其他内置斜杠命令与命令面板噪音），命令名一律不带前缀（`/play`、`/discard`、`/jokers`、`/consumables`、`/status`、`/buy`、`/reroll`、`/next`、`/blinds` 等），`/balatro` 作为菜单入口单独保留。作用域内输入未知 `/xxx` 拦截并弹 `Unknown balatro command`。
13. **盲注选择**：用弹窗展示当前 Ante 的三个盲注，回合结束时自动打开，也可以用命令手动打开查看。列表按盲注分组，每个盲注下方是 Select 和 Skip。
14. **Boss Blind 不可跳过**：这是本项目自己的规则，原版可以跳过。
15. **跳过的奖励**：选择跳过时，要能看到会拿到的 Tag 的内容。
16. **已拿到的 Tag**：只展示在 sidebar 里（`sidebar.content` 槽位），不放进 status bar。
17. **常驻展示分工**：输入框下方的 status 栏（`prompt.footer` 槽位）单行展示小丑牌的数量与名称以及消耗牌的数量与名称，选盲注阶段换成当前盲注和目标的提示；sidebar（`sidebar.content` 槽位）分区块展示小丑牌详情、消耗牌详情、已拿到的 Tags 与牌型等级。各区块支持折叠，没有内容时显示数量和 `None`；整个 sidebar 只在没有进行中对局时隐藏。
18. **小丑牌管理**：只保留 `/jokers` 打开小丑牌列表弹窗，在弹窗内支持直接移动顺序和售出，不单独提供移动/售出的命令行快捷方式；售出需二次确认（连按两次 `backspace` 或 `delete`，该行显示 `Press backspace/delete again to confirm sell`）。
19. **牌型等级**：展示在 sidebar 中（`sidebar.content` 槽位，支持折叠），列出各牌型等级、基础 Chips × Mult 与打出次数，不单独设 `/hands` 弹窗。
20. **商店**：打败盲注后自动结算，随后在对话流里发一条商店气泡（Markdown 表格），不再保留 `/cashout` 一步，也不提供手动打开商店的命令（无 `/shop`）。购买、重掷（Reroll）、进入下一轮都用命令：`/buy`、`/reroll`、`/next`；默认 `/buy` 打开购买面板，开启 `Sequence input` 后也可 `/buy <序号>`。详见 7.1。
21. **补牌**：出牌或弃牌后，本轮未结束就自动从牌库补抽到手牌上限，并发最新的手牌气泡。详见 6.3。
22. **手牌状态**：当前手牌数与上限、剩余出牌和弃牌次数放在手牌气泡的表格下方，不重复放到 sidebar；输入框里另有一行常驻状态（底注、盲注、剩余出牌 / 弃牌、得分、金钱），见 6.4。
23. **开卡包**：买下卡包后打开开卡包弹窗，选满或跳过后关闭弹窗，回到对话流里的商店气泡；Arcana / Spectral 包在弹窗顶部紧凑展示从牌堆抽出的临时手牌，选定需目标牌的消耗牌后原地切到临时手牌多选界面。详见 7.2。
24. **消耗牌管理**：只保留 `/consumables` 打开消耗牌列表弹窗，支持 `enter` 使用（需目标牌时切到 6.2 选牌界面）和 `backspace` / `delete` 二次确认售出，不单独提供使用/售出的命令行快捷方式。详见 7.4。
25. **开局弹窗**：`/balatro` 菜单、Select Deck、Select Stake 统一使用列表对话框（`DialogSelect`）。
26. **无存档菜单**：没有存档时，隐藏 Continue Run 和 Abandon Run，只显示 New Run 和 Help。
27. **首批范围**：首批实现无依赖的 9 个牌组，挑战等级实现 White、Red、Blue Stake，其余随对应系统补齐。
28. **术语**：挑战等级在英文界面沿用原版 `Stake`。中文界面按原版简中用词：Ante 底注、Stake 赌注、Blind 盲注、Joker 小丑牌、Chips 筹码、Mult 倍率、Tarot 塔罗牌、Planet 星球牌、Spectral 幻灵牌、Voucher 优惠券、Booster Pack 补充包。

## 2. 计划中的实现结构（提案）

- 以内置 feature plugin 的形式实现，代码放在 `packages/tui/src/feature-plugins/game/`，在 `plugin/builtins.ts` 注册。
- `/play`、`/discard`、`/buy` 是否声明 `arguments: true` 由 `/settings` 的 `game.sequence_input` 开关决定：默认关闭，命令不接受序号，斜杠补全选中后立即执行并打开选牌或购买面板；开启后声明 `arguments: true`，补全插入 `/play ` 等待输入序号，单独执行仍打开面板。其他无参数命令照旧不声明，否则要按两次回车才执行。
- 游戏状态保存在 TUI 本地，不依赖 service。
- 存档：一会话一局，每个会话各存一份（`record.<sessionID>`）。内容是整个游戏状态去掉运行时字段（揭示动画、选牌面板）后的本地 JSON，经插件 API 的 `context.storage` 写入，包含对话流里的游戏气泡。状态变化后的下一轮事件循环写入，同一轮里的多次变化合并成一次；揭示动画播放中不写，结束后写一次；离开这个会话时（切换对局或回 Home）再写一次。
- 宿主侧的改动：
  - `routes/session/index.tsx` 挂载 `BalatroTranscript`（对话流里的游戏消息）和选牌面板，见 6.2。
  - `routes/home.tsx` 的回车只打开牌组选择；选定挑战等级后才新建对局并进入对话页，见 5.2。
  - 输入拦截走命令作用域（`context/command-scope.ts`）：作用域内的未知斜杠命令不发送，弹 `Unknown balatro command`；非命令的输入也不发送，弹 `balatro accepts commands only · /balatro for the menu`。
- 游戏逻辑只产出状态和 Markdown 字符串，界面不含任何规则。

## 3. 已核实的事实

以下来自阅读 dsterm v0.2.0（TUI 与上游 opencode v2.4.3 一致）的源码，尚未实机运行验证。

| 事实 | 位置 |
|---|---|
| 带参数的斜杠命令在本地执行 `run(args)` 后直接返回，不调用 `session.prompt` 或 `session.command` | `packages/tui/src/component/prompt/index.tsx` 的 `submitInner` |
| 对话流里，插件能产生的内容只有用户气泡（纯文本）和通知行；富文本渲染只挂在助手消息上。游戏气泡需要宿主改动 | `routes/session/index.tsx`、`routes/session/message-parts.tsx` |
| `<markdown>` 的 `inlineHook` 可以给段落、标题、表格单元格里的文字片段设置颜色；`inlineHookFilter` 可限定只处理包含指定字符串的块 | `@opentui/core` 0.9.9 的 `Markdown.d.ts`，用例见 `ui/session-link.ts` |
| 可复用的宿主组件：`DialogSelect`、`DialogLayout`、`DialogHeader`、`DialogFooter`。可用的槽位：`session.composer.top`、`prompt.footer`、`prompt.footer.status`、`prompt.metadata`、`sidebar.content`、`session.panel` | `packages/tui/src/ui/`、`plugin/context.tsx` |
| 默认键位里 `alt+` 组合只占用了 `alt+up` 和 `alt+down`；`tab` 仅在补全弹窗时绑定 `prompt.autocomplete.complete`，输入框为空且无补全/弹窗时未被占用 | `config/keybind.ts` |
| 宿主默认键位里 `ctrl+g` 绑定 `session.first`（跳到第一条消息，同一个键位还有 `home` / `alt+home` / `kphome`），Balatro 不覆盖它；排序改用 `shift+tab`。宿主默认 `shift+tab` 绑定 `agent.cycle`，已在 Balatro 的禁用命令表里 | `config/keybind.ts`、`packages/cli/src/config/balatro-defaults.ts`、`packages/tui/src/feature-plugins/game/index.tsx` |
| dsterm 的 service 是内存实现，`/synthetic` 是空实现，没有服务端插件机制 | `packages/service/src/server.ts` |
| question 表单（`FormPrompt`）出现时替换输入框显示。多选的按键是 `↑↓` 或 `jk` 移动、`return` 和 `space` 切换、`1`–`9` 切换第 N 项、`tab` 或 `→` 进入确认页后 `return` 提交、`esc` 取消。组件绑定表单队列和回复流程，游戏不能直接挂载 | `packages/tui/src/routes/session/form.tsx`、`packages/tui/src/routes/session/index.tsx` |
| dsterm 内置 46 个斜杠命令，没有以 `balatro` 开头的，但 `/status` 和 `/new` 已被占用。`parseSlashHead` 把第一个空白之前的整段当作命令名，冒号可用。斜杠补全按名称和描述模糊匹配，最多显示 10 条。`submitInner` 只对声明了 `arguments: true` 的命令本地执行，命令名是大小写敏感的精确匹配 | `packages/tui/src/prompt/parse.ts`、`packages/tui/src/component/prompt/` 下的 `index.tsx` 和 `autocomplete.tsx` |
| 宿主的列表对话框（`DialogSelect`）支持按 `category` 分组，小标题是一个字符串。每行可以带右侧文字和额外的小字行。标成 `disabled` 的选项默认会被从列表里过滤掉，不会只是变暗；设了 `showDisabled` 之后保留显示、变暗，光标跳过（盲注弹窗用的是这种） | `packages/tui/src/ui/dialog-select.tsx` |
| dsterm 的 sidebar 有 `sidebar.content` 和 `sidebar.footer` 两个槽位可供插件使用；固定宽 46 列（内容区约 41 列），`session.sidebar` 默认 `auto`，仅在可用宽度 > 120 列时常驻显示。宿主原来的 `<leader>b`（默认 `ctrl+x b`）覆盖层开关（`session.sidebar.toggle`）在 Balatro 里已禁用 | `packages/plugin/src/tui/context.ts`、`packages/tui/src/ui/layout.ts`、`packages/tui/src/component/session-frame.tsx` |
| 列表对话框支持弹窗级的单键动作（`actions`，`selection: "none"` 时显示在底部按键提示里）和额外的按键绑定（`bindings`），每行可以用 `fg` 单独设颜色。把 `renderFilter` 设为 `false` 可以隐藏搜索框，隐藏后列表显示全部未标 `disabled` 的选项。插件的对话框接口 `show(render, onClose)` 是替换当前内容，所以弹窗可以不关、原地更新。`onClose` 在按 `esc`、按 `ctrl+c`、点击弹窗外的遮罩以及被另一个弹窗替换时都会被调用，并且先于出栈执行；要在里面打开别的弹窗得用 `queueMicrotask` 延后，并自己区分「选定离开」和「关闭」 | `packages/tui/src/ui/dialog-select.tsx`、`packages/tui/src/ui/dialog.tsx`、`packages/tui/src/plugin/api.tsx` |
| 插件槽位的输入是惰性求值的：`Slot` 用 `mergeProps(input)` 合并，宿主写的是 `input={{ sessionID: route.sessionID }}`。路由离开后再读 `props.sessionID`，得到的是 `undefined`（回 Home）或下一个对局的 id（切换对局）。卸载后还会执行的代码（清理函数、定时器回调）要在挂载时把 id 存成常量（2026-12-11 离线实跑确认） | `packages/tui/src/plugin/render.tsx`、`packages/tui/src/routes/session/index.tsx` |
| `data.session.create` 是乐观创建：本地先登记一条记录，对局页立刻挂载，服务端的创建请求同时在途，返回 `{ id, request }`。新对局一挂载就发服务端请求会 404，要先等 `request` 落地（2026-12-11 离线实跑确认） | `packages/client/src/solid/data.ts` |

已知风险：

- `alt+` 组合在 macOS 上需要终端开启「将 Option 键作为 Meta 键」。
- `♠♥♦♣` 属于宽度不确定的字符，在某些终端里按两格渲染。Markdown 表格的列宽由渲染器计算，不受影响。
- 对话流设成 raw 模式时，游戏气泡会显示 Markdown 源码，与助手消息的行为一致。
- 窄终端（可用宽度 ≤ 120 列）默认不显示 sidebar，而 `<leader>b` 开关在 Balatro 里已禁用，所以窄终端下暂时看不到已拿到的 Tag、小丑牌详情和牌型等级。
- sidebar 以覆盖层打开时，会话层把 `escape` 和 `ctrl+c` 绑定到 Close sidebar，优先级是 10；游戏弹窗也用 `esc` 关闭。Balatro 里覆盖层开关已禁用，这条风险目前不会出现；以后重新启用开关时需要实机验证两者谁先触发，必要时让游戏弹窗在覆盖层打开时改用别的关闭键。
- 中文界面下，弹窗的半透明遮罩会把背景里的中文抹成空格；弹窗内的文字不受影响，关闭弹窗后恢复。这是渲染库 OpenTUI 的缺陷（anomalyco/opentui 的 issue #837），单格宽的英文字符只会变暗。上游修复（PR #2297）尚未合并发布，本项目的处理方案待定。

## 4. 整体流程草案（提案，待逐段确认）

界面状态：Not started → Blind select → Playing → Shop → 回到 Blind select。打败盲注后自动结算，没有单独的 Cash out 状态。

通用约定：

- 有结果的操作在对话流写入回显玩家的命令，以及一条或多条游戏气泡。只查看或中途取消的操作不写。
- 对话框通用键：`↑↓` 选择，`enter` 确认，`esc` 返回或关闭。
- 条件不满足时只弹一条提示，不改变任何状态。
- 揭示动画：出战时手牌气泡逐张出现；出牌结果的正文逐字出现、表格逐行出现；结算气泡揭完后停留片刻，再把商店气泡逐行铺出。出牌或弃牌后补抽的新手牌气泡在结果气泡之后停顿 250ms，再按最终排序逐行铺出（每行 150ms）。揭示期间输入框禁用，出牌、弃牌、选牌和排序快捷键不响应。弃牌结果、跳过、购买、开卡包等其余气泡直接出现，不做揭示。

命令名统一用英文，不带前缀，在各段设计时确定。第二段见第 6 节，第三段（商店、卡包、小丑牌、消耗牌、通关）见第 7 节。

## 5. 第一段：入口 → 牌组 → 挑战等级 → 手牌

### 5.1 `/balatro` 菜单

已确认：四个选项 Continue Run、New Run、Help、Abandon Run。

当前实现（2026-12-11 按代码核对）：

- 在对局会话里，`/balatro` 或 `ctrl+m` 打开菜单，弹窗标题是小写的 `balatro`。Home 上按回车先选牌组和挑战等级，选定后才新建对局，见 5.2。在 Home 上执行 `/balatro` 会新建一局并进入它的对话页，不打开菜单，牌组弹窗叠在对局页上。菜单不是唯一的入口，也不另设 New、Continue、Help、Abandon 的快捷命令。
- `↑↓` 选择，`enter` 确认，`esc` 关闭。有存档时光标默认在 Continue Run，否则在 New Run。
- 没有存档的对局页上，牌组弹窗始终盖着（见 5.2），菜单打不开；下表「没有存档时」一列是设计上的约定，目前走不到。

| 选项 | 有存档时 | 没有存档时 |
|---|---|---|
| Continue Run | 副标题 `Ante 1/8 · Round 1`，右侧是金钱。选盲注阶段打开盲注弹窗，开卡包阶段打开卡包弹窗，其余阶段只关掉菜单 | 隐藏 |
| New Run | 副标题 `Choose a Deck and Stake to start`。先确认 `Starting a new run abandons your current progress.`（`start` / `cancel`），确认后进入 Select Deck | 直接进入 Select Deck |
| Help | 副标题 `Rules, commands and controls`。打开说明对话框，`enter` 或 `esc` 关闭后回到菜单 | 同左 |
| Abandon Run | 副标题 `Clear current save and reset`。确认 `Abandon this run? Your save will be deleted.`（`abandon` / `cancel`），确认后清空这一局的存档并回到 Home，不写入对话流，会话标题恢复为默认的 `New Game`；这一局留在对局列表里，之后打开它会重新弹出牌组选择 | 隐藏 |

### 5.2 选择牌组

已确认：New Run 之后选择牌组，每个牌组可以选择挑战等级。

已实现：列表对话框，标题 `Select Deck`，每个牌组下方显示效果，相邻牌组之间空一行。`enter` 进入挑战等级。

从 Home 开始（2026-12-11 确认）：Home 上按回车，Select Deck 叠在 Home 上打开，这时还没有新建对局。选定挑战等级后才新建对局、进入对话页，进去时已经开好局，盲注弹窗自动打开。中途退出只是关掉弹窗，停在 Home，不会留下没有对局的空会话。

`esc` 之后回到打开它的地方，底部提示随之不同：

| 从哪里打开 | `esc` 之后 | 底部提示 |
|---|---|---|
| Home 上按回车 | 关闭弹窗，停在 Home | `Close esc` |
| 菜单的 New Run（当前对局有存档） | 回到菜单 | `Back esc` |
| 没有存档的对局页 | 回到 Home | `Back esc` |

按 `ctrl+c`、点击弹窗外的遮罩与 `esc` 相同。

没有存档的对局页：旧数据里的空对局，或者在 Home 上输入文字回车、执行 `/balatro` 新建出来的对局，打开对话页时会自动弹出 Select Deck。在里面选定挑战等级就在这一局里开局；关掉弹窗就回到 Home。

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
| Painted Deck | +2 hand size, -1 Joker slot | 无 |
| Zodiac Deck | Start with the Tarot Merchant, Planet Merchant and Overstock vouchers | Vouchers |
| Green Deck | $2 per remaining Hand and $1 per remaining Discard at end of round; no Interest | 结算 |
| Plasma Deck | Balance Chips and Mult when scoring; larger Blind size | Scoring |
| Anaglyph Deck | Gain a Double Tag after each Boss Blind | Tags |
| Ghost Deck | Spectral cards may appear in shop; start with a Hex card | Spectral |
| Magic Deck | Start with a voucher and 2 copies of a Tarot card | Vouchers |
| Nebula Deck | Start with a voucher; -1 consumable slot | Vouchers |

上表是原版的效果。本项目已实现全部 15 个。

### 5.3 选择挑战等级

已确认：每个牌组可以选择挑战等级。

已实现：列表对话框，标题 `Select Stake`，每个等级下方显示自己的效果，底部提示是 `Back esc` 和 `Select enter`。`enter` 开始游戏：从 Home 打开的是新建对局并进入对话页，从菜单打开的在当前对局里重开；对话流写 `New Run started — **Yellow Deck** · **White Stake**`，盲注弹窗自动打开。`esc` 回到 Select Deck，光标停在刚才选的牌组上。英文沿用原版的叫法 Stake。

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

已实现：选完等级后写入开局消息，随后打开盲注弹窗（见 6.1）。选定盲注后先写一条居中带文字的分隔线（由界面组件画，不是 Markdown），再发手牌气泡。下面是当前实际写入的内容（2026-12-11 按代码核对；表格渲染后带框线）：

```markdown
New Run started — **Yellow Deck** · **White Stake**
```

```markdown
Ante 1/8 · Small Blind

**Small Blind** · Ante 1/8 · Target: 300 · Sort: Rank (`Shift+Tab` to switch)

| # | Card | Chips | Effects |
| :-: | :-: | :-: | :-- |
| 1 | K♠ | +10 | — |
| 2 | Q♠ | +10 | — |
| 3 | J♠ | +10 | ◆ Bonus Card · ✦ Foil · ◉ Red Seal |

Hand: 8/8 · Hands: 4/4 · Discards: 3/3 · **Score: 0**/300 · Money: **$14**
```

Boss 对局的首行换成 Boss 名称和它的目标（如 `**The Hook** · Ante 1/8 · Target: 600 · Sort: Suit (…)`），不另写效果。

Markdown 元素的用法：

| 用途 | 元素 |
|---|---|
| 气泡首行 | 加粗一行，例如 `**Small Blind** · Ante 1/8 · Target: 300 · Sort: Rank` |
| 手牌、出牌结果、结算、商店 | 表格 |
| 回合标记 | 居中带文字的分隔线，如 `Ante 1/8 · Small Blind` |
| 出牌、弃牌、购买等结果 | 一行文字，得分和金钱加粗 |
| 按键和命令 | 行内代码 |

不使用 `#` 标题，因为它在 opencode 里字号很大，气泡会显得臃肿。

手牌气泡的规则：

- **排序（已确认）**：rank 从大到小；suit 按黑桃（♠ Spades）、红桃（♥ Hearts）、梅花（♣ Clubs）、方块（♦ Diamonds）分组，组内从大到小。排序方式记在存档里。
- **写入时机**：出战、之后每次手牌变化（出牌或弃牌后的补抽、强化手牌），都在对话流末尾追加一条新气泡，旧气泡是快照。按快捷键切换排序时，只更新最新一条手牌气泡。
- **排序提示**：气泡首行末尾是 `` (`Shift+Tab` to switch) ``。
- **多效果展示（已确认）**：纵向表格每张牌占一行，`Effects` 列依次列出该牌的 Enhancement、Edition、Seal 和 Debuff，每项是「符号 + 名称」（`◆` 强化、`✦` Edition、`◉` Seal、`▽` debuff），用 `·` 分隔；没有效果时是 `—`。

### 5.5 快捷键

| 快捷键 | 作用 | 生效条件 | 对应命令 |
|---|---|---|---|
| `shift+tab` | 在 rank 和 suit 排序间切换，原地更新最新一条手牌气泡，不弹提示；选牌面板打开时同样可用，光标按牌 id 跟到新位置。这是唯一的排序快捷键 | 出牌阶段，手牌不为空，揭示动画不在播放 | `balatro.sort`（只绑定按键，不进命令面板，也没有斜杠命令） |
| `ctrl+m` | 打开 `/balatro` 菜单 | 平时输入时；弹窗等模式下不响应 | `/balatro` |

平时按键行为不变（输入斜杠命令时 `tab` 照常补全）。选牌面板打开时 `tab`、方向键和 `j` / `k` 用来移动光标，见 6.2；`shift+tab` 在面板打开或关闭时都切换排序。`/deck` 全屏面板里 `shift+tab` 保留为「上一个花色标签」。`ctrl+g` 退役，恢复宿主的 `session.first` 默认绑定（跳到第一条消息）。

### 5.6 花色配色

已确认：默认两色，Clubs 和 Spades 为深色，Hearts 和 Diamonds 为红色。

当前实现（2026-12-11 按代码核对）：

| 花色 | 颜色 | 取色 |
|---|---|---|
| ♣ Clubs、♠ Spades | 深色 | 主题的 info 色（默认主题下是蓝色），不使用纯黑 |
| ♥ Hearts、♦ Diamonds | 红色 | 主题的红色 |

- 游戏逻辑仍然输出纯 Markdown，着色由展示层完成：对话流用 `<markdown>` 的 `inlineHook`，过滤条件是 `colors.ts` 的 `GAME_COLORS_FILTER`，包含四种花色、四个效果符号、`Chips` / `Mult`、`$`、`:`、`/` 和对应的中文词（上限 16 条）；用户回显和输入框里的状态行走同一个 `colorizeText`。
- 两种颜色都取主题自带的，浅色、深色、自定义主题都自动适配。牌组查看、选牌面板和首页提示里的花色也用这两种颜色。
- 文字按原版语义着色：Ante、Hand / Sort 金色，金额金黄，Hands 蓝，Discards、Target 红，Score 白，`Shift+Tab` 提示蓝（旧存档里的 `Ctrl+G` 也按提示蓝）；牌型各有自己的颜色（见 6.5）。

## 6. 第二段：对局循环

范围：盲注出战与跳过 → 选牌 → 出牌与弃牌 → 得分展示 → 结算或 Game Over。小丑牌、功能牌、商店、通关放到下一段。

本段的 6.1 盲注选择和 6.2 选牌已确认，6.3 到 6.8 是提案，已提交，未提出异议。

循环：Blind select → Playing → 自动结算 → 商店 → 下一个 Blind select。Hands 用完仍未达标则 Game over。Boss Blind 不可跳过，所以每个 Ante 都以打败 Boss 结束。

| 命令 | 生效状态 | 作用 | 下一步 |
|---|---|---|---|
| `/blinds` | 对局中（Game Over 和通关后除外） | 打开盲注弹窗。Blind select 时可以操作，其余状态只读 | `esc` 关闭 |
| `/play` | Playing | 打开选牌面板出牌，1 到 5 张；开启 `Sequence input` 时也可写 `/play <序号>` | 结果气泡和新手牌气泡；达标则自动结算并发结算气泡和商店气泡 |
| `/discard` | Playing | 打开选牌面板弃牌，1 到 5 张；开启 `Sequence input` 时也可写 `/discard <序号>` | 结果气泡和新手牌气泡 |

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

弹窗复用宿主的列表对话框，按 `category` 分组，不需要写新组件。非当前盲注的行标成 `disabled` 并打开 `showDisabled`：行保留显示、变暗，光标跳过。

Ante 开始时（当前实现，2026-12-11 按代码核对）：

```text
Ante 1/8 — Blinds

  Small Blind · Current
┃ Select                                        Target 300 · $3
  Skip                                                Boss Tag
  Rerolls the Boss Blind

  Big Blind · Upcoming
  Select                                        Target 450 · $4
  Skip                                                Boss Tag
  Rerolls the Boss Blind

  The Hook (Boss) · Upcoming
  Select                                        Target 600 · $5
  Discards 2 random cards per hand played

  Close esc                               Select enter
```

Ante 中段，Small Blind 已打败、Big Blind 已跳过时，行不变，只是小标题的状态变成 `Small Blind · Defeated`、`Big Blind · Skipped`、`The Hook (Boss) · Current`，光标落在 Boss 的 `Select` 上。

各部分的内容：

| 部分 | 内容 |
|---|---|
| 标题 | `Ante 1/8 — Blinds` |
| 小标题 | 盲注名加状态（`Current` / `Upcoming` / `Defeated` / `Skipped`），Boss 带 `(Boss)` 后缀。Boss 的名称从 Ante 一开始就显示 |
| `Select` 行 | 出战，每个盲注都有。右侧是 `Target 目标 · $奖励`；Boss 的效果以灰字放在这一行下面 |
| `Skip` 行 | 只有 Small Blind 和 Big Blind 有。右侧是跳过能得到的 Tag 名，Tag 的效果用灰字放在行下面 |
| `Reroll Boss` 行 | 持有 Director's Cut 或 Retcon 时出现在 Boss 分组里。右侧是 `Reroll $10` 或 `Reroll $10 · N left`，灰字说明是 `Swap the Boss Blind for a different one this Ante.`；Boss 还没轮到或钱不够时不可选 |
| 已处理的盲注 | 行都保留，靠小标题里的状态区分 |
| 按键 | `↑↓` 移动（跳过不可选的行），`enter` 执行所在行，`esc` 关闭 |

规则：

- Small Blind 和 Big Blind 的跳过 Tag 在每个 Ante 开始时各生成一个（原版跳过 Small Blind 没有 Tag），这个 Ante 里显示的始终是同一个。
- `Select`：弹窗关闭，对话流写一条分隔线 `Ante 1/8 · Small Blind` 作为这一轮的标记，然后发手牌气泡。
- `Skip`：弹窗不关，原地更新，小标题的状态变成 `Skipped`，对话流写 `Skipped **Big Blind** → gained Tag: **Boss Tag** (Rerolls the Boss Blind)`；Tag 立刻生效的再接一句效果，例如 `· Boss Blind rerolled`。下一个盲注变为可操作。
- 对局中用 `/blinds` 打开是只读查看（各行不可选），不写入对话流。
- 进入 Blind select 时弹窗自动打开：开局选完等级后、每轮结束离开商店后，以及重新进入处于 Blind select 的会话时。`esc` 关闭后用 `/blinds` 重新打开。
- 已拿到的 Tag 只展示在 sidebar 的 `sidebar.content` 槽位里（名称 + 简短效果，已触发的后面标 `(used)`；没有 Tag 时区块显示 `Tags · 0` 和 `None`）。窄终端下看不到 sidebar，见第 3 节的已知风险。

原版共 24 个 Tag，名称和效果取自原版数据；下表的数值按本项目的实现（`data.ts` 的 `TAG_POOL`）填入：

| Tag | Effect |
|---|---|
| D6 Tag | Rerolls in next shop start at $0 |
| Buffoon Tag | Gives a free Mega Buffoon Pack |
| Economy Tag | Doubles your money (Max of $40) |
| Top-up Tag | Create up to 2 Common Jokers (Must have room) |
| Ethereal Tag | Gives a free Spectral Pack |
| Juggle Tag | +3 hand size next round |
| Standard Tag | Gives a free Mega Standard Pack |
| Charm Tag | Gives a free Mega Arcana Pack |
| Boss Tag | Rerolls the Boss Blind |
| Orbital Tag | Upgrade a poker hand by 1 level |
| Polychrome Tag | Next base edition shop Joker is free and becomes Polychrome |
| Uncommon Tag | Shop has a free Uncommon Joker |
| Voucher Tag | Adds one Voucher to the next shop |
| Negative Tag | Next base edition shop Joker is free and becomes Negative |
| Speed Tag | Gives $5 per skipped Blind this run |
| Holographic Tag | Next base edition shop Joker is free and becomes Holographic |
| Rare Tag | Shop has a free Rare Joker |
| Foil Tag | Next base edition shop Joker is free and becomes Foil |
| Coupon Tag | Initial cards and booster packs in next shop are free |
| Garbage Tag | Gives $1 per unused discard this run |
| Handy Tag | Gives $1 per played hand this run |
| Double Tag | Gives a copy of the next selected Tag (Double Tag excluded) |
| Investment Tag | After defeating the Boss Blind, gain $25 |
| Meteor Tag | Gives a free Mega Celestial Pack |

### 6.2 选牌

已确认：

- 默认通过 question 式的多选面板选牌；在 `/settings` 开启 `Sequence input`（配置键 `game.sequence_input`）后，也可以在命令里直接写序号。
- 序号支持区间，例如 `1-4` 选中序号 1 到 4 之间的所有牌，含两端。
- 支持多个区间，也支持区间和单个序号混排，例如 `1-3 5-9`、`1 3-5`。
- 多个区间或序号有重叠时取合集。
- 合并后超过 5 张时拦下。

出牌和弃牌共用这套规则，命令是 `/play` 和 `/discard`。序号指最新一条手牌气泡里 `#` 列的数字，所以排序变化后序号也随之变化。

输入方式开关：默认关闭（`~/.config/balatro/cli.json` 不写或 `game.sequence_input: false`）。关闭时 `/play`、`/discard`、`/buy` 不接受参数，选中命令或单独执行会直接打开选牌 / 购买面板；手输 `/play 1-4` 会落到 `Unknown balatro command`，输入框下方也不再显示序号预览，Help 文案对应改为打开面板。开启后恢复下面的序号写法，以及补全插入 `/play ` 等待输入序号的行为。

#### 序号写法

除上面已确认的规则外，还有几条细则已提交，未提出异议：

- 空格和逗号都可以作分隔符。
- 区间可以反写，`4-1` 等同 `1-4`。
- 连字符两侧不能有空格。
- 回显写实际打出的牌面，不写序号，例如 `/discard 1 2` 回显为 `/discard 10♠ 9♠`。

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

已确认采用这种方式。面板最初照 question 表单的多选设计；下面是当前的实现（2026-12-11 按代码核对），按键与最初的设计不同：

- 触发：关闭 `Sequence input` 时 `/play` 或 `/discard` 总是打开面板；开启时 `/play` 或 `/discard` 不带参数时打开面板。
- 位置：照 question 表单的做法，出现时替换输入框，对话流不受影响。面板组件是 `feature-plugins/game/balatro/card-select-panel.tsx`。
- 牌只有一行，不分行、不带序号：每张牌是选中标记（`○` 未选、`●` 已选）加牌面，顺序与最新一条手牌气泡一致。
- 光标不画在面板里，而是标在对话流最新一条手牌气泡的 `#` 列：光标所在的牌显示 `▶`，已选的牌显示 `●`，两者重合时显示 `▶`。
- 第一行左侧是已选张数和预览，右侧是面板名称：

```text
 Selected: 2/5 · Pair · 10 × 2 = +20                         Play Cards (1-5)

  ○ A♠   ● A♥   ● K♦   ○ Q♣   ○ J♣   ○ 9♦   ○ 4♠   ○ 2♥

 ←/→ move · shift+tab sort · space toggle · enter play · ctrl+enter discard · esc cancel
```

弃牌面板的右侧是 `Discard Cards (1-5)`，预览只列牌型和基础 `Chips × Mult`；一张都没选时左侧显示 `Selected: 0/5 · Preview: —`。

面板底部的提示行整行同色，只列方向键、`shift+tab`（排序）、`space`、`enter`、`ctrl+enter`、`esc`；`tab` / `j` / `k` 作为默认导航键不列。

| 按键 | 作用 |
|---|---|
| `←` `↑`、`k` | 移动到上一张，到头循环 |
| `→` `↓`、`tab`、`j` | 移动到下一张，到头循环 |
| `shift+tab` | 切换排序，与 5.5 的快捷键相同；已选不变，光标按牌 id 跟到新位置 |
| `space` | 选中或取消光标所在的牌 |
| `enter` | 出牌面板里出牌，弃牌面板里弃牌 |
| `ctrl+enter` | 反过来，出牌面板里弃牌，弃牌面板里出牌 |
| `esc` | 取消，回到输入框，不写入对话流 |

- 最多选 5 张，选满后再选不生效，也不提示。
- 空选提交时弹提示 `Select at least 1 card`，面板不关。
- 提交后对话流回显实际打出的牌，出牌是 `/play A♠ A♥ · Pair`，弃牌是 `/discard 9♦ 4♠`。

### 6.3 出牌与弃牌

自动补抽已确认；结果气泡的格式是提案，已提交，未提出异议。下面是当前的实现（2026-12-11 按代码核对）。

- 先发结果气泡；随后若本轮未结束，自动从牌库补抽至手牌上限（牌库不足则抽完剩余全部），按当前排序方式重新排列，再发最新的手牌气泡。新手牌气泡先停顿 250ms，再按最终排序逐行铺出（每行 150ms）。
- 出牌的结果气泡：

```markdown
**Played High Card**: K♠ Q♠ J♠

| Step | Chips | Mult | Source |
| :-: | :-: | :-: | :-- |
| 1 | 5 | 1 | Base (High Card) |
| 2 | 15 | 1 | K♠ · +10 Chips |

**Chips 15 × Mult 1 = +15** → **Score: 15**/300
```

- 弃牌的结果气泡：

```markdown
**Discarded**: 10♠ 9♠ · Discards left: **2**
```

- 得分达标时，结果气泡之后是一条带双线的结算气泡（标题 `Blind Defeated · Small Blind`，见 6.6），不再补抽也不发手牌气泡；结算气泡停留片刻后接着铺出商店气泡。Hands 用完仍未达标则进入 Game Over，同样不再补抽。
- 出牌结果始终是分步表格：第一行是牌型基础分，之后每个计分牌一行、每个触发的小丑牌一行，见 7.3。
- 对话流里先回显实际打出的牌（`/play K♠ Q♠ J♠ · High Card`、`/discard 10♠ 9♠`），再接结果气泡。

### 6.4 得分展示

当前实现（2026-12-11 按代码核对）：

- 对话流里：每条出牌结果末尾的得分算式，以及手牌气泡表格下方的状态行（`Hand 当前/上限`、`Hands`、`Discards`、`Score`、`Money`，格式见 5.4）。
- 输入框里：`prompt.metadata` 槽位常驻一行状态。出牌阶段是 `Ante 1/8 · Small Blind · Hands 4/4 · Discards 3/3 · 0/300 · $14`，选盲注阶段是 `Ante 1/8 · Small Blind · Target 300`，商店是 `Ante 1/8 · Shop · $14`，开卡包时是 `Ante 1/8 · Pack: Arcana Pack`，Game Over 是 `Ante 1/8 · Game Over`，通关后是 `Ante 1/8 · Victory`。没有进行中对局时不显示。
- 开启 `Sequence input` 时，输入带序号的 `/play 1 2` 会让这一行换成预览 `Play K♠ Q♠ · Pair · 32 × 2 = +64`（弃牌是 `Discard K♠ Q♠ · 2/3 left`）；只输入 `/play` 时显示 `Up to 5 cards · Enter opens the card selector`，序号写错显示 `Usage: /play 1 2 3`。关闭该开关时，只有裸 `/play` / `/discard` 显示 `Up to 5 cards · Enter opens the card selector`，带参数不显示预览。
- Boss 对局只把盲注名换成 Boss 名称，效果在盲注弹窗里查看。
- sidebar 放小丑牌详情、消耗牌详情、Tags 和牌型等级；输入框下方的 status 栏（`prompt.footer` 槽位）放小丑牌与消耗牌的数量和名称，选盲注阶段换成 `Ante 1/8 · Small Blind · Target 300 · /blinds to choose`。

### 6.5 牌型等级

已确认：

- 出牌结果的首行写牌型名称（如 `**Played Pair**: A♠ A♥`），不带等级；等级只在 sidebar 的牌型列表里看。
- 牌型等级列表展示在 sidebar 的 `sidebar.content` 槽位中（支持折叠，无进行中对局时随整个 sidebar 隐藏），紧凑列出全部 12 种牌型的等级、基础 Chips × Mult 和本局打出次数。每行开头的圆点用该牌型的颜色（High Card 用默认文字色），折叠后标题是 `+ Poker Hands`：

```text
- Poker Hands
  • Lv.1 Flush Five          160 × 16 (0)
  • Lv.1 Flush House         140 × 14 (0)
  • Lv.1 Straight Flush      100 × 8  (1)
  …
  • Lv.1 Pair                 10 × 2  (0)
  • Lv.1 High Card             5 × 1  (1)
```

### 6.6 结算

自动结算已确认；结算气泡的格式是提案，已提交，未提出异议。下面是当前的实现（2026-12-11 按代码核对）。

- 打败盲注后自动结算并发结算气泡，不保留 `/cashout` 这一步。结算气泡是带双线的框，标题居中；停留片刻后自动铺出商店气泡，见 7.1。
- 结算气泡：

```markdown
Blind Defeated · Small Blind

| Item | Amount |
| :-- | :-: |
| Blind Reward | +$3 |
| Remaining Hands | +$2 |
| Remaining Discards | +$1 |
| Interest | +$2 |
| Total Earned | +$8 |
| Money | $22 |
```

- 没有剩余弃牌时不列 `Remaining Discards`。Tag 在结算时触发的收益各占一行；小丑牌的回合结束效果也各占一行，金额栏是 `—`。它们都排在 `Total Earned` 前面。
- 离开商店后进入 Blind select，自动打开盲注弹窗。

### 6.7 Game Over

当前实现（2026-12-11 按代码核对）：

- Hands 用完仍未达标时，先发最后一条出牌结果，再发一个红框气泡（标题居中）：

```markdown
GAME OVER

- Ante Reached: **1/8** (Round 2)
- Final Score: **255**/600
- Money: **$9**

Run `/balatro` to start a new run.
```

- Game Over 后对局停在当前会话里：对话流、侧边栏和存档都保留，输入框里显示 `Ante 1/8 · Game Over`，除 `/balatro`、`/status`、`/deck` 外的游戏命令都不可用。不记录成绩。用 `/balatro` 选 New Run（或回 Home 新建一局）重新开始。

### 6.8 提示文案

条件不满足时只弹一条提示，不改变任何状态。选牌相关的提示见 6.2。当前阶段用不上的命令不会出现在补全和命令面板里，所以多数情况下触发不到下面的提示；表中是代码里现有的文案（2026-12-11 核对）：

| 情况 | 提示 |
|---|---|
| 开启 `Sequence input` 时 `/play`、`/discard` 后面跟的不是序号 | `Open the card selector with /play`（弃牌时是 `/discard`） |
| 关闭 `Sequence input` 时在命令后写参数（如 `/play 1-4`） | `Unknown balatro command` |
| 序号超出范围 | `Card 9 is out of range (1-8)` |
| 超过 5 张 | `You can play up to 5 cards` |
| 揭示动画播放中出牌或弃牌 | `Animation in progress` |
| 不在出牌阶段 | `Not in a blind` |
| 没有出牌或弃牌次数 | `No hands remaining` / `No discards remaining` |
| 选牌面板空选提交 | `Select at least 1 card` |
| Boss 的限制 | 由规则给出，例如 `The Psychic: must play exactly 5 cards`、`The Eye: Pair was already played this round`、`The Mouth: only Pair is allowed this round` |
| 开启 `Sequence input` 时 `/buy` 后面跟的不是序号 | `Open the item selector with /buy` |
| 钱不够（购买、重掷、重掷 Boss） | `Need $5` |
| 不在商店 | `Shop is not open` |
| 没有可用的手牌目标 | 弹窗 `No hand to target`，正文 `Play a blind first.` |
| 不是通关状态时用了 `/endless` | `Run is over` |
| 作用域内输入未知斜杠命令 | `Unknown balatro command` |
| 输入非命令文字 | `balatro accepts commands only · /balatro for the menu` |

## 7. 第三段：商店、小丑牌、消耗牌与通关

范围：商店（货架、重掷、卡包、优惠券）→ 小丑牌与分步计分 → 消耗牌（Tarot / Planet / Spectral）→ 全局状态 → 通关与无尽模式。

本段 7.1 的商店流程和 7.3 的小丑牌管理已确认，其余是提案，已提交，未提出异议。数值依据原版数据：商店默认 2 个 Card 槽位、1 个 Voucher 槽位、2 个 Booster Pack 槽位；重掷基础费用 `$5`，每重掷一次 `+$1`；默认 5 个 Joker 槽位、2 个 Consumable 槽位；Ante 8 通关（`game_object.json`、`P_CENTERS.json`，槽位上限和重掷规则在 `assets/lua_bundle.js`）。

| 命令 | 生效状态 | 作用 | 下一步 |
|---|---|---|---|
| `/jokers` | 对局中（Game Over 前） | 打开 `Jokers` 列表弹窗，查看详情并直接移动顺序、售出；没有小丑牌时列出 `Jokers (0/5)` 与空态提示 | `esc` 关闭 |
| `/consumables` | 对局中（Game Over 前） | 打开 `Consumables` 列表弹窗，查看详情并直接使用、售出；没有消耗牌时列出 `Consumables (0/2)` 与空态提示 | `esc` 关闭 |
| `/status` | 对局中（含 Game Over） | 打开只读总览 `Run Status`：Deck & Stake、Progress（Ante / Round）、Score、Money、Hands / Discards、Deck Remaining、Play time、Total play time | `esc` 关闭 |
| `/deck` | 对局中（含 Game Over），且在会话页面 | 打开全屏牌组查看，按花色分组列出整副牌和每张牌所在的牌堆（Hand / Draw / Played）；已打出的行文字淡化显示，回合结算后手牌清空、整副牌回到牌堆（Hand 0 · Draw N · Played 0） | `tab` / `shift+tab` / `←→` 切换花色页，`↑↓` 滚动，`esc` 关闭 |
| `/endless` | Victory | 进入无尽模式（Ante 9+，每 8 个 Ante 扩展一次上限） | 照常自动结算并进入商店 |
| `/buy` | Shop 且货架有未售商品 | 打开购买面板；开启 `Sequence input` 时也可写 `/buy <序号>` 直接购买对应序号的商品，可以写多个 | 原地更新商店气泡；买下卡包时打开开卡包弹窗 |
| `/reroll` | Shop | 重掷商店的 Cards 分组 | 原地更新商店气泡 |
| `/next` | Shop 或 Blind select | 离开商店进入下一个 Blind select；在 Blind select 时重新打开盲注弹窗 | 打开盲注弹窗 |

命令按当前对局状态显示：当前阶段用不上的命令不会出现在斜杠补全和命令面板里，避免触发后只得到一条警告。判定集中在 `commands.ts` 的 `canRunCommand`。`/jokers` 与 `/consumables` 是常驻管理入口，整个对局期间（Game Over 前）都可用，即使槽位为空也保留在补全和命令面板中，打开后展示空态。

### 7.1 商店（Shop）

已确认：

- 打败盲注后自动结算并进入 Shop，随后在对话流里发一条商店气泡；**不允许在游戏过程中主动打开**，不提供 `/shop` 命令。
- 商店气泡是一张 Markdown 表格，列出未售出的商品：序号、名称、类型（Card / Voucher / Booster）、价格和完整效果。钱不够或没有空卡槽的商品仍然列出，在效果后面注明买不了的原因。
- 购买、重掷、进入下一轮都用命令完成：`/buy`、`/reroll`、`/next`。购买和重掷后原地更新最新一条商店气泡，不追加新气泡。
- 默认 `/buy` 打开购买面板；开启 `Sequence input` 后也可写 `/buy <序号>`。面板与 6.2 的选牌面板是同一套交互，列出未售出的商品和价格。
- 买下卡包时打开开卡包弹窗，见 7.2；选满或跳过后关闭弹窗，商店气泡仍在对话流里。

商店最初设计为不可关闭的分组弹窗，2026-12-04 确认改为对话流气泡加命令。下面是当前的实际内容（2026-12-11 按代码核对；气泡带标题 `Shop`，表格渲染后带框线）：

```markdown
Money: **$9** · Reroll: **$6**

| # | Item | Type | Price | Effect |
| :-: | :-- | :-: | :-: | :-- |
| 1 | Joker | Card | $2 | +4 Mult |
| 2 | Overstock | Voucher | $10 | +1 card slot available in shop · Unavailable: Need $10 |
| 3 | Arcana Pack | Booster | $4 | Choose 1 of up to 3 Tarot cards to be used immediately |

Shop: `/buy` · `/reroll` · `/next round` │ Manage: `/jokers` · `/consumables`
```

规则：

- **购买**：默认在 `/buy` 打开的购买面板里选择商品；开启 `Sequence input` 时 `/buy <序号>` 买下对应序号的商品。买下后这一行从商店气泡里移除，金钱和持有数同步更新。序号可以一次写多个，按顺序购买；被拦下或买下卡包时停止，买下卡包时打开开卡包弹窗，见 7.2。没有空卡槽（Joker 槽位已满买 Joker，或 Consumable 槽位已满买消耗牌）或钱不够时**禁止购买**，只弹提示、不扣钱。
- **重掷**：`/reroll` 只刷新 Cards 分组，Voucher 和 Booster Packs 不变。费用从 `$5` 起，每重掷一次 `+$1`，离开商店后重置。钱不够时弹 `Need $N`。
- **腾卡槽 / 管理牌组**：`/jokers` 打开 `Jokers` 弹窗（7.3），`/consumables` 打开 `Consumables` 弹窗（7.4）；售出、调序、使用后金钱与槽位数同步更新，按 `esc` 关闭弹窗回到商店气泡。
- **进入下一轮**：`/next` 进入 Blind select 并自动打开盲注弹窗，不写入对话流。
- **中途退出**：存档停留在 Shop 状态，货架和重掷费用都保存在存档里；下次打开时商店气泡随对话流一起恢复，Continue 不需要额外动作。
- **对话流留痕**：购买和重掷成功时各写一行结果，例如 `Bought **Jolly Joker** (-$3) · Money: **$10**`、`Rerolled Shop (-$5) · Money: **$5**`（免费重掷是 `Rerolled Shop (free)`）。进入下一轮和被拦下的操作不写。商店表格始终排在对话流的最末尾，这些结果行写在它前面。

提示文案：

| 情况 | 提示 |
|---|---|
| 钱不够 | 货架行里写 `Unavailable: Need $N`；重掷时弹 `Need $N` |
| Joker 槽位已满 | 货架行里写 `Unavailable: Joker slots full` |
| Consumable 槽位已满 | 货架行里写 `Unavailable: Consumable slots full` |

### 7.2 开卡包（Booster Packs）

已确认：

- 原版共 5 类卡包（Arcana、Celestial、Buffoon、Standard、Spectral），分 Normal（`$4`，选 1）、Jumbo（`$6`，选 1）、Mega（`$8`，选 2）。
- 在商店里买下卡包，或触发免费卡包的 Tag 时，打开开卡包弹窗。`enter` 选取光标所在的牌；`esc` 是跳过（`Skip Pack`），放弃剩余次数并关闭弹窗，对话流写 `Skipped **Buffoon Pack**`。每选取一张写 `Pack: used/took **牌名**`，指定了目标牌时后面加 ` on 2 card(s)`。选满张数或跳过后自动关闭弹窗，回到对话流里的商店气泡；买下时该商品已从商店气泡里移除。
- **无需临时手牌的卡包（Buffoon / Celestial / Standard）**：复用 `DialogSelect`，标题显示包名与剩余可选次数（如 `Buffoon Pack (Pick 1)`），每行显示卡牌名与灰字完整效果，相邻选项之间空一行，`enter` 拿取或使用，并写一条简短结果气泡。
- **需临时手牌的卡包（Arcana / Spectral）**：从牌堆随机抽一手牌（默认 8 张），分原地衔接的两步：
  - **Step 1（选包内卡牌）**：标题后面列出抽出的临时手牌（如 `Arcana Pack (Pick 1) · Hand: A♠ A♥ K♦ Q♣ J♣ 9♦ 4♠ 2♥`），列表展示包内塔罗牌或幻灵牌及效果，相邻选项之间空一行。选无需目标手牌的牌直接生效；选需目标手牌的牌进入 Step 2。
  - **Step 2（选目标手牌）**：标题变为 `牌名 — Select up to N card(s) (已选/N)`，列表原地换成临时手牌（`●` / `○` 加序号和牌面，灰字是该牌已有的效果），每张牌之间空一行。`↑↓` 移动，`space` 勾选或取消，`enter` 确认生效并写结果气泡；这一步按 `esc` 同样是跳过整个卡包。若 Mega 包还有剩余次数则回到 Step 1（临时手牌同步反映刚才的强化结果），否则关闭弹窗。

### 7.3 小丑牌（Jokers）与分步计分

- **常驻展示（已确认）**：
  - 底部 status 栏（`prompt.footer` 槽位）按生效顺序单行展示小丑牌数量与名称，并在末尾附带消耗牌数量与名称，例如 `Jokers (2/5): 1. Jolly Joker · 2. Blueprint  |  Consumables (1/2): 1. The Empress`；没有小丑牌或消耗牌时对应部分写 `None`。选盲注阶段这一行换成 `Ante 1/8 · Small Blind · Target 300 · /blinds to choose`。没有进行中对局时隐藏；一行放不下时超出部分被裁掉。
  - Sidebar（`sidebar.content` 槽位）设可折叠的 `Jokers · 数量/上限` 区块，按生效顺序列出每张小丑牌的名称（有 Edition 时附在名称后的方括号里）、完整效果、当前数值（如 `▸ +4 Mult`）和售出所得；没有小丑牌时显示 `None`。
- **弹窗管理（已确认）**：`/jokers` 打开 `Jokers` 列表弹窗（标题 `Jokers (2/5)`；没有小丑牌时标题为 `Jokers (0/5)`，列表区显示 `No Jokers yet`，不显示移动 / 售出提示），按生效顺序列出所有小丑牌。每行是序号、名称、Edition 与稀有度（如 `1. Blueprint [Polychrome] · Rare`），**右侧显示售出所得（如 `+$2`）**，行下灰字显示完整效果和当前数值；Eternal 的小丑牌右侧显示 `Eternal`。每两张之间空一行。弹窗内支持直接操作：
  - `↑↓`：选择小丑牌
  - `[` / `]`：向前/向后移动顺序，同时实时更新底部 status 栏顺序
  - `backspace` / `delete`：售出当前小丑牌，采用与 opencode 删除会话一致的二次确认：首次按下时该行变为警告色并显示 `Press backspace/delete again to confirm sell`，再次按下确认售出并写入结果气泡；移动光标会取消待确认状态。Eternal 的小丑牌和持有不满 2 回合的 Invisible Joker 不能售出，后者右侧显示 `N/2 rounds`
  - `esc`：关闭弹窗

底部的按键提示是 `Close esc`、`Move Left [`、`Move Right ]`、`Sell backspace, delete`。
- 出牌结果始终是分步表格：第一行是 `Base (牌型)`，之后每个计分牌一行（`牌面 · +N Chips`），再按生效顺序每个触发的小丑牌一行（`小丑名 · +N Mult`）；复制型小丑显示 `Blueprint → Green Joker`。表格下面一行是得分算式：

```markdown
**Played Pair**: A♠ A♥

| Step | Chips | Mult | Source |
| :-: | :-: | :-: | :-- |
| 1 | 10 | 2 | Base (Pair) |
| 2 | 21 | 2 | A♠ · +11 Chips |
| 3 | 32 | 2 | A♥ · +11 Chips |
| 4 | 32 | 10 | Jolly Joker · +8 Mult |

**Chips 32 × Mult 10 = +320** → **Score: 320**/300
```

得分达标时后面紧跟 6.6 的结算气泡。

### 7.4 消耗牌（Consumables）

已确认：

- 包含 Tarot（22 张）、Planet（12 张）、Spectral（18 张）。
- **常驻展示**：底部 status 栏显示消耗牌数量与名称（`Consumables (1/2): 1. The Empress`）；sidebar（`sidebar.content`）设可折叠的 `Consumables · 数量/上限` 区块，列出每张消耗牌的名称、类型、完整效果和售出所得；没有消耗牌时显示 `None`。
- **弹窗管理**：只保留 `/consumables` 打开 `Consumables` 列表弹窗（标题 `Consumables (1/2)`；没有消耗牌时标题为 `Consumables (0/2)`，列表区显示 `No consumables yet`，底部不显示 `Use enter`），每行左侧显示序号、名称与类型（Tarot / Planet / Spectral），**右侧显示售出所得（如 `+$1`）**，行下灰字显示完整效果：
  - `↑↓`：选择消耗牌
  - `enter`：使用当前消耗牌。无需目标手牌的（如 Planet、The Hermit）直接生效并写结果气泡；需要目标手牌的（如 The Empress）关掉弹窗并打开 6.2 的选牌面板，标题是 `Choose Target Card(s)`，可选张数由消耗牌决定，`enter` 确认生效，`esc` 取消；不在 Playing 阶段时弹提示 `No hand to target`
  - `backspace` / `delete`：售出当前消耗牌，二次确认的提示与小丑牌一致，确认后写结果气泡
  - `esc`：关闭弹窗

底部的按键提示是 `Close esc`、`Use enter`、`Sell backspace, delete`。

### 7.5 全局状态

- `/status` 打开只读对话框 `Run Status`，依次是 Deck & Stake、Progress（Ante / Round）、Score、Money、Hands / Discards、Deck Remaining、Play time、Total play time（分钟向下取整），不写入对话流。已获得的 Tag 固定展示在 sidebar（见 6.1）。

### 7.6 通关与无尽模式（Victory & Endless）

- 打败 Ante 8 的 Boss Blind 后发通关气泡（绿框，标题居中）：

```markdown
YOU WIN! Ante 8 Cleared

- Deck: **Red Deck** · Stake: **White Stake**
- Final Score: **1,200**/1,100
- Money: **$25**

Run `/endless` to continue in Endless Mode · `/balatro` to start a new run.
```

- `/endless` 进入无尽模式：通关上限加 8（如 `Ante 9/16`），对话流写一条分隔线 `Ante 9/16 · Endless`，之后照常自动结算、进商店，开始 Ante 9 的循环；新一轮通过 `/balatro` 菜单开启。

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
- 卡包 2 个，按 `get_pack()` 权重抽（Arcana / Celestial / Standard 各 1，Buffoon 0.6，Spectral 0.3；Mega 变体 0.25，Mega Buffoon 0.15，Mega Spectral 0.07）；每局首个商店强制 Buffoon
- 卡包内容从真实池随机抽：Arcana → Tarot、Celestial → Planet、Spectral → Spectral、Buffoon → Joker
- Telescope 保证 Celestial 卡包含最常出牌型的 Planet；Omen Globe 让 Arcana 卡包出现 Spectral

界面：

- 卡牌效果符号化：`◆` 强化 / `✦` Edition / `◉` Seal / `▽` debuff，分色显示
- 小丑触发状态：`jokerStatus` 返回 active / amount / reason，用于弹窗与 sidebar
- 分步计分表：逐牌、逐小丑列出，标注来源；复制型显示 `Blueprint → Green Joker`
- 钩子日志在结算气泡内显示
- 命令按对局状态显隐（`commands.ts` 的 `canRunCommand`）：当前阶段用不上的命令不进斜杠补全和命令面板
- 输入框里的常驻状态行和出牌 / 弃牌预览（`prompt.metadata` 槽位），见 6.4
- 全屏牌组查看（`/deck`）：按花色分组，列出整副牌和每张牌所在的牌堆；已打出的行文字淡化显示，回合结算后重置牌堆状态（手牌清空、整副牌回到牌堆）
- 游玩时长：`/status` 里显示本局和累计的游玩时间，分钟向下取整；只在实际操作时计时（对局进行中、按键后 5 分钟内、窗口没有失焦）
- 多语言：默认英文，`/settings` 可切到简体中文，见下文「多语言」
- 输入方式：`/settings` 的 `Sequence input`（`game.sequence_input`，默认关闭）控制 `/play`、`/discard`、`/buy` 是否接受序号参数，见下文「输入方式」
- 开局入口：Home 上按回车先选牌组和挑战等级，选定后才新建对局并进入对话页；没有存档的对局页不会停在空白状态，Abandon Run 之后回到 Home，见 5.2

### 多语言

2026-12-10 实现，默认英文，另支持简体中文；2026-12-11 起对话流消息也跟随语言切换。

- **机制**：代码在 `packages/tui/src/i18n/`。以英文原文为键查对照表，参数用 `{{名称}}` 占位，查不到时回退英文，没有引入第三方库。`zh-CN.ts` 收界面文字和对局中生成的描述，`zh-CN.content.ts` 收游戏内容的名称与描述，两份合计约 1,300 条；要加一种语言就再加一份对照表。
- **切换**：`/settings` 第一行 `Language`，选项固定显示 `English` / `Chinese`。选择写入 `~/.config/balatro/cli.json` 的 `language`（`en` 或 `zh-CN`），不写就是英文。
- **三类文字的处理**：
  - 弹窗、侧边栏、状态行等当时生成的文字：切换语言立即刷新。
  - 对话流消息：存档里保存的是生成当时的语言，显示时按当前语言重新翻译（`i18n/index.ts` 的 `localizeText`，拿对照表做匹配，不改存档格式，旧存档也能双向切换）。英译中与原生中文逐字一致；中译英时，表里译成同一个中文词的几个英文（如 `Booster` / `Booster Pack`）会还原成较短的那个。
  - 对局标题（顶部的 `Balatro · <牌组> · Ante N`）：写进会话的文字，用生成当时的语言，到下一个底注才按当时的语言重写。
  - 命令的显示名、描述和分组：显示时翻译；命令名（`/play` 等）不变。
- **中文排版**：中文一个字占两格，侧边栏的牌型行、弹窗里的描述、对话流表格的列宽和着色匹配都按显示宽度处理。牌型判定仍然用英文名，只在显示时翻译；着色对中英文都识别，存档里的旧消息不会因为切换语言而丢颜色。
- **不翻译**：命令名、按键名（`esc`、`enter`）、主题名、品牌名 `Balatro`、语言选项的标签。没有改过名的对局在对局列表里显示为 `New game - <时间>`，这一句是显示时翻译的。
- **已知问题**：弹窗打开时背景里的中文会被抹成空格，见第 3 节的已知风险。

### 输入方式

2026-12-15 实现，默认关闭。

- **设置**：`/settings` 的 `Sequence input`，配置键 `game.sequence_input`，写入 `~/.config/balatro/cli.json`；不写或 `false` 为关闭，`true` 为开启。改动即时生效，无需重启。
- **关闭（默认）**：`/play`、`/discard`、`/buy` 不接受序号参数；斜杠补全选中命令后直接执行并打开选牌 / 购买面板，单独输入命令回车也会打开面板。手输 `/play 1-4` 会落到 `Unknown balatro command`；输入框下方不再解析或预览序号，滚动条的手牌预览也不显示；Help 文案改为打开面板。
- **开启**：恢复 6.2 的序号写法（`/play 1-4` 等）和补全插入 `/play ` 等待输入序号的旧行为，预览与 Help 文案同步恢复。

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
- `hand-scoring.test.ts` — 哪些牌参与计分（对子、两条、顺子、同花等的计分牌集合，Four Fingers 等手牌规则）
- `command-availability.test.ts` — 命令在对局各阶段、各资源状态下的可用性（`canRunCommand`）
- `sequence-input.test.ts` — 斜杠元数据随序列输入开关变化（关闭时不声明 `arguments`）
- `deck.test.ts` — 牌堆归属与回合结算后的重置
- `pack.test.ts` — 卡包选取、目标牌临时手牌与效果
- `reveal.test.ts` — 出牌/弃牌后新手牌气泡的揭示顺序
- `run-end.test.ts` — 通关气泡的牌组与挑战等级名称
- `run-flow.test.ts` — 开局重置、三个盲注到下一底注、胜利与无尽、Game Over、跳过盲注
- `input.test.ts` — 序号解析与出牌/弃牌/购买输入校验
- `store-actions.test.ts` — 商店购买、小丑牌/消耗牌管理、选牌面板与排序
- `save.test.ts` — 快照与恢复、旧存档升级、放弃对局
