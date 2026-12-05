# 简体中文汉化 P2 交付台账（zh-cn P2 delivery ledger）

- 分支/基线：`mobile-ux` @ `c5df9f7`（merge upstream main `4eb1720` 后）。
- 范围：补齐 zh-cn 的 **modifiers / traits 全量汉化**（审计缺口 `modifierTag.*` 471 + `modifierGroup.*` 11 + `modifierPanel.*` 2 + `trait.*` 374 叶子，en 独有、所有非 en 语言回退）。**仅简中**；其它语言待用户答复，本次不做。
- 机器可读存档：`docs/zh-cn-p2/zh-cn-p2-translations.json`（858 条译文 + 实证来源 + status）、`docs/zh-cn-p2/zh-cn-p2-needs-review.json`（29 条待复核 + 理由）。

## 1. 提交清单

| # | sha | 内容 | diff |
|---|---|---|---|
| 1 | `853bd6f` | i18n(zh-cn): P2 modifiers/traits 全量汉化（modifierTag 471 / modifierGroup 11 / modifierPanel +2 / trait 373 + homebrew trait 1，只增不改）+ zh-cn.ts 接线镜像 en.ts | 4 files, +874 −2 |
| 2 | `7adef27` | docs: zh-cn P2 delivery ledger + 译文/needs-review 存档 + §1 清单行 | 3 files |
| 3 | `f2f54a6` | docs: 回填 P2 §1 实施/文档提交 sha | 1 file |
| 4 | `8120a52` | i18n(zh-cn): P2 独立复核修订 96 叶子 + 29 条 needs-review 裁决存档 + 修订脚本 | 5 files, +702 −415 |
| 5 | （本台账提交） | docs: P2 复核台账 §8 + §1 清单行 | 1 file |

## 2. 键数与落地

| 文件 | 变更前叶子 | 变更后叶子 | 净新增 | 说明 |
|---|---|---|---|---|
| `zh-cn/modifiers.json` | 6（modifierPanel） | 490 | +484 | 新增 modifierGroup 11 / modifierTag 471 / modifierPanel pin+unknownSource 2；既有 6 键逐字保留 |
| `zh-cn/traits.json` | 0（不存在） | 373 | +373 | 新建，trait 根，镜像 en/traits.json |
| `homebrew/the-fall-of-the-house-of-usher/locales/zh-cn/traits.json` | 0（不存在） | 1 | +1 | 新建，HouseOfUsher=厄舍府；homebrewTraits glob 自动接入，补齐审计第 374 个 trait 叶子 |
| `zh-cn.ts` | — | — | +3 行 | import traits + `...traits` + `homebrewTraits('zh-cn', traits.trait)`，镜像 en.ts |

**净新增 858 叶子**（471+11+2+373+1）。只增不改：既有 modifierPanel 6 键叶子级断言 0 覆盖 / 0 删除 / 0 修改。

## 3. 术语 grounding 与实证比例

- **trait**：优先取卡面 DB `public/cards_zh-cn.json` 的 `traits`(zh)↔`real_traits`(en) 逐卡对齐投票（4782 张有 traits，8 张段数不齐跳过）。**348/373** 核心 trait 直接卡面实证；另 **20** 个经 catalog 对齐键（Day=昼/Night=夜/Dawn=黎明/Dusk=黄昏/Lunatic=附身/Witness=证人/Culprit=真凶/Sigil=印记/Warehouse=仓库/Part1=第1部分）或卡名 en↔zh 实证（Corsair=海盗/Courage=勇气/Human=人类/Soldier=士兵/Lab=实验室/MiGo=米戈/Montreal=蒙特利尔/Rlyeh=拉莱耶/Tenochtitlan=特诺奇蒂特兰/StMarys=圣玛丽）；homebrew HouseOfUsher=厄舍府（战役 zh 名「厄舍府的倒塌」实证）。**实证合计 369/374 = 98.7%**，5 条 needs-review。
- **modifier**：沿用 P1 锚点「修正值」(modifier) 与既有 `modifier.*` 16 键（skillValue=技能值 / difficulty=难度 / cancelEffects=取消该效果 / cannotCommitCards=无法投入卡牌 / doubleSuccess=两次成功效果 等）；构建 ~90 词术语表，全部取自 zh-cn catalog 对齐键 + 官方卡面 DB（action=行动 / cost=费用 / skill=技能 / skill test=技能检定 / resource=资源 / chaos token=混乱标记 / chaos bag=混乱袋 / damage=伤害 / horror=恐惧 / fight=攻击 / evade=躲避 / engage=交战 / commit=投入 / play=打出 / revelation=显现 / shroud=隐蔽值 / doom=毁灭 / exhaust=横置 / ready=重整 / retaliate=反击 / attack of opportunity=借机攻击 / hunter=猎手 / aloof=冷漠 / spawn=生成 / victory display=胜利区 / exile=放逐 / seal=封印 / curse=诅咒 / bless=祝福 / bonded=绑定 / myriad=多重 / exceptional=卓越 / permanent=永久 / homunculus=人造人 / hazard=危险 / obstacle=障碍 / flooded=淹没 / concealed=隐蔽 / swarming=蜂群 / surge=涌动 / peril=危机 / alert=警戒 / parley=谈判 / explore=探索 / vengeance=复仇 / mythos=神话 / wild=万能 / vehicle=载具 等）。471 条 modifierTag 按术语表组合翻译；24 条 needs-review（术语冲突或无实证组合）。

## 4. needs-review（29 条，**已全部裁决**，见 §8 与存档 `decision/finalZh/adjudication` 字段）

- **trait 5**：Inconspicious=不起眼、PresentDay=现代、Reward=奖励、Yhanthlei=伊汉斯莱、OothNargai=乌斯·纳盖（均无卡面/catalog 实证；后两者为洛夫克拉夫特幻梦境地名音译提案）。
- **modifier 24**：见 `zh-cn-p2-needs-review.json`。主要类别：
  - **术语冲突 9**：upkeep（catalog phase.upkeep=准备 vs 官方卡DB=补给阶段，5 键，从 catalog『准备阶段』）；bonded（catalog=羁绊 vs 卡DB=绑定，2 键，从卡DB『绑定』）；doom threshold（catalog=毁灭数量，2 键，用更准确『毁灭阈值』）。
  - **无实证单词 5**：aspect=面向、foresight=预见、barricade=路障、omnipotent=全能、persist=持续。
  - **en 值非字面/组合提案 10**：MetaModifier(en='Card-specific state')=卡牌特定状态、Semaphore(en='Resolving')=结算中、UIModifier(en='Display')=显示、IsDreamEndpoint=梦境终点、ProvidesProxyUses=代理使用次数、ResumesSuspendedTurn=恢复暂停的回合、EntersLocationNarratedAs=进入地点时叙述为、EncounterCardDistancesAreBidirectional=遭遇卡距离为双向、ConnectsToSelfWhenIsolated=孤立时连接到自身、ChuckFergus2Modifier=查克·费格斯2修正值。

## 5. 验证数字（实施实测）

| 检查 | 结果 |
|---|---|
| 覆盖率审计（enFull vs zhFull） | modifierTag 471/471、modifierGroup 11/11、modifierPanel 8/8、trait 374/374，**缺口全 0** |
| 叶子一一对应 + 占位符/\|段数/@$转义 | modifiers 490/490、traits 373/373，missing 0 / extra 0 / syntax errors 0 |
| check:upstream-baseline | **exit 0**（199 TAP，7 红恰等基线清单，无转绿/新红 → 无需销账） |
| npm test | **205 / 198 pass / 7 fail / 0 skipped** |
| check:mobile-fonts --max-warnings 177 | **177 violations，exit 0** |

## 6. 暂存与约束

- `zh-cn.ts` 带 **S 位**（skip-worktree）：用已验证原子保位暂存 `git update-index --cacheinfo 100644,<sha>,<path> --skip-worktree <path>`（单命令同时替换索引条目并保 S 位），暂存前后断言 S 位不变。新文件（traits.json ×2）无 S 位，正常 `git add`；modifiers.json 为 H 位正常 add。
- 未改上游测试、未动基线清单（7 红不变）、未 rm -rf、**未 push / 未 tag**。

## 7. 待复核要点（已由 §8 独立复核处置）

1. ~~29 条 needs-review~~ → 全部裁决落地（§8）。
2. ~~幻梦境地名音译~~ → 找到官方卡DB实证，从官方译名（伊哈·恩斯雷 / 欧斯-纳尔盖）。
3. modifierTag 组合译名 UI 长度：复核确认否定/除外结构（「不能受到玩家来源的伤害（……除外）」类）一眼可懂，保留语义完整翻译；另将 6 处「更少X」、5 处「计算X」等翻译腔句式改为中文自然语序（§8）。fonts 门 177 不变。

## 8. 独立复核（人类语言认知与易读性，与 P2 实施者无关）

- **修订 96 叶子**（modifierTag 92 + modifierGroup 1 + trait 3），全部为 P2 新增键；P1 modifierPanel 6 键对 `c5df9f7` 基线逐字 0 覆盖，上游文件 0 改动，`zh-cn.ts` 未动（S 位保持）。机器可读修订清单：`docs/zh-cn-p2/apply-review-revisions.py`（含逐条 old/new/理由，可重放断言）。
- **实证方法**：官方卡DB `cards_zh-cn.json` 全量词频投票 + Haskell engine（`backend/arkham-api`）逐构造器语义核对 + P1 既有键锚点。
- **主要类别**：
  1. **术语从官方卡DB**（推翻 catalog 或无实证提案）：upkeep 5 键 准备阶段→**补给阶段**（43卡实证）；swarming 2 键 蜂群→**蜂拥**（21卡 + P1 swarmCards=蜂拥卡）；concealed 2 键 隐蔽→**隐匿**（105卡 + P1 TSK=隐匿小卡，且避免与 shroud=隐蔽值 冲突）；Foresight→**先见**（08064 卡名）；Barricades→**屏障封锁**（01038 Barricade=屏障）。
  2. **错译必改（engine 实证）**：CanIgnoreAspect 面向→**技能替代**（Aspect=InsteadOf 技能替代）；IsPointOfDamage/Horror 是伤害点→**计为1点伤害/恐惧**（ArmInjury 08130「如同1点伤害」）；EnemyAttacksOverride（覆盖）→**攻击对象改变**；AlternateSuccess(fullInvestigation)→**成功改指其他目标**；CanHealAtFull→**未受损时也可治疗**；AsIfTurn→**视为你的回合** 等。
  3. **翻译腔/语法**：「不能被交战」→「不能与其交战」（交战不及物，4 键，另「不能被……进入」1 键）；「更少X」→「X减少」（6 键）；「计算X」→「X（计算值）」（5 键）；「如果…则/如果X修正值」→「…时」（4 键）；「必须被投入」→「必须投入」；「副本」→「同名卡」；「字段/上下文/代理/覆盖/匹配」等程序术语→玩家语言。
  4. **P1 锚点对齐**：AutomaticallyFailIfSucceedByAtLeast 补「或更多」（≥语义）；SkillTestAutomaticallySucceeds→技能检定自动成功；文本框视为空白（卡DB口径）。
- **29 条裁决**：15 修订 / 14 维持。三大冲突定夺：**upkeep=补给阶段**（卡DB 43:1 压倒）、**bonded=绑定**（卡DB 62 全票）、**doom threshold=毁灭阈值**（卡DB 29 全票）。地名不再用音译提案：Yhanthlei=**伊哈·恩斯雷**、OothNargai=**欧斯-纳尔盖**、Inconspicious=**未同谋**（均卡DB实证）；PresentDay=现代 升级为实证（04168+）。
- **仍保留提案（无卡DB实证，理由见存档）**：Omnipotent=全能、Persist=持续、Reward=奖励、IsDreamEndpoint=是梦境终点、ResumesSuspendedTurn、EntersLocationNarratedAs、EncounterCardDistancesAreBidirectional、ConnectsToSelfWhenIsolated（engine 语义核对无误）；MetaModifier=卡牌专属状态（en 值非字面，已润色）；Semaphore/UIModifier（NOT_PRESENTABLE，永不展示，仅备查）。
- **复核后门数字**：en↔zh 叶子 1:1（modifiers 490/490、traits 373/373、homebrew 1/1），占位符/\|段数/@$转义 0 错；覆盖率 modifierTag 471/471、modifierGroup 11/11、modifierPanel 8/8、trait 374/374，缺口 0；`check:upstream-baseline` exit 0（199 TAP，7 红恰等基线）；`npm test` **205/198/7/0**；`check:mobile-fonts --max-warnings 177` **177 violations，exit 0**。
- **未 push / 未 tag**；S 位文件本轮无需改动。
