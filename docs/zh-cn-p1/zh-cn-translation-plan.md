# 简体中文汉化 P1 实施方案（zh-cn-translation-plan）

- **分支/基线**：mobile-ux @ `d004d62`（upstream main ref `7f1e094`）
- **数据来源**：只读审计（/tmp/audit-report.json、/tmp/audit-catalogs.json，vite 实加载 boot+懒加载 catalog）
- **机器可读译文表**：`research/zh-cn-p1-translations.json`（与本文件 §4 同内容）
- **规模**：417 条（387 静态缺口 key + 30 pageTitles 动态 key）；其中 **22 条 needs-review**（已全部由独立复核裁决：批准 15 / 改译 7，见 §4 处置表）
- **复核**：approve-with-fixes（`research/zh-cn-plan-review.md`）；修复 F1–F10 已落实到本表与 JSON（含 reports.board.title 移回 P1，译文"报告看板"）
- **性质**：纯翻译数据补齐 + 1 个新 json 文件 + 1 行 import + 3 处组件小改；不改任何测试、不动 skip-worktree 位

## 1. 背景与范围

审计结论（详见前次审计报告）：静态 i18n 使用点覆盖 973/1583=61.5%；缺口 610 全部为 a 类（zh-cn json 缺 key），b 类（有译文未接线）=0，c 类玩家面硬编码仅 3 文件 4 处。

**P1 范围**：gap_a 610 − admin/debug 命名空间 205（adminRooms 53、adminArchives 44、adminDashboard 25、debugUi 66、debug 8、reports.admin 9）− reports.board.* 18（AdminBoard.vue 看板，属管理面，移 P3；reports.board.title 经复核 F8 移回 P1——Report.vue:52 玩家可达路由引用）= **387 静态 key**；另加 **pageTitles 30**（浏览器标签题，经 i18n.ts `localizeTitle` 动态查表，审计静态提取不到，catalog 级确认全缺）。注：admin/debug 命名空间另有 150 个使用 key 已被现有译文覆盖，不计入缺口。

**不在本次实施**：P2 modifiers/traits（845 叶子，全语言缺失，见 §10 上游提案）；P3 admin/debug/reports.board（223 key）；P4 homebrew 战役文案（~1900 叶子）。modifierPanel 6 条属 P1 玩家面（ModifierPanel.vue 玩家可见），借新建 `zh-cn/modifiers.json` 落地，P2 再补同文件其余部分。

## 2. 术语表

### 2.1 既有译名（强制沿用，括号内为实证来源）

| 英文 | 固定译名 | 来源 |
|---|---|---|
| investigator | 调查员 | 卡面 DB type_name（111 张） |
| deck（构筑器牌组列表） | 牌组 | nav.myDecks=我的牌组、decks=牌组 |
| deck（游戏内抽牌堆） | 牌库 | fromDeck=从牌库中、gameBar.shortcutDraw=玩家牌库 |
| encounter deck | 遭遇牌库 | fromEncounterDeck |
| campaign | 战役 | catalog 5 处一致 |
| scenario（玩法单元） | 剧本 | catalog 4 处；注意卡面 DB 卡牌类型 Scenario=冒险，两义项并存不混用 |
| act | 场景 | catalog + 卡面 DB type_name 一致 |
| agenda | 密谋 | catalog + 卡面 DB 一致 |
| story | 剧情 | 卡面 DB type_name |
| doom | 毁灭（标记） | token.Doom=毁灭、placeDoom=放置毁灭标记 |
| clue / resource | 线索 / 资源 | token.*、spend 系列 |
| horror / damage | 恐惧 / 伤害 | takeHorror=受到{count}点恐惧 |
| test | 检定 | catalog |
| chaos bag / chaos token | 混乱袋 / 混乱标记 | catalog 混乱袋；token 系列用"标记" |
| location / enemy / treachery / asset / event / skill | 地点 / 敌人 / 诡计 / 支援 / 事件 / 技能 | 卡面 DB type_name（千张级一致） |
| weakness | 弱点 | customCardSets.types.PlayerTreacheryType=弱点（诡计） |
| trauma | 创伤 | label.chooseTrauma=分配创伤 |
| commit | 投入 | toBeCommitted=待投入 |
| taboo list | 禁卡表 | create.tabooList=禁卡表（不用"禁忌"） |
| victory display | 胜利区 | scenario.victoryDisplay |
| evade / fight / parley / resign / engage | 躲避 / 攻击 / 谈判 / 撤退 / 交战 | catalog |
| exhaust / ready | 消耗 / 重整 | catalog（ready 在 UI 就绪语义时用"就绪"，如 readyCount） |
| discard | 弃牌 | catalog |
| undo / replay | 撤销 / 回放 | catalog / watchReplay=观看回放 |
| custom cards / custom card sets | 自定义卡牌 / 自定义卡集 | nav.cardBuilder、customCardSets.title |
| class / level / trait / expansion | 职阶 / 等级 / 特性 / 扩展包 | catalog |
| faction：Guardian/Seeker/Rogue/Mystic/Survivor/Neutral/Mythos | 守护者/探求者/流浪者/潜修者/求生者/中立/神话 | 卡面 DB faction_name |
| swarm（机制） | 蜂拥 | Swarming X=蜂拥X（卡面 DB 卡牌名 Swarm=虫群，仅卡名用） |
| infestation / predation | 蛛群滋生 / 猎杀 | theDreamEaters / theFeastOfHemlockVale 战役文案 |
| spirit deck | 灵魂牌组 | standalone.laidToRest 标题 |
| perspective / fullscreen | 视角 / 全屏 | gameBar.shortcutSwitchPerspective、worldMap.toggleFullscreen |
| epic multiplayer | 史诗多人模式 | event.epicMultiplayer |
| Arkham Horror | 诡镇奇谈 | create.difficultyFlavor.Expert |
| 卡名：Ancestral Knowledge/Bewitching/Stick to the Plan/Eldritch Brand/Hastur/Cosmic Emissary/Replicating Aberration/Main Street/Underworld Market/The Abyss/Subject 8L-08 | 先祖知识/摄魂抓魄/原定计划/惊悚烙刻/哈斯塔/宇宙密使/复制畸变体/大街/地下市场/深渊/个体代号8L-08 | 卡面 DB name |
| Hunch Deck | 直觉牌库 | cardPool.joeDiamond.title（游戏内牌库，用"牌库"） |
| Tome（特性） | 书籍 | 卡面 DB traits（81 张 Tome 卡全译"书籍"；复核 F1，撤回"典籍"） |
| countermeasure | 反制措施 | event.countermeasures（复核 F5，撤回"反制标记"） |

### 2.2 新术语（本次引入，已经独立复核批准确认）

| 英文 | 建议译名 | 理由 |
|---|---|---|
| overlay（deckUi） | **覆层** | "覆盖层"3 字偏长且与 attached（附属）易混；"覆层"2 字适合按钮/徽章。needs-review 锚点：deckUi.overlay |
| modifier（modifierPanel） | **修正值** | 数值修正语义直白；备选"调整值"。P2 全量翻译 modifiers.json 时统一。needs-review 锚点：modifierPanel.count |
| API key / scope / revoke | API 密钥 / 权限范围 / 吊销 | scope 既有 catalog 译"范围"，安全语境加"权限"限定；revoke 用安全领域惯用"吊销" |
| report（玩家问题反馈） | 问题报告 | 与 admin.reports=报告 区分；gameBar.exportLogFormatHint 已有"提交问题报告"用法 |
| Bug / Feature request | 程序错误 / 功能建议 | 面向非技术用户的报告类型 |
| Dream（标记/费用） | 梦境 | DreamingCall=梦境呼唤、The Dream-Quest=梦境探索 同族 |
| MIA | 失踪 | 军事缩略语意译 |
| sticky hand | 手牌固定 | 功能语义（手牌常驻展开），needs-review |
| Day / Night（Hemlock Vale 追踪器） | 昼 / 夜 | 单字对仗，aria-label 简洁 |
| Spiritual Disturbance | 灵性扰动 | 复核批准登记新术语（gameUi.spiritualDisturbance，无 DB 实证） |

## 3. 文风规范

1. **简体中文**，大陆标点（，。？！：（）“”），省略号用 `…`（与 en 一致，不用 ...）。
2. **按钮/动作**：动词短语，≤6 字优先（复制、吊销、重新连接、应用覆层）；进行中态 `动词+中…`（创建中…、提交中…）。
3. **占位符**：`{name}` 等原样保留，前后加空格或量词自然衔接（`{count} 张卡`）；**不得增删改名占位符**（生成时已脚本校验 en/zh 占位符集合一致，0 错）。
4. **vue-i18n 特殊字符**：`|` 是复数分隔符——en 有几段 zh 必须几段（中文无复数，各段可同文；已脚本校验段数一致）；字面 `@` 须写 `{'@'}`、字面 `|` 须写 `{'|'}`、`$` 在消息中无特殊义但链接消息 `@:key` 禁用；本批译文不含字面 @/|。图标占位符（`{skull}` 等）由 messages.ts `escapeIconPlaceholders` 统一处理，译文按普通占位符书写即可。
5. **引号内英文保留**：gameUi.realityAcid.noTimekeepingDetail 的 “time”“watch”“chrono” 是卡名匹配词，保留英文。
6. **品牌/产品名不译**：arkham.build、Discord、GitHub、Fantasy Flight Games (FFG)、Claude；™ 保留。
7. **数字/单位**：`x {n}` 保留原格式（附属于…（x {n}））；`{damage}/3` 保留。
8. 警示/确认句用完整句 + 句号；标题/标签不用句号。
9. 与卡面 DB 译名冲突时**以卡面 DB 为准**（玩家对照实体卡）。

## 4. 全量 P1 key 表（417 条）

落点分布：
- `src/locales/zh-cn/base.json`：384 条（含复核 F8 移回的 reports.board.title）
- `src/locales/zh-cn/event.json`：12 条
- `src/locales/zh-cn/gameBoard/game_bar.json`：10 条
- `src/locales/zh-cn/modifiers.json (新建)`：6 条
- `src/locales/zh-cn/label.json`：3 条
- `src/locales/zh-cn/log.json`：2 条

✅ needs-review 22 条已全部由独立复核裁决（approve-with-fixes）：批准 15 / 改译 7（F1,F2,F3,F5,F6,F7,F10）/ 暂缓 0；另加未标记改译 1 条（F4 gameUi.cthulhuRage）；reports.board.title 移回 P1（F8）。下表状态列的 ⚠️ needs-review 标记保留作历史追溯，译文均已按裁决定稿。

| key | 复核裁决 |
|---|---|
| `apiKeys.sendItAs` | 批准：发送方式 |
| `cardsView.homebrew` | 批准：自制战役 |
| `deckRestrictions.daisyTomes.description` | 改译（F1）：典籍支援→**书籍支援**（卡面 DB 81 张 Tome traits 全译"书籍"，§3.9 以卡面 DB 为准） |
| `deckUi.attachedToMarket` | 改译（F6）：**附属于地下市场牌库（x {n}）**（09077=Underworld Market 卡名地下市场；游戏内=牌库） |
| `deckUi.brandedByEldritchBrand` | 改译（F10）：**被惊悚烙刻烙印（x {n}）** |
| `deckUi.overlay` | 批准：覆层（新术语锚点，14 条 deckUi 覆层词条随之定稿） |
| `event.organizer.replicatingHint` | 改译（F5）：**1 点反制措施**（同屏 event.countermeasures=反制措施 实证；撤回"反制标记"） |
| `gameUi.distortion` | 批准：扭曲（pointOfNoReturn 战役文案有实证；原"无既有译名"备注失实，F9 更正） |
| `gameUi.dreamZone` | 批准：梦境区 |
| `gameUi.letItRain` | 批准：降雨（雨景开关 tooltip，非卡名；F9 更正备注） |
| `gameUi.replicating` | 批准：复制中 |
| `gameUi.signOfTheGods` | 改译（F3）：**神迹**（theSearchForKadath 战役文案 3 处实证） |
| `gameUi.spectralEncounterDeck` | 批准：幽灵遭遇牌库（standalone.laidToRest 标题逐字一致；F9 更正备注） |
| `gameUi.spiritualDisturbance` | 批准：灵性扰动（登记新术语，见 §2.2） |
| `gameUi.spokeHasturOrTassilda` | 批准：塔西尔达（darkMatter 战役文案有实证；原"无既有实证"备注失实，F9 更正） |
| `gameUi.theSilence` | 批准：静默 |
| `label.cost.flipAssetFacedown` | 改译（F2）：**将支援翻至背面并放置 {count} 梦境**（cost.ts:236 / Cost.hs:392：梦境放置在翻面支援上随其入梦境区，非消耗货币） |
| `modifierPanel.count` | 批准：修正值（术语锚点，P2 统一） |
| `modifierPanel.countPlural` | 批准：修正值 |
| `modifierPanel.open` | 批准：修正值 |
| `pageTitles.submissions` | 批准：投稿审核 |
| `pageTitles.myListings` | 改译（F7）：**我的列表**（与 customCardSets.myListings 同页一致） |

### 全表

| key | en 原文 | 建议译文 | 落点文件 | 状态 |
|---|---|---|---|---|
| `apiKeys.caution` | Do not paste your login token into a tool instead. It never expires, covers everything you can do including deleting your account, and cannot be revoked by itself. | 切勿改为把登录令牌粘贴到工具里。登录令牌永不过期，涵盖你的全部权限（包括删除账号），且无法单独吊销。 | base.json | ok |
| `apiKeys.colKey` | Key | 密钥 | base.json | ok |
| `apiKeys.colName` | Name | 名称 | base.json | ok |
| `apiKeys.colScopes` | Scopes | 权限范围 | base.json | ok |
| `apiKeys.colStatus` | Status | 状态 | base.json | ok |
| `apiKeys.copied` | Copied | 已复制 | base.json | ok |
| `apiKeys.copy` | Copy | 复制 | base.json | ok |
| `apiKeys.createFailed` | Could not create the key. | 无法创建密钥。 | base.json | ok |
| `apiKeys.createKey` | Create key | 创建密钥 | base.json | ok |
| `apiKeys.creating` | Creating… | 创建中… | base.json | ok |
| `apiKeys.done` | Done | 完成 | base.json | ok |
| `apiKeys.expiredOn` | expired {date} | {date} 已过期 | base.json | ok |
| `apiKeys.expiresAfter` | Expires after (days, optional) | 过期时间（天，可选） | base.json | ok |
| `apiKeys.intro` | A key lets a tool — an MCP client, a script — write custom cards on your account without signing in as you. It carries only what you grant it, you can revoke it on its own, and you can see when it was last used. | 密钥可以让工具（MCP 客户端、脚本）无需登录你的账号就写入自定义卡牌。它只携带你授予的权限，可以单独吊销，你也能看到它最近一次的使用时间。 | base.json | ok |
| `apiKeys.lastUsed` | last used {date} | 最近使用：{date} | base.json | ok |
| `apiKeys.loadFailed` | Could not load your keys. | 无法加载你的密钥。 | base.json | ok |
| `apiKeys.loading` | Loading… | 加载中… | base.json | ok |
| `apiKeys.namePlaceholder` | Claude on my laptop | 我笔记本上的 Claude | base.json | ok |
| `apiKeys.never` | never | 从不 | base.json | ok |
| `apiKeys.neverUsed` | never used | 从未使用 | base.json | ok |
| `apiKeys.noKeys` | No keys yet. | 还没有密钥。 | base.json | ok |
| `apiKeys.none` | none | 无 | base.json | ok |
| `apiKeys.ready` | “{name}” is ready | “{name}”已就绪 | base.json | ok |
| `apiKeys.revoke` | Revoke | 吊销 | base.json | ok |
| `apiKeys.revokeConfirm` | Revoke "{name}"? Anything using it stops working immediately. | 吊销“{name}”？正在使用它的任何工具都会立即失效。 | base.json | ok |
| `apiKeys.revokeFailed` | Could not revoke the key. | 无法吊销该密钥。 | base.json | ok |
| `apiKeys.revokedOn` | revoked {date} | {date} 已吊销 | base.json | ok |
| `apiKeys.scopeRead` | Read my custom cards | 读取我的自定义卡牌 | base.json | ok |
| `apiKeys.scopeReadHint` | List sets, read card definitions. | 列出卡集、读取卡牌定义。 | base.json | ok |
| `apiKeys.scopeWrite` | Create and change my custom cards | 创建和修改我的自定义卡牌 | base.json | ok |
| `apiKeys.scopeWriteHint` | Save cards, delete cards, create/rename/delete sets. | 保存卡牌、删除卡牌、创建/重命名/删除卡集。 | base.json | ok |
| `apiKeys.sendItAs` | Send it as | 发送方式 | base.json | ⚠️ needs-review |
| `apiKeys.shownOnce` | This is the only time it is shown — only a hash of it is stored. | 这是它唯一一次显示——服务器只保存它的哈希值。 | base.json | ok |
| `apiKeys.title` | API keys | API 密钥 | base.json | ok |
| `apiKeys.whatFor` | What is it for? | 用途是什么？ | base.json | ok |
| `apiKeys.whatMayItDo` | What may it do? | 它可以做什么？ | base.json | ok |
| `cardsView.chapter` | Card chapter | 卡牌章节 | base.json | ok |
| `cardsView.custom` | Custom | 自定义 | base.json | ok |
| `cardsView.hideSets` | Hide card sets | 隐藏卡集 | base.json | ok |
| `cardsView.homebrew` | Homebrew | 自制战役 | base.json | ⚠️ needs-review |
| `cardsView.showSets` | Show card sets | 显示卡集 | base.json | ok |
| `classNames.neutral` | Neutral | 中立 | base.json | ok |
| `connections.abTagline` | Deck builder and collection tracker | 牌组构建与收藏管理工具 | base.json | ok |
| `connections.account` | Account | 账号 | base.json | ok |
| `connections.asksForMore` | This app now asks for more than this connection was given. Reconnect to grant it — what you have already granted keeps working until you do. | 此应用现在请求的权限超出了该连接已获得的授权。请重新连接以授予权限——在此之前，已授予的权限仍可继续使用。 | base.json | ok |
| `connections.authorizationExpires` | Authorization expires | 授权过期时间 | base.json | ok |
| `connections.checkConnection` | Check connection | 检查连接 | base.json | ok |
| `connections.checking` | Checking… | 检查中… | base.json | ok |
| `connections.connect` | Connect arkham.build | 连接 arkham.build | base.json | ok |
| `connections.connected` | Connected | 已连接 | base.json | ok |
| `connections.connectingWillAsk` | Connecting will ask arkham.build to let this app | 连接时将请求 arkham.build 允许此应用 | base.json | ok |
| `connections.disconnect` | Disconnect | 断开连接 | base.json | ok |
| `connections.disconnectConfirm` | Disconnect arkham.build? You can connect again at any time. | 断开 arkham.build 连接？你可以随时重新连接。 | base.json | ok |
| `connections.disconnectFailed` | Could not disconnect. | 无法断开连接。 | base.json | ok |
| `connections.disconnected` | Disconnected from arkham.build. | 已断开 arkham.build 连接。 | base.json | ok |
| `connections.intro` | Link this app to the services you keep decks on. Nothing is shared until you approve it, and you can take it back at any time. | 将此应用与你存放牌组的服务关联。在你批准之前不会共享任何内容，且你可以随时收回授权。 | base.json | ok |
| `connections.loading` | Loading… | 加载中… | base.json | ok |
| `connections.needsReconnecting` | Needs reconnecting | 需要重新连接 | base.json | ok |
| `connections.noAnswer` | The connection did not answer. You may need to reconnect. | 连接无响应。你可能需要重新连接。 | base.json | ok |
| `connections.notConfiguredBanner` | This server has not been given arkham.build client credentials, so there is nothing to connect to yet. | 此服务器尚未配置 arkham.build 客户端凭据，因此暂时没有可连接的服务。 | base.json | ok |
| `connections.notConnected` | Not connected | 未连接 | base.json | ok |
| `connections.opening` | Opening arkham.build… | 正在打开 arkham.build… | base.json | ok |
| `connections.outcome.reported` | arkham.build reported: {outcome} | arkham.build 返回：{outcome} | base.json | ok |
| `connections.passwordNote` | Your arkham.build password never reaches us. We are never granted the ability to delete a deck. | 你的 arkham.build 密码绝不会发送给我们。我们永远不会获得删除牌组的权限。 | base.json | ok |
| `connections.readFailed` | Could not read your arkham.build connection. | 无法读取你的 arkham.build 连接。 | base.json | ok |
| `connections.reconnect` | Reconnect | 重新连接 | base.json | ok |
| `connections.startFailed` | Could not start the connection. | 无法发起连接。 | base.json | ok |
| `connections.stillToGrant` | Still to grant | 尚待授予 | base.json | ok |
| `connections.title` | Connections | 连接 | base.json | ok |
| `connections.unavailable` | Unavailable | 不可用 | base.json | ok |
| `connections.works` | The connection works. | 连接正常。 | base.json | ok |
| `connections.youHaveGranted` | You have granted | 你已授予 | base.json | ok |
| `customCardSets.reviewMarkAdded` | new | 新增 | base.json | ok |
| `customCardSets.reviewMarkChanged` | changed | 已修改 | base.json | ok |
| `customCardSets.reviewMarkRemoved` | dropped | 已移除 | base.json | ok |
| `customCardSets.reviewMarkUnchanged` | {count} unchanged | {count} 项未变 | base.json | ok |
| `deckRestrictions.daisyTomes.description` | {name}'s deck must include at least {minimum} non-weakness Tome assets. | {name} 的牌组必须包含至少 {minimum} 张非弱点的书籍支援。 | base.json | ⚠️ needs-review |
| `deckRestrictions.parallel.description` | At least 1 investigator with parallel content must be chosen. | 必须选择至少 1 名使用平行内容的调查员。 | base.json | ok |
| `deckRestrictions.requiresInvestigator` | This scenario requires {name}. | 此剧本需要 {name}。 | base.json | ok |
| `deckUi.applyOverlay` | Apply overlay | 应用覆层 | base.json | ok |
| `deckUi.attachedToAncestralKnowledge` | Attached to Ancestral Knowledge (x {n}) | 附属于先祖知识（x {n}） | base.json | ok |
| `deckUi.attachedToBewitching` | Attached to Bewitching (x {n}) | 附属于摄魂抓魄（x {n}） | base.json | ok |
| `deckUi.attachedToMarket` | Attached to Market deck (x {n}) | 附属于地下市场牌库（x {n}） | base.json | ⚠️ needs-review |
| `deckUi.attachedToStickToThePlan` | Attached to Stick to the Plan (x {n}) | 附属于原定计划（x {n}） | base.json | ok |
| `deckUi.brandedByEldritchBrand` | Branded by Eldritch Brand (x {n}) | 被惊悚烙刻烙印（x {n}） | base.json | ⚠️ needs-review |
| `deckUi.cancel` | Cancel | 取消 | base.json | ok |
| `deckUi.checkEmailForReset` | Check your email inbox (and spam folder) for instructions on how to reset your password. | 请查收邮件（含垃圾邮件文件夹），按其中说明重置密码。 | base.json | ok |
| `deckUi.clear` | Clear | 清空 | base.json | ok |
| `deckUi.deckRequirements` | Deck Requirements | 牌组要求 | base.json | ok |
| `deckUi.editOverlay` | Edit overlay | 编辑覆层 | base.json | ok |
| `deckUi.filterValidDecks` | Filter Valid Decks | 筛选有效牌组 | base.json | ok |
| `deckUi.fixInBuilder` | Fix in builder | 在构建器中修复 | base.json | ok |
| `deckUi.hunchDeck` | Hunch Deck | 直觉牌库 | base.json | ok |
| `deckUi.inSpiritDeck` | In Spirit deck (x {n}) | 在灵魂牌组中（x {n}） | base.json | ok |
| `deckUi.investigatorKilledOrInsane` | This investigator was killed or driven insane | 该调查员已死亡或陷入疯狂 | base.json | ok |
| `deckUi.investigatorTaken` | This investigator is already taken | 该调查员已被占用 | base.json | ok |
| `deckUi.layCustomCards` | Lay custom cards over this deck | 将自定义卡牌叠加到此牌组 | base.json | ok |
| `deckUi.loading` | Loading... | 加载中… | base.json | ok |
| `deckUi.logout` | Logout | 退出登录 | base.json | ok |
| `deckUi.mainDeck` | Main Deck | 主牌组 | base.json | ok |
| `deckUi.missingCardTooltip` | This card has no definition in this game, so it does nothing. Open it in the card builder to restore it, or build it again if it was deleted. | 此卡牌在本局游戏中没有定义，因此不产生任何效果。请在卡牌构建器中打开它以恢复；若已删除，则需重新构建。 | base.json | ok |
| `deckUi.overlay` | Overlay | 覆层 | base.json | ⚠️ needs-review |
| `deckUi.overlayApplied` | Overlay applied | 覆层已应用 | base.json | ok |
| `deckUi.overlayApplyError` | Could not apply the overlay | 无法应用覆层 | base.json | ok |
| `deckUi.overlayBadgeTitle` | Overlay — this deck is laid over with custom cards | 覆层——此牌组叠加了自定义卡牌 | base.json | ok |
| `deckUi.overlayDeckTitle` | This deck is laid over with custom cards | 此牌组叠加了自定义卡牌 | base.json | ok |
| `deckUi.overlayHelpCampaign` | Overlays allow you to add custom cards to your deck to use during the campaign. If custom cards cost trauma or xp this will not be reflected in game. | 覆层允许你在战役期间向牌组添加自定义卡牌。若自定义卡牌需要创伤或经验值花费，游戏中不会体现这些花费。 | base.json | ok |
| `deckUi.overlayHelpDeck` | Custom cards, laid over this deck. Pick what to add below; take cards out with the − on each card in the list. The deck's own list is kept, so removing the overlay puts it back exactly as it was. | 叠加到此牌组的自定义卡牌。在下方选择要添加的卡牌；用列表中每张卡上的 − 移除。牌组本身的列表保持不变，移除覆层即可完全恢复原样。 | base.json | ok |
| `deckUi.overlayHelpGame` | Custom cards, laid over this deck for this game only. The deck itself is not changed. | 仅本局游戏叠加到此牌组的自定义卡牌。牌组本身不会被修改。 | base.json | ok |
| `deckUi.overlayRemoveError` | Could not remove the overlay | 无法移除覆层 | base.json | ok |
| `deckUi.overlayRemoved` | Overlay removed | 覆层已移除 | base.json | ok |
| `deckUi.overlaySaveError` | Could not save the overlay | 无法保存覆层 | base.json | ok |
| `deckUi.putOneBack` | Put one back | 放回一张 | base.json | ok |
| `deckUi.randomWeaknessPool` | Random basic weakness pool | 随机基础弱点池 | base.json | ok |
| `deckUi.removeOverlay` | Remove overlay | 移除覆层 | base.json | ok |
| `deckUi.removeOverlayTitle` | Remove the overlay — the deck's own list comes back exactly as it was | 移除覆层——牌组本身的列表将完全恢复原样 | base.json | ok |
| `deckUi.replayControls` | Replay controls | 回放控制 | base.json | ok |
| `deckUi.replayStepFailed` | Could not load this replay step. | 无法加载此回放步骤。 | base.json | ok |
| `deckUi.retry` | Retry | 重试 | base.json | ok |
| `deckUi.selectAll` | Select all | 全选 | base.json | ok |
| `deckUi.showingValidDecks` | Showing Valid Decks | 正在显示有效牌组 | base.json | ok |
| `deckUi.sideDeck` | Side Deck | 副牌组 | base.json | ok |
| `deckUi.taboo` | Taboo: {list} | 禁卡表：{list} | base.json | ok |
| `deckUi.tabooList` | Taboo List: {list} | 禁卡表：{list} | base.json | ok |
| `deckUi.takeOneOut` | Take one out | 取出一张 | base.json | ok |
| `deckUi.unableToValidate` | Unable to validate deck | 无法验证牌组 | base.json | ok |
| `deckUi.validDecks` | Valid decks | 有效牌组 | base.json | ok |
| `deckUi.wasBranded` | {name} was branded | {name} 已被烙印 | base.json | ok |
| `deckUi.weaknessPoolAll` | All printed basic weaknesses | 所有已印刷的基础弱点 | base.json | ok |
| `deckUi.weaknessPoolCustomSets` | 1 custom set \| {n} custom sets | 1 个自定义卡集 \| {n} 个自定义卡集 | base.json | ok |
| `deckUi.weaknessPoolHelp` | Select printed or custom sets. Leave all sets unselected to use the full printed pool. | 选择已印刷或自定义卡集。全部不选则使用完整的已印刷弱点池。 | base.json | ok |
| `deckUi.weaknessPoolProducts` | {count} products selected | 已选 {count} 个产品 | base.json | ok |
| `event.organizer.firstReadyGroup` | First ready group | 第一个就绪分组 | event.json | ok |
| `event.organizer.group` | Group | 分组 | event.json | ok |
| `event.organizer.mainStreetHint` | Groups appear here after an investigator activates Main Street. Resolving the swap is a permanent undo barrier. | 调查员激活大街后，分组会显示在这里。结算交换将形成永久性的撤销屏障。 | event.json | ok |
| `event.organizer.mainStreetSwap` | Main Street group swap | 大街分组交换 | event.json | ok |
| `event.organizer.offerReplication` | Offer replication | 提供复制 | event.json | ok |
| `event.organizer.replicateCondition` | Replicate condition | 复制状况 | event.json | ok |
| `event.organizer.replicatingAberration` | Replicating Aberration | 复制畸变体 | event.json | ok |
| `event.organizer.replicatingHint` | Nominate a spotted condition. The chosen group may spend 1 countermeasure to cancel it. | 指定一个已被发现的状况。被选中的分组可以花费 1 点反制措施来取消它。 | event.json | ⚠️ needs-review |
| `event.organizer.secondReadyGroup` | Second ready group | 第二个就绪分组 | event.json | ok |
| `event.organizer.selectGroup` | Select group | 选择分组 | event.json | ok |
| `event.organizer.swapInvestigators` | Swap investigators | 交换调查员 | event.json | ok |
| `event.organizer.target` | Target | 目标 | event.json | ok |
| `footer.avifUnsupported` | Your browser does not support AVIF images. Please update your browser or switch to a different one. | 你的浏览器不支持 AVIF 图像。请更新浏览器或更换其他浏览器。 | base.json | ok |
| `footer.ffg` | Fantasy Flight Games (FFG) | Fantasy Flight Games (FFG) | base.json | ok |
| `footer.gameName` | Arkham Horror: The Card Game™ | 诡镇奇谈：卡牌版™ | base.json | ok |
| `footer.updateBrowser` | Please update your browser | 请更新你的浏览器 | base.json | ok |
| `gameBar.bugBlocking` | I cannot carry on playing until this is fixed | 修复前我无法继续游戏 | gameBoard/game_bar.json | ok |
| `gameBar.bugFiled` | Bug Filed | 问题已提交 | gameBoard/game_bar.json | ok |
| `gameBar.bugFiledBody` | Filed as report #{number}. Replies land there, and on your home page. | 已提交为报告 #{number}。回复会显示在那里和你的首页。 | gameBoard/game_bar.json | ok |
| `gameBar.bugFiledOpen` | Open the report | 打开报告 | gameBoard/game_bar.json | ok |
| `gameBar.bugFiling` | Filing… | 提交中… | gameBoard/game_bar.json | ok |
| `gameBar.redo` | Redo | 重做 | gameBoard/game_bar.json | ok |
| `gameBar.settings.autoScaleCards` | Let cards grow past their usual size on a screen with room to spare. They are never drawn smaller than normal — on a display under about 1600px wide this changes nothing. | 在空间充裕的屏幕上允许卡牌放大到超过常规尺寸。卡牌绝不会缩小到低于正常尺寸——在宽度小于约 1600px 的显示器上此设置无效果。 | gameBoard/game_bar.json | ok |
| `gameBar.settings.autoScaleCardsTitle` | Scale Cards To The Screen | 卡牌随屏幕缩放 | gameBoard/game_bar.json | ok |
| `gameBar.settings.customCardsTitle` | Custom Cards | 自定义卡牌 | gameBoard/game_bar.json | ok |
| `gameBar.shortcutRedo` | Redo the last undo | 重做上一次撤销 | gameBoard/game_bar.json | ok |
| `gameUi.act` | Act | 场景 | base.json | ok |
| `gameUi.actionBlocked` | This action cannot be spent while the restriction is active | 限制生效期间无法执行此行动 | base.json | ok |
| `gameUi.agenda` | Agenda | 密谋 | base.json | ok |
| `gameUi.anInvestigator` | an investigator | 一名调查员 | base.json | ok |
| `gameUi.attachedCards` | Attached cards | 附属卡牌 | base.json | ok |
| `gameUi.cards` | Cards | 卡牌 | base.json | ok |
| `gameUi.cardsClickToView` | {label} ({count}) — click to view | {label}（{count}）——点击查看 | base.json | ok |
| `gameUi.cardsInTheAbyss` | {count} cards in The Abyss | 深渊中有 {count} 张卡 | base.json | ok |
| `gameUi.cardsUnderneath` | Cards underneath | 下方卡牌 | base.json | ok |
| `gameUi.choose` | Choose | 选择 | base.json | ok |
| `gameUi.chooseTokensToCancel` | Choose token to cancel \| Choose tokens to cancel | 选择要取消的标记 \| 选择要取消的标记 | base.json | ok |
| `gameUi.chooseTokensToIgnore` | Choose token to ignore \| Choose tokens to ignore | 选择要忽略的标记 \| 选择要忽略的标记 | base.json | ok |
| `gameUi.chooseTokensToResolve` | Choose token to resolve \| Choose tokens to resolve | 选择要结算的标记 \| 选择要结算的标记 | base.json | ok |
| `gameUi.clickToEnact` | Click to enact | 点击执行 | base.json | ok |
| `gameUi.clickToViewDeck` | {base} — click to view deck | {base}——点击查看牌组 | base.json | ok |
| `gameUi.closeHand` | Close hand | 关闭手牌 | base.json | ok |
| `gameUi.confirm` | Confirm | 确认 | base.json | ok |
| `gameUi.cthulhuDeckResolving` | Cthulhu deck card currently resolving | 正在结算克苏鲁牌库卡牌 | base.json | ok |
| `gameUi.cthulhuRage` | Cthulhu's Rage | 克苏鲁的愤怒 | base.json | ok |
| `gameUi.darkTraitRemoved` | The Dark trait is removed | 黑暗特性已被移除 | base.json | ok |
| `gameUi.disableStickyHand` | Disable sticky hand | 关闭手牌固定 | base.json | ok |
| `gameUi.distortion` | Distortion | 扭曲 | base.json | ⚠️ needs-review |
| `gameUi.dreamZone` | Dreaming | 梦境区 | base.json | ⚠️ needs-review |
| `gameUi.dreamsRemaining` | No room left for another dreaming card \| Room for {count} more dreaming card \| Room for {count} more dreaming cards | 没有空间容纳更多梦境卡 \| 还可容纳 {count} 张梦境卡 \| 还可容纳 {count} 张梦境卡 | base.json | ok |
| `gameUi.enableStickyHand` | Enable sticky hand | 开启手牌固定 | base.json | ok |
| `gameUi.enactCard` | Enact card {code} | 执行卡牌 {code} | base.json | ok |
| `gameUi.encounterDeck` | Encounter deck | 遭遇牌库 | base.json | ok |
| `gameUi.exitFullscreenLocations` | Exit fullscreen locations (Esc) | 退出地点全屏（Esc） | base.json | ok |
| `gameUi.fullscreenLocations` | Expand locations to full screen | 地点展开为全屏 | base.json | ok |
| `gameUi.hidden` | Hidden | 隐藏 | base.json | ok |
| `gameUi.infestationBag` | Infestation Bag | 蛛群滋生袋 | base.json | ok |
| `gameUi.letItRain` | Let it rain | 降雨 | base.json | ⚠️ needs-review |
| `gameUi.lightsBackOn` | Turn the lights back on | 重新开灯 | base.json | ok |
| `gameUi.lightsOff` | Lights off | 关灯 | base.json | ok |
| `gameUi.lightsOn` | Lights on | 开灯 | base.json | ok |
| `gameUi.lockLocations` | Lock locations | 锁定地点 | base.json | ok |
| `gameUi.mainStreet` | Main Street | 大街 | base.json | ok |
| `gameUi.mia` | MIA | 失踪 | base.json | ok |
| `gameUi.pendingCount` | {count} pending | {count} 待处理 | base.json | ok |
| `gameUi.playableAsIfInHand` | Out of play cards playable as if in hand | 离场卡牌可如同在手牌中一样使用 | base.json | ok |
| `gameUi.predationBag` | Predation Bag | 猎杀袋 | base.json | ok |
| `gameUi.rainOff` | Rain off | 停止降雨 | base.json | ok |
| `gameUi.rainOn` | Rain on | 开始降雨 | base.json | ok |
| `gameUi.readyCount` | {count} ready | {count} 就绪 | base.json | ok |
| `gameUi.realityAcid.cannotSpeak` | {name} cannot speak | {name} 无法说话 | base.json | ok |
| `gameUi.realityAcid.gibberish` | Gibberish only | 只能胡言乱语 | base.json | ok |
| `gameUi.realityAcid.gibberishDetail` | The concept of language is devoured until the end of the investigation phase. | 语言的概念被吞噬，直到调查阶段结束。 | base.json | ok |
| `gameUi.realityAcid.noCrossCommits` | No cross-commits | 禁止交叉投入 | base.json | ok |
| `gameUi.realityAcid.noCrossCommitsDetail` | Friendships are devoured until the end of the round. | 友谊被吞噬，直到本轮结束。 | base.json | ok |
| `gameUi.realityAcid.noDiscardPiles` | No discard piles | 没有弃牌堆 | base.json | ok |
| `gameUi.realityAcid.noDiscardPilesDetail` | Until the end of the next mythos phase, cards that would be placed in an investigator discard pile are devoured instead. | 直到下一个神话阶段结束，本应放入调查员弃牌堆的卡牌改为被吞噬。 | base.json | ok |
| `gameUi.realityAcid.noFood` | No food or drinks | 没有食物和饮料 | base.json | ok |
| `gameUi.realityAcid.noFoodDetail` | {damage}/3 damage dealt to Subject 8L-08 | 对个体代号8L-08 造成 {damage}/3 点伤害 | base.json | ok |
| `gameUi.realityAcid.noSpeaking` | No speaking/noise | 禁止说话/出声 | base.json | ok |
| `gameUi.realityAcid.noSpeakingDetail` | One or more investigators cannot speak or make noise until the end of the round. | 一名或多名调查员无法说话或出声，直到本轮结束。 | base.json | ok |
| `gameUi.realityAcid.noTimekeeping` | No timekeeping | 禁止计时 | base.json | ok |
| `gameUi.realityAcid.noTimekeepingDetail` | Until the agenda advances, investigators cannot use time-keeping devices, ask about the time, or trigger abilities on cards with “time,” “watch,” or “chrono” in their title. | 直到密谋推进前，调查员不能使用计时设备、询问时间，或触发标题含“time”“watch”“chrono”的卡牌能力。 | base.json | ok |
| `gameUi.replicating` | Replicating | 复制中 | base.json | ⚠️ needs-review |
| `gameUi.resetLocations` | Reset location positions | 重置地点位置 | base.json | ok |
| `gameUi.scenarioReminders` | Scenario reminders | 剧本提示 | base.json | ok |
| `gameUi.selectTaskToPreview` | Select a task to preview its card. | 选择一个任务以预览其卡牌。 | base.json | ok |
| `gameUi.signOfTheGods` | Sign of the Gods | 神迹 | base.json | ⚠️ needs-review |
| `gameUi.someone` | Someone | 某人 | base.json | ok |
| `gameUi.spectralEncounterDeck` | Spectral encounter deck | 幽灵遭遇牌库 | base.json | ⚠️ needs-review |
| `gameUi.spiritDeckTitle` | Spirit deck | 灵魂牌组 | base.json | ok |
| `gameUi.spiritualDisturbance` | Spiritual Disturbance | 灵性扰动 | base.json | ⚠️ needs-review |
| `gameUi.spokeHastur` | Record that {name} spoke HASTUR aloud and take 1 horror. | 记录 {name} 大声说出哈斯塔，并受到 1 点恐惧。 | base.json | ok |
| `gameUi.spokeHasturOrTassilda` | Record that {name} spoke HASTUR or TASSILDA aloud and take 1 horror. | 记录 {name} 大声说出哈斯塔或塔西尔达，并受到 1 点恐惧。 | base.json | ⚠️ needs-review |
| `gameUi.stopRain` | Stop the rain | 停止降雨 | base.json | ok |
| `gameUi.storyCards` | Story cards ({count}) | 剧情卡（{count}） | base.json | ok |
| `gameUi.storyCardsClickToView` | Story cards ({count}) — click to view | 剧情卡（{count}）——点击查看 | base.json | ok |
| `gameUi.storyCardsNextToAct` | {count} story cards next to the act | 场景旁有 {count} 张剧情卡 | base.json | ok |
| `gameUi.swarmCards` | Swarm Cards ({count}) | 蜂拥卡（{count}） | base.json | ok |
| `gameUi.swarmHostWarning` | This host cannot be defeated while it has swarm cards attached. | 该宿主附有蜂拥卡时无法被击败。 | base.json | ok |
| `gameUi.switchPerspective` | Switch to this investigator's perspective | 切换为该调查员视角 | base.json | ok |
| `gameUi.theSilence` | The Silence | 静默 | base.json | ⚠️ needs-review |
| `gameUi.theSilenceBody` | If you look at the Cosmic Emissary enemy for more than 15 seconds at a time, you are | 如果你单次注视宇宙密使敌人超过 15 秒，就会 | base.json | ok |
| `gameUi.theSilenceInsane` | driven insane. | 陷入疯狂。 | base.json | ok |
| `gameUi.tokensToAssign` | Tokens to assign | 待分配的标记 | base.json | ok |
| `gameUi.totalClues` | Total Spendable Clues | 可用线索总数 | base.json | ok |
| `gameUi.totalDoom` | Total Doom | 毁灭总数 | base.json | ok |
| `gameUi.turnLightsOff` | Turn the lights off | 关灯 | base.json | ok |
| `gameUi.underworldMarket` | Underworld Market | 地下市场 | base.json | ok |
| `gameUi.unhandledTokenChoice` | Token choice was unhandled, please report with: | 标记选择未被处理，请提交问题报告并附上： | base.json | ok |
| `gameUi.unknownCard` | Unknown card | 未知卡牌 | base.json | ok |
| `gameUi.unlockLocations` | Unlock locations to drag | 解锁地点以拖动 | base.json | ok |
| `gameUi.use` | Use | 使用 | base.json | ok |
| `gameUi.victory` | Victory {victory}. | 胜利 {victory}。 | base.json | ok |
| `gameUi.viewUnderworldMarket` | View Underworld Market known order | 查看地下市场已知顺序 | base.json | ok |
| `gameUi.willBeDefeated` | Will be defeated | 将被击败 | base.json | ok |
| `home.announcements` | Announcements | 公告 | base.json | ok |
| `home.community.body` | Join the Discord to ask rules questions, report problems, and find other investigators to play with. | 加入 Discord 提问规则、反馈问题，并寻找其他调查员一起游戏。 | base.json | ok |
| `home.community.join` | Join the Discord | 加入 Discord | base.json | ok |
| `home.community.title` | Community | 社区 | base.json | ok |
| `home.feedLabel` | Announcements and news | 公告与新闻 | base.json | ok |
| `home.loadingGame` | Loading… | 加载中… | base.json | ok |
| `home.thirdEdition.title` | Third Edition | 第三版 | base.json | ok |
| `home.thirdEdition.visit` | Play Third Edition | 游玩第三版 | base.json | ok |
| `investigatorRow.noTaboo` | No taboo list | 未设置禁卡表 | base.json | ok |
| `investigatorRow.setTaboo` | Set taboo list | 设置禁卡表 | base.json | ok |
| `investigatorRow.tabooError` | Could not change the taboo list | 无法更改禁卡表 | base.json | ok |
| `label.cost.dream` | {count} Dream \| {count} Dreams | {count} 梦境 \| {count} 梦境 | label.json | ok |
| `label.cost.flipAssetFacedown` | Flip facedown with {count} dream \| Flip facedown with {count} dreams | 将支援翻至背面并放置 {count} 梦境 \| 将支援翻至背面并放置 {count} 梦境 | label.json | ⚠️ needs-review |
| `label.cost.placeDream` | Place {count} dream on a dreaming card \| Place {count} dreams on a dreaming card | 在梦境卡上放置 {count} 梦境 \| 在梦境卡上放置 {count} 梦境 | label.json | ok |
| `log.undoAcrossScenarioConfirm` | This entry is from an EARLIER SCENARIO. Undoing to it takes the whole campaign back out of the scenario you are playing, to just before "{entry}", and everything since — including any scenario you have finished — is lost for good. Are you sure? | 此条目来自更早的剧本。撤销到该条目会让整个战役退出当前正在游玩的剧本，回到“{entry}”之前，此后的一切——包括已完成的剧本——都将永久丢失。确定吗？ | log.json | ok |
| `log.undoAcrossScenarioConfirmPlain` | This entry is from an EARLIER SCENARIO. Undoing to it takes the whole campaign back out of the scenario you are playing, and everything since — including any scenario you have finished — is lost for good. Are you sure? | 此条目来自更早的剧本。撤销到该条目会让整个战役退出当前正在游玩的剧本，此后的一切——包括已完成的剧本——都将永久丢失。确定吗？ | log.json | ok |
| `modifierPanel.count` | {count} modifier | {count} 个修正值 | modifiers.json (新建) | ⚠️ needs-review |
| `modifierPanel.countPlural` | {count} modifiers | {count} 个修正值 | modifiers.json (新建) | ⚠️ needs-review |
| `modifierPanel.more` | +{count} more | 还有 {count} 个 | modifiers.json (新建) | ok |
| `modifierPanel.none` | Nothing is modifying this card. | 没有修正此卡牌的效果。 | modifiers.json (新建) | ok |
| `modifierPanel.open` | Show modifiers | 显示修正值 | modifiers.json (新建) | ⚠️ needs-review |
| `modifierPanel.source` | Source | 来源 | modifiers.json (新建) | ok |
| `nav.reports` | Reports | 问题报告 | base.json | ok |
| `questionFilter.allClasses` | All classes | 所有职阶 | base.json | ok |
| `questionFilter.allLevels` | All levels | 所有等级 | base.json | ok |
| `questionFilter.allPacks` | All expansions | 所有扩展包 | base.json | ok |
| `questionFilter.allTraits` | All traits | 所有特性 | base.json | ok |
| `questionFilter.allTypes` | All types | 所有类型 | base.json | ok |
| `questionFilter.choose` | Choose {name} | 选择 {name} | base.json | ok |
| `questionFilter.class` | Class | 职阶 | base.json | ok |
| `questionFilter.clear` | Reset filters | 重置筛选 | base.json | ok |
| `questionFilter.collectionTitle` | Search your collection | 搜索你的收藏 | base.json | ok |
| `questionFilter.customCards` | Custom cards | 自定义卡牌 | base.json | ok |
| `questionFilter.gridView` | Grid view | 网格视图 | base.json | ok |
| `questionFilter.includeCustom` | Include custom cards | 包含自定义卡牌 | base.json | ok |
| `questionFilter.level` | Level | 等级 | base.json | ok |
| `questionFilter.listView` | List view | 列表视图 | base.json | ok |
| `questionFilter.name` | Name | 名称 | base.json | ok |
| `questionFilter.noResults` | No matching cards | 没有匹配的卡牌 | base.json | ok |
| `questionFilter.original` | Original order | 原始顺序 | base.json | ok |
| `questionFilter.pack` | Expansion | 扩展包 | base.json | ok |
| `questionFilter.results` | {count} / {total} cards | {count} / {total} 张卡 | base.json | ok |
| `questionFilter.search` | Search | 搜索 | base.json | ok |
| `questionFilter.searchPlaceholder` | Search cards… | 搜索卡牌… | base.json | ok |
| `questionFilter.sort` | Sort by | 排序方式 | base.json | ok |
| `questionFilter.trait` | Trait | 特性 | base.json | ok |
| `questionFilter.tryFilters` | Try another search or adjust your filters. | 换个搜索词，或调整筛选条件。 | base.json | ok |
| `questionFilter.type` | Type | 类型 | base.json | ok |
| `questionFilter.view` | Card view | 卡牌视图 | base.json | ok |
| `registrationClosed.body` | This server is invite only and is not accepting new accounts right now. | 此服务器仅限邀请，暂不开放新账号注册。 | base.json | ok |
| `registrationClosed.title` | Registration is closed | 注册已关闭 | base.json | ok |
| `reports.blocking` | Blocks a game | 阻碍游戏进行 | base.json | ok |
| `reports.blockingLong` | The reporter cannot carry on playing | 报告者无法继续游戏 | base.json | ok |
| `reports.board.title` | Board | 报告看板 | base.json | ok |
| `reports.by` | by {who} | {who} 提交 | base.json | ok |
| `reports.byGithub` | by {who} on GitHub | {who} 在 GitHub 提交 | base.json | ok |
| `reports.byNobody` | filed on GitHub | 在 GitHub 提交 | base.json | ok |
| `reports.confirmDeleteReply` | Take this reply down? | 删除这条回复？ | base.json | ok |
| `reports.duplicateOf` | Duplicate of #{number} | 与 #{number} 重复 | base.json | ok |
| `reports.file` | File a report | 提交问题报告 | base.json | ok |
| `reports.filter.all` | All | 全部 | base.json | ok |
| `reports.filter.closed` | Finished | 已完成 | base.json | ok |
| `reports.filter.open` | Still open | 进行中 | base.json | ok |
| `reports.game.export` | Download the export | 下载导出文件 | base.json | ok |
| `reports.game.goneBody` | This game no longer exists. | 此游戏已不存在。 | base.json | ok |
| `reports.game.open` | Open the game | 打开游戏 | base.json | ok |
| `reports.game.openTable` | Open the table | 打开牌桌 | base.json | ok |
| `reports.game.playedOn` | {steps} steps have been played since | 此后已进行 {steps} 步 | base.json | ok |
| `reports.game.step` | Reported at step | 报告时步骤 | base.json | ok |
| `reports.game.title` | The game it came from | 来源游戏 | base.json | ok |
| `reports.hiddenFlag` | Hidden | 已隐藏 | base.json | ok |
| `reports.image.attach` | Add an image | 添加图片 | base.json | ok |
| `reports.image.attached` | An image attached to this report | 此报告附带的图片 | base.json | ok |
| `reports.image.failed` | That image could not be uploaded. | 图片上传失败。 | base.json | ok |
| `reports.image.hint` | Drop or paste a screenshot anywhere in the box | 将截图拖入或粘贴到框内任意位置 | base.json | ok |
| `reports.image.notAnImage` | That file is not an image. | 该文件不是图片。 | base.json | ok |
| `reports.image.remove` | Take this image out of the reply | 从回复中移除这张图片 | base.json | ok |
| `reports.image.uploading` | Uploading… | 上传中… | base.json | ok |
| `reports.kind.bug` | Bug | 程序错误 | base.json | ok |
| `reports.kind.feature` | Feature request | 功能建议 | base.json | ok |
| `reports.loadFailed` | That list could not be loaded. Try again in a moment. | 列表加载失败。请稍后重试。 | base.json | ok |
| `reports.loading` | Loading… | 加载中… | base.json | ok |
| `reports.log.dev` | Dev | 开发者 | base.json | ok |
| `reports.log.fromGithub` | GitHub | GitHub | base.json | ok |
| `reports.log.somebody` | Someone | 某人 | base.json | ok |
| `reports.log.title` | Conversation | 对话记录 | base.json | ok |
| `reports.new.blocking` | I cannot carry on playing until this is fixed | 修复前我无法继续游戏 | base.json | ok |
| `reports.new.bugHint` | Something the site got wrong | 网站出错的地方 | base.json | ok |
| `reports.new.bugPlaceholder` | What you did, what you expected, and what happened instead. | 你做了什么、期望发生什么、实际发生了什么。 | base.json | ok |
| `reports.new.failed` | That report could not be filed. | 问题报告提交失败。 | base.json | ok |
| `reports.new.featureHint` | Something you would like it to do | 你希望它具备的功能 | base.json | ok |
| `reports.new.featurePlaceholder` | What you would like to be able to do, and why. | 你希望能够做什么，以及原因。 | base.json | ok |
| `reports.new.filing` | Filing… | 提交中… | base.json | ok |
| `reports.new.game` | Which game | 哪个游戏 | base.json | ok |
| `reports.new.gameHint` | Attaching the game sends its last 30 steps along, which is usually the difference between a bug that can be fixed and one that cannot. | 附上游戏会同时发送其最近 30 步记录，这通常决定了问题能否被修复。 | base.json | ok |
| `reports.new.kind` | What is this? | 这是什么类型？ | base.json | ok |
| `reports.new.noGame` | Not about a particular game | 与特定游戏无关 | base.json | ok |
| `reports.new.similar` | Already reported? | 已经有人报告过？ | base.json | ok |
| `reports.new.similarDismiss` | These are all different | 这些都是不同的问题 | base.json | ok |
| `reports.new.similarHint` | If one of these is the same thing, say so there instead — a reply on the report that exists reaches the same people, and keeps the answer in one place. | 如果其中有相同的问题，请改到那边回复——在已有报告下回复能触达同样的人，也让答案集中在一处。 | base.json | ok |
| `reports.new.submit` | File it | 提交 | base.json | ok |
| `reports.new.summary` | In one line | 一句话概括 | base.json | ok |
| `reports.new.summaryPlaceholder` | What went wrong, briefly | 简述出了什么问题 | base.json | ok |
| `reports.new.title` | File a report | 提交问题报告 | base.json | ok |
| `reports.new.whatHappened` | What happened | 发生了什么 | base.json | ok |
| `reports.new.whatYouWant` | What you would like | 你希望怎样 | base.json | ok |
| `reports.news` | Something has happened since you last looked | 自你上次查看后有了新动态 | base.json | ok |
| `reports.next` | Next | 下一个 | base.json | ok |
| `reports.none` | Nothing here. Either everything is fixed, or nothing has been filed yet. | 这里空空如也。要么问题都已修复，要么还没有人提交报告。 | base.json | ok |
| `reports.notFound` | There is no report with that number. | 没有该编号的报告。 | base.json | ok |
| `reports.notify.failed` | That could not be changed. Try again in a moment. | 修改失败。请稍后重试。 | base.json | ok |
| `reports.notify.help` | Replies and status changes go to your account's email address. Off until you ask for them. | 回复和状态变更会发送到你账号的邮箱。默认关闭，按需开启。 | base.json | ok |
| `reports.notify.label` | Email me when this changes | 有变化时给我发邮件 | base.json | ok |
| `reports.notify.title` | Email updates | 邮件通知 | base.json | ok |
| `reports.pageOf` | Page {page} of {pages} — {total} reports | 第 {page}/{pages} 页——共 {total} 份报告 | base.json | ok |
| `reports.panel.all` | All reports → | 全部报告 → | base.json | ok |
| `reports.panel.archive` | Archived ({count}) | 已归档（{count}） | base.json | ok |
| `reports.panel.archiveTitle` | Archived | 已归档 | base.json | ok |
| `reports.panel.fewer` | Show fewer | 收起 | base.json | ok |
| `reports.panel.more` | Show {count} more | 再显示 {count} 条 | base.json | ok |
| `reports.panel.title` | Your reports | 我的报告 | base.json | ok |
| `reports.previous` | Previous | 上一个 | base.json | ok |
| `reports.product.3ed` | 3e | 三版 | base.json | ok |
| `reports.reopen` | Reopen | 重新打开 | base.json | ok |
| `reports.reopenFailed` | That report could not be reopened. | 无法重新打开该报告。 | base.json | ok |
| `reports.reopening` | Reopening… | 重新打开中… | base.json | ok |
| `reports.reply` | Reply | 回复 | base.json | ok |
| `reports.replyAndReopen` | Reply and reopen | 回复并重新打开 | base.json | ok |
| `reports.replyFailed` | That reply could not be sent. | 回复发送失败。 | base.json | ok |
| `reports.replyPlaceholder` | Anything else that would help: what you were doing, what you expected | 其他有助于处理的信息：你在做什么、期望是什么 | base.json | ok |
| `reports.searchPlaceholder` | Search titles and descriptions | 搜索标题和描述 | base.json | ok |
| `reports.send` | Send | 发送 | base.json | ok |
| `reports.sendWithoutReopening` | Send without reopening | 发送但不重新打开 | base.json | ok |
| `reports.sending` | Sending… | 发送中… | base.json | ok |
| `reports.sort.new` | Newest first | 最新优先 | base.json | ok |
| `reports.sort.recent` | Latest activity | 最近活动 | base.json | ok |
| `reports.title` | Reports | 问题报告 | base.json | ok |
| `scenarioSettings.submitFailed` | Could not finish loading setup. Try again to check the saved game and continue. | 加载准备内容未完成。请重试以检查已保存的游戏并继续。 | base.json | ok |
| `scenarioSettings.submitting` | Preparing investigator selection… | 正在准备调查员选择… | base.json | ok |
| `pageTitles.base` | Arkham Horror | 诡镇奇谈 | base.json | ok |
| `pageTitles.newGame` | New Game | 新游戏 | base.json | ok |
| `pageTitles.watch` | Watch | 观战 | base.json | ok |
| `pageTitles.settings` | Settings | 设置 | base.json | ok |
| `pageTitles.about` | About | 关于 | base.json | ok |
| `pageTitles.admin` | Admin | 管理 | base.json | ok |
| `pageTitles.rooms` | Rooms | 房间 | base.json | ok |
| `pageTitles.archives` | Archives | 归档 | base.json | ok |
| `pageTitles.stats` | Stats | 统计 | base.json | ok |
| `pageTitles.notifications` | Notifications | 通知 | base.json | ok |
| `pageTitles.users` | Users | 用户 | base.json | ok |
| `pageTitles.submissions` | Submissions | 投稿审核 | base.json | ⚠️ needs-review |
| `pageTitles.signIn` | Sign in | 登录 | base.json | ok |
| `pageTitles.signUp` | Sign up | 注册 | base.json | ok |
| `pageTitles.resetPassword` | Reset Password | 重置密码 | base.json | ok |
| `pageTitles.setNewPassword` | Set New Password | 设置新密码 | base.json | ok |
| `pageTitles.customCardSets` | Custom Card Sets | 自定义卡集 | base.json | ok |
| `pageTitles.cardMarketplace` | Card Marketplace | 卡牌市场 | base.json | ok |
| `pageTitles.myListings` | My Listings | 我的列表 | base.json | ⚠️ needs-review |
| `pageTitles.sharedCardSet` | Shared Card Set | 共享卡集 | base.json | ok |
| `pageTitles.cards` | Cards | 卡牌 | base.json | ok |
| `pageTitles.deck` | Deck | 牌组 | base.json | ok |
| `pageTitles.decks` | Decks | 牌组 | base.json | ok |
| `pageTitles.achievements` | Achievements | 成就 | base.json | ok |
| `pageTitles.organizerDashboard` | Organizer Dashboard | 组织者面板 | base.json | ok |
| `pageTitles.spectate` | Spectate | 观战 | base.json | ok |
| `pageTitles.campaignLog` | Campaign Log | 战役日志 | base.json | ok |
| `pageTitles.joinGame` | Join Game | 加入游戏 | base.json | ok |
| `pageTitles.claimSeat` | Claim Seat | 认领座位 | base.json | ok |
| `pageTitles.replay` | Replay | 回放 | base.json | ok |

## 5. 落点与接线

### 5.1 既有文件追加（无需改 import，boot 已接）

- `zh-cn/base.json`：apiKeys/cardsView/classNames/connections/customCardSets/deckRestrictions/deckUi/footer/gameUi/home/investigatorRow/nav/questionFilter/registrationClosed/reports/scenarioSettings/pageTitles（384 条，含 pageTitles 30 与复核 F8 移回的 reports.board.title）。en 侧这些命名空间全部位于 en/base.json，zh-cn.ts 已 `...base`。
- `zh-cn/event.json`：event.organizer.* 12 条（该文件顶层即 `event` 对象，追加 organizer 子对象）。
- `zh-cn/gameBoard/game_bar.json`：gameBar.* 10 条（扁平结构，gameBoard.ts 包成 gameBar）。
- `zh-cn/label.json`：label.cost.* 3 条（扁平，zh-cn.ts 包成 label）。
- `zh-cn/log.json`：log.undo* 2 条（扁平，zh-cn.ts 包成 log）。

### 5.2 新建文件 + 接线（唯一代码改动）

新建 `src/locales/zh-cn/modifiers.json`（仅 modifierPanel，P2 再补 modifierTag/modifierGroup）：

```json
{
  "modifierPanel": {
    "count": "{count} 个修正值",
    "countPlural": "{count} 个修正值",
    "more": "还有 {count} 个",
    "none": "没有修正此卡牌的效果。",
    "open": "显示修正值",
    "source": "来源"
  }
}
```

`src/locales/zh-cn.ts` diff 草案：

```diff
 import base from '@/locales/zh-cn/base.json'
+import modifiers from '@/locales/zh-cn/modifiers.json'
 import { homebrewTraits } from '@/locales/homebrew'
@@
 export default 
 { ...base,
+  ...modifiers,
   ...campaignLog,
```

（与 en.ts `...modifiers` 对齐；en/modifiers.json 顶层为 modifierGroup/modifierPanel/modifierTag。）

### 5.3 实施注意

- 所有目标 json 为 tracked 上游文件，追加键**只增不改不删**既有值，降低上游合并冲突面。
- JSON 语法校验 + vite ssrLoadModule 冒烟（同审计脚本）后方可提交。
- 禁止顺手"修复"既有 zh-cn 译名（术语争议走 needs-review 流程）。

## 6. P5 硬编码抽取（3 文件 4 处）

| 位置 | 现状 | 改法 | en | zh-cn |
|---|---|---|---|---|
| `src/components/Prompt.vue:47` | `aria-label="Close"` | 改 `:aria-label="$t('close')"`，**复用既有 key**（boot 已有 close=Close/关闭，zh-cn/gameBoard/base.json:12） | 无需新增 | 无需新增 |
| `src/arkham/components/TheFeastOfHemlockVale/DayTimeTracker.vue:72` | `aria-label="Day"` | 改 `:aria-label="$t('theFeastOfHemlockVale.label.day')"`；en+zh-cn 战役 base.json 的 label 对象各加一键（组件仅在该战役出现，scope 必已懒加载） | `label.day: "Day"` | `label.day: "昼"` |
| 同上 `:87` | `aria-label="Night"` | 同上 | `label.night: "Night"` | `label.night: "夜"` |
| `src/arkham/components/EventRow.vue:79` | `aria-label="Epic multiplayer groups"` | 改 `:aria-label="$t('event.epicMultiplayer')"`，**复用既有 key**（en+zh 均已存在：史诗多人模式）；语义略宽但可接受，避免新增 en key | 无需新增 | 无需新增 |

净新增 en key 仅 2 个（战役 label.day/night），其余复用。debug 工具 417 处硬编码**书面豁免**（仅调试可见，建议在 docs 标注，不抽取）。

## 7. 验证方案

1. **audit 复跑**（/tmp/audit-catalogs.mjs + /tmp/audit-usage.py，只读）：
   - 目标：**玩家面静态 key 覆盖 100%**。基线（原口径）：玩家面静态 1209 key（1583 − 374 个 admin/debug/reports.board 使用 key，其中 150 个已覆盖），覆盖 823（68.1%）。实施后口径含复核 F8 移回的 reports.board.title 与 P5 新增 2 个使用键（战役 label.day/night）：玩家面静态 **1212/1212=100%**；全量静态 **1362/1585=85.9%**（基线 973/1583=61.5%；余量 223 为 P3）；gap_a 610→223，gap_b/dead=0。（复核干跑为 416 条口径：1211/1211 与 1361/1585；F8 增补 1 个覆盖键后各 +1。）
   - pageTitles：localizeTitle 30 key 全可达。
   - b 类缺口保持 0；不得新增 dead key。
2. **门禁不受影响**：`npm run check:upstream-baseline` 必须仍为"7 红恰等清单"（P1 不触碰 7 个基线测试的断言对象：zhCnLocaleLoading 断言的是战役 scope boot 暴露，P1 只补 UI 命名空间；ultimatumsAndBoonsZh 是繁体 zh；zhCnAchievements 是 homebrew 成就）。`npm test` 总数 205 不变、无新红；特别关注 localeMarkup / zhCnLocaleLoading 中** passing** 的 achievements/history/modifiers 暴露测试（新 key 必须 en 已有路径，本表全部满足）。
3. **font scan**：`npm run check:mobile-fonts -- --max-warnings 177` 仍 177（不改 CSS；中文文案长度变化不影响扫描口径）。
4. **JSON/加载冒烟**：全部改动 json `JSON.parse` 通过；vite ssrLoadModule zh-cn.ts 成功且新 key 可达；占位符/复数段数脚本校验（本方案生成时已跑，0 错）。
5. **人工抽查清单**（zh-cn 界面切换后）：
   - 报告页全流程：列表→提交（含图片上传提示）→详情回复→邮件通知开关
   - 牌组编辑：覆层应用/编辑/移除、禁卡表、弱点池选择、附属卡提示
   - 设置：API 密钥创建/吊销（含确认弹窗）、arkham.build 连接/重连
   - 游戏内：修正值面板、手牌固定开关、地点全屏/锁定、蜂拥卡提示、Hemlock Vale 昼夜追踪器 aria-label
   - 首页：公告/社区面板、页脚、浏览器标签题（pageTitles）
   - 跨剧本撤销确认弹窗（log.undoAcrossScenarioConfirm，高危文案逐字核对）

## 8. commit 拆分与 CI/基线影响

| # | commit | 内容 |
|---|---|---|
| 1 | `i18n(zh-cn): P1 player-facing UI translations (base/event/game_bar/label/log)` | 384+12+10+3+2=411 条 json 追加 |
| 2 | `i18n(zh-cn): add modifiers.json with modifierPanel + wire import` | 新文件 6 条 + zh-cn.ts 2 行 |
| 3 | `i18n: extract hardcoded aria-labels (Prompt/DayTimeTracker/EventRow)` | 3 组件 + en/zh-cn 战役 label.day/night |
| 4 | `docs: zh-cn P1 delivery ledger + needs-review dispositions` | 台账 + 22 条 needs-review 处置记录 |

**CI 影响**：font scan 无变化；Unit tests 仍 7 红（基线清单不动）；baseline gate 仍绿。**基线销账规则不触发**（无基线测试转绿）。若未来 P2 使 zhCnLocaleLoading 相关断言变化，属上游测试问题，不在本方案范围。
**运行时面**：commit 2 改 zh-cn.ts（+2 行）、commit 3 改 3 个组件模板属性；其余纯数据。

## 9. 风险与回滚

| 风险 | 缓解 | 回滚 |
|---|---|---|
| JSON 语法错误 → zh-cn boot 加载失败，整站回退英文 | 提交前 JSON.parse + vite 冒烟；CI 单测兜底 | revert 单 commit |
| 术语争议（覆层/修正值等 22 条 needs-review） | 实施前评审定稿；争议条目可单独剔除不阻塞其余 | 按 key 粒度删除 |
| 上游合并冲突（base.json 追加大） | 只增不改、按键排序插入；冲突时保留双方键 | 合并期重跑 audit 比对 |
| 占位符/复数段数错误 → 运行时渲染异常 | 生成期脚本校验（已 0 错）；localeMarkup 测试 | revert |
| 译文错误被 fallback 掩盖（key 拼错静默回退 en） | audit 复跑 dead key=0 断言 | — |
| 高危文案（跨剧本撤销）语义偏差导致误操作 | 人工抽查逐字核对 + needs-review 升级评审 | — |

## 10. P2 上游提案要点（modifiers/traits 全语言缺失）

- 事实：`en/modifiers.json`（modifierGroup/modifierPanel/modifierTag，471 叶子）与 `en/traits.json`（374 叶子）**仅 en 存在**；fr/it/ko/vi/es/zh/zh-cn/de 全部回退英文。trait.* 经动态 `t(\`trait.${...}\`)` 高频使用（审计 383 处动态调用主体）。
- 提案：上游为各语言建立 modifiers/traits 翻译文件（术语短、复用性高，适合社区批量贡献）；trait 译名须与卡面 DB traits 字段对齐（本审计发现 DB traits 字段译名缺失，需一并核对）。
- 本仓先行路径：P1 已建 zh-cn/modifiers.json（modifierPanel），P2 补 modifierTag/modifierGroup + 新建 zh-cn/traits.json + zh-cn.ts 两行 import；工作量 1–2 天（含术语表对齐）。
- 上游沟通：附本审计 §2 术语表与 845 叶子清单；建议上游同时修复 7 红基线中的过期断言（懒加载 boot 暴露、图标标记），避免各 fork 重复背基线。

## 11. 复核者应重点挑战的 3 个点

1. **"覆层/修正值"新术语与 22 条 needs-review 的定稿**——复核已裁决：覆层/修正值批准为锚点；Tome=书籍（F1，卡面 DB 81 张实证，撤回"典籍"）、countermeasure=反制措施（F5，同屏实证，撤回"反制标记"）、TASSILDA=塔西尔达（darkMatter 战役有实证，原"无实证"备注失实，F9 更正）。
2. **reports 命名空间的玩家/管理边界**——复核结论（F8）：Report.vue:52 玩家可达路由引用 reports.board.title，移回 P1（译文"报告看板"）；其余 18 条维持 P3（fromBoard query 仅 AdminBoard 写入）。
3. **覆盖率口径与基线交互**——玩家面 100% 依赖 admin/debug 剔除口径（复核 F8 后 223 个缺口 key 移出，对应 373 个使用 key）；复核已独立干跑门禁确认：7 红恰等清单、无转绿、无新红、无缺项，zhCnLocaleLoading 的 achievements/history/modifiers 暴露断言通过（本表键全部 en 已有路径）。