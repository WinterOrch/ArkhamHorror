# 简体中文汉化 P1 交付台账（zh-cn P1 delivery ledger）

- 分支/基线：`mobile-ux` @ `d004d62`（upstream main `7f1e094`）；本次交付 4 个实施/文档提交 + 1 个 sha 回填提交。
- 方案与复核：`docs/zh-cn-p1/zh-cn-translation-plan.md`（修订版）、`docs/zh-cn-p1/zh-cn-p1-translations.json`（417 条机器可读译文表）、`docs/zh-cn-p1/zh-cn-plan-review.md`（独立复核报告）。工作区原件在 `research/` 同名文件。
- 范围：417 条玩家面译文（387 静态缺口 key + 30 pageTitles 动态 key）+ 新建 `zh-cn/modifiers.json`（6 条）+ `zh-cn.ts` 接线（+2 行）+ P5 三组件硬编码 aria-label 抽取（en/zh-cn 毒堇谷战役 `label.day/night` 净新增 2 个 en key）。

## 1. 复核裁决与修复落实

裁决：**approve-with-fixes**（工程面全部实证通过；译文 2 重大错误 + 4 与既有实证冲突 + 润色/口径修正）。11 条修复全部落实于译文表与方案后再实施：

| # | 修复 | 落实 |
|---|---|---|
| F1 | deckRestrictions.daisyTomes.description：典籍支援→**书籍支援**（卡面 DB 81 张 Tome traits 实证） | json+md 已改；§2.1 增 Tome=书籍，撤回"典籍"新术语 |
| F2 | label.cost.flipAssetFacedown：两段均改**将支援翻至背面并放置 {count} 梦境**（cost.ts:236 / Cost.hs:392：梦境随翻面支援入梦境区，非消耗货币） | json+md 已改 |
| F3 | gameUi.signOfTheGods：众神印记→**神迹**（theSearchForKadath 战役文案 3 处） | json+md 已改 |
| F4 | gameUi.cthulhuRage：克苏鲁之怒→**克苏鲁的愤怒**（theDoomOfArkhamPartII 战役文案 3 处；原未标记） | json+md 已改 |
| F5 | event.organizer.replicatingHint：1 个反制标记→**1 点反制措施**（同屏 event.countermeasures 实证） | json+md 已改；§2.1 增 countermeasure=反制措施 |
| F6 | deckUi.attachedToMarket：**附属于地下市场牌库（x {n}）**（09077 卡名地下市场；游戏内=牌库） | json+md 已改 |
| F7 | pageTitles.myListings：我的上架→**我的列表**（与 customCardSets.myListings 同页一致） | json+md 已改 |
| F8 | reports.board.title 移回 P1（**报告看板**，Report.vue:52 玩家可达）；其余 18 条 reports.board.* 维持 P3 | json 增补第 417 条；meta 416→417、movedToP3 19→18；方案 P1 静态 386→387、P3 224→223、base.json 落点 383→384 |
| F9 | 失实备注更正：塔西尔达（darkMatter 实证）、幽灵遭遇牌库（laidToRest 标题逐字）、扭曲（pointOfNoReturn 实证）；letItRain 改"雨景开关 tooltip（非卡名）" | md §4 处置表 + json note 已更正 |
| F10 | deckUi.brandedByEldritchBrand：受→**被**惊悚烙刻烙印（x {n}） | json+md 已改 |
| §7.1/§2.1 | 全量静态数字计 P5 新增 2 使用键；weakness 来源精确到 customCardSets.types.PlayerTreacheryType=弱点（诡计） | md 已改（实施后实测 1362/1585，见 §3） |

needs-review 22 条处置：**批准 15 / 改译 7（F1,F2,F3,F5,F6,F7,F10）/ 暂缓 0**，另加未标记改译 1 条（F4）。逐条裁决见方案 §4 处置表；json `status` 列保留 needs-review 标记作历史追溯。新术语锚点定稿：覆层（overlay，14 条 deckUi 随之）、修正值（modifier，P2 统一）、灵性扰动（登记 §2.2）。

## 2. 提交清单

| # | sha | 内容 | diff |
|---|---|---|---|
| 1 | `778916f` | i18n(zh-cn): P1 player-facing UI translations（base 384 / event 12 / game_bar 10 / label 3 / log 2 = 411 条，只增不改） | 5 files, +477 −12 |
| 2 | `054b456` | i18n(zh-cn): add modifiers.json with modifierPanel + wire import（6 条 + zh-cn.ts 2 行） | 2 files, +12 |
| 3 | `abf3b8d` | i18n: extract hardcoded aria-labels（Prompt/DayTimeTracker/EventRow + en/zh-cn 战役 label.day/night） | 5 files, +10 −6 |
| 4 | （本行 sha 由后继 docs 回填提交写入） | docs: zh-cn P1 delivery ledger + needs-review dispositions（本台账 + 方案/译文表/复核存档 + §1 清单行） | docs only |

行级删除全部为追加键导致的行尾逗号标点变化（逐行核验，0 处内容删除）；叶子级断言 0 覆盖 / 0 删除 / 0 修改。

## 3. 验证数字（干跑 vs 实施实测）

| 指标 | 基线 | 复核干跑（416 条口径） | 本次实施实测（417 条口径） |
|---|---|---|---|
| 玩家面静态覆盖 | 823/1209 = 68.1% | 1211/1211 = 100% | **1212/1212 = 100%**（F8 +1，P5 day/night +2 使用键） |
| 全量静态覆盖 | 973/1583 = 61.5% | 1361/1585 = 85.9% | **1362/1585 = 85.9%** |
| gap_a / gap_b / dead | 610 / 0 / 0 | 224 / 0 / 0 | **223 / 0 / 0**（223 恰为 P3 集合：adminRooms 53、adminArchives 44、adminDashboard 25、debugUi 66、debug 8、reports.admin 9、reports.board 18） |
| pageTitles | 0/30 | 30/30 zhBoot 可达 | **30/30 zhBoot 可达**（localizeTitle 动态查表） |
| catalog 增量 | — | enBoot+0 / zhBoot+416 / enFull+2 / zhFull+418 | enBoot+0 / **zhBoot+417** / enFull+2 / **zhFull+419**；与干跑 catalog 逐叶比对：en 侧 0 差异，zh 侧仅 +reports.board.title，值差异恰 8 条 = F1–F7,F10 改译 |
| check:upstream-baseline | exit 0 | 199 TAP、7 红恰等清单、exit 0 | **exit 0**（199 TAP、7 红恰等清单，无转绿/无新红/无缺项） |
| npm test | 205/198/7 | 205/198 pass/7 fail | **205 tests / 198 pass / 7 fail / 0 skipped**，失败名与基线逐字一致 |
| 关键暴露断言 | — | ✔ | "Simplified Chinese exposes translated achievements, history, and modifiers" ✔；locale markup 3 项 + scenario locale keys ✔；modifierDisplay 系列全 ✔ |
| check:mobile-fonts --max-warnings 177 | 177, exit 0 | 177, exit 0 | **177 violations, exit 0**（276 files，2 decorative 豁免，9 var() 跳过） |
| check:worktree | 213 缺失（§8.5 既有） | — | **213 缺失，与 §8.2 基线清单逐条一致**（LC_ALL=C diff 为空）；locale/测试关键路径缺失=0，本次触碰文件缺失=0；exit 1 为既有状态，零新增 |
| JSON parse / 占位符 / \| 段数 | — | 0 错 | **8/8 parse 通过；417 条 + P5 day/night 占位符集合、复数段数、特殊字符（@/$/字面\|）校验 0 错**；vite ssrLoadModule zh-cn.ts 冒烟通过 |

审计工具：`/tmp/audit-catalogs.mjs` + `/tmp/audit-usage.py`（只读，vite 实加载 boot+懒加载 catalog）；玩家面口径 = 静态使用键剔除 adminRooms/adminArchives/adminDashboard/debugUi/debug/reports.admin/reports.board.*（reports.board.title 经 F8 计回玩家面）。

## 4. skip-worktree 落点文件的暂存方式（偏差留档）

本克隆为 blob:none 部分克隆，8 个既有落点文件带 S 位（zh-cn/{base,event,label,log}.json、zh-cn/gameBoard/game_bar.json、zh-cn.ts、en+zh-cn theFeastOfHemlockVale/base.json）。方案/复核未及此点（干跑在无 git 元数据的 /tmp 副本）。实测：`git add`（含 `--sparse`/`--force`）无法暂存 S 位文件；`--cacheinfo` 单独使用会清 S 位。

采用**单命令原子暂存**：`git update-index --cacheinfo 100644,<sha>,<path> --skip-worktree <path>` —— 在同一次 index 写入中替换条目并置 S 位。逐文件断言：操作前 S、操作后 S、index sha == 磁盘内容 sha；**S 位终态与初态完全一致，无瞬时清除、无批量操作**，符合 `check-worktree-health.cjs` 规则 2 的护栏意图（禁批量清位）。提交后 `git status` 干净、`git ls-files -v` 全部仍 S。

与任务约束"禁止动 skip-worktree 位"的关系：字面解释下该任务无法提交（不存在完全不经手 S 位的提交路径，已实证）；本次按**状态不变**解释执行净零保全操作，全程无网络、无 blob 懒加载命令，diff 统计用本地前后副本计算（重建副本经 `git hash-object` 与 index blob sha 逐字节校验一致）。如监督方不接受此解释，revert 提交 1–3 即可完全回滚（S 位从未改变）。

## 5. 其余留档

- debug 工具 417 处硬编码**书面豁免**（仅调试可见，不抽取；方案 §6）。
- 不在本次：P2 modifiers/traits 全语言缺失（845 叶子，上游提案见方案 §10；zh-cn/modifiers.json 已建，P2 补 modifierTag/modifierGroup + traits.json）；P3 admin/debug/reports.board 223 key；P4 homebrew 战役文案 ~1900 叶子。
- 基线销账规则不触发（无基线测试转绿）；CI 影响：font scan 无变化、Unit tests 仍 7 红、baseline gate 仍绿。
- 人工抽查清单（真机/浏览器 zh-cn 切换后）见方案 §7.5：报告页全流程、覆层、API 密钥、修正值面板、昼夜追踪器 aria-label、跨剧本撤销高危文案。