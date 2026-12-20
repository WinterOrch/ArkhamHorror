# WP25-0 · 契约重基线 + 偏差台账 + inventory 冻结 + 基线一手核对

> 分支 `campaign-25d` 自 `353612e`（M2+ v2/A24）。t14 唯一仓库写者；t18 资产不写仓库；监督 ego 验收。
> 单源：`pivot-u1-rev-25d.md` + 交叉评审 fe27cfda + grill 四答 + `work-order-25d.md`。
> 本包仅契约/台账/核对，**无渲染代码改动**。逐包 commit+push+回报停住等签核。

## 1. 偏差台账（监督以监督身份批准登记 · work-order-25d §1）
| ID | 裁定要点 |
|---|---|
| **DEVIATION-WP25-IDLE** | idle=自续 setTimeout 链 ~50ms(20fps) render **无 rAF**（禁 setInterval 先例）；interact=rAF60；单 pause 路径(hidden/modal/offscreen/reduced-motion)；断言 idle 5min rAF callback=0 + render∈[15,24]fps + JS/帧≤2ms + 温升≤2°C；judder 真机失败经 DEVIATION 回 timestamp-gated rAF |
| **DEVIATION-WP25-GPU** | A20≤60MB 硬帽+子账（纹理≤36 含 alphaMap / FB+depth 13–16 / RT≤2）；working stretch≤48；renderer.info+10 enter/exit ±5MB+info 回基线；>60 block→KTX2 gate |
| **DEVIATION-WP25-DECODED** | staging transient≤32 peak（upload 后 close）/ resident≤8（poster+overlay 源+HUD）；两本分列禁混算 |
| **DEVIATION-WP25-BUNDLE** | main 零 diff；lazy 3D chunk≤250KB gz（three tree-shaken+GLTFLoader+自有）；visualizer 闸 |
| **DEVIATION-WP25-TRANSFER** | assets≤940KB+chunk≤250→cold≤1.2MB；warm≤150KB；TTI cold≤2.5s LAN/warm≤0.8s |
| **DEVIATION-WP25-LAYER-ORDER** | WebGL(含黑体积 in-scene opaque)→fog overlay(pointer-events:none)→cut-in→HUD safe-area→drawer/modal；2D「背板 z 高于 fog」作废改黑体积 |
| **DEVIATION-WP25-A24** | MVP 前景-only walkBand；behind depth-correct 移 post-MVP（取代 2D ∅footprints）；feet==floorY±2px 保留 |
| **DEVIATION-WP25-SMOKE-FLAKY** | known-flaky 白名单 = `deck-builder.spec.mjs:340`「WP6 desktop: anchored popup … hint and live flip」(desktop-1440x900)；证据 = 隔离重跑 passed + deck-builder 代码 353612e/9dd88e5 identical；此后闸 = 0 意外失败（白名单内 flaky 须隔离复跑 passed 才记绿） |

**其余监督裁定（非偏差，契约）**：拓扑 poster=程序化/CSS 0 bytes（AVIF poster 仅 contextlost/竖屏兜底）；prefetch≠upload 闸保留；rig 分件 mask=t18 生图分件+监督逐件签核（procedural 几何兜底，禁全自动语义分件）；相机=单 low-FOV persp 22–28° XY-truck，拓扑=dolly-out+fov-widen 侧视横截面，shell+poster LOD 守≤2 纹理房；投牌=raycast 白名单⊆revealed∪spawned+引擎裁决+拒绝回弹；cut-in=DOM 斜切黑框白边 seq-gated；PWA=manifest-only 无 SW，landscape lock try/catch，竖屏不 mount；风格=pulp 单源+勇敢的心参考板，unlit 烘焙墨线（零 ShadowMap/后处理/运行时描边），高亮=预渲染 outline sprite toggle；零新增 hex=运行时 getComputedStyle(color-mix token)→THREE.Color，token 先加载(F3)；contextlost=preventDefault+poster+pause，restored 保留源重传≤1s 无白闪，WebGL2 地板+poster+DOM UI 降级。

## 2. inventory 冻结（work-order-25d §3 · 后续包不得漂移）
### 复用（原样/方法论）
- `DirectorQueue.ts` 原样（seq/undo/resync/replay/披露 C1/C2）
- `dioramaMessages` / `gameEnemyAttackTargets` / `legacyLogParse`
- `Game2D` lazy route + opt-in 门控（`dioramaGate`）
- `FogMask` 多边形 + 三态谓词（实现转 FogOverlay2D，方法论保留）
- house-prototype 布局常量 + A23 白名单
- scale-ruler 米制（→3D 米单源）
- v2 Roland/ghoul cutout alpha 源 + v4 cutout albedo
- ALPHA-MASK / ffmpeg 管线
- scene-briefs（pulp 单源）
- 四共享组件零 diff（CardImage/CardOverlay/MobileCardSheet/CardDetailsModal）
- WS payload / vueuse / gsap / mitt
- fixtures / leak harness 方法论 / 部署纪律
### 作废（已 commit 不 revert）
- 2D 复合板背景（v2/v3/v4-bg）
- object-layer 2D 合成渲染（`ObjectAssembly.vue`/`objectLayers.ts`，留 campaign-2d@9dd88e5）
- DOM `InvestigatorSprite` 主缝 / `RoomLayer` DOM 视差
- idle 0 rAF 旧锚 / A20 DOM 板层账 / k_band 2D 透视补偿 / 2D ∅footprints / 2D 背板 z 高于 fog
### 新建
- three 命令式 Vue 封装 / dispose / contextlost / GPU 账本 / on-demand 双模调度
- box-shell 集合 / mergeGeometries / 单相机双模态
- GLTFLoader + atlas + instancing + revealed-gated
- 4–5 层 Object3D rig
- FogOverlay2D 重投影 + HUD project + whitelist 单测
- HandDrawer / cut-in / landscape shell / raycast bridge
- BeatPresenter3D
- 脚本 glTF kit 产线（t18）

## 3. 基线一手核对（campaign-25d@353612e · 实测 · 监督签核核定口径）
**分支基线 commit = `353612e`**（WP25-0 台账 commit `b0b4de6`）。各闸 canonical 命令 + 核定基线：
| 闸 | canonical 命令 | 核定基线 | 判定 |
|---|---|---|---|
| unit | `node --test tests/*.test.mjs` | **394/387/7**（7 既存 fail） | ✅ |
| smoke | `MOBILE_SMOKE_BASE_URL=http://127.0.0.1:8089 npx playwright test tests/mobile-smoke` | **130 run / 0 非flaky失败 / 452 skipped**（全量口径@分支commit） | ✅ 注 A 核定 |
| fonts | `node ./scripts/check-font-sizes.cjs` | **177 violations** | ✅ |
| tc | `npx vue-tsc --noEmit -p tsconfig.json` | **5 errors**（全既存） | ✅ |
| lint | `npx eslint src` | **1 error + 73 warnings** | ✅ |
| prettier | `npm run format:check`（= `prettier --check "src/**/*.{ts,vue}"`） | **473 files** | ✅ 注 B 核定 |

### 注 A · smoke 口径核定（监督 PASS）
- 基线重登记为**全量口径@分支commit**：**130 run / 0 非flaky失败 / 452 skipped**。
- WP6 desktop live-flip 登记 **DEVIATION-WP25-SMOKE-FLAKY**（白名单 test id = `deck-builder.spec.mjs:340` desktop-1440x900；证据 = 隔离重跑 passed + 代码两分支 identical）。
- 此后闸 = **0 意外失败**；白名单内 flaky 须**隔离复跑 passed** 才记绿。
- **124/428 系 M1 子集口径，作废**。

### 注 B · prettier 口径核定（监督 PASS）
- 基线 = **473 @分支commit**（canonical `npm run format:check`，src-only glob）。
- **475 系 9dd88e5（+ObjectAssembly.vue/objectLayers.ts）口径，作废**。
- 台账记：分支 commit hash + 各闸 canonical 命令 + 白名单 id（见上表）。

## 4. 红线（继承，不改）
引擎零改 / 无 sqitch；四共享组件 body 零 diff；Game.vue/base.css 零 diff；冻结 token 零新增 hex（color-mix，例外 #8a3324）；单写者+ego 验收；DPR cap2；≤2 房驻留；披露 C1/C2；基线红零新增；13,391 skip-worktree S bits 保留；`git add --sparse`；不触 main/deckbuilder refs；docker via `sg docker`；部署延 WP25-9 签核。

## 5. 状态
WP25-0 完成：分支 campaign-25d@353612e（S bits 13,391 ✅，refs intact：campaign-2d=9dd88e5 / main=8cc546f / fork/deckbuilder=fork/main=4efa0a6）；偏差台账 + inventory 冻结落档；基线一手核对毕（注 A/B 待监督核定）。**现停，候监督签核** → WP25-1 Three 骨架 spike（决策闸）。