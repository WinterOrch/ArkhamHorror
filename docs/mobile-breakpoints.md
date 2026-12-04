# 移动端断点清单（P4 项 4：只清单，不改动）

- 生成方式：`grep -rn "@media" src --include=*.vue --include=*.css --include=*.scss`（frontend/ 下），共 **256 条** @media 声明。
- 基线提交：mobile-ux 分支 P4 实施时（HEAD 07cb8f5 之后，见交付文档）。行号以本次扫描为准。
- 归类规则：
  - **主断点**：条件中的宽度断点全部为 800/801px（与 `isMobile.ts`、侧栏抽屉、tokens 移动分支对齐）；
  - **子断点**：800/801 与 600px 组合（手机 portrait 收紧档，方案 §3.1 认可）；
  - **特性查询**：不含宽度断点（pointer/hover/reduced-motion/orientation 等）；
  - **杂散项**：含其他宽度断点（收敛候选，本次不改）。
  - rem 宽度写法按 1rem=16px 折算后归类：全源码仅 1 处 `max-width: 30rem`（=480px，`debug/OverlayEditor.vue:301`），归入杂散项并标注 debug 豁免（评审修正：初版误归入特性查询）。

## 1. 汇总

| 类别 | 条数 |
|---|---|
| 主断点（800/801） | 127 |
| 子断点（600，含与 800 组合） | 14 |
| 特性查询（无宽度） | 33 |
| 杂散项（收敛候选） | 82 |

### 宽度断点取值分布

| 断点 | 出现次数 | 归类 |
|---|---|---|
| max-width: 300px | 2 | 杂散项（收敛候选） |
| max-width: 480px | 2 | 杂散项（收敛候选；含 1 处 `30rem` 写法，debug 豁免） |
| max-width: 520px | 2 | 杂散项（收敛候选） |
| max-width: 560px | 4 | 杂散项（收敛候选） |
| max-width: 600px | 14 | 手机 portrait 子断点 |
| max-width: 620px | 2 | 杂散项（收敛候选） |
| max-width: 640px | 3 | 杂散项（收敛候选） |
| max-width: 650px | 2 | 杂散项（收敛候选） |
| max-width: 700px | 18 | 杂散项（收敛候选） |
| max-width: 768px | 29 | 杂散项（收敛候选） |
| max-width: 780px | 1 | 杂散项（收敛候选） |
| max-width: 800px | 126 | 主断点（移动/桌面分界） |
| min-width: 801px | 1 | 主断点（移动/桌面分界） |
| max-width: 860px | 1 | 杂散项（收敛候选） |
| max-width: 900px | 9 | 杂散项（收敛候选） |
| min-width: 900px | 1 | 杂散项（收敛候选） |
| max-width: 1024px | 1 | 杂散项（收敛候选） |
| max-width: 1100px | 2 | 杂散项（收敛候选） |
| min-width: 1400px | 1 | 杂散项（收敛候选） |
| max-width: 1500px | 2 | 杂散项（收敛候选） |

## 2. 杂散项收敛建议（仅建议，未改动）

方案 §3.1 已决策：**沿用 800px 主断点 + 600px 子断点，不引入 900px 体系**。杂散项按风险分批收敛：

1. **768px（29 处，最大杂散簇）**：分布在 NavBar、DeckToolbar、GameRow、CardListView、Watch、About 等。768 与 800 之间有 32px 的判定缝隙（769–800px 时 `isMobile.ts` 认为是移动端而这些样式仍走桌面分支）。建议逐文件改为 800px 并真机/截图回归；NavBar（3 处）影响导航抽屉一致性，优先。
2. **900px（10 处）**：CardBuilder（4）、Admin/AdminArchives/Report、WorldMap、StoryEntry、NewCampaign。多为桌面编辑器/管理页的窄桌面档，与移动判定无关；建议保留为"桌面内部分档"并注释说明，或并入 1024px 桌面档。**不得**把 800 归并到 900（会使 801–900px 抽屉行为与 isMobile 分裂，方案已否决）。
3. **700px（18 处）**：Question/ChoiceModal/Settings/Game 等游戏内组件。700 与 800 之间的缝隙同样造成"JS 认为移动、CSS 仍桌面"。建议并入 800 主断点或 600 子断点（按语义二选一），逐个回归。
4. **620/640/650px（7 处）**：与 600 子断点语义重叠（Admin 通知/用户、Marketplace 列表、Game 内联模态、CardChoicePicker）。建议并入 600。
5. **520/560/480px（7 处，另含 1 处 debug 的 `30rem`=480px 豁免项，不计入收敛）**：小屏收紧档，语义接近 600 子断点但更窄；可保留为组件内部微调，建议注释标明"组件内部档，非体系断点"。
6. **300px（2 处）**：极小屏兜底（CampaignLogSpecialRules、FormattedEntry），保留。
7. **780/860px（2 处）**：StoryEntry 780、Admin/UI 860，孤例；建议并入 800。
8. **1024/1100/1400/1500px（6 处）**：桌面增强档（Home、NewCampaign、GameOptions、StoryEntry），与移动体系无冲突，保留。
9. **min-width: 801px（1 处）**：主断点的桌面侧写法，保留。

**收敛顺序建议**：768（NavBar 优先）→ 700 → 620/640/650 → 780/860；每批独立提交 + 桌面截图回归。900 与 ≥1024 档不属于移动体系，最后处理或永久保留。

## 3. 全量清单

### 3.1 主断点（800/801px）

| 文件:行号 | 条件 |
|---|---|
| `src/arkham/components/AbilitiesMenu.vue:271` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/AbilitiesMenu.vue:286` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/AbilityButton.vue:681` | `@media (max-width: 800px)` |
| `src/arkham/components/Asset.vue:709` | `@media (max-width: 800px)` |
| `src/arkham/components/CampaignScenarioSetting.vue:355` | `@media (max-width: 800px)` |
| `src/arkham/components/CardConfig.vue:160` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/CardListView.vue:305` | `@media (max-width: 800px)` |
| `src/arkham/components/CardOverlay.vue:1836` | `@media (max-width: 800px)` |
| `src/arkham/components/CardOverlay.vue:1862` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/CardsUnderIndicator.vue:400` | `@media (max-width: 800px)` |
| `src/arkham/components/CardsUnderIndicator.vue:440` | `@media (max-width: 800px)` |
| `src/arkham/components/ChaosBag.vue:290` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/ChaosBag.vue:305` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/ChaosBag.vue:591` | `@media (max-width: 800px)` |
| `src/arkham/components/ChaosBagChoice.vue:148` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/ChaosBagChoice.vue:172` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/ContinueCampaign.vue:767` | `@media (max-width: 800px)` |
| `src/arkham/components/DeckList.vue:817` | `@media (max-width: 800px)` |
| `src/arkham/components/Draw.vue:430` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Draw.vue:439` | `@media (min-width: 801px)` |
| `src/arkham/components/Draw.vue:457` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Draw.vue:487` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Draw.vue:499` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Draw.vue:509` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Draw.vue:518` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/DrawSpotlight.vue:427` | `@media (max-width: 800px)` |
| `src/arkham/components/DreamZone.vue:166` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/FormattedEntry.vue:140` | `@media (max-width: 800px)` |
| `src/arkham/components/FormattedEntry.vue:364` | `@media (max-width: 800px)` |
| `src/arkham/components/GameLog.vue:308` | `@media (max-width: 800px)` |
| `src/arkham/components/GameLog.vue:339` | `@media (max-width: 800px)` |
| `src/arkham/components/HistoryPanel.vue:902` | `@media (max-width: 800px)` |
| `src/arkham/components/Investigator.vue:892` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Investigator.vue:919` | `@media (max-width: 800px)` |
| `src/arkham/components/Investigator.vue:1024` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Investigator.vue:1051` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Investigator.vue:1074` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Investigator.vue:1124` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Investigator.vue:1137` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Investigator.vue:1169` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Investigator.vue:1260` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Location.vue:907` | `@media (max-width: 800px)` |
| `src/arkham/components/Location.vue:1163` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Location.vue:1168` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Location.vue:1380` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/ModifierPanel.vue:259` | `@media (max-width: 800px)` |
| `src/arkham/components/ModifierPip.vue:214` | `@media (max-width: 800px)` |
| `src/arkham/components/MultiplayerLobby.vue:202` | `@media (max-width: 800px)` |
| `src/arkham/components/MultiplayerLobby.vue:215` | `@media (max-width: 800px)` |
| `src/arkham/components/NewCampaign/GameOptions.vue:1250` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/NewDeck.vue:801` | `@media (max-width: 800px)` |
| `src/arkham/components/PickDestiny.vue:96` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/PickDestiny.vue:152` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/PickSupplies.vue:79` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/PickSupplies.vue:97` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/PickSupplies.vue:263` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Player.vue:1727` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Player.vue:1779` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Player.vue:2267` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Player.vue:2281` | `@media (max-width: 800px) and (prefers-reduced-motion: reduce)` |
| `src/arkham/components/PlayerTabs.vue:650` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/PlayerTabs.vue:670` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/PlayerTabs.vue:833` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Question.vue:2153` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Question.vue:2198` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Question.vue:2290` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Resources.vue:344` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Scenario.vue:3687` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Scenario.vue:3821` | `@media (max-width: 800px), (pointer: coarse)` |
| `src/arkham/components/Scenario.vue:3907` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Scenario.vue:4548` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Scenario.vue:5041` | `@media (max-width: 800px)` |
| `src/arkham/components/Scenario.vue:5046` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/Settings.vue:1020` | `@media (max-width: 800px)` |
| `src/arkham/components/SkillTest.vue:769` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/SkillTest.vue:971` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/StoryEntry.vue:898` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/StoryQuestion.vue:570` | `@media (max-width: 800px)` |
| `src/arkham/components/UpgradeDeck.vue:661` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/XpBreakdown.vue:386` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/components/debug/EntityBrowser.vue:592` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:991` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1021` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1136` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1148` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1161` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1195` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1208` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1215` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1378` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1394` | `@media (max-width: 800px)` |
| `src/arkham/views/Cards.vue:1556` | `@media (max-width: 800px)` |
| `src/arkham/views/Deck.vue:634` | `@media (max-width: 800px)` |
| `src/arkham/views/Deck.vue:647` | `@media (max-width: 800px)` |
| `src/arkham/views/Deck.vue:723` | `@media (max-width: 800px)` |
| `src/arkham/views/Deck.vue:744` | `@media (max-width: 800px)` |
| `src/arkham/views/Deck.vue:764` | `@media (max-width: 800px)` |
| `src/arkham/views/Deck.vue:775` | `@media (max-width: 800px)` |
| `src/arkham/views/Decks.vue:125` | `@media (max-width: 800px)` |
| `src/arkham/views/Decks.vue:147` | `@media (max-width: 800px)` |
| `src/arkham/views/Game.vue:4220` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/views/Game.vue:4234` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/views/Game.vue:4272` | `@media (max-width: 800px)` |
| `src/arkham/views/Game.vue:4299` | `@media (max-width: 800px)` |
| `src/arkham/views/Game.vue:4341` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/arkham/views/Game.vue:5081` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/components/Draggable.vue:892` | `@media (max-width: 800px)` |
| `src/components/Draggable.vue:949` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/components/Draggable.vue:963` | `@media (max-width: 800px) and (orientation: landscape)` |
| `src/components/Draggable.vue:970` | `@media (max-width: 800px) and (prefers-reduced-motion: reduce)` |
| `src/components/SettingsForm.vue:342` | `@media (max-width: 800px)` |
| `src/components/Toasts.vue:215` | `@media (max-width: 800px)` |
| `src/components/admin/Room.vue:132` | `@media (max-width: 800px)` |
| `src/components/admin/RoomDetails.vue:385` | `@media (max-width: 800px)` |
| `src/styles/base.css:91` | `@media (max-width: 800px)` |
| `src/styles/base.css:107` | `@media (max-width: 800px)` |
| `src/styles/base.css:131` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/styles/components.css:93` | `@media (max-width: 800px)` |
| `src/styles/layout.css:14` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/styles/tokens.css:10` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/styles/tokens.css:30` | `@media (max-width: 800px)` |
| `src/styles/tokens.css:157` | `@media (max-width: 800px) and (orientation: portrait)` |
| `src/styles/tokens.css:186` | `@media (max-width: 800px)` |
| `src/views/Home.vue:339` | `@media (max-width: 800px)` |
| `src/views/Home.vue:379` | `@media (max-width: 800px)` |
| `src/views/Home.vue:531` | `@media (max-width: 800px)` |
| `src/views/Home.vue:626` | `@media (max-width: 800px)` |

### 3.2 子断点（600px，含与 800 组合）

| 文件:行号 | 条件 |
|---|---|
| `src/arkham/components/ContinueCampaign.vue:850` | `@media (max-width: 600px)` |
| `src/arkham/components/EventRow.vue:316` | `@media (max-width: 600px)` |
| `src/arkham/components/FormattedEntry.vue:1500` | `@media (max-width: 600px)` |
| `src/arkham/components/FormattedEntry.vue:1563` | `@media (max-width: 600px)` |
| `src/arkham/components/GameRow.vue:360` | `@media (max-width: 600px)` |
| `src/arkham/components/GameRow.vue:509` | `@media (max-width: 600px)` |
| `src/arkham/components/MultiplayerLobby.vue:254` | `@media (max-width: 600px)` |
| `src/arkham/components/Player.vue:2168` | `@media (max-width: 600px)` |
| `src/arkham/components/SkillTest.vue:1280` | `@media (max-width: 600px)` |
| `src/arkham/components/StoryEntry.vue:800` | `@media (max-width: 600px)` |
| `src/arkham/components/UpgradeDeck.vue:771` | `@media (max-width: 600px)` |
| `src/arkham/views/Game.vue:4181` | `@media (max-width: 600px)` |
| `src/arkham/views/OrganizerDashboard.vue:723` | `@media (max-width: 600px)` |
| `src/views/NewReport.vue:395` | `@media (max-width: 600px)` |

### 3.3 杂散项（收敛候选）

| 文件:行号 | 条件 |
|---|---|
| `src/arkham/components/Admin/CardSetBrowser.vue:545` | `@media (max-width: 700px)` |
| `src/arkham/components/Admin/UI.vue:444` | `@media (max-width: 860px)` |
| `src/arkham/components/BuildSpiritDeck.vue:616` | `@media (max-width: 768px)` |
| `src/arkham/components/CampaignLogAbout.vue:348` | `@media (max-width: 480px)` |
| `src/arkham/components/CampaignLogSpecialRules.vue:180` | `@media (max-width: 300px)` |
| `src/arkham/components/CardChoicePicker.vue:489` | `@media (max-width: 650px)` |
| `src/arkham/components/CardDetailsModal.vue:194` | `@media (max-width: 768px)` |
| `src/arkham/components/CardImageView.vue:293` | `@media (max-width: 768px)` |
| `src/arkham/components/CardListView.vue:243` | `@media (max-width: 768px)` |
| `src/arkham/components/CardListView.vue:267` | `@media (max-width: 768px)` |
| `src/arkham/components/CardListView.vue:282` | `@media (max-width: 768px)` |
| `src/arkham/components/CardListView.vue:457` | `@media (max-width: 768px)` |
| `src/arkham/components/CardOptionGroups.vue:201` | `@media (max-width: 700px)` |
| `src/arkham/components/CardPoolPicker.vue:173` | `@media (max-width: 700px)` |
| `src/arkham/components/CardSetStrip.vue:92` | `@media (max-width: 560px)` |
| `src/arkham/components/CardSetStrip.vue:110` | `@media (max-width: 560px)` |
| `src/arkham/components/ChoiceModal.vue:742` | `@media (max-width: 700px)` |
| `src/arkham/components/CustomCardsPage.vue:105` | `@media (max-width: 700px)` |
| `src/arkham/components/CustomCardsPage.vue:167` | `@media (max-width: 700px)` |
| `src/arkham/components/DeckList.vue:744` | `@media (max-width: 768px)` |
| `src/arkham/components/DeckToolbar.vue:77` | `@media (max-width: 768px)` |
| `src/arkham/components/DeckToolbar.vue:88` | `@media (max-width: 768px)` |
| `src/arkham/components/DeckToolbar.vue:121` | `@media (max-width: 768px)` |
| `src/arkham/components/DeckToolbar.vue:155` | `@media (max-width: 768px)` |
| `src/arkham/components/DeckToolbar.vue:205` | `@media (max-width: 768px)` |
| `src/arkham/components/FilterBar.vue:125` | `@media (max-width: 560px)` |
| `src/arkham/components/FormattedEntry.vue:1591` | `@media (max-width: 300px)` |
| `src/arkham/components/GameRow.vue:392` | `@media (max-width: 768px)` |
| `src/arkham/components/GameRow.vue:403` | `@media (max-width: 768px)` |
| `src/arkham/components/GameRow.vue:441` | `@media (max-width: 768px)` |
| `src/arkham/components/GameRow.vue:465` | `@media (max-width: 768px)` |
| `src/arkham/components/GameRow.vue:484` | `@media (max-width: 768px)` |
| `src/arkham/components/NewCampaign/ChooseMode.vue:461` | `@media (max-width: 1500px)` |
| `src/arkham/components/NewCampaign/GameOptions.vue:958` | `@media (max-width: 1100px)` |
| `src/arkham/components/NewCampaign/GameOptions.vue:1135` | `@media (max-width: 1100px)` |
| `src/arkham/components/NewCampaign/GameOptions.vue:1797` | `@media (max-width: 700px)` |
| `src/arkham/components/PutBackInAnyOrder.vue:435` | `@media (max-width: 700px)` |
| `src/arkham/components/Question.vue:1334` | `@media (max-width: 768px)` |
| `src/arkham/components/Question.vue:1760` | `@media (max-width: 700px)` |
| `src/arkham/components/Scenario.vue:4124` | `@media (max-width: 768px) and (orientation: portrait)` |
| `src/arkham/components/ScopedSetting.vue:203` | `@media (max-width: 700px)` |
| `src/arkham/components/Settings.vue:1035` | `@media (max-width: 700px)` |
| `src/arkham/components/StoryEntry.vue:635` | `@media (max-width: 780px)` |
| `src/arkham/components/StoryEntry.vue:710` | `@media (min-width: 900px)` |
| `src/arkham/components/StoryEntry.vue:713` | `@media (min-width: 1400px)` |
| `src/arkham/components/TheScarletKeys/WorldMap.vue:956` | `@media (max-width: 900px)` |
| `src/arkham/components/debug/CustomCardForm.vue:1590` | `@media (max-width: 700px)` |
| `src/arkham/views/CardBuilder.vue:3038` | `@media (max-width: 900px)` |
| `src/arkham/views/CardBuilder.vue:3071` | `@media (max-width: 900px)` |
| `src/arkham/views/CardBuilder.vue:3094` | `@media (max-width: 900px)` |
| `src/arkham/views/CardBuilder.vue:3110` | `@media (max-width: 900px)` |
| `src/arkham/views/CardBuilder.vue:3391` | `@media (max-width: 700px)` |
| `src/arkham/views/CardBuilder.vue:3410` | `@media (max-width: 700px)` |
| `src/arkham/views/CardMarketplace.vue:767` | `@media (max-width: 640px)` |
| `src/arkham/views/Game.vue:4637` | `@media (max-width: 650px)` |
| `src/arkham/views/Game.vue:5235` | `@media (max-width: 700px)` |
| `src/arkham/views/MarketplaceSet.vue:567` | `@media (max-width: 640px)` |
| `src/arkham/views/MyListings.vue:537` | `@media (max-width: 640px)` |
| `src/arkham/views/NewCampaign.vue:593` | `@media (max-width: 768px)` |
| `src/arkham/views/NewCampaign.vue:661` | `@media (max-width: 1500px)` |
| `src/arkham/views/NewCampaign.vue:781` | `@media (max-width: 900px)` |
| `src/components/ArkhamBuildConnection.vue:463` | `@media (max-width: 560px)` |
| `src/components/Draggable.vue:546` | `@media (max-width: 768px)` |
| `src/components/NavBar.vue:260` | `@media (max-width: 768px)` |
| `src/components/NavBar.vue:281` | `@media (max-width: 768px)` |
| `src/components/NavBar.vue:332` | `@media (max-width: 768px)` |
| `src/components/PrimaryButton.vue:25` | `@media (max-width: 768px)` |
| `src/components/ReportRow.vue:116` | `@media (max-width: 700px)` |
| `src/views/About.vue:51` | `@media (max-width: 768px)` |
| `src/views/Admin.vue:254` | `@media (max-width: 900px)` |
| `src/views/Admin.vue:260` | `@media (max-width: 520px)` |
| `src/views/AdminArchives.vue:361` | `@media (max-width: 900px)` |
| `src/views/AdminArchives.vue:367` | `@media (max-width: 520px)` |
| `src/views/AdminGameStats.vue:1198` | `@media (max-width: 700px)` |
| `src/views/AdminNotifications.vue:682` | `@media (max-width: 620px)` |
| `src/views/AdminSubmissions.vue:614` | `@media (max-width: 700px)` |
| `src/views/AdminUsers.vue:544` | `@media (max-width: 620px)` |
| `src/views/Home.vue:406` | `@media (max-width: 1024px)` |
| `src/arkham/components/debug/OverlayEditor.vue:301` | `@media (max-width: 30rem)` —— rem 宽度查询（=480px；debug 组件，收敛范围外，豁免） |
| `src/views/Report.vue:883` | `@media (max-width: 900px)` |
| `src/views/Watch.vue:58` | `@media (max-width: 768px)` |
| `src/views/Watch.vue:87` | `@media (max-width: 768px)` |

### 3.4 特性查询（无宽度断点）

| 文件:行号 | 条件 |
|---|---|
| `src/arkham/components/Admin/UI.vue:499` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/CardOverlay.vue:1807` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/CardPoolPicker.vue:184` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/CardSetStrip.vue:202` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/ChoiceModal.vue:748` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/Connections.vue:1575` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/DrawSpotlight.vue:405` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/DreamingCard.vue:227` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/GameLog.vue:354` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/GameLogEntry.vue:718` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/Investigator.vue:1166` | `@media (prefers-color-scheme: light)` |
| `src/arkham/components/LogGroupBlock.vue:352` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/MobileCardSheet.vue:723` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/PoolItem.vue:162` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/PutBackInAnyOrder.vue:338` | `@media (hover: none)` |
| `src/arkham/components/PutBackInAnyOrder.vue:441` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/Resources.vue:478` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/Resources.vue:485` | `@media (hover: none) and (pointer: coarse)` |
| `src/arkham/components/Scenario.vue:4553` | `@media (prefers-reduced-motion: no-preference)` |
| `src/arkham/components/Scenario.vue:4821` | `@media (pointer: coarse)` |
| `src/arkham/components/Scenario.vue:4826` | `@media not screen` |
| `src/arkham/components/Scenario.vue:5275` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/components/SetPreview.vue:190` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/views/CardBuilder.vue:3237` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/views/CardBuilder.vue:3626` | `@media (pointer: coarse)` |
| `src/arkham/views/Game.vue:4287` | `@media (prefers-color-scheme: dark)` |
| `src/arkham/views/Game.vue:4814` | `@media (prefers-reduced-motion: reduce)` |
| `src/arkham/views/Game.vue:5682` | `@media (prefers-reduced-motion: reduce)` |
| `src/components/SegmentedToggle.vue:44` | `@media (prefers-reduced-motion: reduce)` |
| `src/components/Toasts.vue:202` | `@media (prefers-reduced-motion: reduce)` |
| `src/styles/base.css:200` | `@media (prefers-reduced-motion: reduce)` |
| `src/styles/components.css:63` | `@media (prefers-reduced-motion: reduce)` |
| `src/styles/tokens.css:26` | `@media (pointer: fine)` |
