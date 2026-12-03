# ArkhamHorror 移动端体验全面升级 —— 优化方案与验收标准

- 适用端：第二版前端（`frontend/`，部署后 3000 端口）
- 分支：`mobile-ux`（fork: WinterOrch/ArkhamHorror，基于 upstream main `7f1e094`）
- 状态：方案待评审 → 评审通过后按 P0→P4 分阶段实施

---

## 1. 现状审计（证据均来自 upstream main 源码）

### 1.1 已具备的移动端基础（保留，不推倒重来）

| 已有能力 | 位置 |
|---|---|
| 正确的 viewport meta | `frontend/index.html` |
| ≤800px 时侧栏变为抽屉 + 遮罩 | `src/arkham/views/Game.vue`（`.sidebar` / `.sidebar-backdrop`） |
| 内联模态使用 `dvh` + `safe-area-inset` | `Game.vue` `.inline-modal-container--active` |
| 粗指针（触屏）加大修饰标记命中区 | `src/styles/tokens.css` `--modifier-pip-size`（`pointer: fine` 分支） |
| 拖拽已用 Pointer Events | `src/components/Draggable.vue` |
| 棋盘缩放（`locationsZoom` / doubleZoom，滚轮/按钮驱动） | `src/arkham/components/Scenario.vue` |
| 98 个文件含 `@media` 断点（768/800/600px、portrait） | 全局 |
| 中文 UI 字体 NotoSans 400/700 已内嵌 | `src/styles/fonts.css` |

### 1.2 核心缺陷（本次升级的主靶点）

**A. 字号随视口宽度线性缩小 —— 手机上文字不可读（最高优先级）**

- `src/styles/base.css:12`：根字号 `font-size: min(16px, 2vw)`
  → 390px 手机（iPhone 12/13/14）上根字号仅 **7.8px**，全部 rem/em 级联塌陷。
- `base.css:46`：`min(12px, 2vw)` → 手机上 7.8px。
- `tokens.css:130`：`--card-width: min(calc(2.5vw + 20px), 60px)`
  → 390px 手机上地点卡仅 **≈30px 宽**。
- 卡面文字按卡宽比例缩放：`Location.vue` `font-size: calc(var(--card-width) * 0.24)` ≈ 7px；
  组件内存在 `8px`、`0.35rem`（≈2.7px!）、`0.5em`、`min(12px, 2vw)` 等微型字号
  （`Location.vue` / `Investigator.vue` / `Asset.vue` 等）。
- 中文笔画密集，低于 12px 即严重劣化；当前手机实际渲染 5–8px，**完全不可读**。

**B. 棋盘交互为桌面范式**

- 缩放只有按钮/滚轮路径，无捏合（pinch）手势、无惯性平移；
  小屏上把整张地图缩到可视后，单卡 30px，点按命中困难。
- 官方卡牌是图片（`Card.vue` `<img>`），阅读依赖 CardOverlay 放大，
  但移动端缺少"长按/点按即看大图"的一致路径与手势关闭。

**C. 布局与触控细节**

- `.page-content { width: 70vw }`（`layout.css`）在窄屏 portrait 下改为 `fit-content`，
  但大量页面（Home/Rooms/Deck/Cards 等）未做单列重排。
- `.game-main { height: calc(100vh - 80px ...) }` 使用 `vh` 而非 `dvh`，
  移动浏览器地址栏收展时底部操作区被遮挡。
- 触控目标普遍 <44px（按钮、tab、token、下拉项）。
- 无"移动端模式"设置项，用户无法在可读性与全局视野之间取舍。

---

## 2. 目标与非目标

### 目标
1. **可读**：手机上所有承载游戏信息的文字达到可读下限（见 §3 标准），
   中文正文 ≥12px，关键操作文字 ≥14px。
2. **可操作**：所有可点元素命中区 ≥44×44px；核心回合流程
   （抽卡→打出→移动→调查→技能检定→结束回合）单手可完成。
3. **可导航**：360px 宽度下无页面级横向滚动；棋盘缩放/平移手势化。
4. **不回归**：桌面（≥1024px）视觉与交互零变化；通过现有测试与类型检查。

### 非目标
- 不做原生 App / PWA 离线化（可留作后续）。
- 不改动后端协议、游戏规则逻辑、第三版前端（3001）。
- 不重绘卡面美术；卡面阅读靠放大预览而非重排图片。

---

## 3. 设计标准（硬性规范，评审与验收依据）

### 3.1 断点与单位
| 项 | 标准 |
|---|---|
| 断点 | `≤600px` 手机 portrait；`601–900px` 大手机/小平板；`>900px` 桌面（沿用现有 800px 抽屉断点，归并到 900 体系时保持行为） |
| 根字号 | 手机恒为 `16px`，**废除 `2vw` 根字号**；缩放只允许作用于棋盘画布（transform），不允许作用于文档流文字 |
| 高度单位 | 视口相关一律 `dvh`（保留 `vh` 回退声明） |
| 安全区 | 固定底栏/顶栏必须吃 `env(safe-area-inset-*)` |

### 3.2 文字（本次核心）
| 文本类别 | 手机最小字号 | 行高 | 备注 |
|---|---|---|---|
| 正文/卡牌详情/日志 | **14px**（中文 ≥14px） | ≥1.5 | CardOverlay、CampaignLog、GameLog |
| 次要说明/标签 | **12px** | ≥1.4 | 低于 12px 一律不允许承载信息 |
| 棋盘卡面（DOM 地点/敌人/资产） | 缩略态允许装饰性小字，但**必须**提供点按放大态，放大态正文 ≥14px | ≥1.4 | 缩略态只保留：名称(≥11px 加粗)、关键数字(≥12px)、token |
| 数字/技能值 | ≥16px 加粗 | — | 检定、伤害/恐惧、线索数 |
| 装饰性文字（水印、纹理） | 豁免 | — | 不得承载游戏信息 |
| 中文字体 | zh  locale 强制 NotoSans 优先；`letter-spacing: 0`（禁止负字距）；禁用斜体渲染中文 | — | 装饰西文字体不得落到中文正文 |
| 截断 | 允许 2 行截断 + 展开/放大，禁止单行 ellipsis 吞掉关键信息 | — | |

### 3.3 触控与手势
| 项 | 标准 |
|---|---|
| 命中区 | 可点元素 ≥44×44px（视觉可小，用伪元素/ padding 扩命中区，参考现有 `--modifier-pip` 手法） |
| 棋盘手势 | 双指捏合缩放（0.5×–3×）、单指拖动平移（带惯性）、双击在 1×/2× 间切换；手势期间禁止触发卡面点击 |
| 卡牌阅读 | 点按卡牌 → 全屏/底部大图预览；下滑或点遮罩关闭；预览内文字为图片原分辨率，支持二次捏合放大 |
| 地点详情 | 点按地点 → 底部抽屉（bottom sheet）展示放大卡面 + 全量文字（≥14px）+ 该地点可用动作按钮 |
| 反馈 | 所有可点元素有 `:active` 态；禁用 hover-only 信息（hover 内容必须有 tap 等价路径） |
| 滚动 | 模态/抽屉 `overscroll-behavior: contain`；禁止 body 滚动锁失效导致的背景滚动 |

### 3.4 布局
- 手机 portrait 游戏页三段式：**顶栏（≤48px）/ 棋盘（弹性）/ 玩家区（底部 tab + 手牌横滑）**。
- 手牌：横向滑动卡片条，卡宽 ≥96px（保证卡名可读），点按放大。
- 所有模态在 ≤600px 转为底部抽屉或全屏页，按钮置底、拇指可达。
- 页面级横向滚动 = 0（棋盘画布内部平移除外）。

### 3.5 性能与无障碍
- 移动端 Lighthouse（Moto G Power 模拟）Performance ≥85、Accessibility ≥90。
- 对比度：正文 ≥4.5:1，大字/图标 ≥3:1（沿用现有 `--stat-modified` 的对比度注释传统）。
- `prefers-reduced-motion` 时关闭惯性/飞卡动画（现有基础已部分覆盖，补齐）。
- 卡图按 DPR 提供 srcset（现有 `cardImg`/slim-cards 管线上扩展），手机首屏图片传输 ≤1.5MB。

---

## 4. 分阶段工作包

### P0 文字地基（先做，收益最大，风险最小）
1. `base.css`：根字号改 `16px` 恒定；删除 `min(16px, 2vw)` / `min(12px, 2vw)`。
2. 新增 `--font-size-*` 语义 token（body/label/number/decor），全局替换微型字号；
   建立 lint 级检查脚本：扫描 `<12px` 的信息性字号（装饰白名单豁免）。
3. `tokens.css`：手机端 `--card-width` 下限抬到 **≥72px**（配合 P1 的棋盘平移，
   不再追求"整图塞进一屏"）；`--card-token-width`、`--pool-token-width` 同步 ≥24px。
4. zh locale 字体栈与字距修正；中文行高 1.5。
5. 桌面回归：所有改动包在 `@media (max-width: 900px)` / `pointer: coarse` 内，
   或证明桌面计算值不变。

**P0 验收**：390×844 真机上，日志/详情/日志面板正文 ≥14px；
棋盘缩略卡名 ≥11px；无任何信息性文字 <12px；桌面截图 diff 为零。

### P1 棋盘手势与阅读路径
1. `Scenario.vue`：接入捏合缩放 + 惯性平移（Pointer Events 实现，
   复用现有 `locationsZoom`/scroll 状态与 localStorage 持久化）。
2. 地点/敌人/资产点按 → 底部抽屉放大详情（新组件 `MobileCardSheet.vue`，
   复用 CardOverlay 的取图与文案逻辑）。
3. CardOverlay 移动端全屏化 + 下滑关闭 + 二次放大。
4. 双击缩放与现有 doubleZoom 状态合并，避免两套逻辑。

**P1 验收**：单指平移、双指缩放、双击、点按看大图四条路径真机通过；
手势与点击零误触（自动化：harness 录制回放）；缩放状态跨刷新保持。

### P2 手机布局重排
1. 游戏页三段式布局；玩家区底部 tab（手牌/区域/检定/日志），
   复用现有 `PlayerTabs.vue` 扩展移动分支。
2. `.game-main` 高度 `vh→dvh`；固定底栏吃安全区。
3. 模态统一底部抽屉化（Question/ChoiceModal/SkillTest 优先）。
4. Home/Rooms/Deck/Cards/Settings 单列重排。

**P2 验收**：核心回合流程单手完成（真机走查脚本）；
360×640 无页面级横滚；地址栏收展不遮挡操作区。

### P3 设置项与打磨
1. 设置新增"移动端偏好"：棋盘默认缩放、卡面信息密度（缩略/标准）、
   手势开关（沿用 settings store 模式）。
2. 触控反馈、`active` 态、reduced-motion 补齐。
3. 对比度审计与修正（重点：skill 色板上的小字）。

### P4 性能与回归固化
1. 卡图 srcset/DPR 管线；字体按需子集（zh 常用字集）。
2. 将 §3 标准固化为 CI 检查：字号扫描脚本 + Playwright 移动视口冒烟
   （360×640 / 390×844 / 414×896 / 844×390 横屏）。
3. Lighthouse CI 门槛接入。

---

## 5. 验收设备矩阵与总验收

| 设备/视口 | 代表 | 必测项 |
|---|---|---|
| 360×640 | 安卓小屏 | 无横滚、字号下限、命中区 |
| 390×844 | iPhone 12/13/14 | 全流程单手、安全区、dvh |
| 414×896 | 大屏手机 | 布局不拉伸变形 |
| 844×390 横屏 | 手机横持 | 棋盘优先、玩家区可折叠 |
| 768×1024 | 平板 | 抽屉断点行为 |
| ≥1440 桌面 | 回归 | 视觉/交互零变化（截图对比） |

**总验收（Definition of Done）**
1. §3 全部硬性标准逐条勾选通过，附真机截图/录屏证据。
2. `npm run tc`、`npm run lint`、`npm test` 全绿；新增移动冒烟测试进 CI。
3. 桌面零回归（截图 diff + 现有 harness 快照）。
4. 中文文案在放大态无截断、无错字体、无负字距。
5. 每阶段独立 PR 到 `mobile-ux`，可单独回滚。

---

## 6. 开发与验证环境

- 本地仓库：`~/ArkhamHorror`（分支 `mobile-ux`，remote `fork` = WinterOrch/ArkhamHorror）。
- 开发回路：`cd frontend && npm ci && npm run dev`，
  vite 代理默认指向 `127.0.0.1:3002`，联调时改指已部署服务端（3000 的 web 容器）。
- 真机访问：`npm run dev -- --host`，手机与主机同网段访问 `http://<主机IP>:5173`。
- 部署验证：改动合入后需本地重建 web 镜像（现部署拉取的是 upstream 预构建镜像，
  不含 fork 改动）——`docker compose build web && docker compose up -d web`。
- 网络备注：本机 GitHub git 通道受限，仓库以 API 树 + jsDelivr 重建，
  推送仅含增量对象，走 SSH（已验证可用）。

## 7. 风险与对策
| 风险 | 对策 |
|---|---|
| 根字号改动波及全站（rem 级联） | P0 先在移动断点内改，桌面值冻结；逐页截图对比 |
| 卡宽下限抬升导致棋盘溢出一屏 | 与 P1 手势平移同批交付，"可读优先、平移补视野" |
| 手势与现有拖拽（Draggable/卡牌拖动）冲突 | 手势仲裁：双指归棋盘、单指落在卡上归拖拽，长按归预览；harness 回放验证 |
| 中文 locales 体量大（966 文件） | 只动字体/排版层，不动文案内容 |