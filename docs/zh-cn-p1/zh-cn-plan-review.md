# 简体中文翻译方案独立复核报告（复核 pi，对抗性评审）

裁决：**approve-with-fixes**。工程面（落点/接线/占位符/门禁交互/覆盖率口径）全部实证通过；译文内容 2 处重大错误 + 4 处与既有实证冲突 + 若干润色/口径修正。干跑环境 /tmp/review-zhcn/frontend（仓库零改动）。

## 阻塞修复清单（实施前必须改方案与译文表）
1. [F1 MAJOR] deckRestrictions.daisyTomes.description：典籍支援 → **书籍支援**（卡面 DB 81 张 Tome traits 全译"书籍"；方案 §3.9 以卡面 DB 为准）。§2.2 删"Tome=典籍"新术语，改列 §2.1 既有。
2. [F2 MAJOR] label.cost.flipAssetFacedown：两段均改 **将支援翻至背面并放置 {count} 梦境**（cost.ts:236 / 后端 Cost.hs:392：梦境放置在翻面支援上随其入梦境区，非消耗货币）。
3. [F3] gameUi.signOfTheGods：众神印记 → **神迹**（theSearchForKadath 战役文案 3 处实证）。
4. [F4] gameUi.cthulhuRage（原 status=ok 未标记）：克苏鲁之怒 → **克苏鲁的愤怒**（theDoomOfArkhamPartII 战役文案 3 处；Scenario.vue:2034 参考卡追踪器标签）。
5. [F5] event.organizer.replicatingHint：1 个反制标记 → **1 点反制措施**（同屏 event.countermeasures=反制措施 实证；撤回"反制标记"新术语）。
6. [F6] deckUi.attachedToMarket：附属于市场牌组（x {n}） → **附属于地下市场牌库（x {n}）**（09077=Underworld Market 卡名地下市场；游戏内=牌库）。
7. [F7] pageTitles.myListings：我的上架 → **我的列表**（与 customCardSets.myListings 同页一致）。
8. [F8] reports.board.title 移回 P1（落点 base.json，译文"报告看板"）；其余 18 条 reports.board.* 维持 P3。依据：Report.vue:52 玩家可达路由引用该键（fromBoard query 仅 AdminBoard 写入，功能影响极低但口径应一致）。§1/§7 数字同步：P1 静态 386→387、总 416→417、P3 224→223。
9. [F10] deckUi.brandedByEldritchBrand：受惊悚烙刻烙印（x {n}） → **被惊悚烙刻烙印（x {n}）**。

## 文档更正（随台账 commit）
10. [F9] 更正失实备注：塔西尔达（darkMatter 战役有实证）、幽灵遭遇牌库（laidToRest 标题逐字一致）、扭曲（pointOfNoReturn 有实证）；letItRain 备注改"雨景开关 tooltip（非卡名）"。
11. §7.1 全量静态数字改 1361/1585（计 P5 新增 2 使用键）；§2.1 weakness 来源精确到 customCardSets.types.PlayerTreacheryType=弱点（诡计）。

## needs-review 22 条裁决
批准 15 / 改译 7（即 F1,F2,F3,F5,F6,F7,F10 对应条）/ 暂缓 0。另加未标记改译 1 条（F4）。
批准要点：覆层（新术语锚点，14 条 deckUi 随之定稿）、修正值（sharpshooter3 卡文实证）、梦境区、降雨、复制中、幽灵遭遇牌库、灵性扰动（登记新术语）、塔西尔达、静默、发送方式、自制战役、投稿审核、modifierPanel.count/countPlural/open。

## 干跑实测数字（应用 416+P5+接线后）
- 玩家面静态覆盖 823/1209=68.1% → **1211/1211=100%**；gap_a 610→224；gap_b/dead=0
- 全量静态 973/1583=61.5% → 1361/1585=85.9%；pageTitles 30/30 zhBoot 可达
- check:upstream-baseline：199 TAP、7 红恰等清单、exit 0（无转绿/无新红/无缺项）
- npm test：205/198 pass/7 fail，失败名与基线逐字一致
- 关键暴露断言 "Simplified Chinese exposes translated achievements, history, and modifiers" ✔；localeMarkup 4/4 ✔；localeKeyReferences ✔；modifierDisplay ✔
- check:mobile-fonts --max-warnings 177：177 violations exit 0
- catalog 增量：enBoot+0 / zhBoot+416 / enFull+2（战役 day/night）/ zhFull+418；只增不改成立
- 落点映射 416/416 正确；zh-cn/modifiers.json 结构与 en 一致、接线正确；P5 复用 key（close/event.epicMultiplayer）真实存在；战役 label.day/night 改 en+zh-cn 战役 base.json 正确
- 术语表 §2.1 实证 69/69 通过；跨命名空间抽样 75 条除上述发现外无误译

## 实施说明
阻塞项 1–9 均为键值文本替换 + 1 条键增补，不影响已验证结构/接线/门禁结论；实施时按方案 §7 例行复跑即可，无需重跑完整干跑。