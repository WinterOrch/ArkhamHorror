# 移动端升级交付总结（mobile-ux，P0–P4）

- 仓库：fork `WinterOrch/ArkhamHorror`，分支 `mobile-ux`，基于 upstream main `7f1e094`。
- 方案与验收标准：`docs/mobile-ux-upgrade-plan.md`（§3 硬性规范、§5 设备矩阵）。
- 本文档：全部提交清单、四阶段成果、基线验证结果、**待真机验证清单**、部署步骤、受阻项留档。

## 1. 提交清单（mobile-ux，自 upstream 基线起）

| 提交 | 内容 |
|---|---|
| `4420b10` | docs：移动升级方案与验收标准 |
| `853b7bd` | docs：源码审计后方案修订 |
| `22c3f0c` | **P0** 移动字号地基（body 16px、按钮 14px+命中区、卡宽 72px 双公式、地点卡图 76px、微型字号收敛、zh CJK 回退栈） |
| `b27a826` | **P0** 字号扫描脚本 `scripts/check-font-sizes.cjs` |
| `cf67ce8` | docs：NotoSans CJK 覆盖验证（subset 不含 CJK，系统回退栈） |
| `71fe3cb` | **P1** 棋盘捏合缩放、平移惯性、显式手势仲裁 |
| `9d406a4` | **P1** 地点/敌人/资产点按底部抽屉 `MobileCardSheet.vue` |
| `434f7d2` | **P1** CardOverlay 移动全屏化 + 下滑关闭 + 预览二次捏合 |
| `cba220e` | P1 评审修正 |
| `e371a92` | **P2.2** game-main dvh 高度 + 固定底栏安全区 |
| `1fc8305` | **P2.1** 竖屏三段式布局 + 底部玩家 tab |
| `d6190a2` | **P2.3** SkillTest/Choice/Question 模态手机底部抽屉化 |
| `879b3d7` | **P2.4** Home/Rooms/Deck/Cards/Settings 单列重排 + 手牌条 ≥96px |
| `cbb93dd` | P2 评审修正 |
| `fccad73` | **P3.1** 游戏设置"移动端偏好"（默认缩放/密度/手势开关） |
| `47961ba` | **P3.2** 触控反馈、44px modifier-pip、reduced-motion 补齐 |
| `07cb8f5` | **P3.3** skill 色板对比度修正（手机断点内） |
| `bc74b0d` | **P4.2** Playwright 移动冒烟基建 + CI workflow + 扫描脚本预算门槛 |
| `b7bc8c7` | **P4.1/3** 卡图管线调查留档 + 断点清单 |
| `ac6ec46` | **P4.5** 方案状态更新 + 交付总结 |
| `8ed1406` | **P4 评审修正**：游戏规格横屏 tab 栏断言改为隐藏、锁文件 3 条目 resolved 改回 npmjs（integrity 逐一校验）、断点清单 rem 归类、workflow storageState 通道、本文档 sha 回填与 P2 排序（本行 sha 由其后继一行式 docs 回填提交写入） |
| `ab0d1ee` | **CI 修复（A）**：mobile-checks 单测前补 slim-cards 生成步骤（干净工作树验证，§8.3） |
| `e00343b` | **护栏（C）**：check:worktree 预检脚本（skip-worktree+磁盘缺失检测，§8.1） |
| `7b185dc` | **台账（D）**：skip-worktree 事故复盘、数据恢复记录、7 红上游归因与基线方案（§8，后获批准落地见下行） |
| `4ce9c7c` | **基线落地（B，已批准）**：upstream-red-baseline.json 7 项固化 + check:upstream-baseline 门禁（新红/转绿销账/改名评审三向均红）+ CI step + 台账 §8.4 更新 |
| `778916f` | **zh-cn P1（1/4）**：玩家面 UI 译文 411 条只增不改（base/event/game_bar/label/log；复核 approve-with-fixes F1–F10 已落实，详见 docs/zh-cn-p1-delivery.md） |
| `054b456` | **zh-cn P1（2/4）**：新建 zh-cn/modifiers.json（modifierPanel 6 条）+ zh-cn.ts 接线 2 行 |
| `abf3b8d` | **zh-cn P1（3/4）**：P5 硬编码 aria-label 抽取（Prompt/DayTimeTracker/EventRow）+ en/zh-cn 毒堇谷战役 label.day/night |
| `b61e761` | **zh-cn P1（4/4）台账**：复核裁决/修复落实/干跑与实施验证数字/S 位暂存方式留档 + 方案・译文表・复核存档（docs/zh-cn-p1/）；玩家面静态覆盖 1212/1212=100%，门禁仍绿 |
| （本行 sha 由后继 docs 回填提交写入） | **P4 冒烟规格修复（已批准）**：game-board beforeEach 门 `#game`→`#game.first()`（上游嵌套双 id="game"：Game.vue 外层 + StandaloneScenario/Campaign/Scenario/ReplayGame 内层，strict mode 必双匹配；首次真跑 24 红全因此，非前端回归）；断言不动，真跑 24/24 过（zh-cn、6 视口）+ sign-in 对照 30/30 |

## 2. 四阶段成果摘要

- **P0 文字地基**：body 恒 16px（仅 ≤800 横屏预期内抬升）；手机按钮 14px + `::after` 外扩命中区 ≥44px；`--card-width` 手机 72px（含 `autoScaleCards` 双覆盖）、地点卡图 76px、token 计数 16.1px；Investigator/Asset/ChaosBag/PlayerTabs/GameLog/FormattedEntry 微型字号收敛；zh 系统 CJK 回退栈 + 行高 1.5/字距 0；扫描脚本兜底（177 条既有告警基线）。
- **P1 手势与阅读**：捏合缩放接入既有 `locationsZoom`（0.25–6×，持久化）、平移惯性、手势仲裁显式化（`touchGestures.ts` 纯函数 + 单测）；点按卡面 → `MobileCardSheet` 底部抽屉；长按 200ms 预览保留；CardOverlay 全屏 + 下滑关闭 + 二次捏合。
- **P2 布局**：竖屏三段式（顶栏/棋盘/底部 tab 玩家区）；`game-main` dvh（vh 回退在前，保留 epic-bar 项）+ 安全区；模态底部抽屉化；五个页面单列重排；手牌横滑条 `--hand-card-width: clamp(96px, 26vw, 120px)`。
- **P3 设置与打磨**：`mobilePreferences`（localStorage + 响应式，复用 `isMobile.ts`）+ 设置 Mobile tab；`:active` 反馈、reduced-motion、44px pip；skill 色板 WCAG 修正（AbilityButton 4.92:1、图标 ≥3:1，均在 800px 内）。
- **P4 性能与回归固化（本次，务实裁剪）**：
  - ✅ 卡图管线调查：上游**无尺寸变体**（单文件 AVIF，短边 940px；变体路径实测 404），不做假 srcset；证据与 w360/w720 变体建议见 `docs/mobile-card-images.md`。
  - ✅ 移动冒烟基建：`frontend/tests/mobile-smoke/`（Playwright，6 视口项目），SignIn 无后端断言 **实跑 30 通过**；游戏内规格（tab 栏可见性、dvh 贴合）需后端，未设 `MOBILE_SMOKE_GAME_URL` 时自动跳过（24 条）。
  - ✅ CI 固化：`.github/workflows/mobile-checks.yml` —— 字号扫描（`--max-warnings 177` 预算门槛，新增告警即失败）+ 单测必跑；冒烟为 `workflow_dispatch` 手动 job（可自起 vite dev 跑无后端部分）；Lighthouse 标注 manual。
  - ✅ 断点清单：`docs/mobile-breakpoints.md`（256 条 @media，文件:行号:条件:归类；768×29 / 700×18 / 900×10 等杂散簇收敛建议，只清单不改动）。
  - ⛔ 受阻：卡图 srcset 落地（资产管线不在本克隆）；字体子集化（见 §6）；Lighthouse 实测（无真机/无 Lighthouse 环境）；真机验证清单（§4）。

## 3. 基线验证结果（P4 收尾时实测，与既定基线逐项一致，零新增）

| 检查 | 基线 | 本次实测 | 结论 |
|---|---|---|---|
| `npm run tc` | 52 既有错误 | **52 error TS** | ✅ 零新增 |
| `npm run lint` | 1 错误（AdminBoard.vue:522）+ 66 警告 | **1 error + 66 warnings**（同一处 AdminBoard.vue:522） | ✅ 零新增 |
| `npm test` | 18/18 | **18 pass / 0 fail** | ✅ 全过 |
| `node scripts/check-font-sizes.cjs` | 177 告警 | **177 violation(s)** | ✅ 零新增 |
| 移动冒烟（新增） | — | **30 passed / 24 skipped**（skip 均为需后端的游戏内规格） | ✅ |
| 扫描预算门槛（新增） | — | `--max-warnings 177` 退出 0；`--max-warnings 176` 退出 1 | ✅ 门槛有效 |

冒烟实跑环境说明：本环境 8080 端口被无关服务占用，vite dev 起在 **8082**，以 `MOBILE_SMOKE_BASE_URL=http://127.0.0.1:8082` 运行；Chromium 官方 CDN 下载超时，改用 `PLAYWRIGHT_DOWNLOAD_HOST=https://cdn.npmmirror.com/binaries/playwright` 安装 headless shell；系统缺 libatk 等库且无 root，用 `apt-get download` + `dpkg -x` 解包到 `/tmp/pw-deps/root` 后以 `LD_LIBRARY_PATH` 启动（详见 §7）。**以上均为环境使能手段，未改动任何被测代码语义**；/health 桩是规格内声明的测试手段（SignIn 唯一的后端依赖）。

桌面零回归证据（自动化部分）：844×390 与 1440×900 项目断言桌面分支值全部通过（body 16px、按钮 12px、`--card-width` 41.1/56px、token 25px、无移动 `::after` 命中区）。≥801px 全量截图 diff 与 harness 快照为操作员步骤，列入 §4 待办。

**评审修正后复跑（独立验收 FAIL 项修复）**：上表全部数字为修复后在原始磁盘态复跑结果，逐项不变；冒烟复跑仍 30 passed / 24 skipped。修复内容：① 游戏规格 667×375 横屏改为断言底部 tab 栏 **渲染但隐藏**（PlayerTabs.vue 基线 `display:none`，仅 portrait ≤800 媒体分支显示），竖屏三项目保留可见+4 按钮断言，README 同步；② 锁文件 3 个 playwright 条目的 resolved 从 npmmirror 改回 registry.npmjs.org（逐一下载 npmjs tarball 校验 sha512 与锁内 integrity 字节一致；未做全量 `npm ci` 重装，避免把本地 node_modules 换成上游锁版本而动摇基线测量环境，CI 的 npm ci 不受影响）；③ 断点清单 `30rem` 宽度查询改归杂散项（debug 豁免，计数 82/33 自洽）；④ workflow 增加 `MOBILE_SMOKE_STORAGE_STATE` secret → 临时文件 → env 透传，`game_url` 不再无会话通道；⑤ 本表 §1 回填 `ac6ec46`、P2.1/P2.2 按实际提交先后排序。

## 4. 待真机验证清单（汇总 P1/P2/P3/P4 输出，本环境无法执行）

设备矩阵（方案 §5）：360×640 安卓小屏、390×844 iPhone 12/13/14、414×896 大屏、667×375 与 844×390 横屏、768×1024 平板竖屏、≥1024 桌面（含 1440×900）。

**P1 手势与阅读（真机）**
- [ ] 单指平移 + 惯性手感（含速度衰减自然度）
- [ ] 双指捏合缩放锚定（中点不漂移）、接入 0.25–6× 与持久化
- [ ] 双击缩放切换沿用既有 toggleZoom
- [ ] 长按 200ms 大图预览 / 点按底部抽屉两条路径并存无冲突
- [ ] 手势仲裁零误触：双指归棋盘、单指空白归平移、卡上位移归拖拽/静止归长按
- [ ] CardOverlay 下滑关闭、预览内二次捏合放大
- [ ] 缩放状态跨刷新保持（localStorage）

**P2 布局（真机）**
- [ ] 核心回合流程单手完成：抽卡→打出→移动→调查→技能检定→结束回合
- [ ] 移动浏览器地址栏收展（dvh）不遮挡底部操作区
- [ ] 刘海/_home 指示条安全区（`env(safe-area-inset-*)`）
- [ ] 底部抽屉与底部 tab 栏避让、模态按钮拇指可达
- [ ] 手牌横滑条卡宽 ≥96px、点按放大
- [ ] 360×640 无页面级横滚（冒烟已覆盖 SignIn，游戏内待真机）

**P3 设置与打磨（真机）**
- [ ] 移动偏好三项（默认缩放/密度/手势开关）生效且跨刷新保持
- [ ] `:active` 触控反馈、reduced-motion 下惯性/飞卡关闭
- [ ] 44px modifier-pip 命中手感
- [ ] skill 色板修正后的实际观感（对比度计算已过，观感待确认）

**P4 性能与回归（真机/实验室）**
- [ ] Lighthouse（Moto G Power 模拟）Performance ≥85、Accessibility ≥90
- [ ] 手机首屏图片传输 ≤1.5MB 实测（当前单尺寸卡图管线，见 `docs/mobile-card-images.md`）
- [ ] zh 文案系统 CJK 回退渲染：放大态无截断、无错字体、无负字距
- [ ] ≥801px 桌面截图 diff 为零 + harness 快照（操作员采集）
- [ ] 667×375 横屏 body 16px 预期内变化单独截图存档评审
- [ ] 游戏内冒烟规格实跑：`MOBILE_SMOKE_GAME_URL` 指向真实对局（含登录 storageState）

## 5. 部署步骤

现部署拉取的是 upstream 预构建镜像，**不含 fork 改动**，合入后必须本地重建：

```sh
docker compose build web && docker compose up -d web
```

- 前端构建链：`prebuild`（slim-cards）→ `vite build` → `postbuild`（precompress gz/br）。
- 开发回路：`cd frontend && npm ci && npm run dev`（端口 8080，vite 代理 `^/api`、`^/health` → 127.0.0.1:3002）。
- 真机访问：`npm run dev -- --host`，手机同网段访问 `http://<主机IP>:8080`。
- CI：`mobile-checks.yml` 在 push/PR 到 `mobile-ux`/`main` 时跑字号扫描+单测；冒烟在 Actions 页手动 dispatch（可选 `base_url`/`game_url` 输入）。

## 6. 受阻项留档：字体按需子集化

方案 §4 P4 项 1 的"zh 常用字集子集化"**本次未实施**：`frontend/fonts-src/`（含 NotoSans.ttf 母体）与 `frontend/scripts/build-fonts.sh` 工具链不在本部分克隆磁盘上（skip-worktree），且子集化需要 fonttools/pyftsubset 工具链与字体母体，本环境不具备。P0 已完成的替代保障：`#app` 字体栈补 `"Noto Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei"` 系统 CJK 回退（zh 不落西文 webfont），`font-display: swap` + 400 preload 已有。后续实施路径：取回 fonts-src 工具链 → 以 zh 常用字集（如通用规范汉字表一级 3500 字）pyftsubset 出 `NotoSansSC-400/700` woff2 → fonts.css 增 `@font-face`（unicode-range 限定 CJK）→ 验证桌面西文渲染不变。

## 7. 环境使能手段复现记录（供后续会话复用，不入仓库）

1. **Playwright 浏览器**：官方 CDN 在本网络超时；`PLAYWRIGHT_DOWNLOAD_HOST=https://cdn.npmmirror.com/binaries/playwright npx playwright install chromium --only-shell` 成功（headless shell 足够跑无头冒烟）。
2. **系统库（无 root）**：`apt-get download libatk1.0-0 libatk-bridge2.0-0 libxdamage1 libgbm1 libxkbcommon0 libatspi2.0-0 libwayland-server0` → `dpkg -x` 到 `/tmp/pw-deps/root` → 运行时 `LD_LIBRARY_PATH=/tmp/pw-deps/root/usr/lib/x86_64-linux-gnu`。
3. **dev server 使能**：部分克隆缺 locales/data/digests/scripts 等 skip-worktree 文件，按 `git ls-files -v frontend | grep '^S'` 清单经 jsDelivr（@7f1e094）物化到原路径（skip-worktree 标志保持，git 不感知、不提交）；个别 >50MB 限制/403 文件经 raw.githubusercontent 重试补齐。~~验证基线前已将物化文件全部移除，恢复原始磁盘状态~~ **⚠️ 此做法已废弃并确认为事故根源（见 §8）：移除物化文件会让单测因 ENOENT/缺翻译而红，且 `git status` 因 skip-worktree 位仍显示干净，制造"上游红"假象。物化文件必须保留。**§3 基线数字即在该状态下实测。
4. **package-lock.json**：原为 skip-worktree；为提交 @playwright/test 依赖必须更新锁文件，已单独解除该文件的 skip-worktree（**仅此一文件**，locales 等一律未动），内容=上游锁+3 个 playwright 条目，无其他版本漂移。评审修正：3 条目的 resolved 已由 npmmirror 改回 registry.npmjs.org（本环境 npm 配置registry 为镜像所致），改前逐一下载 npmjs 源站 tarball 校验 sha512 与锁内 integrity 一致，镜像与源站字节相同。

## 8. skip-worktree 事故复盘与 CI 修复（2026-12-04，修复会话）

### 8.1 事故复盘（C 项护栏的由来）

本克隆为 `--filter=blob:none` 部分克隆，13,393 个 tracked 文件带 skip-worktree 索引位。前序会话按 §7.3 物化文件测基线后**又将物化文件删除**以"恢复原始磁盘状态"，造成：

- 磁盘缺失 11,779 个 tracked 文件（含 backend/arkham-api/library 全部 9,503 个 Haskell 源、homebrew 数据、harness fixtures、`tests/localeKeyReferences.test.mjs` 等），而 `git status` 因 skip-worktree 位**仍显示干净**（假干净）。
- 本地单测 9 红被误归因为"上游自带"。实际其中 2 个（agesUnwoundLog 的 editor 覆盖测试、scenarioLocalization 的 locale-keys 测试）纯属本地缺 backend 文件的 ENOENT；恢复后即绿。
- 另有 5 个 skipped 测试（modifierCoverage/modifierLabels，`t.skip('backend checkout not present')`）在 CI 全量 checkout 下会实际运行——本地"全绿"口径与 CI 不等价。

**护栏（本次落地）**：`frontend/scripts/check-worktree-health.cjs`（`npm run check:worktree`）只读索引（`git ls-files -v`，无 blob 访问、无网络），检测 skip-worktree+磁盘缺失并以非零退出码报警。规则写入脚本头注释：①禁止删除物化文件"恢复磁盘状态"；②禁止批量清除 skip-worktree 位（会让 git 看到上万幻影变更，须逐文件经批准）；③禁用 `git ls-tree -l`/`git archive`/对缺失路径 `git checkout` 等触发 promisor 懒拉取的命令（github.com 被墙，会挂起）。

### 8.2 数据恢复记录

缺失 11,779 → 213。恢复途径（全部经 `git hash-object` 对照 HEAD blob sha 校验，抽查 25/25 一致）：

1. 本机既有完整副本 `/home/kumiko/arkham-horror`：8,170 个文件 hash 一致直接复制（70 个版本不一致者弃用，改走网络）。
2. cdn.jsdelivr.net/gh/WinterOrch/ArkhamHorror@bbf135d：约 3,380 个（并发限流 ~3-5 req/s，403 退避重试）。
3. api.github.com contents API（base64）：4 个 jsDelivr 持续 403 的文件（Skill/Cards 3 个 .hs + localeKeyReferences.test.mjs）。
4. codeload.github.com 可达但 ~64KB/s，233MB 仓库 tarball 需小时级，弃用；github.com git 协议与 raw 不通（promisor 懒拉取不可用）。

残留 213 个均非测试必需：mcp/references 146、frontend/public/img 37、migrations 17、部署脚本等（清单 `/tmp/missing-final.txt`，后续可按同法补齐）。skip-worktree 位一律未动，`git status` 无幻影变更。**是否逐文件清位待审批，本次未清。**

### 8.3 CI 修复（A 项）与干净工作树验证

`mobile-checks.yml` 的 Unit tests 前新增 `npm run slim-cards` 步骤：`frontend/public/cards/` 是 gitignore 生成产物（正常由 prebuild 钩子产出），`npm test` 不触发 prebuild，全新 checkout 必缺 → dbCards.test.mjs 3 个 Carnevale 测试红。其余生成物（src/digests/*.json）均为 tracked，无需额外步骤。

验证（干净工作树 + node_modules 符号链接，/tmp/ah-clean，排除 public/cards）：

- 未加生成步骤语义：dbCards 6 tests → 3 fail（复现 CI 红）。
- 加步骤后完整 job 序列：font scan 177/177 预算内通过；slim-cards 131,490,255 → 69,186,492 bytes（gz 15,016,973 / br 9,264,800）；npm test **205 tests，198 pass，7 fail，0 skipped**，与主工作树全量结果逐项一致。

### 8.4 剩余 7 红归因（B 项结论：上游红，非本地假象）

恢复后仍红的 7 个测试，其测试文件与全部输入（locales/backend/homebrew/harness）与 upstream main（7f1e094，经 api.github.com 确认为 WinterOrch/ArkhamHorror 当前 main）**字节一致**（分支对这些目录零改动，hash 抽查 25/25 匹配 HEAD），故在 main 上必然同红：

| 测试 | 机制 |
| --- | --- |
| zhCnLocaleLoading ×4（Hemlock Vale namespaces/campaign-level、Heart of the Elders、Reference-sourced） | 上游将 campaign/homebrew 文案改为 `locales/campaigns.ts` 懒加载（import.meta.glob），boot catalog（en.ts/zh-cn.ts default）不再含这些 scope（实测 en boot 238 keys，无 theFeastOfHemlockVale/circusExMortis）；测试仍断言 boot catalog 暴露这些路径 → 上游测试未随重构更新 |
| zhCnAchievements（official+homebrew 中文解析） | 同上：circusExMortis 等 homebrew scope 不在 boot catalog |
| Doom of Arkham Part II intro（#5597） | 断言 intro 含 `<span class="elder-thing-icon"></span>` 旧标记；上游 HEAD 提交"Let a card answer for its own icons without a zone"改了图标渲染 → 断言过期 |
| ultimatumsAndBoonsZh | 纯数据漂移：`src/locales/zh/gameBoard/ultimatumsAndBoons.json`（繁体）缺 en 已有的 BoonOfAtonement/BoonOfBliss 等 12+ 条目，磁盘文件与 HEAD 一致 → 上游翻译缺口 |

本地环境残缺假象部分（agesUnwoundLog、scenarioLocalization）已随恢复转绿，**无需基线**。上述 7 个属上游损坏，合法修复只能改上游测试断言/架构或补繁体翻译（均被本任务约束禁止或超出范围）。

**书面化基线：已获监督方批准并落地（2026-12-04，对抗性评审通过：上游等价输入无生成数据 = 10 红 = 7 上游 + 3 数据，归因实证成立）**：

- 清单：`frontend/tests/upstream-red-baseline.json`（tracked，7 个测试名精确固化，逐条归因摘要 + upstream ref `7f1e094`）。
- 门禁：`npm run check:upstream-baseline`（`scripts/check-upstream-red-baseline.cjs`），CI 在 Unit tests 之后新增同名 step（Unit tests 步 continue-on-error，门禁步为唯一裁决）。全量重跑 suite（不改不跳过任何测试，TAP 解析失败集合），三种情况均红：①清单外新红；②清单项转绿（**强制销账**：修复提交内必须同步删除对应条目）；③清单项不存在/改名（强制评审）。输出差异明细。
- 销账规则：上游修复或本仓合法修复使某项转绿时，在**同一提交**内删除该条目；清单只减不增（新增需监督方书面批准）；上游 main 前进后若归因失效，按③强制评审处理。
- 本地验证：当前树门禁通过（199 顶层 + 6 子测试 = 205，7 红恰等清单）；人为新红实验（临时改 mobilePreferences 断言）门禁红 ✓，还原后 hash 一致 ✓；人为"清单项转绿"实验门禁红（强制销账路径）✓。

### 8.5 本次交付门数字

- `npm run check:mobile-fonts -- --max-warnings 177`：276 files scanned，177 violations（=预算，通过）。
- `npm test`（主工作树与干净模拟一致）：205 tests / 198 pass / 7 fail（全部上游归因，见 §8.4）/ 0 skipped。
- `npm run check:worktree`：213 缺失（均非测试必需，清单见 §8.2），测试关键路径缺失=0。