# ArkhamHorror 移动端体验全面升级 —— 优化方案与验收标准

- 适用端：第二版前端（`frontend/`，部署后 3000 端口）
- 分支：`mobile-ux`（fork: WinterOrch/ArkhamHorror，基于 upstream main `7f1e094`）
- 状态：**P0–P3 已完成并验收通过；P4 已按务实裁剪实施**（代码/配置/清单落地，真机与资产管线项留档受阻）。交付总结与待真机验证清单见 `docs/mobile-ux-delivery.md`。

### 阶段状态与提交对照

| 阶段 | 状态 | 提交（mobile-ux） |
|---|---|---|
| P0 文字地基 | ✅ 完成 | `22c3f0c`（字号/卡宽/字体栈）、`b27a826`（字号扫描脚本）、`cf67ce8`（CJK 覆盖验证留档） |
| P1 手势与阅读路径 | ✅ 完成 | `71fe3cb`（捏合/惯性/仲裁）、`9d406a4`（MobileCardSheet）、`434f7d2`（CardOverlay 全屏化/下滑关闭/二次捏合）、`cba220e`（评审修正） |
| P2 手机布局重排 | ✅ 完成 | `1fc8305`（三段式+底部 tab）、`e371a92`（dvh+安全区）、`d6190a2`（模态底部抽屉化）、`879b3d7`（单列页面+手牌条）、`cbb93dd`（评审修正） |
| P3 设置与打磨 | ✅ 完成 | `fccad73`（移动偏好设置）、`47961ba`（触控反馈/44px pip/reduced-motion）、`07cb8f5`（skill 色板对比度修正） |
| P4 性能与回归固化 | ✅ 本次完成（裁剪后） | 见 `docs/mobile-ux-delivery.md` 提交清单 |

**P4 本次完成项**：卡图管线调查结论留档（`docs/mobile-card-images.md`，无变体管线，不做假 srcset）；Playwright 移动冒烟基建（`frontend/tests/mobile-smoke/`，6 视口 30 条断言实跑通过，游戏内规格需后端自动跳过）；CI 固化（`.github/workflows/mobile-checks.yml`：字号扫描预算门槛 + 单测必跑，冒烟手动触发）；断点清单（`docs/mobile-breakpoints.md`，256 条，只清单不改动）；交付总结。

**P4 受阻项（如实留档）**：卡图 srcset 落地（上游无尺寸变体，资产管线不在本克隆）；字体按需子集化（`fonts-src/` 工具链不在磁盘）；Lighthouse 门槛（本环境无真机/无法跑 Lighthouse，接入步骤见交付文档）；真机验证清单全部项（见交付文档）。

---

## 1. 现状审计（证据均来自本地 `frontend/` 源码，行号已逐一核实）

### 1.1 已具备的移动端基础（保留，不推倒重来）

| 已有能力 | 位置（已核实） |
|---|---|
| 正确的 viewport meta | `frontend/index.html`（`width=device-width,initial-scale=1.0`） |
| ≤800px 时侧栏变为抽屉 + 遮罩（**无 orientation 条件**） | `Game.vue:4228`（`.sidebar`）/ `:4253`（`.sidebar-backdrop`） |
| 内联模态使用 `dvh` + `safe-area-inset`，≤600px 再收紧 | `Game.vue:4149–4165` `.inline-modal-container--active` |
| 修饰标记命中区分档：默认 30px（拇指）、`pointer: fine` 20px、≤800px 32px | `tokens.css:15–24` `--modifier-pip-size` |
| 拖拽已用 Pointer Events + setPointerCapture | `Draggable.vue:196–223` |
| 棋盘缩放：**按钮 + 滑杆（0.25×–6×）+ Alt+滚轮 + 双击切换**，状态 localStorage 持久化 | `Scenario.vue:284–298`（`locationsZoom`/`doubleZoom*`）、`:3124`（`@dblclick="toggleZoom"`）、`:3125`（`@wheel.alt`）、`:3140`（slider） |
| 棋盘**单指拖动平移已实现**（Pointer Events，带拖动阈值与点击抑制，无惯性） | `Scenario.vue:847–907`（`stagePan` / `suppressNextStageClick`） |
| 触屏**长按 200ms 出卡牌大图预览已实现**；点按空白处关闭；触屏下预览居中 | `CardOverlay.vue:354–358`（long press）、`:375–385`（pointerup 关闭）、`:744` 注释 |
| CardOverlay ≤800px 换行布局、横版卡窄屏横滚 | `CardOverlay.vue:1823–1852` |
| JS 侧移动判定 composable（`innerWidth <= 800`，resize 响应） | `src/arkham/isMobile.ts`（Location.vue 等已在用） |
| 98 个文件含 `@media`（94 个 .vue + base/tokens/layout/components 4 个全局样式）；断点取值散布 **300–1500px 共 18 种**（300/480/520/560/600/620/640/650/700/768/780/800/860/900/1024/1100/1400/1500），800px 为主力 | 全局 |
| UI 字体 NotoSans 400/700 已声明 `@font-face` + `font-display: swap`，vite 插件 preload 400 | `fonts.css`、`vite.config.js` `preloadBodyFont`。**已验证（P0，经 jsDelivr 取 upstream `scripts/build-fonts.sh`）：Noto Sans subset 仅含 Latin + Latin Extended + Vietnamese，不含 CJK 字形**，zh 落到系统字体；P0 已补系统 CJK 回退栈（见 §3.2） |
| 设置项已有 `autoScaleCards` 开关（localStorage + root class 模式，可作移动偏好范本） | `stores/settings.ts:215–219`、`tokens.css:160–170`、`Settings.vue:348–356` |

### 1.2 核心缺陷（本次升级的主靶点）

**A. 手机可读性差 —— 但根因不是"根字号塌陷"（原审计此处有误，已更正）**

先澄清三个事实（均已核实）：

1. `min(16px, 2vw)` 设在 **`body`** 上（`base.css:12`），**`html` 没有任何 font-size 声明**（reset/index/main.scss 均无）→ **rem 恒等于 16px，从不随视口缩小**。
2. `body` 已有 `@media (max-width: 800px) and (orientation: portrait) { font-size: initial }`（`base.css:13–15`）→ **竖屏手机上 body 已经是 16px**。"390px 手机根字号 7.8px、rem/em 级联塌陷"的说法不成立。
3. `min(16px, 2vw)` 实际只在 **≤800px 的横屏**（如 667×375 → 13.3px、640×360 → 12.8px）生效；>800px 时 2vw≥16px，min 恒取 16px。

手机上真正不可读的是以下四类（这才是 P0 靶点）：

- **全局按钮**：`base.css:46` `font-size: min(12px, 2vw)` **无竖屏豁免** → 390px 竖屏上按钮文字仅 **7.8px**，且 `padding: 1px 11px` 命中区极小。
- **玩家区 tab 头**：`PlayerTabs.vue:600–603` `min(16px, 2vw)`，竖屏分支 `min(16px, 3vw)` → 390px 上 **11.7px**。
- **棋盘固定微型字号**（不随卡宽自愈，必须显式改）：
  - `Investigator.vue:918` `.portrait-container :deep(.action)` `0.35rem` = **5.6px**（原审计误写 ≈2.7px）；
  - `Asset.vue:737` `.pending-label` **8px**；
  - `ChaosBag.vue:588` `.token-slot__value` **8px**；
  - `Location.vue:1150` 资产列 `:deep(.pool)` `0.5em`；
  - `GameLog.vue:303/326` `0.8em`/`0.74em`（竖屏 ≈12.8/11.8px，低于 14px 正文标准）；`FormattedEntry.vue:136/355` `0.8em`/`0.7em`。
- **卡宽驱动的缩略尺寸**：`tokens.css:130` `--card-width: min(calc(2.5vw + 20px), 60px)` → 390px 上 **≈29.75px**，列宽/敌人/资产/调查员 mini 全部过小。注意两点更正：
  - 地点卡**图片**宽度是另一条公式：`Location.vue:948` `.card.card--locations { width: min(calc(10vw + 20px), 60px) }` → 390px 上 **59px**（原审计"地点卡仅 ≈30px"不准确；≈30px 的是 `.location-column` 列宽及其附属元素）。P0 必须两条公式一起改。
  - `font-size: calc(var(--card-width) * 0.24)` 在 **`Investigator.vue:951`**（替代调查员标记文字），**不在 Location.vue**（原审计张冠李戴）。此类卡宽联动字号在卡宽抬到 72px 后**自愈**（72×0.24≈17.3px），无需逐条改。
- **卡面名称是图片像素，不是 DOM 文字**：地点/敌人/资产卡面均为 `<img>`（`Card.vue:263–270`、`Location.vue:712–714`），名称烘焙在卡图里。原方案"缩略卡名 ≥11px"作为 DOM 字号标准**不可实施**——72px 卡宽下原图约 30px 的名称只缩到 ≈7px。缩略态名称可读性只能靠"卡宽抬升 + 缩放 + 点按放大"，见 §3.2 修订。
- 中文笔画密集，低于 12px 即严重劣化；上述 5.6–11.7px 的 DOM 文字与过小的卡图是当前主要可读性缺陷。

**B. 棋盘交互：手势缺口比原审计小，聚焦补齐**

- **已有**：单指拖动平移（含点击抑制）、双击缩放切换（含持久化）、Alt+滚轮、按钮/滑杆（§1.1）。
- **缺失**：双指捏合缩放、平移惯性、手势期间与卡面点击/长按的完整仲裁（现有 `pointermove` 会取消长按计时，`CardOverlay.vue:364–370`，平移与长按天然互斥但无"长按对卡、拖动对空白"的显式分工）。
- 卡牌阅读：长按预览与点按关闭**已有**；缺下滑关闭、预览内二次捏合放大、底部抽屉（bottom sheet）形态与地点动作按钮聚合。

**C. 布局与触控细节**

- `.page-content { width: 70vw }`（`layout.css:9`）竖屏 ≤800px 改 `fit-content`（`:14`），但 Home/Rooms/Deck/Cards 等页面未做单列重排。
- `.game-main { height: calc(100vh - 80px - var(--epic-bar-height, 0px)) }`（`Game.vue:4188`）用 `vh` 而非 `dvh`，移动浏览器地址栏收展时底部操作区被遮挡（改动时须保留 epic-bar 项）。
- 触控目标普遍 <44px（按钮 `padding: 1px 11px`、tab、token、下拉项；≤800px 的 modifier-pip 也只有 32px）。
- 设置中无"移动端偏好"项（`stores/settings.ts` 无 mobile 相关字段）；JS 侧 `isMobile.ts` 已存在，P3 设置项应复用其 800px 判定而非另起一套。

### 1.3 审计修订记录（相对初稿的关键更正）

| 初稿说法 | 核实结论 |
|---|---|
| 根字号 `min(16px,2vw)` 在 html，手机 7.8px，rem/em 塌陷 | 在 body；竖屏已有 `initial` 豁免=16px；rem 恒 16px。仅 ≤800px 横屏受影响 |
| `0.35rem ≈ 2.7px` | = 5.6px（rem 恒 16px） |
| `calc(--card-width*0.24)` 在 Location.vue | 在 Investigator.vue:951 |
| Location.vue 含 `min(12px,2vw)`、`8px` | 均不在 Location.vue；`min(12px,2vw)` 仅 base.css:46（及 debug 组件），`8px` 在 Asset.vue:737 / ChaosBag.vue:588 |
| 地点卡 ≈30px 宽 | 地点卡图 59px（10vw+20px 公式）；≈30px 的是列宽与附属元素 |
| 缩放只有按钮/滚轮，无平移 | 双击缩放、单指平移已实现；滚轮需 Alt；缺捏合与惯性 |
| 移动端缺长按看大图路径 | 长按 200ms 预览已实现；缺手势关闭/二次放大/抽屉形态 |
| 缩略卡名 ≥11px（DOM 字号） | 卡名是图片像素，标准不可实施，改为"放大态可读 + DOM 微字 ≥12px" |
| dev 真机访问 5173 端口 | vite.config.js `server.port: 8080` |

---

## 2. 目标与非目标

### 目标
1. **可读**：手机上所有承载游戏信息的 **DOM 文字**达到可读下限（§3.2）：中文正文 ≥14px，关键操作文字 ≥14px，次要标签 ≥12px；卡图名称靠放大态可读。
2. **可操作**：所有可点元素命中区 ≥44×44px；核心回合流程（抽卡→打出→移动→调查→技能检定→结束回合）单手可完成。
3. **可导航**：360px 宽度下无页面级横向滚动；棋盘手势补齐（捏合/惯性）。
4. **不回归**：桌面（≥801px，重点 ≥1024px）视觉与交互零变化；通过现有测试与类型检查。

### 非目标
- 不做原生 App / PWA 离线化（可留作后续）。
- 不改动后端协议、游戏规则逻辑、第三版前端（3001）。
- 不重绘卡面美术；卡面阅读靠放大预览而非重排图片。
- 不收敛 rem/em 全局尺寸——rem 恒 16px、竖屏 em 基准已是 16px，**不存在"改根字号导致全站放大 2 倍"的问题**（§1.2A）。配套收敛只针对 vw 字号与固定微型字号（清单见 P0 实施指令）。

---

## 3. 设计标准（硬性规范，评审与验收依据）

### 3.1 断点与单位
| 项 | 标准 |
|---|---|
| 断点 | **沿用 800px 为"移动端"主断点**（与 `isMobile.ts`、侧栏抽屉、tokens 现有分支完全对齐，CSS/JS 不分裂）；`≤600px` 手机 portrait 子断点（现有 Game.vue:4162 等已在用）；`601–800px` 大手机/小平板；`>800px` 桌面。**不引入 900px 体系**：初稿"800 归并到 900"会使 801–900px 的抽屉行为与 `isMobile.ts` 判定不一致，且违反桌面零回归。现存 768/900 等杂散断点（NavBar/Cards/CardBuilder 等）不在本次强行统一，P4 记录清单逐步收敛 |
| 根字号 | `body` 恒为 `16px`，删除 `min(16px, 2vw)` 与竖屏豁免（豁免变冗余）。html 不动（rem 本就恒 16px）。缩放只允许作用于棋盘画布（transform），不允许作用于文档流文字。**影响面已证明**：>800px 计算值不变（2vw≥16）；竖屏 ≤800px 不变（initial=16）；仅 ≤800px 横屏由 12.8–16px 抬到 16px（预期内可读性修复） |
| 高度单位 | 视口相关一律 `dvh`（保留 `vh` 回退声明，参考 `Game.vue:4232–4233` 现有写法） |
| 安全区 | 固定底栏/顶栏必须吃 `env(safe-area-inset-*)` |

### 3.2 文字（本次核心）
| 文本类别 | 手机最小字号 | 行高 | 备注 |
|---|---|---|---|
| 正文/卡牌详情/日志 | **14px**（中文 ≥14px） | ≥1.5 | CardOverlay 文案、CampaignLog、GameLog/FormattedEntry |
| 次要说明/标签 | **12px** | ≥1.4 | 低于 12px 一律不允许承载信息 |
| 棋盘卡面（地点/敌人/资产） | **卡面为图片，名称是像素而非 DOM**：缩略态不承诺名称可读；可读性路径 = 卡宽 ≥72px + 捏合缩放 + 点按放大态（放大态整卡 ≥300px 宽，名称随之 ≥25px）。卡面旁的 **DOM 信息文字**（pending-label、action、pool 计数、under 提示等）≥12px | ≥1.4 | 初稿"缩略卡名 ≥11px"不可实施，废止；72px 卡宽下烘焙名称仅 ≈7px，任何 DOM 字号标准都管不到它 |
| 数字/技能值 | ≥16px 加粗 | — | token 计数现为 `--card-token-width×0.62`=15.5px（components.css:245），手机将 `--card-token-width` 抬到 26px → 16.1px 达标 |
| 装饰性文字（水印、纹理） | 豁免 | — | 不得承载游戏信息；debug 组件（`components/debug/*`）整体豁免 |
| 中文字体 | zh locale 强制含 CJK 的字体栈优先；`letter-spacing: 0`（禁止负字距）；禁用斜体渲染中文 | — | **前置验证已完成（P0）**：经 jsDelivr 核实 upstream `scripts/build-fonts.sh`，NotoSans-400/700 subset 不含 CJK（cmap 仅 Latin+Vietnamese）。已在 `#app` 栈 `"Noto Sans"` 后补 `"Noto Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei"`；装饰西文字体不得落到中文正文 |
| 截断 | 允许 2 行截断 + 展开/放大，禁止单行 ellipsis 吞掉关键信息 | — | |

### 3.3 触控与手势
| 项 | 标准 |
|---|---|
| 命中区 | 可点元素 ≥44×44px（视觉可小，用伪元素/padding 扩命中区，参考现有 `--modifier-pip` 手法；≤800px 的 32px pip 在 P3 扩到 44px） |
| 棋盘手势 | 双指捏合缩放（并入现有 0.25×–6× 滑杆范围）、单指拖动平移**补惯性**（平移本体已有）、双击沿用现有 `toggleZoom`；手势期间禁止触发卡面点击（现有 `suppressNextStageClick` 扩展） |
| 卡牌阅读 | 长按 200ms 预览**已有，保留**；补：下滑关闭、点遮罩关闭、预览内二次捏合放大；点按（非长按）卡牌 → 底部抽屉详情 |
| 地点详情 | 点按地点 → 底部抽屉（bottom sheet）展示放大卡面 + 全量文字（≥14px）+ 该地点可用动作按钮 |
| 手势仲裁 | 双指归棋盘缩放；单指落在空白归平移；单指落在卡上：位移超阈值归拖拽/平移、静止 200ms 归长按预览（现有 pointermove 取消长按的机制保留并显式化） |
| 反馈 | 所有可点元素有 `:active` 态；禁用 hover-only 信息（hover 内容必须有 tap 等价路径） |
| 滚动 | 模态/抽屉 `overscroll-behavior: contain`；禁止 body 滚动锁失效导致的背景滚动 |

### 3.4 布局
- 手机 portrait 游戏页三段式：**顶栏（≤48px）/ 棋盘（弹性）/ 玩家区（底部 tab + 手牌横滑）**。
- 手牌：横向滑动卡片条，卡宽 ≥96px（独立于棋盘 `--card-width`，在 Player.vue 手牌区单独给尺寸；72px 棋盘卡宽不自动满足此项），点按放大。
- 所有模态在 ≤600px 转为底部抽屉或全屏页，按钮置底、拇指可达。
- 页面级横向滚动 = 0（棋盘画布内部平移除外）。

### 3.5 性能与无障碍
- 移动端 Lighthouse（Moto G Power 模拟）Performance ≥85、Accessibility ≥90。
- 对比度：正文 ≥4.5:1，大字/图标 ≥3:1（沿用现有 `--stat-modified` 的对比度注释传统，tokens.css:9–12）。
- `prefers-reduced-motion` 时关闭惯性/飞卡动画（现有基础已部分覆盖，补齐）。
- 卡图按 DPR 提供 srcset（现有 `cardImg`/slim-cards 管线上扩展），手机首屏图片传输 ≤1.5MB。

---

## 4. 分阶段工作包

### P0 文字地基（先做，收益最大，风险最小）

范围界定（审计后收敛）：**只改 vw 字号、固定微型字号、卡宽两条公式与中文字体栈**；不做全局 rem/em 收敛（无必要，§1.2A）；不动 debug 组件。

1. `base.css`：body 字号恒 16px（删 vw 与冗余竖屏豁免）；按钮字号去 vw（桌面保持 12px，手机 14px）+ 命中区扩大。
2. `tokens.css`：手机端 `--card-width` 抬到 **72px**、`--card-height` 按 `--card-aspect` 联动；`--card-token-width` 手机 26px（计数 16.1px 达标）。`--pool-token-width` 竖屏已是 24px、`--card-token-width` 已 25px——**原稿"同步抬到 ≥24px"基本是空操作，改为验证项**。
3. `Location.vue:948` 地点卡图第二公式同步抬升（否则卡图 59px 与 76px 列宽错位）。
4. 固定微型字号逐点收敛（Investigator/Asset/ChaosBag/PlayerTabs/GameLog/FormattedEntry，清单见下）。
5. zh 字体栈验证与修正、中文行高 1.5、字距 0。
6. 新增字号扫描脚本（`<12px` 信息性字号告警，装饰/debug 白名单）。
7. 桌面回归证明：所有改动包在 `@media (max-width: 800px)` 内，或证明 >800px 计算值不变（body 16px 恒定已证明）。

**P0 验收（可测量）**：
- Playwright 390×844：`getComputedStyle(document.body).fontSize === "16px"`；所有可见 `button` ≥14px；日志条目正文 ≥14px；棋盘 DOM 信息标签 ≥12px；`--card-width` 解析为 72px；地点卡图渲染宽 76px。
- 桌面 1440×900 与 1024×768：截图 diff 为零；body 16px、button 12px 计算值不变。
- 667×375 横屏：body 16px（原 13.3px，预期内变化，单独截图存档）。
- `npm run tc` / `npm run lint` / `npm test` 全绿。

#### P0 实施指令（文件级改动清单：文件 → 改什么 → 移动断点如何包裹 → 桌面如何保持不变）

> 统一约定：移动包裹一律 `@media (max-width: 800px)`（与 `isMobile.ts`、抽屉断点对齐；需要区分竖屏时叠加 `and (orientation: portrait)`，与现有分支写法一致）。凡未包进媒体查询的改动，必须附">800px 计算值不变"的证明。卡宽联动尺寸（`calc(var(--card-width) * k)`）**不要逐条改**——卡宽抬升后自愈。

| # | 文件 | 改什么 | 移动包裹 | 桌面不变性 |
|---|---|---|---|---|
| 1 | `src/styles/base.css:12–15` | body `font-size: min(16px, 2vw)` → `font-size: 16px`；删除 :13–15 竖屏 `initial` 豁免（变冗余） | 无需包裹（恒定值） | >800px 时 2vw≥16px，min 本就取 16；竖屏 ≤800 本就 initial=16。仅 ≤800 横屏变化（预期内） |
| 2 | `src/styles/base.css:46` | button `font-size: min(12px, 2vw)` → `font-size: 12px`；追加 `@media (max-width: 800px) { button { font-size: 14px; } }` | 14px 在 800px 内 | 桌面 12px 与原计算值一致（>800 时 min 取 12） |
| 3 | `src/styles/base.css`（button 块附近新增） | 手机命中区：`@media (max-width: 800px) { button { position: relative; min-height: 32px; } button::after { content: ""; position: absolute; inset: -6px; } }`（32+12=44；棋盘内密集小按钮视觉不变，命中区外扩） | 全部在 800px 内 | 桌面无此规则 |
| 4 | `src/styles/tokens.css`（:130 附近新增） | `@media (max-width: 800px) { :root { --card-width: 72px; --card-height: calc(72px / var(--card-aspect)); --card-token-width: 26px; } :root.arkham-auto-scale-cards { --card-width: 72px; --card-height: calc(72px / var(--card-aspect)); } }` —— **必须同时覆盖 `:root.arkham-auto-scale-cards`（:168），否则开了自动缩放的用户手机端失效** | 800px 内 | 桌面两条公式原样 |
| 5 | `src/arkham/components/Location.vue:947–949` | `.card.card--locations` 追加 `@media (max-width: 800px) { width: calc(var(--card-width) + 4px); }`（=76px，与 `.location-column` 列宽公式一致，消除 59px 卡图/34px 列宽错位） | 800px 内 | 桌面仍 `min(10vw+20px, 60px)`=60px |
| 6 | `src/arkham/components/PlayerTabs.vue:600–603` | 竖屏分支 `min(16px, 3vw)` → `14px`；`li span` padding 加高至命中 ≥44px（`padding: 12px 10px`） | 现有 800px+portrait 分支内改写 | 桌面 `min(16px,2vw)`=16px 不动 |
| 7 | `src/arkham/components/Investigator.vue:918` | `.portrait-container :deep(.action)` `0.35rem` → 追加 800px 内 `font-size: 12px`（:951 的 `calc(--card-width*0.24)` **不改**，72px 下自愈为 17.3px） | 800px 内 | 桌面 5.6px 原样（桌面卡宽 60px 场景该标签本就极小，属桌面既有设计，不在本次范围） |
| 8 | `src/arkham/components/Asset.vue:737` | `.pending-label` `8px` → 追加 800px 内 `font-size: 12px; white-space: normal;`（允许 2 行） | 800px 内 | 桌面 8px 原样 |
| 9 | `src/arkham/components/ChaosBag.vue:588` | `.token-slot__value` `8px` → 追加 800px 内 `font-size: 12px` | 800px 内 | 桌面 8px 原样 |
| 10 | `src/arkham/components/GameLog.vue:303,326` | `0.8em`/`0.74em` → 追加 800px 内 `font-size: 14px` / `12px` | 800px 内 | 桌面 em 值原样 |
| 11 | `src/arkham/components/FormattedEntry.vue:136,355` | `0.8em`/`0.7em` → 追加 800px 内 `14px` / `12px`（日志正文/次要） | 800px 内 | 同上 |
| 12 | `src/arkham/components/Location.vue:1150` | 资产列 `:deep(.pool)` `0.5em`：验证其内信息性文字——token 计数已被 `components.css:245` `calc(--card-token-width*0.62)!important` 接管（26px 后 16.1px，达标）；若仍有 ≥12px 以下的信息文字，800px 内抬到 12px | 800px 内 | 不动 |
| 13 | `src/styles/base.css` `#app` 字体栈 + zh 处理 | **先验证** NotoSans woff2 的 CJK 覆盖（经 jsDelivr 取 upstream `fonts-src/`、`scripts/build-fonts.sh` 到 /tmp 查看，不入仓库）。不含 CJK 则在 `#app` 字体栈 `"Noto Sans"` 后补 `"Noto Sans SC","PingFang SC","Microsoft YaHei"`；zh 文本 `letter-spacing: 0`、`line-height: 1.5`（800px 内） | 字体栈补回退对桌面无视觉影响（有 CJK 时命中同一字体）；行高/字距在 800px 内 | 桌面西文渲染不变 |
| 14 | 新增 `frontend/scripts/check-font-sizes.cjs` | 扫描 `src/**/*.{vue,css}` 的 `font-size`：<12px（含 rem/em 换算、vw 在 390px 的取值）告警；白名单：`components/debug/*`、装饰类（水印/纹理）、`0.5em` 以下纯装饰。P0 先本地跑，P4 接 CI | — | — |

**明确不做（防范围蔓延）**：不改 html 字号；不批量替换 rem/em；不动 `components.css:432/461`（card-builder tab，属桌面编辑器，P2 再议）；不动 debug 组件；`--pool-token-width`（竖屏已 24px）仅验证。

**P0 交付依赖说明**：卡宽 29.75→72px（2.4×）必然使棋盘溢出一屏，但**单指平移已存在**（Scenario.vue:847–907），P0 可独立交付可用状态；捏合/惯性是 P1 增强而非 P0 前置。

### P1 棋盘手势与阅读路径
1. `Scenario.vue`：**补捏合缩放与平移惯性**（平移/双击/点击抑制已有，勿重写）；捏合接入现有 `locationsZoom`（0.25–6）与 localStorage 持久化；双击沿用 `toggleZoom`/`doubleZoom*` 状态，**不新建第二套**。
2. 地点/敌人/资产点按 → 底部抽屉放大详情（新组件 `MobileCardSheet.vue`，复用 CardOverlay 的取图与文案逻辑；长按预览路径保留并存）。
3. CardOverlay 移动端全屏化 + 下滑关闭 + 二次捏合放大（现有 200ms 长按与点按关闭保留）。
4. 手势仲裁显式化：双指归棋盘、单指空白归平移、单指卡上位移归拖拽/静止归长按（§3.3）。

**P1 验收**：单指平移（含惯性）、双指缩放、双击、长按/点按看大图五条路径真机通过；手势与点击零误触（harness 录制回放）；缩放状态跨刷新保持。

### P2 手机布局重排
1. 游戏页三段式布局；玩家区底部 tab（手牌/区域/检定/日志），复用 `PlayerTabs.vue` 扩展移动分支。
2. `.game-main` 高度 `vh→dvh`（`Game.vue:4188`，保留 `- 80px - var(--epic-bar-height, 0px)` 项，vh 回退声明在前）；固定底栏吃安全区。
3. 模态统一底部抽屉化（Question/ChoiceModal/SkillTest 优先）。
4. Home/Rooms/Deck/Cards/Settings 单列重排；手牌横滑条卡宽 ≥96px（Player.vue 手牌区独立尺寸）。

**P2 验收**：核心回合流程单手完成（真机走查脚本）；360×640 无页面级横滚；地址栏收展不遮挡操作区。

### P3 设置项与打磨
1. 设置新增"移动端偏好"：棋盘默认缩放、卡面信息密度（缩略/标准）、手势开关（沿用 `settings.ts` `autoScaleCards` 的 localStorage + 响应式模式；移动判定复用 `isMobile.ts` 的 800px）。
2. 触控反馈、`:active` 态、reduced-motion 补齐；modifier-pip 命中区扩到 44px（ModifierPip.vue）。
3. 对比度审计与修正（重点：skill 色板上的小字）。

### P4 性能与回归固化
1. 卡图 srcset/DPR 管线；字体按需子集（zh 常用字集，先完成 §3.2 的 CJK 覆盖验证）。
2. 将 §3 标准固化为 CI：P0 字号扫描脚本 + Playwright 移动视口冒烟（360×640 / 390×844 / 414×896 / 667×375 与 844×390 横屏）+ 计算样式断言（§P0 验收）。
3. Lighthouse CI 门槛接入；杂散断点（768/900 等）清单化逐步收敛。

---

## 5. 验收设备矩阵与总验收

| 设备/视口 | 代表 | 必测项 |
|---|---|---|
| 360×640 | 安卓小屏 | 无横滚、字号下限、命中区 |
| 390×844 | iPhone 12/13/14 | 全流程单手、安全区、dvh、P0 计算样式断言 |
| 414×896 | 大屏手机 | 布局不拉伸变形 |
| 667×375 横屏 | 小屏手机横持（≤800 横屏，body 字号变化区） | body 16px、棋盘优先 |
| 844×390 横屏 | 手机横持（>800，走桌面分支） | 棋盘优先、玩家区可折叠、与桌面分支一致 |
| 768×1024 | 平板竖屏（≤800，抽屉生效） | 抽屉断点行为、isMobile 一致 |
| ≥1024 桌面（含 1440×900） | 回归 | 视觉/交互零变化（截图对比 + 计算样式） |

**总验收（Definition of Done）**
1. §3 全部硬性标准逐条勾选通过，附真机截图/录屏证据；字号类标准以 `getComputedStyle` 断言为准，不靠目测。
2. `npm run tc`、`npm run lint`、`npm test` 全绿；新增移动冒烟测试进 CI。
3. 桌面零回归（≥801px 截图 diff + 现有 harness 快照）；≤800 横屏的预期内变化单独存档评审。
4. 中文文案在放大态无截断、无错字体、无负字距。
5. 每阶段独立 PR 到 `mobile-ux`，可单独回滚。

---

## 6. 开发与验证环境

- 本地仓库：`~/ArkhamHorror`（分支 `mobile-ux`，remote `fork` = WinterOrch/ArkhamHorror）。**部分克隆**：磁盘仅 frontend/ 源文件、各级 .gitignore 与 docs/；字体二进制、`fonts-src/`、`scripts/build-fonts.sh` 等不在磁盘，需要时经 `https://cdn.jsdelivr.net/gh/halogenandtoast/ArkhamHorror@7f1e094bd407b90c9cd177d8f20046a3a9c1202a/<path>` 下载到 /tmp 查看，不入仓库。
- 开发回路：`cd frontend && npm ci && npm run dev`，**dev 端口 8080**（vite.config.js `server.port`），vite 代理 `^/api`、`^/health` 指向 `127.0.0.1:3002`，联调时改指已部署服务端（3000 的 web 容器）。
- 真机访问：`npm run dev -- --host`，手机与主机同网段访问 `http://<主机IP>:8080`。
- 部署验证：改动合入后需本地重建 web 镜像（现部署拉取的是 upstream 预构建镜像，不含 fork 改动）——`docker compose build web && docker compose up -d web`。
- Git 约束：所有 git 命令前 `export GIT_NO_LAZY_FETCH=1`；提交用 `bash ~/arkham-tools/commit.sh "<msg>"`；推送 `GIT_NO_LAZY_FETCH=1 git push fork mobile-ux`（SSH，已验证）。禁止裸 commit / checkout / fetch / pull / 带 -n 的 log（触发懒加载挂起）。

## 7. 风险与对策
| 风险 | 对策 |
|---|---|
| ~~根字号改动波及全站 rem 级联~~ **已证伪**：rem 恒 16px、竖屏 body 已 16px | 真实影响面仅 ≤800px 横屏 body +≤25%；667×375 单独截图评审 |
| 卡宽 2.4× 抬升导致棋盘溢出一屏 | 单指平移已存在，P0 即可用；P1 捏合/惯性增强。"可读优先、平移补视野" |
| 卡宽联动尺寸自愈但固定微字不自愈 | P0 实施指令区分两类清单，字号扫描脚本兜底 |
| `:root.arkham-auto-scale-cards` 覆盖移动卡宽 | 实施指令 #4 显式双覆盖；验收加"开启 autoScaleCards 后手机端卡宽仍 72px"用例 |
| 手势与现有拖拽/长按冲突 | 现有 pointermove 取消长按 + stagePan 点击抑制为基础，P1 显式仲裁；harness 回放验证 |
| ~~NotoSans 可能不含 CJK~~ **已验证不含 CJK**（P0，build-fonts.sh subset 仅 Latin+Vietnamese） | P0 已补系统 CJK 回退栈（Noto Sans SC / Noto Sans CJK SC / PingFang SC / Microsoft YaHei）；webfont 子集化留 P4 |
| 中文 locales 体量大（966 文件） | 只动字体/排版层，不动文案内容 |
| 800/900 断点分裂 | 已决策沿用 800 主断点（§3.1），CSS 与 isMobile.ts 一致；杂散断点 P4 收敛 |
