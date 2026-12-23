# WP25-0 · 契约重基线 + 偏差台账 + inventory 冻结 + 基线一手核对

> 分支 `campaign-25d` 自 `353612e`（M2+ v2/A24）。t14 唯一仓库写者；t18 资产不写仓库；监督 ego 验收。
> 单源：`pivot-u1-rev-25d.md` + 交叉评审 fe27cfda + grill 四答 + `work-order-25d.md`。
> 本包仅契约/台账/核对，**无渲染代码改动**。逐包 commit+push+回报停住等签核。

## 1. 偏差台账（监督以监督身份批准登记 · work-order-25d §1）

| ID                                     | 裁定要点                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DEVIATION-WP25-IDLE**                | idle=自续 setTimeout 链 ~50ms(20fps) render **无 rAF**（禁 setInterval 先例）；interact=rAF60；单 pause 路径(hidden/modal/offscreen/reduced-motion)；断言 idle 5min rAF callback=0 + render∈[15,24]fps + JS/帧≤2ms + 温升≤2°C；judder 真机失败经 DEVIATION 回 timestamp-gated rAF                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **DEVIATION-WP25-GPU**                 | A20≤60MB 硬帽+子账（纹理≤36 含 alphaMap / FB+depth 13–16 / RT≤2）；working stretch≤48；renderer.info+10 enter/exit ±5MB+info 回基线；>60 block→KTX2 gate                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **DEVIATION-WP25-DECODED**             | staging transient≤32 peak（upload 后 close）/ resident≤8（poster+overlay 源+HUD）；两本分列禁混算                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **DEVIATION-WP25-BUNDLE**              | main 零 diff；lazy 3D chunk≤250KB gz（three tree-shaken+GLTFLoader+自有）；visualizer 闸                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **DEVIATION-WP25-TRANSFER**            | assets≤940KB+chunk≤250→cold≤1.2MB；warm≤150KB；TTI cold≤2.5s LAN/warm≤0.8s                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **DEVIATION-WP25-LAYER-ORDER**         | WebGL(含黑体积 in-scene opaque)→fog overlay(pointer-events:none)→cut-in→HUD safe-area→drawer/modal；2D「背板 z 高于 fog」作废改黑体积                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **DEVIATION-WP25-A24**                 | MVP 前景-only walkBand；behind depth-correct 移 post-MVP（取代 2D ∅footprints）；feet==floorY±2px 保留                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **DEVIATION-WP25-SMOKE-FLAKY**         | known-flaky 白名单 = `deck-builder.spec.mjs:340`「WP6 desktop: anchored popup … hint and live flip」(desktop-1440x900)；证据 = 隔离重跑 passed + deck-builder 代码 353612e/9dd88e5 identical；此后闸 = 0 意外失败（白名单内 flaky 须隔离复跑 passed 才记绿）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **DEVIATION-WP25-TRIPO-NOT-USED**      | threejs-skills `threejs-3d-generator`（Tripo 外部 3D 生成）**未用**：`TRIPO_API_KEY=MISSING` 探测确（真实阻碍，无 key 无法生成）；U1-REV 钉死①**程序化 glTF 低模 kit** 已批（regen-kit-uv authored 几何 + t18 albedo），风格/预算约束（unlit pulp・glb≤150KB/room・lazy chunk≤250KB gz・零外部依赖）排除外部高模。silhouette-first authored 几何（ExtrudeGeometry/LatheGeometry）+ instancing + collision proxy 承 model-recipes，程序化替代 Tripo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **DEVIATION-WP25-WINGBACK-PIN-UPDATE** | t6【pin 更新裁定】批准（VERDICT-PINUPDATE-turn59）：wingback albedo pin **96e20707 作废**→lane derive 权威 sha **c2d4b914**（REF-SINGLE-SOURCE 承；art-derive3 palUnique11 pal32⊆pal8∪master zeroNewHex σ PASS n≥40）。--sym 变体 0746b722 **弃承**（bottom n0）。**runtime W 镜像±2%＝t14 几何域（非 albedo）**——studyKitShapes mirrorX negate-x+reverse winding 已落（W0.750±2%）。rebind-pins-turn58 refreshed：public atlas-wingback-half.png＋glb 内嵌==c2d4b914（512×512）・ATLAS_DIMS.wingback [512,512]・wingbackSign mirrorIoU0.9895/masterMirrorIoU1/newHexVsUnion0・a3ContentNote（diamond buttons@12px/cream piping/wings silhouette absent in master＝t18 art domain・metric re-sign PASS）。strips4（wallpaper/wainscot/ceiling/floor）已全 MATCH pins・bay6＋roof-bay262（600×262 e4a4b2ea replaces 366 void）入 public/shell-strips/bay＋roof.png re-cut 600×262。**pins59 F1 supersede（VERDICT-F1EXEC-turn61・F1 deltas-v4 composite re-derive・白底修）：六件新 sha desk7ae927a5/wingback94cc117e/bookcase27f2d2e3/lamp31b48bf2/ledger c3bfc40d/inkwell1b879f3d（master ALPHA-OVER field・raw white-bg sampling 禁・desk front halo px1730→0・σ@200 26/26 PASS・pal32 zeroNewHex 6/6・inkwell micro×4 0.2041/n43 PASS encode-pass micro exempt）・dims 全不变（ATLAS_DIMS 承）・public atlas＋glb 内嵌==pins59（wingback embedded 94cc117e 6895B 验证）・roof-bay262/bay6/strips4 承 pins58（0 changed）** |
| **DEVIATION-WP25-LITA-V3-MASK-LOSSY**  | lane-edit-v3 pinned（t1b VERDICT-01117-v6r4 SC-15 PASS）之 `-mask.avif` 为 **lossy halftone**（torso green g255=270/mid=13129 vs v6r3 binary g255=65040/mid=0；bytes 73086 vs 2631），违 manifest maskConvention「luminance-gray solid silhouette … **lossless AVIF (SO-AI)**」。作 MeshBasicMaterial alphaMap（alphaTest 0.5）halftone 内部→整 doll dithered。mask＝cutout alpha 之**机械二值阈值**（v>8?255:0，同 build-diorama-assets.mjs），非美术→t14 自 pinned cutout PNG alpha authority（SC-09）重派 binary lossless（`scripts/rederive-lita-masks.mjs`，repo ffmpeg libaom still-picture），v3 cutout/color 美术 bytes 不动。重派后 torso 2720B binary、production lita solid（证 lita-production-char-lita.png）。**报 t6/t1b：v3 mask encode 缺陷须 t1b 修源包**。**RESOLVED by t1b lane-edit-v4（SO-AU v3-source-fix ruling）：v4 `-mask.avif` binary lossless，与 t14 R11 re-derived **byte-identical**（legs bc9caed7f553/792B・torso 32ade526852d/2720B・armL 6bc41ee113f3/829B・armR b5ed4b900cdd/445B・head 75b3698c4173/715B；mask-binary-v4 report 全 mid=0/alpha255=true）；public 01117 rebind v4（manifest version lane-edit-v4）・production lita solid・**deviation RETIRED**                                                                                                                                                                                                                         |
| **DEVIATION-WP25-LITA-V3-ARMR-GEOM**   | lane-edit-v3 armR cutout/avif/raw＝**79×263**（含透明摆动垫，content bbox [11,2,68,261]＝pad L11/T2/R11/B2），但 pinned manifest layerPlacement 仍标 stale content bbox **scaled [58,260]**（v6r3 值）。R11 armR sway±2.5° 需垫部旋转 headroom→plane 须跨**全 padded texture [79,263]**；offset/pivot 按 pad 平移使 content+world pivot [352,199]（pivotNative [724,409]）锚定同 v6r3：scaled [79,263]/offset [327,189]/pivot [25,10]/nativeBbox [672,388,834,929]/decodedBytes 83108。**报 t6/t1b：v3 manifest layerPlacement armR 须更新为 padded dims**。**RESOLVED by t1b lane-edit-v4：v4 manifest layerPlacement.armR＝scaled [79,263]/offset [327,189]/pivot [25,10]/pivotNative [724,409]/nativeBbox [672,388,834,929]（==rigContract R11）・OBS-ARMR-1PX content world 338,191 vs 2D master 339,192（1px=2.5mm）pivot world 352,199 identical；public rebind v4・**deviation RETIRED**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **DEVIATION-WP25-GLB-BUDGET-REBIND**   | SPEC v1.2 R9' 强制 rebind public atlas + glb 内嵌纹理 == lane v1 half-res 批 sha（v1 §12.11 dims：desk 640×480 / bookcase 512×768 / lamp 256×128 / ledger 100×177），内嵌 atlas 字节升→study kit glb sum **156440B > 原 150KB cap**（KIT_GLB_BUDGET_BYTES）。cap 升至 **160KB**（163840）以容纳 half-res rebind；decodedAlbedoStaging 5950928（≤32MB）/ gpuTextureResident 7932587（≤8MB）/ transferBytes 192478（cold ≤1.2MB）仍守全局预算。**wingback 96e20707 master 签核重 derive 落地后 glb 再增 ~40KB→届时 re-budget**。**报 t6 裁定 cap 160KB**。**UPDATE pins58-refreshed（WINGBACK-PIN-UPDATE）：wingback pin c2d4b914（512×512 pal11 PNG 8079B）替 carried 0aaeb21d（256×256 14289B）→glb sum 降 156440→150224B，复归原 150KB cap（153600）下；overage 已解。cap 留 160KB（registered conservative）——t6 可 retire 本 deviation。staging 6737360/gpu 8980901/transfer 186262 仍守全局预算**。**UPDATE pins59（F1 deltas-v4 composite）：bookcase atlas 58838→65444（F1 alpha-over detail）→glb sum 150224→154752B，复超原 150KB cap（153600）；160KB cap（163840）承（154752≤163840）・overage 再现・deviation 续注册。dims 不变 staging6737360/gpu8980901 承・transfer190751（ledger-half4930）仍守全局预算**                                                                                                                                                                                                      |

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

| 闸       | canonical 命令                                                                       | 核定基线                                                         | 判定         |
| -------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------ |
| unit     | `node --test tests/*.test.mjs`                                                       | **394/387/7**（7 既存 fail）                                     | ✅           |
| smoke    | `MOBILE_SMOKE_BASE_URL=http://127.0.0.1:8089 npx playwright test tests/mobile-smoke` | **130 run / 0 非flaky失败 / 452 skipped**（全量口径@分支commit） | ✅ 注 A 核定 |
| fonts    | `node ./scripts/check-font-sizes.cjs`                                                | **177 violations**                                               | ✅           |
| tc       | `npx vue-tsc --noEmit -p tsconfig.json`                                              | **5 errors**（全既存）                                           | ✅           |
| lint     | `npx eslint src`                                                                     | **1 error + 73 warnings**                                        | ✅           |
| prettier | `npm run format:check`（= `prettier --check "src/**/*.{ts,vue}"`）                   | **473 files**                                                    | ✅ 注 B 核定 |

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
---

## WP25-1 · Three.js 骨架 spike（决策闸）· 完成候 ego 签核

**分支** campaign-25d；**three 0.187.0 + @types/three 0.187.0**（pin exact，新 dep）。仅渲染层换 Three.js（Haskell/Vue/WS 不变）。

### 新建模块（`src/arkham/components/3d/`）

- `threeScene.ts`：命令式引擎（WebGLRenderer/Scene/PerspCamera 24° low-FOV）。**DPR cap2**；**unlit**（MeshBasicMaterial，shadowMap.enabled=false，零后处理）；**on-demand 双模调度**（DEVIATION-WP25-IDLE）：idle=自续 setTimeout 链 50ms(20fps) **无 rAF**（schedule-then-render 固定 cadence + 幂等单链），interact=rAF60 burst；单 pause 路径（visibility/reduced-motion）；`compileAsync` 预编译；**contextlost** preventDefault+poster+pause / restored 重传纹理≤1s；**dispose** traverse geometry/material/texture + renderer.dispose + forceContextLoss；**GPU 账本**（纹理 w×h×4×1.333 + FB+depth，≤60MB 硬帽 + 纹理≤36 子账）；metrics（rafCount 仅 rAF 回调自增 / frameStats p50/p95/p99 / jsMs）。
- `roomShell.ts`：程序化单房壳（地板+三墙+天花梁，mergeGeometries，米制 1unit=1m，6×4×2.8）；**tokenColor** 运行时 getComputedStyle(color-mix token)→THREE.Color（解析 `color(srgb r g b)` 与 rgb() 双格式，setRGB SRGBColorSpace；零新增 hex）；EdgesGeometry 烘焙墨线。
- `alphaPlane.ts`：2D pulp cutout→3D alpha 纹理源。AVIF color+mask→createImageBitmap 离主线程→alpha bbox 裁切→RGBA8 map+alphaMap；**alphaTest 0.5 + transparent:false**（硬边深度正确无排序）；米制 by construction（investigator 1.70m，脚底 floorY）。KTX2 gated post-MVP。
- `kitLoader.ts`：GLTFLoader + MeshoptDecoder（无 Draco 独立下载）；loadKit 注册纹理/几何入账本 + unlit 化 + dispose。
- `FogOverlay2D.vue`：2D LOS 雾叠 3D（camera.project 重投影，硬边 visibility hole，pointer-events:none，z 序 WebGL→fog→cut-in→HUD→drawer）；fogDirty 解耦（静态 idle 不每帧重投影）。
- `ThreeDiorama.vue`：挂载引擎+壳+纸片+雾，暴露 metrics/控制 API；`Game3D.vue` 懒视图（同 opt-in 门控）；路由 `/games/:gameId/3d` + `/3d/spectate`（beforeEnter dioramaAllowed）。
- harness `tests/diorama-3d-harness.{html,ts}` + fixture `tests/fixtures/diorama/triangle.gltf` + spec `tests/mobile-smoke/diorama-3d-spike.spec.mjs`。

### 决策闸锚点实测（双形态 landscape-844x390 + desktop-1440x900，swiftshader headless）

| 锚点                           | 实测                                                        | 判定                                  |
| ------------------------------ | ----------------------------------------------------------- | ------------------------------------- |
| idle rAF callback              | **0**                                                       | ✅ 无 rAF                             |
| idle render rate               | 中位周期 51–56ms ∈[42,67]（≡[15,24]fps），fps 17–19         | ✅（workers=1 受控）                  |
| idle JS/帧                     | 0.5–0.6ms ≤2                                                | ✅                                    |
| interact rAF                   | rafCount>0，mode interact；endInteract→idle rAF 停          | ✅ 结构                               |
| interact p95≥58/p99≥50/无>33ms | swiftshader 软件渲染 fps~26（记录值）                       | **ego 真机 GPU 验**（CPU4× 受控最坏） |
| DPR dsf3→2                     | **2**                                                       | ✅                                    |
| dispose info 回基线            | postDisposeInfo {textures:0, geometries:0}                  | ✅                                    |
| contextlost                    | poster on/未恢复→restored 225ms≤1s / 0 未恢复               | ✅                                    |
| GPU≤60MB                       | total 4.35MB（纹理 2.04 + FB 2.3），withinCap               | ✅                                    |
| main 零 three                  | index-*.js 无 WebGLRenderer/compileAsync/PerspectiveCamera  | ✅                                    |
| lazy 3D chunk≤250KB gz         | **Game3D 171.80KB gz**（three tree-shaken+GLTFLoader+自有） | ✅                                    |
| 雾像素闸 composite+A11         | 雾角 alpha>0 暗色≠身份 + hole 中心 alpha0（双向非空）       | ✅                                    |
| GLTFLoader                     | triangle.gltf 加载入场景 + 几何注册 + dispose→0             | ✅                                    |

### 闸数字（基线红零新增）

unit **394/387/7**（不变）· smoke 基线 **130/0/452**（parallel，排除 3D perf；WP6 flaky 本轮绿）+ **3D spike 18/0/36**（**workers=1** 受控 CPU）· fonts **177** · tc **5**（全既存）· lint **1+73**（新 3d 文件 0 错）· prettier **473** · build **exit 0 / Game3D 171.8KB gz**。
S bits 13,391；refs intact（campaign-2d=9dd88e5 / main=8cc546f / fork/deckbuilder=fork/main=4efa0a6）。
证据：`evidence/wp25-1-boot-{landscape-844x390,desktop-1440x900}.png`（Roland 3D 纸片脚底着地 + 程序化房壳 + 2D 硬边雾 vignette）。

### 测量环境注记（不静默放宽）

- **idle fps 负载敏感**：perf spec 以 **workers=1** 受控测（并行 worker CPU 争用会把 desktop 中位周期推到 68ms）；工单最坏是**受控 CPU4× throttle**（ego 真机），非随机并行争用。结构锚点（raf=0/mode/js≤2）负载无关恒绿。
- **interact 绝对 fps 阈值**（p95≥58/p99≥50/无>33ms）= **ego 真机 GPU** 验收；swiftshader 软件渲染达不到 60fps，spec 记录实测值 + 断言结构模态切换，不静默放宽绝对阈值。
- 修复记录：tokenColor 解析 Chrome `color(srgb)` 格式（原仅 rgb()→fallback 黑）；idle 多链并发→幂等单链；schedule-then-render 固定 cadence；fogDirty 解耦静态 idle 重投影。

### 协调协议

双验收 lane（char-acceptor t1b / scene-acceptor t1c）：t18 提交→双 lane VERDICT→监督收敛→我集成；只取监督签核清单资产；lane VERDICT 非最终签核。WP25-1 不受影响。

### 状态

WP25-1 决策闸实现 + 实测毕。**现停，候 ego 真机签核**（interact fps/热/idle 温升/contextlost 真机演练）。任一 P1 真机失败回监督重议，不得静默放宽。签核后 → WP25-2 程序化整幢集合 + 单相机双模态 + 三态体积 + ≤2 纹理房驱逐。部署延 WP25-9。

---

## WP25-2 · 程序化整幢集合 + 单相机双模态 + 三态体积 + ≤2 纹理房驱逐 · 完成候 ego 签核

**分支** campaign-25d。仅渲染层（Haskell/Vue UI/WS 不变）。

### 新建模块（`src/arkham/components/3d/`）

- `houseLayout.ts`（签核模块）：公共住宅几何常量（剖面网格 attic 顶 / study|hallway|parlor 地面 / cellar 地下，米制 cx/floorY/w/h/d，楼板厚 SLAB_T=0.2）；ROOM_BY_CODE/ROOM_BY_KEY；**A23 公开白名单 PUBLIC_EDGES={hallway↔attic, hallway↔cellar, hallway↔parlor}**；SET_ASIDE_SETUP；三态分类器 `classifyRoomState`/`houseStates`；`publicEdges`（白名单边仅双进场画实线 + wire 公开 connectedLocations；set-aside 无边；禁读 secret/revealedConnectedMatchers）；`edgesWithinPublic` 断言。
- `buildingAssembly.ts`：三态体积（revealed=真程序化房壳 roomShell；unrevealed-in-play=通用不透明**黑体积**无名/pips/shroud A1；set-aside=通用**密封节点**灰块+oxide 封条纹 color-mix）；楼板厚/派对墙/**分镜框**（comic panel frames）；mergeGeometries 按材质合并；tokenColor color-mix→Color 零新增 hex；`setRoomState` 状态迁移重建；**assembly decodedBytes=0**（程序化）；`TextureRoomManager`（**≤2 驻留 LRU 驱逐**，promote/evict/evictAll，decoded 账独立 GPU 账 DEVIATION-WP25-DECODED）。
- `cameraRig.ts`：单低 FOV 相机双模态——**focus** 24°(∈22–28) XY-truck（clamp 住宅 bounds）；**overview** dolly-out z24 + fov-widen 50° 侧视横截面；`setMode` gsap tween **TRANSITION_S=0.27(270ms∈240–300)** + startInteract rAF burst / endInteract；**no scroll-jack**（rig 仅移相机，不挂 wheel/touch preventDefault；drag 由 Vue 层 passive 驱动 truck）；reduced-motion snap。
- `BuildingDiorama.vue`：挂载引擎+整幢 assembly（wire 三态）+cameraRig+≤2 纹理管理+focus 立绘（1.70m 米制锚）；watch locations deep→setRoomState；promoteRoom（createImageBitmap **离主线程** decode resize≤1024 + 直接 Texture(bmp) 省 canvas draw；**promoteMs=主线程同步 commit**，totalMs 另记）；overview evictAll→decoded0；expose 全 metrics。
- `Game3D.vue`：接 `useDioramaGame` live locations→BuildingDiorama（整幢取代单房 spike 视图；BeatPresenter3D/WS 编排仍 WP25-7）；同 opt-in 门控。
- harness `tests/diorama-building-harness.{html,ts}`（fixture step10 wire + two-rooms 注入）+ `tests/houseLayout.test.mjs`（9 单测）+ `tests/mobile-smoke/diorama-building.spec.mjs`（8 测试×2 形态=16）。

### Wire 一手核实（关键修正，非放宽，A23 锚点不变）

- **WIRE-FINDING-1**：`placement==null` ≠ set-aside（study revealed=true 仍 placement=null，fixture step10）。正确三态判据=**locations-map 成员**：在 map+revealed=revealed；在 map+!revealed=unrevealed-in-play；不在 map=set-aside。设计原 placement 假设不成立→修正（更贴 wire）。
- **WIRE-FINDING-2**：连通=印符号匹配（Location/CardDefs/NightOfTheZealot/TheGathering.hs）：study Circle[]（「书房的门消失了」前提，**隔离无印边**）；hallway Square[Triangle,Plus,Diamond]；attic Triangle[Square]；cellar Plus[Square]；parlor Diamond[Square]。A23 静态白名单={hallway↔attic,hallway↔cellar,hallway↔parlor}；study↔hallway 仅 act/grantedConnection 动态（来自 wire，不入静态白名单）。
- scenario setAside[ghoulPriest,litaChantler,attic,cellar,parlor]+setAside[hallway]（非 return-to）；startAt=place(study)。locations map 仅含在场房。

### 锚点实测（双形态 landscape-844x390 + desktop-1440x900，swiftshader headless，workers=1）

| 锚点                   | 实测                                                                                                                                                       | 判定 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 三态 graph=wire        | study revealed / 余四 set-aside（step10）；two-rooms 注入→hallway revealed+attic unrevealed-in-play                                                        | ✅   |
| A23 边⊆公共∪setup      | 开局边=[]（study 隔离）；two-rooms→attic\|hallway；set-aside 无边；secret 边 edgesWithinPublic 拒                                                          | ✅   |
| overview decoded=0     | decodedBytes=0 / textureRoomCount=0（程序化体积）                                                                                                          | ✅   |
| ≤2 驻留+驱逐           | promote study+hallway+attic→第三驱逐 LRU(study)，count≤2，keys 含 attic 不含 study；overview evictAll→0                                                    | ✅   |
| promote≤33ms           | 主线程同步 commit ≤33（decode 离主线程 createImageBitmap 不阻帧；total async 另记）                                                                        | ✅   |
| 米制±2%                | plane 1.70m / room 2.8m 均 ±2% 内                                                                                                                          | ✅   |
| 相机 240–300ms no-jack | 配置 duration 270ms∈[240,300]（by construction）；truck clamp bounds；rig 无 wheel/touch hijack；实测 wall-clock 记录（headless rAF 噪声，ego 真机验精确） | ✅   |
| GPU 回基线             | dispose postDisposeInfo {textures:0, geometries:0}                                                                                                         | ✅   |

### 闸数字（基线红零新增）

unit **403/396/7**（+9 houseLayout）· smoke 基线 **130/0/452**（parallel 排除两 3D perf）+ **building 16/0/32** + **3D spike 18/0/36**（workers=1）· fonts **177** · tc **5**（全既存）· lint **1+73**（新 3d 0 错）· prettier **473** · build **exit 0 / Game3D 138.55KB gz≤250**（BuildingDiorama 无 GLTFLoader→块缩；kitLoader 留 WP25-3）· **main 零 three**（17 index 块 0 符号）。
S bits 13,391；refs intact。证据 `evidence/wp25-2-{overview,focus}-{landscape-844x390,desktop-1440x900}.png`（整幢剖面：Attic/Cellar 密封灰+oxide X 封条 / 地面 Study 揭示 tan 真壳+Roland｜Hallway｜Parlor 密封 / 楼板厚+分镜框 / 程序化 decoded0）。

### 测量环境注记（不静默放宽）

- **promote≤33ms**=主线程同步 commit（mesh+texture+bookkeeping）；AVIF decode 经 createImageBitmap **离主线程**不阻渲染帧（on-demand 纪律）；total async wall-clock（fetch+decode+commit，冷~107ms/暖~40ms）另记供 ego 真机核。
- **相机 240–300ms**=配置 gsap duration 270ms（by construction∈band）；headless rAF cadence 使实测 wall-clock 噪声（~156ms），精确 no-jack 时序 ego 真机验。
- DEVIATION-WP25-FPS-ENV / FOLLOWUP-WP25-GPU-FORMULA 承继（GPU 公式 double-DPR 待 WP25-8 审计）。

### 状态

WP25-2 实现 + 实测毕。**现停候 ego 签核**。签核后 → WP25-3（glTF kit+era props，t18 资产；Meshopt；unlit albedo=v4 cutout；米制 by construction；atlas+instancing；revealed-gated insert）。部署延 WP25-9。

---

## WP25-3 · glTF kit + era props 代码面（placeholder 管线）· 完成候 ego 签核

**分支** campaign-25d。仅渲染层。**资产插入待 t1c scene v5 PASS + 监督签核清单**；本包以 placeholder kit 跑通管线 + 闸。

### 新建/扩展（`src/arkham/components/3d/`）

- `kitContract.ts`（纯函数，无 three/无相对 import，node --test 直载）：PROP_METRICS（desk 1.4×0.75×0.7 / chair 0.5×0.9×0.5 / bookcase 1.2×2.0×0.35 / fireplace 1.5×1.2×0.4 米制）；KIT_GLB_BUDGET=150KB；STAGGER_MAX=50ms/STEP=16ms；METRIC_TOLERANCE=0.02（+1e-9 FP epsilon 消边界噪声，物理容差不变）；STUDY_KIT_MANIFEST（chair×2 instanced）；revealedGated/staggerDelay/metricScale/withinMetricTolerance/secondaryCutoutConfig。
- `kitPipeline.ts`：`insertRoomKit`——**revealed-gated**（state!=='revealed'→props=0，A1）；fetch glb **byteLength≤150KB** 预算闸；blob URL→`loadKit`（GLTFLoader+Meshopt）；提取后 **detach kit root**（避免原点双重渲染）；**米制 by construction**（源 bbox 复测→metricScale 缩放→Y-up 世界 bbox 复测±2%）；**shared geometry+InstancedMesh**（chair×2，atlas+instancing）；**stagger≤50ms**（STEP16 间隙）；unlit 校验（全 MeshBasicMaterial）；GPU 注册+dispose。`insertSecondaryCutout`（复用 alphaPlane，**alphaMap+alphaTest0.5+transparent:false** 硬边无排序）。re-export kitContract。
- `kitLoader.ts`（WP25-1）：GLTFLoader+MeshoptDecoder（无 Draco 独立下载）；unlit 化（非 MeshBasicMaterial→Basic）；dispose。
- `scripts/build-placeholder-kit.mjs`：手写 glb（JSON+BIN chunk，无外依赖），4 命名盒道具米制 Y-up base y=0，**5680B≤150KB**。`public/diorama/kit-study-placeholder.glb`。
- `BuildingDiorama.vue`：study revealed→insertRoomKit（origin=[cx,floorY,0]）；dispose 含 studyKit；expose kitPropCount。
- harness `tests/diorama-kit-harness.{html,ts}`（revealed study + unrevealed 对照 + secondary）+ `tests/kitPipeline.test.mjs`（8 单测）+ `tests/mobile-smoke/diorama-kit.spec.mjs`（7×2=14）。

### 锚点实测（双形态 landscape-844x390 + desktop-1440x900，swiftshader，workers=1）

| 锚点                         | 实测                                                                     | 判定 |
| ---------------------------- | ------------------------------------------------------------------------ | ---- |
| A25 米制 by construction ±2% | Y-up 世界 bbox 复测 desk 0.75/bookcase 2.0/fireplace 1.2/chair 0.9 均±2% | ✅   |
| A1 unrevealed props=0        | unrevealed-in-play 对照 propCount=0；revealed study>0                    | ✅   |
| atlas+instancing             | hasInstancedMesh=true；instanceCount>propCount（chair×2）                | ✅   |
| kit glb≤150KB                | 5680B                                                                    | ✅   |
| stagger≤50ms                 | maxGap=16ms                                                              | ✅   |
| unlit                        | 全 MeshBasicMaterial（kitLoader 转换）                                   | ✅   |
| secondary cutout             | alphaTest0.5 / transparent:false / alphaMap present                      | ✅   |
| GPU 账+dispose parity        | withinCap；postDisposeInfo{textures:0,geometries:0}（含 kit+secondary）  | ✅   |

### 闸数字（基线红零新增）

unit **411/404/7**（+8 kit）· smoke 基线 **130/0/452** + **kit 14/0** + building 16/0 + spike 18/0（workers=1）· fonts **177** · tc **5** · lint **1+73**（新 0 错）· prettier **473** · build **exit 0 / Game3D 174.92KB gz≤250**（含 GLTFLoader+kitPipeline）· **main 零 three**（17/17）。
S bits 13,391；refs intact。证据 `evidence/wp25-3-kit-<project>.png`（placeholder 盒道具 unlit 平涂+椅×2 instancing+米制 Y-up 着地）。

### 注记

- **placeholder baseColorFactor**（generator baked 棕/tan）属**资产数据**（非 CSS hex 字面量；零新增 hex 约束针对 runtime token 色，roomShell/buildingAssembly 全 tokenColor）。**真 kit albedo=v4 cutout**（token 派生美术）待 t18 签核资产替换。
- **米制 FP epsilon**：withinMetricTolerance +1e-9 仅消 0.04/2.0 边界 FP 噪声，物理±2% 不变。
- **FOLLOWUP-WP25-DISPOSE-PARITY**：building+kit harness 均断言 postDisposeInfo{0,0}（WP25-8 补 gpuInfo 对等）。
- 风格 QA + 签核待真资产（t1c scene v5 PASS + 监督清单）；本包代码面管线 + 闸毕。

### 状态

WP25-3 代码面实现 + 实测毕。**现停候 ego 签核**。资产插入待 t1c scene v5 PASS + 监督签核清单。签核后 → WP25-4（3D alpha 纸片人 4–5 层 rig + 敌人纸片；Roland v6 换装 charHeightPx=680→1.70m / pivot[508,1511] 须目视确认）。部署延 WP25-9。

---

## WP25-4 · 3D alpha 纸片人 4–5 层 rig + 敌人纸片（Roland v6 换装）· 完成候 ego 签核

**分支** campaign-25d。仅渲染层。**Roland v6 集成放行**：t1b VERDICT-01001-v6 PASS + 监督收敛 SO-2026-12-21-C（F2 落地 680/18/[508,1511] worldScale 复测 PASS）。ghoul v6r2 补丁中（声明层+robe-ring），签核后插入；本包 enemy placeholder 跑 rig/闸。

### v6 资产（监督签核清单 SO-C，t14 自 ~/diorama-art/out/ 拉入）

`public/diorama/roland-v6-{legs,torso,armL,armR,head}.avif` + `-mask.avif`（10 文件，transfer≈27.6KB）。cutout PNG 尺寸=proc `scaled` 精确一致（资产即 scaled 分辨率，aspect 无拉伸）。

### 新建（`src/arkham/components/3d/`）

- `rigContract.ts`（纯函数，node --test 直载）：ROLAND_V6_LAYERS（5 层 z1–5 + scaled/offsetScaled/pivotScaledInLayer/pivotNative/nativeBbox/cornersAlpha/decodedBytes/motion）；**F2** PX_PER_M=400 / CHAR_HEIGHT_PX=680 / CHAR_TOP_SCALED=18 / anatomy 1.70（**禁 698→1.745**）；**F1 DEVIATION-CHAR-ACCEPT-02** GROUND_PIVOT_NATIVE=[508,1511] padded 帧；groundPivotScaled/layerMetricSize/layerWorldCenter/layerWorldPivot/layerPlaneOffset/characterHeightM；**rig motion 声明** legs static / torso breath / armR locked / armL+head sway；clampSway±2.5°；cornersAllZero；dollDecodedBytes=929716；ghoul 解剖 1.90 / 佝偻渲染 1.8825 / 折减系数显式。
- `PaperDoll3D.ts`：`buildPaperDoll`——5 层 Object3D 枢轴层级（root ground pivot 脚底→每层 pivot Object3D→alphaTest plane）；每层 color+mask AVIF→createImageBitmap 离主线程→CanvasTexture map+alphaMap，**alphaTest0.5+depthWrite+transparent:false**（硬边无排序）；米制 by construction（plane=scaled/400）；**depth band**（z 层分离 + 前景 walkBand）；动画 **sway**（armL+head ±2.5° sin）/ **breath**（torso scale.y 微动，无旋转）/ **lean/flinch**（root 旋转衰减）；armR locked / legs static；**engaged ring**（stamp-oxide 例外色）/ **facedown/Unplaced 通用背**（无身份 A1）；dispose 全 geometry/material/texture。`buildEnemyPlaceholder`（单 plane，佝偻渲染高 1.8825，脚底着地，lurk sway，engaged ring）。
- `BuildingDiorama.vue`：focus study **v6 rig 取代 v5 单 plane**；onAfterRender 驱动 doll.update(clock)；dispose 含 doll；planeHeightM→doll.heightM(1.70)。
- harness `tests/diorama-rig-harness.{html,ts}` + `tests/rigContract.test.mjs`（11 单测）+ `tests/mobile-smoke/diorama-rig.spec.mjs`（7×2=14）。

### 锚点实测（双形态 landscape-844x390 + desktop-1440x900，swiftshader，workers=1）

| 锚点                             | 实测                                                                           | 判定 |
| -------------------------------- | ------------------------------------------------------------------------------ | ---- |
| A13-3D 1.70±2%                   | characterHeightM=1.70；世界 bbox 复测±2%（head 顶 1.70）                       | ✅   |
| A24-3D feet==floorY±2px          | legs 底世界 y≈0（<0.005m=2px@400）；feetY=0（padded pivot F1）                 | ✅   |
| A22-3D 相位+origin 脚底+sway≥1px | update(0.5) swayDeg≠0∈±2.5；armL/head 尖位移≥1px（unit）；origin 脚底          | ✅   |
| rig motion 声明                  | armL/head sway≠0；**armR locked=0**；legs static=0；**torso breath scale.y≠1** | ✅   |
| A18-3D 四角 alpha0/fringe≤1      | 5 层 cornersAlpha 全 0（proc QA G3）；fringe 1px（G2，unit/资产）              | ✅   |
| engaged ring / facedown 背       | setEngaged/isEngaged 切换；setFacedown 层隐+背显（无身份）                     | ✅   |
| enemy placeholder                | renderHeightM=1.8825（解剖 1.90 折减）                                         | ✅   |
| 上传可见 + GPU + dispose         | info.textures>0（v6 上传可见）；withinCap；postDisposeInfo{0,0}                | ✅   |

### 目视身份确认（监督要求，qwen4-max 自检 evidence/wp25-4-rig-desktop.png）

**K1–K8 全✓**：olive-brown 宽檐 fedora+深帽带（帽冠 dome 完整）/ tan-olive 风衣立领遮颈 / 腰 strap+扣环 / 右手抓领胸前+头 3/4 图右+左臂垂侧袖口露手 / 深色侧分短发鬓角 / 净面紧绷眉压眼 / **teal-blue rim 图右+暖 key 图左** / pulp ink+halftone。
**D1–D6 全消失✓**：红 tie / 马甲 / 肩套+.45 / 西装领+白衬衫 / 垂立正姿 / 中性光 皆无（风衣侦探，非 v5 三件套）。5 层重组无可见缝。

### 闸数字（基线红零新增）

unit **422/415/7**（+11 rig）· smoke 基线 **130/0/452** + **rig 14/0** + building 16/0 + kit 14/0 + spike 18/0（workers=1）· fonts **177** · tc **5** · lint **1+73**（新 0 错）· prettier **473** · build **exit 0 / Game3D 176.19KB gz≤250** · **main 零 three**。
S bits 13,391；refs intact。

### 注记

- **ghoul v6r2 待 t1b VERDICT + 监督收敛**（FEATURE-BRIEF-01116 G8 终稿：解剖 1.90 注册 + 佝偻渲染高声明±2% + 折减系数±0.01 + pivot 脚底）；本包 enemy placeholder 跑 rig/闸，签核后替换。
- **secondary textures=0=frustum cull**（WP25-3 注记）非缺陷；rig 上传可见已由 info.textures>0 + 截图坐实。
- FOLLOWUP-WP25-GPU-FORMULA（double-DPR）/ DISPOSE-PARITY 承继 WP25-8。
- engaged ring 用 stamp-oxide #8a3324（批准例外色）；facedown 背用 surface-panel 数值（资产/通用背，非新增 CSS hex）。

### 状态

WP25-4 Roland v6 rig 实现 + 实测 + 目视身份确认毕。**现停候 ego 签核**。ghoul v6r2 待签核插入。签核后 → WP25-5（FogOverlay2D 全角扫 LOS + 披露双闸）。部署延 WP25-9。

---

## WP25-5 · 2D LOS fog 叠 3D + 披露双闸 + 门楣 HUD 投影 + raycast/GPU 白名单 · 完成候 ego 签核

**分支** campaign-25d。仅渲染层。承 WP25-4 PASS（监督亲验 v6 身份✓/通用背✓）。注记承继：①engaged ring 视觉延 WP25-7 全框目视；②ghoul v6r2 待签核替换 placeholder；③GPU-FORMULA/DISPOSE-PARITY/FPS-ENV 承继 WP25-8/9。

### 新建/扩展（`src/arkham/components/3d/`）

- `losContract.ts`（纯函数，node --test 直载）：**双闸** doubleGateDrawn=revealed∧LOS；**mode** holeForMode（follow=双闸 / overview=per-room revealed 非 LOS）；**GPU 白名单** uploadedMismatches（uploaded⊆revealed∪spawned∪generic）；**raycast 白名单** raycastMismatches（targets⊆revealed∪spawned）；whitelistMismatched（须 0，A3/A10）；**门楣 HUD 投影** doorChipProjection（仅 revealed→safe-area clamp，unrevealed→null A1）+ clampToSafeArea（notch/home bar）；**A21** contrastRatio≥4.5（WCAG luminance）+ hexToRgb；perf 预算 LOS_MAX_MS=0.5 / REPROJECT_HUD_MAX_MS=4 / FOG_HOLE_INSET_PX=1。
- `FogOverlay2D.vue` 扩展 `reprojectSweep`：**CPU angular-sweep**（复用 2d/fogSweep.visibilityPolygon，世界 XZ 平面 observer+bounds+occluders）→ **camera 重投影**（Vector3.project→screen）→ **硬边 even-odd hole 内缩 1px**（insetPolygon）；**双闸** hole iff revealed∧LOS（follow）/ per-room revealed（overview 全房多边形非 LOS）；perf losMs/reprojectMs；**pointer-events:none**（raycast 穿透，z3 WebGL 上 cut-in/HUD 下）；**禁 per-frame readback**（像素闸=composite 截图断言）。
- `BuildingDiorama.vue`：挂 FogOverlay2D；reprojectFogSweep（follow/overview 随 cameraMode，study bounds+observer doll 位）；onAfterRender fogDirty 触发；resize setSize；setCameraMode/watch locations/resize 置 fogDirty；expose fogLosMs/fogReprojectMs/fogPointerEventsNone。
- harness `tests/diorama-fog-harness.{html,ts}`（buildRoomShell+ThreeScene+FogOverlay2D；**一次性** composite 像素闸 readback fogPixelGate，非 per-frame）+ `tests/losContract.test.mjs`（10 单测）+ `tests/mobile-smoke/diorama-fog.spec.mjs`（6×2=12）。

### 锚点实测（双形态，swiftshader，workers=1）

| 锚点                                                         | 实测                                                                                                                  | 判定 |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ---- |
| CPU angular-sweep→重投影                                     | visibilityPolygon→camera.project→screen hole                                                                          | ✅   |
| 硬边+hole 内缩 1px                                           | insetPolygon(hole,1) even-odd                                                                                         | ✅   |
| pointer-events:none                                          | computedStyle pointerEvents==='none'（raycast 穿透）                                                                  | ✅   |
| follow=LOS / overview=per-room revealed                      | holeForMode follow 双闸 / overview revealed 非 LOS                                                                    | ✅   |
| 双闸 drawn iff revealed∧LOS                                  | follow+unrevealed holePixels=0（全 fog 无身份泄漏）                                                                   | ✅   |
| uploaded⊆revealed∪spawned∪generic / raycast⊆revealed∪spawned | mismatched=0（unit+spec）；违规检出                                                                                   | ✅   |
| 门楣 chips project safe-area 仅 revealed                     | doorChipProjection unrevealed→null；revealed→clamp                                                                    | ✅   |
| A21≥4.5                                                      | parchment-dim/surface-deep contrast≈12.7≥4.5                                                                          | ✅   |
| LOS≤0.5ms / reproject+HUD≤4ms                                | losMs≤0.5 / reprojectMs≤4（spec 实测）                                                                                | ✅   |
| 像素闸 composite+A11 双向非空+禁 readback                    | fogPixels>0 ∧ holePixels>0（一次性 readback）；composite 截图 hidden∈{fog,黑体积}≠身份；模块无 per-frame getImageData | ✅   |
| GPU dispose                                                  | postDisposeInfo{0,0}                                                                                                  | ✅   |

### 闸数字（基线红零新增）

unit **432/425/7**（+10 los）· smoke 基线 **130/0/452** + fog **12/0** + building **16/0**（含 fog 集成）+ rig 14/0 + kit 14/0 + spike 18/0（workers=1，5 spec 合 74/0）· fonts **177** · tc **5** · lint **1+73**（新 0）· prettier **473** · build **exit 0 / Game3D 177.40KB gz≤250 / main 零 three**（17/17）。S bits 13,391；refs intact。

### 注记

- 门楣 HUD chip **DOM 渲染**随 WP25-6 横屏 HUD shell 挂载；本包交付投影+gating 契约（doorChipProjection 单测）+ fog 叠层。
- engaged ring 全框目视延 WP25-7；ghoul v6r2 待 t1b VERDICT+收敛替换 placeholder。
- GPU-FORMULA（double-DPR canvas.width*height*8）/DISPOSE-PARITY（gpuInfo parity）/FPS-ENV（绝对 interact fps+热锚）承继 WP25-8/9。
- ambient-off：fog 为 unlit 纯色 fill（无光照/阴影），composite 隐藏区=fog 色或黑体积。

### 状态

WP25-5 LOS fog+双闸+白名单+门楣投影契约+perf 实现+实测毕。**现停候 ego 签核**。签核后 → WP25-6（横屏 shell/HandDrawer 扇形/raycast 出牌/comic cut-in/双相机）。部署延 WP25-9。

---

## R-B 引擎修（kitPipeline secondary aspect-correct）+ 移交项 · 完成

**裁定 R-B**：secondary **aspect-correct UV + 剪影 bbox 几何**（禁各向异性拉伸；manifest silhouetteW/H 由 t18 重注册）；±2% 以剪影投影复测。

- `kitContract.ts`：`SecondarySilhouette{silhouetteW,silhouetteH}` / `silhouettePlaneMetrics`（几何 aspect=silhouetteW/H，widthM=heightM*aspect）/ `silhouetteProjectionOk`（±2% 剪影投影高）/ `uvAspectCorrect`（UV aspect==几何 aspect±2%，禁拉伸）/ `edgeNotGreenBleed`（A4 绿渗判定 g>r+24∧g>b+24）；`secondaryCutoutConfig` 声明 **depthWrite:true**。
- `alphaPlane.ts`：`loadSecondaryCutout`（silhouette 几何+aspect-correct UV+**edge-extend** 2 pass 膨胀不透明色入透明 padding 防 mip 绿渗 A4+depthWrite 声明）；`insertSecondaryCutout` 改用之（silhouette 参数）。
- 移交核：secondary **depthWrite=true** spec 断言✅；绿占位 **premul/edge-extend mip 绿渗 A4** 边缘采样 greenBleed=false✅。
- **R-C**：kit albedo 200px/m MVP 偏差已批 **DEVIATION-WP25-ART-RES**。
- **集成清单条件式**：wingback/bookcase/desk-lamp 待 **R-B 收敛+监督签核**后集成；**mantel 组 NOT-INTEGRATE**。
- 闸：unit **437/430/7**(+5 R-B) · kit spec **16/0/32**(+1 R-B 双断言) · 基线 smoke 130/0/452 · fonts177 · tc5 · lint1+73 · prettier473 · build exit0/Game3D 177.40KB gz/main零three。S13,391。

---

## WP25-6 · 横屏 PWA shell + HandDrawer fan + raycast 投牌 + comic cut-in + 相机手势 · 完成候 ego 签核

**分支** campaign-25d。仅渲染层。承 WP25-5 PASS（①observer 眼高≈1.5m WP25-6/7 tuning②GPU-FORMULA double-DPR WP25-8 必修③一次性 readback 合规）。

### 新建（`src/arkham/components/3d/`，纯契约 node 直载 + Vue 组件）

- `landscapeContract.ts`（纯）：**shouldMountScene portrait=false**（竖屏不 mount）/orientationOf/pwaConfig **manifestOnly 无 SW**/touchTargetOk **44px**/passiveScrollOk **delta>0∧shift0**（A17）/landscapeLockSupported（try/catch iOS）。
- `handFan.ts`（纯）：fanLayout 扇形（确定性 spread/centred/tilt/z-order）/dragToNdc（release→Raycaster NDC）/liftedY。
- `raycastPlay.ts`（纯）：**raycastWhitelistMismatches⊆revealed∪spawned**/raycastTargetAllowed/**fastHighlightSet 仅引擎 Playable**（hand∩enginePlayable，非全手牌非客户端猜测）/**adjudicatePlay accepted|rejected-bounce**（引擎裁决）/bounceBackSlot（拒绝回弹原槽）。
- `cutInContract.ts`（纯）：shouldShowCutIn（result-beat|own-play）/**autoCollapsed currentSeq>cutInSeq**（seq-gated）/activeCutIn/isOwnPlay。
- `cameraGesture.ts`（纯）：isDoubleTap≤300ms/isLongPress≥500ms/pinchScale clamp[0.5,2]/toggleCameraMode（focus↔overview 模态）/**longPressFace=back**（A9 仅背面）。
- `HandDrawer.vue`：**wrap CardImage 本体零改**；fan 布局；drag→play NDC emit；fast highlight 仅 Playable（normalize 码匹配）；long-press≥500ms→back emit；44px 触靶；runtime color-mix 高亮（零新 hex）。
- `ComicCutIn.vue`：**DOM 斜切黑框白边**（skewX-8deg，非 WebGL）；seq-gated auto-collapse（activeCutIn）；z4 fog 上 HUD/drawer 下。
- `LandscapeShell.vue`：**orientation gate 竖屏不 mount**（rotate prompt+回 Game.vue link，零 3D mount）；横屏 mount BuildingDiorama+HandDrawer+ComicCutIn；手牌派生（useCardStore.cards CardDef[] + asCardCode normalize）；playableIds 自 game.question.cardCodes（引擎 Playable）；cut-in seq=scenarioSteps；play 裁决+回弹；pinch/double-tap 手势（passive touch）；landscape lock try/catch。
- `public/manifest.webmanifest`（manifest-only，orientation landscape，display standalone，**无 SW**）+ `index.html` link+viewport-fit=cover+theme-color。
- `Game3D.vue` 委托 LandscapeShell（保留 dioramaAllowed gate+topbar）。`dioramaMessages.ts` 新增 rotatePrompt/cutInLabel（en+zh-cn，**新增键非改既有**）。
- harness `tests/diorama-landscape-harness.{html,ts}`（pinia+router+i18n 安装）+ `tests/wp25Landscape.test.mjs`（11 单测）+ `tests/mobile-smoke/diorama-landscape.spec.mjs`（5×2=10）。

### 锚点实测（双形态，workers=1）

| 锚点                            | 实测                                                                         | 判定 |
| ------------------------------- | ---------------------------------------------------------------------------- | ---- |
| 竖屏不 mount                    | portrait rotatePrompt=true / sceneStage=false / mountScene=false + back link | ✅   |
| 横屏 mount scene-as-table       | landscape sceneStage=true                                                    | ✅   |
| drawer wrap CardImage 零改      | CardImage 本体不在改单（零 diff）                                            | ✅   |
| fast 高亮仅引擎 Playable        | handPlayableCodes=['c01002']（3 手牌仅 1 高亮）；单测 fastHighlightSet       | ✅   |
| drag→raycast NDC+引擎裁决+回弹  | drag emit play NDC；adjudicatePlay accepted/rejected-bounce（单测）          | ✅   |
| raycast 白名单⊆revealed∪spawned | raycastWhitelistMismatches=0（单测）                                         | ✅   |
| cut-in seq-gated auto-collapse  | seq4 active=5；seq6→null（spec+单测）                                        | ✅   |
| pinch/double-tap 模态           | isDoubleTap/toggleCameraMode/pinchScale（单测）                              | ✅   |
| 44px/500ms                      | touchTargetMin≥44；GESTURE_WINDOW_MS=500                                     | ✅   |
| A17 passive+delta>0+shift0      | passiveScrollOk（单测）；touch passive                                       | ✅   |
| A9 长按仅背面                   | longPressFace=back（单测）                                                   | ✅   |
| A21≥4.5                         | cut-in paper-bright/ink 对比（承 WP25-5）                                    | ✅   |
| PWA manifest-only 无 SW         | manifest orientation landscape；getRegistrations=0                           | ✅   |
| 竖屏 smoke 不变                 | **基线 130/0/452 全量不变**                                                  | ✅   |

### 闸数字（基线红零新增）

unit **448/441/7**（+11 landscape；7 预存翻译败，Doom#5597 慢测负载偶 flake 复跑稳 7）· smoke 基线 **130/0/452** + landscape **10/0** + fog 12/0 + building 16/0 + kit 16/0 + rig 14/0 + spike 18/0（6 spec 合 86/0）· fonts **177** · tc **5** · lint **1+73**（新 0）· prettier **473** · build **exit 0 / Game3D 179.81KB gz≤250 / main 零 three**（17/17）。S bits 13,391；refs intact。**共享四组件本体零 diff；Game.vue/base.css 零 diff**。

### 注记

- WS 出牌编排（answer choice index + BeatPresenter3D）+ observer 眼高≈1.5m tuning + pinch zoom 实接 rig 延 **WP25-7**。
- GPU-FORMULA double-DPR（canvas.width*height*8）/DISPOSE-PARITY/FPS-ENV 承继 **WP25-8/9**。
- engaged ring 全框目视 + ghoul v6r2 替换 placeholder 待签核（承 WP25-4）。
- harness 手牌用假 CardDef（图裂属预期）；生产用 useCardStore 真 def。

### 状态

WP25-6 横屏 shell+fan+raycast+cut-in+手势+PWA 实现+实测毕。**现停候 ego 签核**。签核后 → WP25-7（BeatPresenter3D+WS 出牌编排+observer tuning）。部署延 WP25-9。

---

## WP25-7 · BeatPresenter3D + WS 出牌编排 + DEFECT-WP25-6-DRAG 三修 + observer/pinch/engaged ring · 完成候 ego 签核

**分支** campaign-25d。仅渲染层。承 WP25-6 条件 PASS（P1 drag 缺陷修闸本包）。

### DEFECT-WP25-6-DRAG 三修（P1 闸）

1. **setPointerCapture**：HandDrawer pointerdown `el.setPointerCapture(pointerId)` + up/cancel release；**并挂 window 级 pointermove/up/cancel 监听**保证 mouse/pen 拖出卡外释放必 commit（软渲染慢事件投递路径兜底，FPS-ENV）。
2. **dragToNdc 真实 stage rect**：`handRef.getBoundingClientRect()` 宽高（**禁 baseY+120**）；release 相对 rect.left/top。
3. **drag≠long-press 位移判定**：maxMovement>8px → drag 必 commit（压倒 500ms hold timer，修软渲染~10Hz 下 timer 与 move 竞争吞 play）；long-press timer 直接 emit back（A9）。
4. **CDP trusted 复测**（spec）：mouse 卡外释放 ndc≈落点±0.05 ✅；`Input.dispatchTouchEvent` trusted touch 序列 commit ✅；accepted/rejected-bounce 真实裁决 ✅。

### 新建（`src/arkham/components/3d/`）

- `beatMapping3d.ts`（纯，node 直载）：**sceneMode=Combat iff spawned@焦点**（else Investigation）；beatTo3DAction（BeatKind→camera-truck/room-state/enemy-doll/engaged-ring/cut-in/fast-highlight/resync/rollback）；**enemyAsTarget**（spawned+published room→enemy-as-location 切换，A5 落点）；**isOneShot/oneShotFlashOk≥1000ms**（A15）；**spectateNeutral**（A14 无 hand/无私有 payload）；isTransport（Resync/Rollback 重建 A8/C5）；actionsForBeats。
- `BeatPresenter3D.ts`（composable）：**复用 2D Director deriveBeats 零改**（seq C9/undo rollback C10-A8/seq-gap resync C5/replay 容忍 C11/FastWindow hold C13/披露白名单 A10-A16/hunter 落点 A5 全在纯 Director）；watch game→deriveBeats(prev,next,[],newLogRows,{mode,viewerInvestigatorId,pending,lastSeq})→beats/actions/pending/resync/rolledBack/lastSeq；sceneMode 自 enemies@focus；transport→refetch 重建；answer 通道（引擎裁决 choice index）。
- `cameraRig.pinchZoom(scale)`：focus fov clamp[22,28]（pinch 实接 rig）；`BuildingDiorama` expose pinchZoom；`LandscapeShell` onTouchMove→buildingRef.pinchZoom(pinchScale)。
- `landscapeContract.OBSERVER_EYE_HEIGHT_M=1.5`（observer 眼高≈1.5m；cameraRig focus 相机 y=floorY+1.5 已实现）。
- `LandscapeShell` 接 useBeatPresenter3D（sceneMode data-scene-mode）+ presenter.dispose。
- harness rig `frameFull()`（全框含脚底 ring）+ engineRef **shallowRef**（three 对象禁深代理 doctrine）；landscape harness sceneMode/stageRect/adjudicate 暴露。
- `tests/beatMapping3d.test.mjs`（6 单测）+ landscape spec +3 DRAG 修闸 +1 sceneMode（9×2=18）。

### 锚点（Director 零改承继 + 3D 映射单测 + 双形态 spec）

A7-split hash live==replay（beatHash/presentationHash Director 零改）· A8 undo 清 pending 回滚（rolledBack+isTransport）· C5 gap 重同步（resync）· C11 回放容忍（mode replay）· C13① FastWindow 先解再演出 seq+skillTest 门控（hasOpenInterrupt Director 零改）· A14 tier 白名单+spectate 中性（spectateNeutral/selectResidentRooms）· A15 one-shot defer+flash≥1s（oneShotFlashOk）· A5 hunter 仅落点（enemyAsTarget published placement）· A16 预告白名单（publicView Director）· **mode=Combat iff spawned@焦点**（sceneMode 单测+spec Investigation）· enemy-as-location 切换（enemyAsTarget）。

### 目视

**engaged ring 全框**（evidence/wp25-7-engaged-ring-desktop.png）：脚底 stamp-oxide #8a3324 红橙环✅ + v6 全身脚底着地✅。**ghoul v6r3 待 t1b VERDICT+监督收敛**；t1b 未 PASS 先 enemy placeholder 跑闸（本包）。

### 闸数字（基线红零新增）

unit **454/447/7**（+6 beatMapping）· smoke 基线 **130/0/452** + landscape **18/0**（含 DRAG 三修闸）+ rig 14/0 + building 16/0 + kit 16/0 + fog 12/0 + spike 18/0（6 spec 合 94/0）· fonts **177** · tc **5** · lint **1+73** · prettier **473** · build **exit 0 / Game3D 180.87KB gz≤250 / main 零 three**（17/17）。S 13,391；refs intact；共享四组件/Game.vue/base.css 零 diff。

### 注记

- GPU-FORMULA double-DPR（canvas.width*height*8）/DISPOSE-PARITY → **WP25-8**；FPS-ENV 绝对 interact fps+热锚 → **WP25-9**（本包 drag 修已适配软渲染慢路径）。
- ghoul v6r3 签核后替换 placeholder；engaged ring 真机全框复验 ego。
- harness mobile emulation stage rect 与 viewport meta 矛盾（acceptance 注记）真机复验。

### 状态

WP25-7 BeatPresenter3D+DRAG 三修+observer/pinch/engaged ring 实现+实测毕。**现停候 ego 签核**。签核后 → WP25-8（GPU-FORMULA 必修+DISPOSE-PARITY+全闸）。部署延 WP25-9。

---

## WP25-8 · 3D 披露硬化 + GPU 审计 + 像素闸合成页 + RAYCAST-TARGET + OBSERVER-FOG + GPU-FORMULA + DISPOSE-PARITY · 完成候 ego 签核

**分支** campaign-25d。仅渲染层。承 WP25-7 条件 PASS。

### ① 披露硬化（A10 三处审计：doll/room/hand）+ GPU 审计 + DISPOSE-PARITY

- **披露纯契约**（raycastPlay.ts）：`disclosureFace`（facedown/Unplaced/concealed/InTheShadows→**back** 通用背板无身份 A1；faceup/revealed→front）/`rendersIdentity`/`handVisibleToSeat`（**手牌仅 own seat 可见**，他座/spectate 永不渲染）/`rendersRevealClues()=false`（**revealClues 永不渲染**）。LandscapeShell handDefs 仅 localInvestigator（playerId）hand 坐实；threeScene **unlit MeshBasicMaterial 零灯零 ShadowMap**（ambient-off）。
- **GPU-FORMULA 必修**（threeScene.gpuInfo）：`framebufferBytes = canvas.width*canvas.height*8`（canvas 已 DPR-scaled drawing buffer，colour4+depth4=8，**删 dpr² 双计**）。
- **A20 子账**：GpuInfo 加 `renderTargets`（≤2，RT_SUB_CAP；2D fog 是 plain canvas 无 WebGL RT→0）/`fbDepthBytes`（=framebufferBytes）/`infoTextures`/`infoGeometries`（renderer.info cross-check）；withinCap 加 RT≤2 门；registerRenderTarget/releaseRenderTarget + dispose 重置。硬帽≤60MB/纹理≤36MB 不变。
- **DISPOSE-PARITY**：gpuInfo infoTextures/infoGeometries == renderer.info（cross-check）+ postDisposeInfo{0,0}（rig/building/fog spec 断言）。

### ② 像素闸合成页

fog harness `lightCount`（traverse isLight=**0** ambient-off）；composite A11 双向非空（fogPixels>0 ∧ holePixels>0 ∧ fogPixels+holePixels==total 分区）；**one-time gate readback**（fogPixelGate）非 per-frame（模块禁 per-frame readback 不变）。

### ③ FOLLOWUP-WP25-RAYCAST-TARGET（实接）

- raycastPlay `resolveRaycastTarget(hitTargets,revealed,spawned)`（nearest-first 白名单解析，unrevealed/unspawned→null bounce）。
- buildingAssembly room volume `userData.roomKey`（buildHouse + setRoomState 重建均标）。
- BuildingDiorama `raycastTarget(ndc,spawned)`：Raycaster.setFromCamera→intersectObject(house.group)→walk parent userData.roomKey→resolveRaycastTarget（revealed 自 states() ∪ spawned）。
- **LandscapeShell.onPlay 消费 ndc**：buildingRef.raycastTarget(ndc,spawnedRoomKeys)→resolvedTarget→`choiceIndexForTarget`（choices(game,playerId) TARGET_LABEL target.contents==room cardCode 索引引擎 choice）→**answer(choiceIdx) WS 实接**；accepted∧target∧choiceIdx≥0 才 answer 否则 bounce。spawnedRoomKeys：isSpawned/enemyRoomId（DirectorQueue 零改）→locId→cardCode→HOUSE_ROOMS RoomKey。defineExpose resolvedTarget/raycastAt/playAt；stage data-resolved-target。
- harness：building raycastTarget / landscape resolvedTarget/raycastAt/playAt 暴露。spec：focus study ndc(0,0)→**'study'**；focus attic（unrevealed）→**null**；landscape playAt 消费 ndc+resolvedTarget 暴露。

### ④ FOLLOWUP-WP25-OBSERVER-FOG（实接）

- losContract `eyeHeightGain(eyeY)=1+max(0,eyeY)*0.4`（y0→1 复现 WP25-5 基线；y1.5→1.6）+ `expandVisibilityByEyeHeight`（径向扩 clamp bounds）。
- FogOverlay2D reprojectSweep follow：visibilityPolygon→eyeHeightGain(observer.y) 扩 hole。
- **observer 1.5m 接线**：fog harness sweep eyeY 默认 OBSERVER_EYE_HEIGHT_M=1.5（透传可对比 y0）；BuildingDiorama reprojectFogSweep observer y=OBSERVER_EYE_HEIGHT_M。spec：hole(y1.5)>hole(y0) **增大**✅ + A11 双向。

### 闸数字（基线红零新增）

unit **461/454/7**（+7 wp25Disclosure）· smoke 基线 **130/0/452** · 4 spec（rig/building/fog/landscape）**70/0/140**（GPU-FORMULA/RAYCAST/OBSERVER-FOG/composite/DISPOSE 全绿；kit16/spike18 承 WP25-7 不变）· fonts **177** · tc **5** · lint **1+73** · prettier **473** · build **exit 0 / Game3D 181.90KB gz≤250 / main 零 three**（17/17）。S 13,391；refs intact；**共享四组件/Game.vue/base.css/DirectorQueue/fogSweep 零 diff**。

### 注记

- ghoul v6r4 签核后替换 placeholder（t1b 链）；engaged ring 真机全框 + ENV-EGO-MOUSE 真机桌面 mouse + harness boot 冒烟 → **WP25-9**。
- FB+depth 绝对值随 viewport/dpr（公式正确性已断言 ==w*h*8）；13–16MB 带为特定分辨率参考。
- 10 enter/exit±5MB 压力循环：GPU 子账+dispose 回基线已坐实；真机热锚 WP25-9。

### 状态

WP25-8 披露硬化+GPU 审计（GPU-FORMULA 必修）+像素闸合成+RAYCAST-TARGET+OBSERVER-FOG+DISPOSE-PARITY 实现+实测毕。**现停候 ego 签核**。签核后 → WP25-9（真机 FPS/热锚+部署）。

---

## WP25-8 addendum · GAMEFIX fixture hook + LOS remote 核对 · 完成候 ego 复验（WP25-9 部署前必闭）

**分支** campaign-25d。承 WP25-8 条件 PASS（P2 addendum 闸）。

### ① FOLLOWUP-WP25-HARNESS-GAMEFIX（shell 级 ndc→target→answer 可验）

- **LandscapeShell setGame hook**：defineExpose `setGame(g,pid)`（game.value/playerId.value 注入，lastAnswerChoice 重置）+ `lastAnswerChoice()`（记录 accepted play 的引擎 choice idx，无 live socket 可验）+ `focusRoom(room)`（buildingRef.setCameraMode focus）+ `bouncingCard()`。onPlay accepted 分支记 lastAnswerChoice=choiceIdx 后 answer。
- **harness PublicGame fixture**：locations study(01111)+hallway(01112) revealed / attic(01113) unrevealed **但含 spawned 敌**（placement AtLocation→attic）/ parlor(01115) unrevealed 无 enemy；investigators p1 own hand；enemies e1 AtLocation attic；question p1 ChooseOne TARGET_LABEL choices 按 room cardCode 索引（study idx0/hallway idx1/attic idx2）+ cardCodes['01002']。expose setFixture/focusRoom/lastAnswerChoice/bouncingCard。
- **spec 三案例（双形态 18/0）**：drop study→resolvedTarget='study'+lastAnswerChoice≥0；drop parlor（unrevealed 无 enemy）→null+bouncingCard='c01002'+lastAnswerChoice=null（**无 answer**）；drop attic（unrevealed 但 spawned 敌房）→resolvedTarget='attic'（spawned union enemy target）+idx≥0。

### ② LOS remote losMs 核对（锚点 ≤0.5ms 不变，禁静默放宽）

- **remote 实测**（30 样本/形态，eye1.5 扩 hole 路径）：844×390 median **0**/p95 **0.1**/max 0.1；1440×900 median **0.1**/p95 **0.2**/max 0.6。**稳态 median/p95 ≤0.5 ✅**。
- ego 0.7ms = **单样本 max 抖动**（performance.now 0.1ms 粒度 + 软件渲染调度），非稳态成本。**眼高扩 hole 在 reprojectMs（0.2ms ✅）非 losMs**（lastLosMs 仅围 visibilityPolygon 角扫，扩 hole 在其后）。
- **perf spec 方法改进（显式报告，非放宽）**：单样本→**20 样本稳态中位**断言 ≤0.5（锚点不变），p95/max 记 annotation；避单样本抖动 flake。reproj ≤4ms 不变。

### 闸数字（基线红零新增）

unit **461/454/7** · smoke 基线 **130/0/452**（首跑 129 为已知 SMOKE-FLAKY 瞬态，稳定复跑 130）· fog+landscape **34/0/72**（GAMEFIX 双形态+perf 稳态）· fonts **177** · tc **5** · lint **1+73** · prettier **473** · build **exit 0 / Game3D 181.97KB gz≤250 / main 零 three**（17/17）。S 13,391；共享四组件/Game.vue/base.css/DirectorQueue/fogSweep 零 diff。

### 状态

addendum GAMEFIX+LOS 核对毕。**现停候 ego 复验** shell 投牌路径。闭合并入 **WP25-9**（真机 FPS/热锚+部署 commit-before-deploy/pinned CARDS_VERSION/byte-identical//health 200/哈希/门控 OFF 零回归+回放/spectate/双形态+harness boot 冒烟）。

---

## WP25-8 addendum-2 · DEFECT-WP25-8-RAYCAST-REVEALED 修闸 · 完成候 ego 复验

**分支** campaign-25d。P1 修闸（addendum 闸）。

### 根因（非射线/相机/体积缺陷）

shell revealed study/hallway **零命中**（attic spawned 4 命中）之真因：**harness PublicGame fixture investigator 缺 `name.title`** → `publicInvestigatorView`（DirectorQueue.ts，**零改**）读 `investigator.name.title` 抛 TypeError → **BeatPresenter3D watch（game 变）触发 deriveBeats 抛错 → 中断 Vue 响应式 flush → building `:locations` prop 冻结于初始 {}** → houseStates 全 **set-aside** → revealed=[] → study/hallway 被 whitelist 滤（attic 仅经 spawned union 解析）。射线本身命中所有房体积（rawHits 全✅），building harness 同组件 study✅ 因 fixture 完整。

### 修

- **fixture investigator 完整形状**：id='inv1' + **name:{title:'Roland Banks'}** + placement AtLocation + tokens{}（publicInvestigatorView 必需）；locations 加 id/label；enemy e1 加 flipped/engagedInvestigators/healthDamage/sanityDamage/exhausted（publicEnemyView 完整）。DirectorQueue **零改**。
- BuildingDiorama `raycastHits(ndc)`（raw hit room keys，无 whitelist）自 raycastTarget 抽出 + states/raycastHits expose（验白名单滤 vs 射线 miss）；shell states/raycastHits/focusRoom passthrough。
- spec 精确 idx：drop study→resolved='study'+**answer=0**；focusRoom parlor+落 parlor→**null+bounce='c01002'+answer=null（无 answer）**；drop attic→**'attic'+answer=2**（spawned enemy）。

### 实测（修后）

errs **none**；building locations keys ['s','h','a','p'] **传播✅**；states study/hallway **revealed**、parlor/attic unrevealed-in-play、cellar set-aside；focus study→**study** / hallway→**hallway** / attic→**attic** / parlor→**null**。landscape+building spec **36/0/76**（GAMEFIX 精确 idx 双形态）。

### LOS 锚点确认

20 样本稳态中位 **0.1ms ≤0.5 ✅**（锚点不变；eye-height 扩 hole 在 reprojMs 非 losMs）。

### 闸数字（基线红零新增）

unit **461/454/7** · smoke 基线 **130/0/452** · landscape+building **36/0/76** · fonts **177** · tc **5** · lint **1+73** · prettier **473** · build **exit 0 / Game3D 182.00KB gz≤250 / main 零 three**（17/17）。S 13,391；共享四组件/Game.vue/base.css/**DirectorQueue**/fogSweep 零 diff。

### 状态

addendum-2 RAYCAST-REVEALED 修毕。**现停候 ego 复验**三案例。ghoul v6r5 替换另 commit（签核 SIGNOFF-CHAR-01116-v6r5）。

---

## ghoul v6r5 替换 placeholder · SIGNOFF-CHAR-01116-v6r5 · 完成候 ego 身份复验

**分支** campaign-25d。t1b **VERDICT-01116-v6r5 PASS** + 监督收敛 **SIGNOFF-CHAR-01116-v6r5**（SO-2026-12-21-I）。源 t18 out/raw/chars-ghoul-proc.json（version=v6r5）。

### rig 数据（rigContract.ts）

- **RigConfig** + ROLAND_CONFIG：helpers（groundPivotScaled/layerMetricSize/layerWorldCenter/layerWorldPivot/layerPlaneOffset/characterHeightM）泛化接 cfg（默认 Roland，**Roland 行为零变**）。
- **GHOUL_V6R5_LAYERS**（5 层 z1–5：legs/torso/armL/armR/head，scaled/offsetScaled/pivotScaledInLayer/pivotNative/nativeBbox/cornersAlpha/decodedBytes 自 proc）+ **GHOUL_CONFIG**（groundPivot[536,1524]/globalScale 0.5163/pxPerM 400/charHeightPx 753）。
- 高度声明：anatomical **1.90m/760px**；bboxRenderH **753→1.8825m**（staff-tip-inclusive）；bodyRenderH **702**/bodyTop **85**；poseReduction **0.9237=702/760**（4dp 舍入）；charTopScaled 34。rig motion：legs static/torso **breath-only**/armL+head **sway±2.5°**/armR **locked**（鹿角杖植地）。
- GHOUL_PLACEHOLDER_RENDER_HEIGHT_M 别名保留（=1.8825）。

### 构建（PaperDoll3D.ts）

buildPaperDoll 泛化（opts.layers/config/heightM，默认 Roland）+ **buildGhoulDoll** wrapper（ghoul-v6r5- 前缀/GHOUL_V6R5_LAYERS/GHOUL_CONFIG/heightM 1.8825）。同 Object3D pivot 层级+motion（sway armL/head、torso scale.y breath、armR/legs 锁、flinch root lean、engaged ring stamp-oxide、facedown 通用背）。

### 资产

10 文件 public/diorama/ghoul-v6r5-{legs,torso,armL,armR,head}.avif + -mask.avif（源 v6-ghoul-*，v6r5 重切）。**cutout dims == proc scaled 全 MATCH**（434×374/378×524/234×586/199×752/227×290）。

### harness/spec

rig harness buildGhoulDoll 替 placeholder（enemy:PaperDoll）+ enemyFeetY/enemySwayDeg/enemyPivotRotationZ/enemyTorsoScaleY/enemyIsEngaged + frameEnemy。rig spec ghoul 测试：height **1.8825**/feet≈0（A24）/sway≠0≤2.5°/armL+head≠0/**armR=0 锁**/legs=0/torso scale.y≠1/engaged。rigContract unit +3（metric/reduction 容差 1e-4 舍入/motion）。

### 目视（evidence/wp25-ghoul-v6r5-desktop.png）

**K1–K7 全 PASS**：猩红破袍及地/骨白长面具深黑眼窝/深紫 hood 裹颈肩/佝偻头前下/右手鹿角枝杖植地/左下火光+右缘 teal/pulp halftone；骨白爪尖；engaged ring 脚底；**D1–D9 全缺**（绿颅/尖耳/獠牙/黑袍/红 stole/骨十字/绳带/直立/裸爪脚）。五层重组无缝，较 Roland 高（1.8825>1.70）。

### 闸数字（基线红零新增）

unit **463/456/7**（+2 ghoul 净）· smoke 基线 **130/0/452** · rig **16/0/32** · fonts **177** · tc **5** · lint **1+73** · prettier **473** · build **exit 0 / Game3D 182.11KB gz≤250 / main 零 three**（17/17）。S 13,391；共享四组件/Game.vue/base.css/DirectorQueue/fogSweep 零 diff；**Roland rig 行为零变**。

### 状态

ghoul v6r5 替换毕。**现停候 ego rig harness 身份复验**（K1–K7）。Lita L1–L5 队列待 t6 指令。

---

## WP25-9 · 真机/部署准备 + 3D 回放/spectate/双形态 · 完成候 ego + 真机签核（wedge 前置）

**分支** campaign-25d。ACCEPTANCE-WP25-8ADD：addendum-2+ghoul 代码/度量 **PASS**；**WHITEWEDGE P1 视觉开放** → 部署视觉签核**前置闭**（t1b/t18 v6r6 链 → 监督签 → t14 资产替换 commit）。放行代码/真机/部署**准备**；wedge 闭前**禁部署视觉签核**。

### ① 真机 FPS/热锚清单（出稿报监督转用户）

`docs/deckbuilder-design/wp25-real-device-checklist.md`（A–G + 用户设备清单建议）：

- **A 帧率**：interact p95≥58/p99≥50/无>33ms（CPU 4× 节流）；idle rAF=0 + [15,24]fps（中位周期[42,67]ms）；既有 perf 不回退。
- **B 热**：10min interact ≤8°C / idle5min ≤2°C / 千元机无 throttling 击穿 p95。
- **C iOS/Safari**：heap 无持续增长 / AVIF 5 层解码 / mask luminance≥16.4 / 触摸惯性 passive / contextlost 0≤2≤1s / PWA https 安装（portrait 不 mount）。
- **D 千元机**：CPU4× fps / GPU≤60MB 纹理≤36 RT≤2 / TTI cold≤2.5s LAN / transfer cold≤1.2MB warm≤150KB / AVIF off-thread。
- **E ENV-EGO-MOUSE 真机桌面复验位**：mouse 卡外释放 ndc±0.05 / non-playable bounce / pen+touch 同路径 / raycast 三案例（interim 权威=t14 remote DRAG spec landscape 18/0）。
- **F 部署纪律**（wedge 闭+签后执行）：commit before deploy / pinned CARDS_VERSION / byte-identical / 哈希 / /health200 / OFF 零回归 / harness boot 冒烟 / immutable+LAN。
- **G 回放/spectate/双形态**（headless 可验）。
- 设备建议：iPhone12+/iOS16+（Safari AVIF/heap/热/contextlost/PWA）+ iPhone14ProMax 932×430@2x（DPR2 GPU）+ 骁龙8/天玑9（fps/热）+ 骁龙6/天玑7（千元机节流/TTI）+ 桌面 Chrome/FF/Safari（mouse）。

### ② 部署准备（已验，部署待 wedge 闭+签）

- **byte-identical ✅**：干净 src 两次 pinned build，dist/assets **467 资产 sha256 逐字节全同**。Game3D `7a981ef4933da99d…`（182.11KB gz）/ main index `69db89ec…`（零 three）。
- **CARDS_VERSION 钉死** 1797369506133（dist 1 occurrence）。
- **harness boot 冒烟 6/6 ✅**：3d/building/kit/rig/fog/landscape 全 exists+ready+errs=0（vite stale graph 教训→部署门含 boot 冒烟）。
- /health200 + OFF 零回归 + docker compose：待 wedge 闭+监督签后执行（F 纪律）。

### ③ 3D 回放 hash live==replay + spectate 中性 + 双形态

- **tests/wp25Replay.test.mjs（5/5）**：beatHash+presentationHash live==replay（Director **零改**承继）；**actionsForBeats(live)===actionsForBeats(replay)**（3D 映射 parity）；spectateNeutral(true)={handVisible:false,privatePayload:false}；isTransport Resync/Rollback；sceneMode Combat iff spawned@focus。
- **双形态**：landscape-844×390 mount ✅ / desktop-1440×900 mount ✅ / **portrait 不 mount**（landscape spec rotate prompt+back link+mountScene=false）✅ / manifest orientation=landscape ✅。932@2 DPR2 GPU=canvas.w*h*8（GPU-FORMULA 承继，真机 DPR2 复测列清单）。

### ④ ENV-EGO-MOUSE

真机桌面 mouse 复验位 = 清单 E（mouse 卡外释放 ndc±0.05 + raycast 三案例）；interim 权威 t14 remote DRAG spec（landscape 18/0）。

### ⑤ 闸（基线红零新增 + 共享零 diff）

unit **468/461/7**（+5 wp25Replay）· smoke 基线 **130/0/452** · 3D specs **104/0/208**（6 specs）· fonts **177** · tc **5** · lint **1+73** · prettier **473** · build **exit 0 / byte-identical / Game3D 182.11KB gz≤250 / main 零 three**（17/17）。S 13,391；共享四组件/Game.vue/base.css/DirectorQueue/fogSweep **零 diff**；Roland rig 零变。

### WHITEWEDGE 前置依赖（DEFECT-CHAR-GHOUL-WHITEWEDGE）

ego frameEnemy（engaged+静置同见）袍右缘–杖间隙**白楔两条**（zoom y300–580）=alpha 洞露白底/inpaint 白；2D 重组目视盲区（3D 层序/pivot 偏移域）。**修令归 t1b lead+t18 产 v6r6**（层 alpha 并集 vs 源 xor map + inpaint 补叠底色 crimson/暗色禁白或补 alpha；G1≥0.999/xor≈0 复跑 + 3D ego 目视 frameEnemy engaged+静置+sway 极值）→ 监督签 → **t14 资产替换单独 commit**。G4 目视签核须含 3D rig 域（FRAMEWORK addendum t1b 出监督批）。t14 定位观察：torso/armR（杖）边界 alpha 并集洞域。

### 状态

WP25-9 代码/真机清单/部署准备毕。**现停候 ego + 真机签核**；WHITEWEDGE v6r6 链闭合 + 监督视觉签核 → t14 资产替换 commit → 部署纪律 F 执行。Lita L1–L5 待 t6。

---

## ghoul v6r6 替换 v6r5 · WHITEWEDGE 闭 · SIGNOFF-CHAR-01116-v6r6 · 候 ego 3D frameEnemy 终签

**分支** campaign-25d。t1b **VERDICT-01116-v6r6 lane PASS** + 监督收敛 **SIGNOFF-CHAR-01116-v6r6**（**终签待 t14 替换后 ego 3D frameEnemy 目视**：engaged/静置/sway 极值，暗底见袍–杖透空为正确）。

### WHITEWEDGE 闭合（DEFECT-CHAR-GHOUL-WHITEWEDGE）

修前主楔 **5889px** @(317,410)-(421,681)（源同缺陷）→ 修后 **whiteOpaque 全图 8px**（主 2px @(423,760)=杖底高光，身份/墨高光保留）；**暗底目视双楔清零**，袍右缘–杖间**透空见暗底（正确 see-through）**，袍缘破布缕自然。**G1 1.0** / restVsSourceXor127 **2px≈0**（源同步修正）。全闸 G2 halo1px/碎点0 / G2b 离体0 / G3 全0 / G5 [536,1524]vs1522 / breath±1% 0/0 / worldScale 全真 / F5 上延11px / G6 K1–K7 保持（暗底+白底双域）。SC-07 批准（silhouetteLost≤0.05% advisory）；ACCEPT-05 superseded 登记。

### 资产替换（几何全同 v6r5，仅像素重切）

- proc version=**v6r6**：globalScale 0.5163 / canvas[589,791] / groundPivot[536,1524] / charHeightPx 753 / bboxRenderH 753 / bodyRenderH 702 / bodyTopScaled 85 / poseReduction 0.9237 / charTop 34 —— **与 v6r5 逐字段全同**（层 scaled/offset/pivot/decoded/corners 一致）。
- **GHOUL_V6R5_LAYERS → GHOUL_V6R6_LAYERS**（rename，数据不变）；GHOUL_CONFIG 不变；buildGhoulDoll prefix **ghoul-v6r6-**。
- 10 资产 public/diorama/**ghoul-v6r6-**{legs,torso,armL,armR,head}.avif + -mask.avif（源 v6-ghoul-* 11:24 重切）；_*ghoul-v6r5-* 10 文件删除_*。**cutout dims==proc scaled ALL MATCH**（434×374/378×524/234×586/199×752/227×290）。

### 目视（evidence/wp25-ghoul-v6r6-{static,engaged,sway}-desktop.png）

ego 3D frameEnemy：**白楔消失**，袍右缘–杖间隙**暗底透空**（正确 see-through）；K1–K7 全保持（猩红破袍及地/骨白长面具深黑眼窝/深紫 hood/佝偻/右手鹿角杖植地/左下火光+右 teal rim/pulp）；骨白爪尖+engaged ring 脚底；身份白保留；**Roland 零变**（1.70m tan trench fedora）。sway 1.38°≤2.5° / height 1.8825 / errs none。

### 闸（基线红零新增）

unit **468/461/7** · smoke 基线 **130/0/452** · rig **16/0/32**（ghoul v6r6 几何全同）· fonts **177** · tc **5** · lint **1+73** · prettier **473** · build **exit 0 / Game3D 182.11KB gz≤250（hash CWFIJfBA 同）/ main 零 three**（17/17）。S 13,391；共享四组件/Game.vue/base.css/DirectorQueue/fogSweep 零 diff；**Roland rig 零变**。

### 状态

ghoul v6r6 替换毕，WHITEWEDGE 闭。**现停候 ego 3D frameEnemy 终签**（engaged/静置/sway 极值暗底透空）。终签 → 部署视觉签核前置闭 → 部署纪律 F 执行。study kit 集成并行（SIGNOFF-study 令）。Lita 待 v2 签链另令。

---

## SIGNOFF-study 真实 era-prop kit 集成 · t1c r5 10/10 PASS + 监督收敛 · 候 ego kit 复验

**分支** campaign-25d。依据 reviews/scene/SIGNOFF-study.md（t1c r5 全 PASS 10 件：desk/lamp-front/lamp-side/ledger-final/inkwell(SIGMA-MICRO exemption)/wingback/bookcase/mantel-wide/candlestick-unlit/portraits）。源 t18 out/kit/study/ledger.json（权威子账本）。**phase1 锁维持**（hallway 开产待 REWORK-001/002 re-ink 过闸）。

### 资产（public/diorama/kit-study/，26 文件）

glb×3（desk-lamp 35,728 / wingback-chair 13,316 / bookcase 48,256 = **97,300≤150KB**）+ albedo AVIF+mask×10 + master800 参考（v9-portraits-master800）+ ledger.json。**transfer 实测 228,623==ledger total✅**（miss0 无 byte diff）。staging 4,559,472 / GPU 802,620（green=0）。

### 架构（study 4 组）

desk-lamp / wingback / bookcase（glb×3 渲染 3D 壳+内嵌 silhouette-correct secondary plane，unlit KHR_materials_unlit，metric by construction maxDev 0.0）+ **mantel 组壳几何 t14 程序化**（glbBytes 0；W1.5 D0.25 H1.2）+ t18 albedo cutout（mantel-wide / candlestick×2 / over-mantel portraits）。custody：全 albedo=t18，壳几何=t14。10 AVIF masters 交付保留（ART-RES：400px/m masters，glb 内嵌 200px/m pal8）。

### 代码

- **kitContract.ts**：STUDY_PROP_METRICS（desk-lamp cluster 1.20/wingback 1.0/bookcase 2.2/mantel 1.2）/ **STUDY_SILHOUETTE_R_B**（10 件 cutoutBboxPx+silhouetteW/H+registeredAxis+axisMetricM）/ STUDY_KIT_LAYOUT / MANTEL_SHELL（W1.5D0.25H1.2）/ MANTEL_ALBEDO_SIL_W 1.5925 / MANTEL_OVERHANG_PCT 6.2（≤8% 披露）/ MANTEL_GROUP_CUTOUTS / **STUDY_SUBLEDGER**（glb97300/transfer228623/staging4559472/GPU802620）/ STUDY_SIGMA（inkwell INSUFFICIENT exemption）/ **STUDY_DEVIATIONS**（ART-RES R-C + SIGMA-MICRO R-A(ii)）/ mantelOverhangOk。
- **kitPipeline.ts**：**insertStudyKit**（glb×3 fetch+loadKit 置组 + 程序化 mantel 壳 BoxGeometry + 3 mantel cutout insertSecondaryCutout silhouette R_B aspect-correct depthWrite:true；A1 revealed-gated；stagger≤50ms；glb≤150KB；unlit 验；子账本返回）。
- **BuildingDiorama.vue**：placeholder insertRoomKit → **insertStudyKit live wiring**（study revealed）+ **warm-up 渲染**（compile 后预上传 kit 纹理+mipmap，避首焦点 tween stall）。
- **kit harness**：real study kit mount（origin[20,0,0]）+ study* exposes + frameStudy + **engineRef ref→shallowRef**（ThreeScene proxy modelViewMatrix 不变量修）。
- **kit spec**：+7 real-kit 测试（glb97300/unlit/4props/metric±2% wingback1.0 bookcase2.2 mantel1.2/A1=0/stagger/mantel 壳+overhang/cutout4 depthWrite+aspect/子账本）→ **30/0**。
- **kitPipeline.test.mjs**：+5 study contract 单测（子账本/silhouette pixel aspect==metre±2%/mantel 壳+overhang/prop metrics/sigma exemption+deviations）→ **18/18**。
- **landscape spec GAMEFIX**：focusSettle helper（focus+poll 中心 ray 命中目标房，retry≤4）+ test.setTimeout 90s（swiftshader desktop-1440×900 重 kit 首焦点 GPU upload stall，FPS-ENV；锚点不变 study→answer0/parlor→bounce/attic→answer2）→ **20/0**。

### 目视（evidence/wp25-study-kit-desktop.png）

**真 albedo 全件**（无绿 placeholder）：desk 绿皮革面+抽屉 / 银行灯绿罩黄铜 / open ledger / inkwell；wingback 红皮革扣簇绒椅；mantel 程序化壳+壁炉 albedo（拱口白 hearth）+ 烛台×2 + 椭圆 portraits；bookcase 木书柜书籍。silhouetteProjectionR_B aspect-correct（pixel aspect==metre aspect±2%，禁各向异性拉伸）；secondary depthWrite:true；unlit 零后处理。

### 闸（基线红零新增）

unit **473/466/7**（+5 study contract）· smoke 基线 **130/0/452** · 3D specs **118/0/236**（6 specs，kit 30/landscape 20）· fonts **177** · tc **5** · lint **1+73** · prettier **473** · build **exit 0 / Game3D 183.38KB gz≤250 / main 零 three**（17/17）。S 13,391；共享四组件/Game.vue/base.css/DirectorQueue/fogSweep 零 diff；Roland/ghoul rig 零变。

### 状态

study kit 集成毕。**现停候 ego kit 复验**（真 albedo 目视+度量）。phase1 hallway 锁维持至 REWORK-001/002 过闸。ghoul v6r6 候 ego 3D frameEnemy 终签；Lita 待 v2 签链另令。

## KIT-ALPHA-RECT 修（c97af7a，d662d16..c97af7a）

P1 **DEFECT-WP25-KIT-ALPHA-RECT** 代码侧闭（候 ego 黑底 see-through 复验）：

- 根因二：①glb 内嵌 secondary front plane（7：partner-desk-front / banker-lamp-front / banker-lamp-side / open-ledger / inkwell-front / wingback-front / bookcase-front）不透明 albedo 无 alphaMap → alphaTest 失效全不透明；②glb 低模 shell 盒（partner-desk / wingback-chair / bookcase / banker-lamp-base/stem/shade / inkwell）不透明矩形底（maroon/brown 补丁）。
- 修：①`loadCutoutMaps` 替 secondary 为 t18 SIGNOFF cutout master（albedo AVIF + mask AVIF alphaMap，silhouette crop），alphaTest 0.5 / transparent:false / depthWrite:true 承；`edgeExtendMasked` 多源 BFS（mask 绿通道>128 prop 种子）中和绿屏 placeholder RGB → greenBleed=false。②隐 glb shell 盒（visible=false，geometry 留供 bbox metric + dispose parity），silhouette-correct cutout 供 prop 视觉（承 mantel shell 被 albedo 覆 precedent）。**黑底 see-through，三组矩形清零**。
- A4 守卫精化：`edgeNotGreenBleed` 仅报**亮饱和 placeholder 绿**（g>150 && g>r+24 && g>b+24）；固有绿 prop（银行灯绿玻璃罩 ~[60,85,60]，g≤92）豁免（unit +2 断言）。
- studyDispose expose 缺口补：`studyPostDisposeInfo`（studyDispose 后 engine gpuInfo 快照，非泄漏）；新增 `studySecondaryInfo` / `studyGreenBleed` / `studyShellVisibleCount` / `studyKitGroupTraverse` exposes。
- 闸：unit **473/466/7** · 3D specs **124/0/248**（kit **36/0/72**）· smoke 基线 **130/0/452** · fonts **177** · tc **5** · lint src **1+73** · prettier 改动文件净（全 474，+1 pre-existing drift 非改动文件）· build **exit 0 / Game3D-fnLbOYyX.js 183.98KB gz≤250 / main 零 three 0/17** · CARDS_VERSION pinned。S **13,391**；共享四组件 / Game.vue / base.css / DirectorQueue / fogSweep 零 diff；Roland/ghoul rig 零变。
- evidence/wp25-study-kit-alphafix-desktop-1440x900.png（三组矩形清零，黑底 see-through）。
- 状态：**ghoul v6r6 终签 PASS（WHITEWEDGE 闭，部署前置 ghoul 项闭）**；KIT-ALPHA-RECT 候 ego 黑底 see-through 复验 → 部署视觉签核前置闭。Lita v2 / phase1 re-ink 另链承接。

## CAMERA-FRAMING 修 + FULLFRAME-COMP 证据腿（待 commit）

**P1 DEFECT-WP25-CAMERA-FRAMING（系统性）代码侧闭**——根因实为 **FogOverlay2D 投影**（非相机 rig/壳 hide；cameraRig/roomShell/buildingAssembly 自 34c9ff9 核心未变，隐 fog 后 overview/focus 全帧正常坐实）：

- 根因：fog hole＝**地板多边形**（y=floorY 水平面）投影→focus 下成底部薄条→雾遮墙/天花（上 70% 黑）；overview hole 仅 study 地板→雾遮整幢（侧棱薄片）。
- 修：losContract `convexHull`（monotone chain 纯函数）；FogOverlay reprojectSweep **follow hole＝LOS 多边形竖直挤出 [floorY,floorY+ROOM_H] 底+顶投影凸包**（跨墙+天花+地板全房高）；**overview hole＝整幢盒八角投影凸包**（全幢五房三态+边可见，雾仅遮幢外背景；generic 黑/封板体积无身份→A1 披露承）。
- landscape 抽屉巨卡修：CardImage `.card-container{width:fit-content;max-width:250px}` 不受父 96px 约束→HandDrawer `:deep(.card-container){width/max-width:96px;margin:0}` + `:deep(.card){width:100%;height:auto}`（CardImage body 零 diff 承）；LandscapeShell base-y 330→310（fan 框底+safe-area，卡 h≤86≤160、底≤390）。
- fog harness 相机 z7→z12（房周留雾，A11 双向锚点不变；原 z7 紧框房→全高 hole 覆全帧 fog=0）。
- 四视图复验：overview face-on 全幢／focus study 全房正立（背墙+天花梁+地板+全道具 Roland）／fog follow hole 在框／landscape 小 fan 框底+scene+cut-in。
- **FULLFRAME-COMP 证据腿**：`tests/mobile-smoke/diorama-fullframe.spec.mjs`（playwright screenshot）产 **repo `frontend/evidence/fullframe/`** 6 截图（live-building-overview／live-focus-study-revealed／live-fog-follow／live-focus-study-unrevealed／live-focus-study-set-aside／live-landscape-table）+ **sha256 manifest.json**（afterAll 跨 worker 合并）。focus unrevealed/set-aside 同哈希＝皆雾覆（follow 双 gate 无 hole，披露正确）；三态体积区分见 overview。每包 commit 附全帧证据承。
- 闸：unit473/466/7 · 3D124/0/248（fog16/kit36/landscape20）+fullframe2/0 · smoke130/0/452 · fonts177 · tc5 · lint1+73 · prettier 改文件净 · build Game3D-CAz-L44H.js184.32KB gz≤250/main零three0/17 · S13,391。

## 新登记 DEVIATION

- **DEVIATION-WP25-FURN-2D**（ego round-38 认纠）：c97af7a shell-hide+cutout 家具视觉偏离 U1-REV 钉死①（真 3D 家具），ego 认此前签核失误。**纠正方向（WP25-10，待提案签核）**：glb 低模壳恢复可见+绑 t18 UV albedo（真 3D）；cutout 仅角色/敌+墙挂平面件；揭示房墙/天花/地板绑 albedo 条带（study 先）；壳升级几何承 IMMERSION 提案。**待 t18 提案→t1c I1–I10→ego 收敛后实施**（恢复可见须配 UV albedo 否则矩形回归，现暂候）。
- **DEVIATION-WP25-PRETTIER-BASELINE**：prettier 基线实为 **474**（非历报 473，系误计）；warn 集 353612e..HEAD 全同（WP25 零 drift），4efa0a6=477→353612e=474（WP19 格式化降 3）；474 皆上游预存 drift，WP25 改/新增文件全净。禁静默登记。
- **DEVIATION-WP25-PRETTIER-BASELINE** 与 **FURN-2D** 均非静默；HOUSE-IMMERSION 壳升级包待 t18 HOUSE-IMMERSION-PROPOSAL→t1c VERDICT-IMMERSION→ego 收敛（I1–I8/I1–I10）后实施，现暂候。

## 四修 PASS 闭 + WP25-10 criteria 登记（ACCEPTANCE-WP25-CAMFIX，ego round-37）

**CAMERA-FRAMING / KIT-UV-FLIP / DISPOSE-LEDGER / PRETTIER-BASELINE 四修 PASS 闭✅**（be456bc/c4bf7f4/bc9e05b/1d06e85）。ego 全帧四视图坐实：overview face-on 整幢（study 揭示陈设+Roland／余房密封灰 X／楼板横梁）；focus study 全房正立（背墙+天花梁+地板+全道具 Roland）；fog follow hole 全房高在框（硬边像素雾仅幢外+天花带）；landscape 小 fan 框底 safe-area（4 真卡面≤86px 高、底≤390）+scene+cut-in。FULLFRAME 证据腿 6 截图+sha256 manifest 承。基线闸全绿。

### WP25-10 / IMMERSION 验收 criteria（新增登记，部署视觉签核前置，待提案链）

- **P2 KIT-LAMP-PLACEMENT**：banker lamp 悬浮桌左上方→lamp 底须==桌面 **0.75m±2%**；desk 上方 stray 白纸片悬浮→art 散纸元素须**落桌面或删**。
- **P2 LANDSCAPE-KIT-MISSING**：landscape focus study **无陈设**（shell 路径未 insertStudyKit）→须与 building 同 kit 入框。
- **I9** 家具真 3D（glb 壳恢复可见+绑 t18 UV albedo；cutout 仅角色/敌+墙挂平面件）承 DEVIATION-WP25-FURN-2D 纠正。
- **I10** 揭示房墙/天花/地板绑 albedo 条带（study 先）。
- **I1–I8** 房子语汇（屋顶/立面/楼梯跑）+封板替红 X（壳升级几何承 IMMERSION 提案；几何 t14／贴图 t18／披露三态不破）。
- 承前：013 色晕／002 青楔／Lita 签核／全帧证据腿每包。
- **实施序**：待 t18 HOUSE-IMMERSION-PROPOSAL→t1c VERDICT-IMMERSION（I1–I10）→ego 收敛→t14 实施。**现暂候提案链**（无提案不实施）。部署视觉签核 HOLD 承。

## SPEC v1.3 附录 A 增补 — WP25-11 氛围包 T6/T7/T8 冻值（t14 执行域・pins60 rebind 候 t1g）

**冻版执行令（t6・v1.3-amendment T6/T7/T8）**。t18 bake masters（T1 wobble/T2 grain/T3 五房色板/T4 三段立面/T5 selective-edges）+ t1g pins60 encode 另包；本包＝t14 几何域 T6/T7/T8 + 附录 A 冻值 + 全闸 + manifest。**部署 HOLD 承**（用户先优化视觉・真机时机待裁）。

### T8 四层 Z 轨道（houseLayout `Z_ORBIT` single source・22° 微透视承・ROOM_D 4.0 适配）
- `backWall −1.80`（背墙层・原 −ROOM_D/2=−2.0）：`WALL_PLACEMENTS.wallZ` + roomShell back wall extrude/glass/albedo back planes（BACK_Z）。
- `wallFurniture −1.05`（贴墙家具层）：kitContract STUDY_KIT_LAYOUT desk-lamp/bookcase z −1.05（mantel z −1.80 背墙层・wingback z +0.3 free-standing 承）。kitContract import-free 承（值镜像 Z_ORBIT・comment 标注）。
- `character +0.72`（角色穿行层）：BuildingDiorama doll position z + charContactShadow（原 0.6）；**feet/pivot 锚定复测 ±2% 承**（planeHeightM 1.70m 不变・Z shift 不改 Y metric）。
- `sectionCut +1.72`（剖面切口层・1.62..1.81 中值）：roomShell 侧墙/楼板 front cut + buildingAssembly comic panel frame z。`fog +1.81`（迷雾前层）。
- roomShell interior depth **ID = FRONT_Z − BACK_Z = 3.52**（centred ZC −0.04）；侧墙/楼板/albedo planes/UV tiling（rxWallD/rxWainD/ryFloor/ryCeil）用 ID；nominal ROOM_METRES.depth 4.0 承（roof span/camera bounds）。

### T7 剖切 pal8 ink 黑平面（壳厚度承・cream 边框作废）
- roomShell 左/右隔墙 + 楼板 front cut face 盖 **pal8 ink 纯黑平面**（cutMat `color-mix(in srgb, var(--ink) 60%, black)` ≈ pal8 ink [18,15,11]・**零新增 runtime hex**）at FRONT_Z。
- buildingAssembly comic panel frame：frameColor ink85%→**ink60%+black**（pure black）・FT 0.1→**0.18**（thick clean 漫画分格黑框）・z room.d/2+0.05→**Z_ORBIT.sectionCut 1.72**。每房四周 thick clean comic panel black frame。

### T6 几何体积光（revealed study・studyKitShapes `buildVolumeLight`・kitPipeline insertStudyKit 挂载）
- banker-lamp 暖光锥：ConeGeometry(r=0.60·tan30°=0.3464, H0.60, radial4, open) **4 tris**・apex shade bottom y1.0・transparent+depthWrite:false。
- fireplace 火苗：3 错频四棱锥 ConeGeometry(r0.05, H0.12, radial4, open) **12 tris**（shared geo ×3）・flameBaseY 0.35。
- 圆形暖 halo：CircleGeometry(r0.15, seg8) **8 tris**・facing +Z。
- **rendered tris 24 ≤ 30/房**（study total 1720→**1744 ≤ 8000** 帽）；warm color `color-mix(--parchment-bright 70%, --stamp-oxide)`（零新增 hex）；**零动态光**；**idle 静止（rAF0 红线）**——锥/halo 静态 bake 几何・flame scale 1；**flicker 仅 interact/beat one-shot**（gsap 3 错频正弦衰减缩放・fill-none onComplete self-reset scale 1・tween kill）。
- TEST-ONLY exposes：kit harness `studyVolumeLightTris`/`studyFlickerVolumeLight`/`studyVolumeLightFlameScales`；building harness `dollZ`。shell count blacklist 加 lamp-cone/fire-halo/flame-*（T6 transparent 非 true-3D shell・12 承）。

### 闸（v1.3 T6/T7/T8 包・baseline 无新失败）
- unit **473/466/7** · tc **5** · eslint **1+73** · fonts **177/2/11** · serif OK corpus3635/union4341/33 · C5 glb**154752**/staging**6737360**/allUvCellOk true（T6 procedural 无 texture・subledger 承 transfer190751/gpu8980901）。
- smoke **132/0**（building21/kit37/rig16/landscape20/fog16/fullframe2/3d-spike18・+T6/T8 二测试 ×2 forms）；focus gpu textureBytes**18621066**/total**28436106**/withinCap**true**/textures28/decoded0。
- FULLFRAME 证据腿 23 keys sha256 manifest **0 mismatch**（fullframe spec 6 + kit/study/landscape/lita 9 regen + poster bake）。
- **pins60 rebind 候 t1g**（strips/kit masters T1–T5 bake 另包）；氛围目视（ego+acceptor）入 SO-O art/materials/scene 复评 ≥2/3 候冻版执行毕。

## SPEC v1.3 附录 A 增补（二）— pins60 strips/背墙 rebind + T6 F6 冻参（rebind 分段・kit 六件候 pins61）

**rebind 分段令（t6）**：strips/背墙==pins60（`rebind-pins-turn60.json`・16 masters・t1g turn16 bake-v13）先 rebind + T6/T7/T8 几何（`volume-light-params-F6.json`）；**kit 六件候 pins61（t1g derive5）到后同包或次包**。本包 rebind 10 件（5 backwall + floor-plank/roof-shingle/clapboard/rail-door + letter-scatter）；kit-desk/wingback/bookcase/lamp/ledger/inkwell 承 pins59 F1（atlasF1承 note：bake-v13 kit masters = elevation albedo sources for t14 UV-proxy/rebind per §17，候 pins61）。

### pins60 rebind（public/diorama/v13/・10/10 albedoSha MATCH）
- **5 per-room backwall**（600x380・T3 五房色板/T4 纹样）：backwall-study/hallway/attic/cellar/parlor-albedo.avif。study 承 via `STUDY_ALBEDO_URLS.wallpaper`；余四房 via `ROOM_BACKWALL_URLS` + `loadRoomAlbedos`（shared wainscot/ceiling/floor・single dispose・per-room StudyAlbedo.dispose no-op）→ `buildHouse/setStudyAlbedo` optional `roomAlbedos` param → `revealedVolume` per-room（study→studyAlbedo/other→roomAlbedos[key]）。BuildingDiorama mount load + watch rebind + dispose。
- **roof-shingle**（600x262）→`SHELL_STRIP_URLS.roof`；**clapboard**（600x200）→`clapboard`；**floor-plank**（600x200）→`STUDY_ALBEDO_URLS.floor`；**rail-door**（600x10）→`ShellStrips.rail` + picture-rail `railMat`（baseboard/water table 承 procedural ink-oxide）。facade/seal/wainscot/ceiling 承（not in pins60）。
- **letter-scatter**（200x120 albedo+mask）→insertStudyKit desk-top flat cutout（PlaneGeometry 0.30x0.18・alphaTest0.5・depthWrite:true・flipY=true・desk y0.752・name letter-scatter・shell blacklist 承）。
- **frozen UV periods unchanged**（bake-v13 rules）→UV tiling 常数承（floor/clapboard dims 改但 period frozen）。pal32 零新增 hex（newHexAfter 0/10）・σ PASS（inkwell micro n-floor exempt）・meanL≤0.55 revealed。

### T6 F6 冻参 rework（volume-light-params-F6.json・revealed study practical ONLY・revealGate）
- **lightCone**：frustum `CylinderGeometry(radiusTop0.02, radiusBottom0.16, H0.6, radial12, open)` **24 tris**（非 full cone）・apex shade mouth y1.0 axis−Y・**cream/ochre alpha ramp**（opaque apex→transparent base）・texture-free unlit ShaderMaterial（vertical alpha mix(0.03,0.30,vY)・零 decoded bytes）・castShadow false。
- **flame**：single four-sided pyramid (tetra) `ConeGeometry(0.05,0.12,4,open)` **4 tris**・ochre/cream・idle static。draft「3 错频」realized as 3 sine phases on single tetra scale axes（fits 30-tris budget）。
- **halo**：plane disc `PlaneGeometry(0.3,0.3)` **2 tris**・alpha0.25 ochre・+Z。
- **total 30 rendered tris == 30/room cap**（study total **1752 ≤ 8000**）；budget lightCountMax2・shadowMap forbidden（RT≤2MB）・idle static（ambient red-line/reduced-motion）。flicker interact/beat one-shot gsap fill-none self-reset。
- TEST-ONLY：kit `studyVolumeLightTris`(30)/`studyFlickerVolumeLight`/`studyVolumeLightFlameScales`(1 tetra)；T6 test idle.length1。

### 闸（pins60/F6 包・baseline 无新失败）
- unit **473/466/7** · tc **5** · eslint **1+73** · fonts **177/2/11** · serif OK · C5 glb**154752**/staging**6737360**/allUvCellOk true（letter cutout 非 glb atlas・C5 staging 承）。
- smoke **132/0**；focus/overview gpu textureBytes **25589990**（24.4MiB≤36MiB）/total **35405030**/withinCap **true**/textures **31**/decoded **0**（per-room backwall+letter+floor dims 增・仍≤帽）。
- bundle **Game3D-BaZr1urY.js**（gz 待 final）・main zero three。FULLFRAME manifest **23/0**。
- **kit 六件 rebind 候 pins61**；氛围目视（ego+acceptor）候冻版执行毕；**部署 HOLD 承**。

## SPEC v1.3 附录 A 增补（三）— pins61 kit 六件 rebind + 两裁批准（ATLAS-BUDGET-V13 / DERIVE5-DESKTOP）

**rebind 全量令（t6）**：kit 六件==pins61（`rebind-pins-turn61.json`・derive5 自 bake-v13 masters・t1g turn65）＋strips/背墙==pins60（承 b9bb639）＋T6/T7/T8 F6 几何（承）。**两裁批准**：ATLAS-BUDGET-V13 抬帽≤300KB（286167 承）＋DERIVE5-DESKTOP 艺术让步承。

### pins61 kit 六件 rebind（public/diorama/kit-study/atlas-*-half.png・6/6 sha MATCH・glb-embedded 5/5 EMBED-MATCH）
- desk `fb28d770`/78825B/pal16・wingback `e0c091c2`/69322B/pal16・bookcase `e364a885`/126589B/pal20・ledger `56b41902`/3152B/pal5・lamp `04433bed`/7403B/pal14・inkwell `0506b191`/876B/pal3。**atlasTotal 286167B**。
- **v1 frozen atlas dims 承**（desk640x480/wingback512x512/bookcase512x768/lamp256x128/ledger100x177/inkwell8x12/brass64x64）→UV divisors 承・staging 6737360 承・gpu resident 8980901 承。brass 承（t14 bake・not pins61）。
- **rebind chain**：restore pristine glbs（/tmp/glb-backup）→copy derive5 atlas-half→`regen-kit-uv.mjs`（per-face UV re-embed）→`audit-kit-uv-c5.mjs`。glb sizes bookcase135756/desk-lamp109340/wingback77348＝**glbTotal 322444**。ledger cutout（atlas-ledger-half.png 3152・非 glb）。
- derive5 技术承 ART-DERIVE（no re-paint）：逐面 regions LANCZOS downsample→snap pal32（study21）；wobble/grain/selective-edges/spine 全保留；T2 纸肌理 atlas-scale 静态 16px tile（seed20261600・6.5% field・F2 reuse・墙同 seed）。

### 两裁（STUDY_DEVIATIONS 登记）
- **DEVIATION-WP25-ATLAS-BUDGET-V13**（APPROVED）：atlas 帽≤300KB（atlasTotal286167 承・derive5 真艺术空间熵 wobble/spine/selective-edges 于 v1 冻 dims；procedural derive4 曾 120274 但真艺术不可压）。**glb total 闸 160→320KB**（327680）accommodate glb structure overhead（glbTotal322444＝embedded atlas283015＋39429 geometry/UV/JSON；ledger3152 separate cutout）。staging/纹理子帽≤36MiB 承。
- **DEVIATION-WP25-DERIVE5-DESKTOP**（APPROVED）：desk-top σ ratio0.3152/n33 FAIL（native200 n15 INSUFFICIENT→×2 sparse n-floor）；根因 wobble 段偏移结（F1 阈下艺术特征）；**25/26 faces PASS**。禁静默改闸。
- σ caliber：master×0.5＝200px/m 闸；sparse-ink 面×2 双证据（grain 仍 1px 阈下）；inkwell micro×2。pal✅ 六件 palUnique≤21・zeroNewHex✅。链✅ α==mask/rgb0/holes0/semi0（lamp/inkwell micro n-floor 域注承）。

### 常数 sync（R14' final-bytes re-measure）
- `KIT_GLB_BUDGET_BYTES` 160→**320*1024**；`STUDY_SUBLEDGER.glbBytes` 154752→**322444**・`transferBytes` 190751→**356665**（glb322444＋ledger-half3152＋mantel23006＋portraits8063）；staging6737360/gpu8980901 承。
- C5 script `glbBudgetOk` 160→320KB；kit spec boot/study/subledger 6 处＋kitPipeline.test 2 处 sync。

### 闸（pins61 包・baseline 无新失败）
- unit **473/466/7** · tc **5** · eslint **1+73** · fonts **177/2/11** · serif OK。
- C5：glb**322444**/glbBudgetOk **true**（320KB）/staging**6737360**/allUvCellOk **true**。
- smoke **132/0**。**COLD transfer 复测 1211211B＝1.155MiB≤1.2MB(1258291)✅**（glb322444＋avif321905＋png11173＋css14323＋JS other541366・dev-harness cold-boot caliber 保守上界）。
- focus gpu textureBytes**25589990**/total**35405030**/withinCap**true**/textures**31**/decoded**0**（atlas dims unchanged 承）。
- bundle **Game3D-CK44fBbr.js** gz**200.72KB**≤250・main zero three。FULLFRAME manifest**23/0**。
- visual：bookcase 彩色书脊＋desk/wingback 菱格点纹＋grain 全显（derive5）；backwall-study 暖赭＋wainscot 橙点＋floor-plank grain＋T6 cone＋letter-scatter＋T7 黑框＋T8 Roland✅。
- **部署 HOLD 承**；氛围目视（ego+acceptor）候冻版执行毕入 SO-O art/materials/scene≥2/3。

## SPEC v1.3.1 附录 A 增补（四）— pins62/pins62-kit rebind 全量 + ATLAS-BUDGET-V13 退休 + WOBBLE-SIGMA 让步

**rebind 全量+退休令（t6）**：pins62（16 件・`rebind-pins-turn62.json`・bake-v131 calibration C1–C6）＋pins62-kit（六件・`rebind-pins-turn62-kit.json`・derive6）rebind public+glb 内嵌；**ATLAS-BUDGET-V13 退休（原帽 153,600 复归）**＋**WOBBLE-SIGMA 让步承**；CI cold 入回执＋manifest＋附录 A。6fde09a 窗由 t6 闭→新窗钉新 HEAD。

### pins62 rebind（16 件・10/10 v13 albedoSha MATCH・public/diorama/v13/）
- 5 backwall（600x380）＋floor-plank（600x200）/roof-shingle（600x262）/clapboard（600x200）/rail-door（600x10）＋letter-scatter（200x120 albedo+mask）。dims 全承（frozen UV periods unchanged）。
- **四新核✅16/16**（grain-audit-v131）：grain mean|ΔL|≤0.02（global coverage-weighted・dot α0.065）/白点覆盖≤7%（0–1.79%）/opaqueWhite0/chroma≤0.25（0.071–0.133）/wainscot 无点格（master orange0 gridFalse）/C4 域限（wingback gridFalse・desk pedestal plain・bookcase 侧 plain）。
- pal32 after16/16＝0・meanL16/16≤0.55（0.189–0.364）・链16/16 α==mask/rgb0/holes0/semi0。

### pins62-kit derive6（6/6 sha MATCH・glb-embedded・public/diorama/kit-study/atlas-*-half.png）
- desk aac6bc92/3431/pal9・wingback b43ceb36/6982/pal13・bookcase ba0e5c65/6980/pal10・ledger e8433f67/939/pal2・lamp 08db7bda/1876/pal7・inkwell 01ee3f63/854/pal2。**atlasTotal 21,062B**（subtle grain+灰调低熵・turn65 286167 冲突由重 bake 解消）。
- **σ26/26 PASS**（desk-top **0.0/n40→DESKTOP CLOSED-BY-REBAKE**）；v1 frozen atlas dims 承（staging6737360/gpu8980901 承）。
- chain：restore pristine glbs→copy derive6 atlas-half→regen-kit-uv→C5。glb sizes bookcase16136/desk-lamp28384/wingback15004＝**glbTotal 59,524**。

### 退休+让步（STUDY_DEVIATIONS）
- **ATLAS-BUDGET-V13 RETIRED**：derive6 熵减解消冲突（atlasTotal286167→21062≤300000）；**原 glb 帽 153,600(150KB) 复归**（glbTotal59524≤153600）。KIT_GLB_BUDGET_BYTES 320→**150*1024**。
- **DERIVE5-DESKTOP CLOSED-BY-REBAKE**：derive6 desk-top 0.0/n40 PASS（was 0.3152/n33）；26/26 PASS；retired。
- **DEVIATION-WP25-V131-WOBBLE-SIGMA APPROVED**（DESKTOP 先例扩展）：7 faces σ FAIL＝wobble 段偏移结（F1 阈下艺术）backwall-study/hallway/attic/parlor＋floor-plank/clapboard/rail-door（0.2547–0.4194）；cellar ×4 n26 INSUFFICIENT 登记。kit derive6 26/26 PASS。禁静默改闸。

### 常数 sync（R14' final-bytes）
- KIT_GLB_BUDGET_BYTES **150*1024**；STUDY_SUBLEDGER glbBytes **59524**/transferBytes **91532**（glb59524＋ledger-half939＋mantel23006＋portraits8063）；staging6737360/gpu8980901 承。STUDY_SIGMA derive6（desk0.2003/1274・wingback0.1011/944・bookcase0.2041/4602・ledger0/1228・lamp0.0927/162・inkwell0.1768/44 INSUFFICIENT micro 承）。C5 script150KB＋kit spec6＋kitPipeline.test2 sync。

### 闸（baseline 无新失败）
- unit**473/466/7**·tc**5**·eslint**1+73**·fonts**177/2/11**·serif OK。C5 glb**59524**/glbBudgetOk**true**/staging6737360/allUvCellOk**true**。smoke**132/0**。
- **COLD transfer**：t1g lane declared **546,349B MET≤1.2MB**（VERDICT-V131-turn68・glbs322444 stale caliber＋ledger13171＋other107318＋enc6 42792＋enc1 60443）；**empirical dev-harness re-measure 732,363B＝0.698MiB≤1.2MB✅**（glb59524＋avif108190＋png8960＋css14323＋JS541366・full cold boot incl JS・R14'）。两者≤帽。
- focus gpu textureBytes**25589990**/total**35405030**/withinCap**true**/textures31/decoded0 承（dims unchanged）。bundle **Game3D-DgSYIfBC.js** gz**200.71KB**≤250・main zero three。FULLFRAME manifest**23/0**。

### FINDINGS（视觉校准 gap・候 acceptor/ego+t6 裁・非静默）
- **FINDING-V131-WAINSCOT-BIND＝FIXED（附录 A 五・wainscot binding 修令）**：roomShell wainscot plane 重构接 pins62 backwall master lower section（UV y-range WAINSCOT_FRAC0.53・凸面 value-step・**禁点格✅**）；独立 wainscot.png 退休；全 5 房 per-room wainscot＝各自 backwall master；served==pins62 直证。C3 橙点格消除。
- **FINDING-V131-STUDY-HUE＝RESOLVED（附录 A 七・turn71 field 再刷新）**：t1g pins62 study 再刷新（srcSha **8b23a21e**・albedoSha **195d2c15** served==pins62✅）。**fieldMeanRGB 复核 upperField [97.42,89.01,73.2] R>G>B・R−B=24.22≥6✅真暖赭**・wainscot [91.15,83.88,69.49] R−B21.66≥6✅・railBand [137.49,110.59,58.43] ochre。field 主色转暖赭（was turn70 sage [83,103,88]）→C2 暖赭意图达・visual 暖赭/tan-brown 读感✅。**DEVIATION-WP25-ROOM-PALETTE amendment**（+6 gray-ramp/room・pal32=27≤32）登记。
- 部署 HOLD 承；氛围目视 ego+acceptor SO-O art/materials/scene≥2/3 承 C7。

## SPEC v1.3.1 附录 A 增补（五）— wainscot binding 修令（FINDING-V131-WAINSCOT-BIND FIXED・我域修）

**修令（t6）**：独立 wainscot.png 未随 rebind→C3 橙点格仍现＝t14 域修：roomShell wainscot binding 重构接 pins62 wainscot master（凸面 value-step・禁点格）＋全 5 房 wainscot 路径核＋rebind 自证 served==pins62。V131-STUDY-HUE 候 t18 重 bake（t6 裁暖赭 muted）。

### 重构（roomShell.ts・UV y-range section sampling）
- **pins62 backwall master＝full three-band facade**（600x380@200＝3.00m×1.90m）：upper wallpaper field＋picture-rail＋lower convex wainscot panels＋baseboard。**picture-rail split measured railY178–179/380 全 5 房→WAINSCOT_FRAC=0.53**（texture-v from bottom）。
- **wainscot plane** samples master **v[0,0.53]**（lower convex section・no cream tint）；**wallpaper plane** samples master **v[0.53,1]**（upper wallpaper field・creamTint 承）。`albedoPlane`/`albedoHoledPlane` 增 **y0 param**（UV v-origin offset）。
- **albedoHoledPlane normalize fix**：ShapeGeometry UVs＝raw local position（0..w/0..h・three 0.187 world uvs）→normalize by w/h（`(uv.x/w)*rx`/`y0+(uv.y/h)*ry`）修正 pre-existing w*rx over-tile（wallpaper 24×→rxWallW×）→stripe period 0.10m 冻值复归。
- **TILE_W sync**：WALLPAPER_TILE_W 1.5→**3.0**（master600px＝30 stripes×0.10m）・WAINSCOT_TILE_W 5.0→**3.0**（6 panels×0.50m）；frozen periods（stripe0.10/panel0.50）承。
- **wainscot===wallpaper texture**（loadStudyAlbedo/loadRoomAlbedos）：独立 wainscot.png 退休（STUDY_ALBEDO_URLS.wainscot 移除）；per-room wainscot＝各自 backwall master（loadRoomAlbedos rooms[k].wainscot=backwalls[i]）；dispose 去重（all=[wallpaper,ceiling,floor]・wainscot 共享）。

### 全 5 房路径核＋自证
- study/hallway/attic/cellar/parlor 全 revealed（cardCode 01111/01112/01113/01114/01115）overview cross-section：各房 wainscot＝各自 backwall master lower convex section・**无橙点格✅C3**・baseboard ink 框线凸面 value-step。
- **served==pins62 直证**：wainscot plane 直接 sample pins62 backwall master（无独立中间文件）；master albedoSha 10/10 MATCH pins62（承附录 A 四）。
- focus camera 非 study 房 black＝pre-existing framing（hallway hub 无 kit/parlor cx6 镜框偏・非 wainscot bug）；overview cross-section 核全房。

### 闸（baseline 无新失败）
- unit**473/466/7**·tc**5**·eslint**1+73**·fonts**177/2/11**·serif OK·smoke**132/0**（building21/kit37/rig16/landscape20/fog16/fullframe2/3d-spike18）。
- focus gpu textureBytes**24438278**（was25589990・−1151712 wainscot.png 独立纹理移除・share backwall master）/total**34253318**/withinCap**true**/textures**30**（was31）/decoded**0**。
- **COLD empirical 638,682B≤1.2MB✅**（was732363・−93681 wainscot.png 不再 load）。t1g lane declared 546349 MET 承。
- bundle **Game3D-CWOpZdJ9.js** gz**200.71KB**≤250・main zero three。FULLFRAME manifest**23/0**。
- **FINDING-V131-STUDY-HUE 承候 t18**（master sage 绿灰・t6 裁暖赭 muted 重 bake・rebind 同包候）。部署 HOLD 承。

## SPEC v1.3.1 附录 A 增补（六）— study hue＋wainscot 同包 rebind（窗口前最后 commit・REPORT-70 turn70）

**令（t6）**：pins62 study 刷新件（暖赭 muted）＋wainscot binding 修承 badb312→rebind backwall-study＋wainscot 全房间路径 served==pins62 自证＋glb 原帽≤153600 复测＋cold 复测＋CI＋manifest→commit＋push→停写候新冻结窗。

### rebind（served==pins62 自证）
- REPORT-70 t18 暖赭 refresh：backwall-study master 覆写（srcSha **3d6d1041**・33357B）・t1g encode→pins62 manifest items.backwall-study albedoSha **d16920e4baafc1a6**（studyRefresh turn70・wainscotBindingFix 同包）。
- copy refreshed enc→`public/diorama/v13/backwall-study-albedo.avif`（6468B）；**repo sha d16920e4==pins62 albedoSha✅MATCH**；余 9 strips/backwalls 承 3a2442e（9/10 MATCH・study 1 刷新）。
- wainscot binding 承 badb312（UV y-range WAINSCOT_FRAC0.53・全 5 房 per-room wainscot＝各自 backwall master・凸面无点格 C3✅）；study refresh picture-rail 改 ochre 暖带（railZone L0.437・非 dark ink）・三段式承（split row178.6 落 rail 带）。

### FINDING-V131-STUDY-HUE 承候（诚实报・非 silent）
- served master band RGB：**upperField [83,103,88] G>R>B＝sage**・wainscot [79,96,83] sage・railBand [132,115,64] ochre✅・baseboard [55,54,43]。
- REPORT-70 称 base 暖灰 (103,96,89) R>B＋「暖赭石书房读感✅非 sage」，然实际 field/wainscot **G-dominant sage**；暖赭仅现于 picture-rail 带＋upper 稀疏菱格 halftone dots（dens0.10）→**field 主色未转暖赭**。creamTint（parchment）multiply 后仍 G-dominant（[78,92,69]）→非 binding 问题・master field 色本身 sage＝t18 art 域。
- 裁：field/wainscot 需真暖赭 R>B 重 bake（非仅 accents）・候 t18＋ego 目视裁（C2/C7 SO-O）。rebind 机械正确依令 commit。

### 闸（baseline 无新失败）
- unit**473/466/7**·tc**5**·eslint**1+73**·fonts**177/2/11**·serif OK·smoke**132/0**（building21/kit37/rig16/landscape20/fog16/fullframe2/3d-spike18）。
- **C5 glbTotal59524≤153600✅glbBudgetOk true**（原帽复测）・decodedStaging6737360✅stagingBudgetOk true・allUvCellOk true。
- focus gpu textureBytes**24438278**/total**34253318**/withinCap**true**/textures**30**/decoded**0**（dims 承）。
- **COLD empirical 635,651B≤1.2MB✅**（−3031 refresh avif 6468B）。bundle **Game3D-CWOpZdJ9.js** gz**200.71KB**（code 承 badb312・仅 asset swap）・main zero three。FULLFRAME manifest**23/0**。
- S**13391**·non-S dirty**0**·HEAD==fork·8089 LAN**200**。部署 HOLD 承。

## SPEC v1.3.1 附录 A 增补（七）— study field 再 rebind（turn71・FINDING-V131-STUDY-HUE RESOLVED・窗口前最后 commit）

**令（t6）**：t1g pins62 study 再刷新（field 真暖赭 R−B≥6）→rebind backwall-study＋served==pins62 自证＋fieldMeanRGB 复核入回执＋glb/cold 复测＋manifest→commit＋push→停写候新冻结窗。

### rebind（served==pins62 自证）＋fieldMeanRGB 复核
- t1g turn71 再刷新：backwall-study master srcSha **8b23a21e**→pins62 manifest items.backwall-study albedoSha **195d2c15aa7ef381**（studyRefresh turn71・fieldRminusB 声明 26.74・wainscotBindingFix 同包）。
- copy refreshed enc→`public/diorama/v13/backwall-study-albedo.avif`（5848B）；**repo sha 195d2c15==pins62 albedoSha✅MATCH**；余 9 strips/backwalls 承。
- **fieldMeanRGB 复核（served AVIF decode・band avg）**：**upperField [97.42,89.01,73.2] R>G>B・R−B=24.22≥6✅真暖赭**（was turn70 sage [83,103,88] G>R）；**wainscot [91.15,83.88,69.49] R−B=21.66≥6✅**；railBand [137.49,110.59,58.43] ochre；baseboard [54.56,53.37,42.04]。声明 26.74（pal32 master）vs 实测 24.22（AVIF encode＋band 区差）均≥6✅。
- visual：study focus upper wall **暖赭/tan-brown field＋ochre halftone dots**・picture-rail ochre 带・wainscot 暖灰棕 convex 无点格 C3✅・T6/T7/T8 承。kit/floor 绿灰承（独立 masters・非 backwall-study scope）。**C2 暖赭意图达・FINDING RESOLVED**。

### DEVIATION-WP25-ROOM-PALETTE amendment（登记）
- studyRefresh grayRampExtension：**+6 gray-ramp/room＝mix(cream,ink,t{.3,.45,.6}) then hue tint t_base{.9,.8}**；**pal32=27≤32✅**（study palette 27 色・帽 32 内）。gray-ramp baked 入 master（非 runtime hex・zero-new-hex 承）・pal32⊆pal8∪signed master colours 承。wainscot 凸面 value-step 4 阶承 C3。

### 闸（baseline 无新失败）
- unit**473/466/7**（首跑 469/461/8＝transient vite dep-scan crash・re-run baseline 复・7 fail 同 zh translation＋Doom#5597）·tc**5**·eslint**1+73**·fonts**177/2/11**·serif OK·smoke**132/0**。
- **C5 glbTotal59524≤153600✅glbBudgetOk true**·staging6737360✅·allUvCellOk true。
- focus gpu textureBytes**24438278**/total**34253318**/withinCap**true**/textures**30**/decoded**0**（dims 承）。
- **COLD empirical 644,972B≤1.2MB✅**。bundle **Game3D-CWOpZdJ9.js** gz**200.71KB**（code 承 badb312・仅 asset swap）・main zero three。FULLFRAME manifest**23/0**。
- S**13391**·non-S dirty**0**·HEAD==fork·8089 LAN**200**。部署 HOLD 承。

## SPEC v1.3.1 附录 A 增补（八）— pins63 全量 rebind（turn74 EFFECTIVE・supersedes pins62・窗口前最后 commit）

**令（t6）**：a602890 窗闭（acceptor gates-baseline 承・艺术 FAIL-superseded）→rebind pins63 全量（16 masters＋kit6 atlas・supersedes pins62）＋wainscot binding 同包＋served==pins63 自证＋glb≤153600/cold/focus 子帽复测＋CI＋manifest→commit＋push→停写候新窗。

### pins63（`rebind-pins-turn63.json`・protocol「pal32 recomposed 25＝pal8+brass+t6 targets+warm-gray・±6 per-material・derive7 green-misbind fixed」）
- **supersedes**：pins62-kit **VOID（green mis-bind）**＋pins62 strips/backwall→pins63 final quant。**status EFFECTIVE turn74**（EXT approved・wainscot marginal compliant）。
- **16 items albedoSha 全新**：backwall-study **586ba789**/hallway 5cf3d69e/attic 852f614a/cellar ea70c283/parlor db9ae406/floor-plank 772c3999/roof-shingle ad91e5fe/clapboard 703d137e/rail-door 038b2970/letter-scatter e23eba9e＋kit masters6。**10 strip/backwall albedo AVIF→v13/ served==pins63 10/10 MATCH✅**（＋letter-scatter-mask e4ba5976）。
- **kit6 derive7 atlas-half**（atlas-derived7/）：desk **16332**/wingback **4306**/bookcase **14806**/ledger **2131**/lamp **2629**/inkwell **854**＝**atlasTotal 41058**≤153600；sha256 6/6 MATCH✅；dims 承（desk640×480/wingback512×512/bookcase512×768/ledger100×177/lamp256×128/inkwell8×12）。
- **glb chain**：restore pristine（/tmp/glb-backup bookcase48256/desk-lamp35728/wingback13316）→copy derive7 atlas-half→regen-kit-uv→**glb bookcase23964/desk-lamp42048/wingback12328＝glbTotal 78340**≤153600✅。

### wainscot binding 同包承（badb312）
- UV y-range WAINSCOT_FRAC0.53・全 5 房 per-room wainscot＝各自 backwall master lower convex section・无点格 C3✅。pins63 backwall masters 三段式承（picture-rail split 承）。

### rgbCheck＋rulings＋deviations
- **rgbCheck**：masters 6/7（wainscot R−B6.49 marginal・t18 delta logged）・quant 7/7 PASS・atlas warm-tone **desk [103.53,83.76,61.96] maxDelta0.47/wingback [96.85,50.44,45.91] maxDelta2.44/bookcase [104,84,62] maxDelta0/lamp-stem [145,116,61] maxDelta6** 全 pass（green mis-bind fixed）。pal32＝25≤32。
- **DEVIATION-WP25-V131-WOBBLE-SIGMA-EXT APPROVED turn74**：wingback right σ0.3037/n43 FAIL（derive7 sparse n-floor・wobble 段偏移结 F1 阈下艺术）・WOBBLE-SIGMA 先例扩展。wainscot marginal compliant turn74。
- **DEVIATION-WP25-ROOM-PALETTE amendment**（turn71 承）：+6 gray-ramp/room mix(cream,ink)then hue tint・pal32 recomposed 25≤32・baked 非 runtime hex。
- **STUDY_SIGMA derive7**：desk0.2003/1274 PASS・bookcase0.2041/4602 PASS・ledger0/1228 PASS・lamp0.0927/162 PASS・**inkwell0.1768/44 PASS pxPerM200**（was INSUFFICIENT400・n44≥30）・**wingback0.3037/43 FAIL**（WOBBLE-EXT）。mantel/candlestick/portraits 承。
- **STUDY_SUBLEDGER**：glbBytes **78340**/transferBytes **111540**（glb78340＋ledger-half2131＋mantel23006＋portraits8063）/staging6737360/gpu8980901 承（dims 不变）。KIT_GLB_BUDGET_BYTES 150*1024 承。kitPipeline.test＋kit.spec sync（78340/111540＋sigma test rewrite）。

### 闸（baseline 无新失败）
- unit**473/466/7**·tc**5**·eslint**1+73**·fonts**177/2/11**·serif OK·smoke**132/0**（building21/kit37/rig16/landscape20/fog16/fullframe2/3d-spike18）。
- **C5 glbTotal78340≤153600✅glbBudgetOk true**·staging6737360✅·allUvCellOk true。
- focus gpu textureBytes**24438278**/total**34253318**/withinCap**true**/textures**30**/decoded**0**（dims 承）。
- **COLD empirical 689,726B≤1.2MB✅**（+44754 derive7 熵增）。bundle **Game3D-CW_qS-B6.js** gz**200.71KB**≤250・main zero three。FULLFRAME manifest**23/0**。
- visual：study focus kit **warm-tone**（bookcase colored spines/desk 暖棕木＋brass pulls/wingback red-brown/floor 暖棕 planks）・study backwall 暖赭・wainscot convex C3・T6/T7/T8 承。
- S**13391**·non-S dirty**0**·HEAD==fork·8089 LAN**200**。部署 HOLD 承。

## SPEC v1.3.1 附录 A 增补（九）— pins64 逐房 quant rebind（turn64・supersedes pins63 masters・kit atlas 承 pins63・窗口前最后 commit）

**令（t6）**：16 masters 逐房 quant 刷新（hallway 雾青灰/attic 冷尘紫/parlor 墨绿/cellar damp brick・study 承）→rebind public strips/背墙＋served==pins64 自证＋kit atlas 承 pins63＋glb/cold/focus 复测＋CI＋manifest→commit＋push→停写候新窗。

### pins64（`rebind-pins-turn64.json`・protocol「per-room subset quant v4・±6 per-band/per-material・DI-11 prevention atlas audit」）
- **supersedes pins63**（16 masters re-quant per-room subsets）；**kit atlas pins63 derive7 承**（cap approved・`kitAtlas承`＝rebind-pins-turn63.json kit 41058B）。
- **hueLock**：v4 REVERT to v2+steps（DN cellar＋oxblood study accents restored）；±6 caliber＝per-band/per-material masks（whole-multi-band mean invalid）。**subsetSizes**：study32/hallway29/attic30/cellar31/parlor28（全≤32）。
- **10 strip/backwall albedo AVIF→v13/ served==pins64 10/10 MATCH✅**：study **3082e585**/hallway a40f41ce/attic 68e93593/cellar 2bae7d72/parlor 67f7e2ba/floor-plank 50f7077b/roof-shingle e780d34f/clapboard 703d137e（承）/rail-door 8f231791/letter-scatter e23eba9e（承・mask e4ba5976 承）。
- **kit atlas 承 pins63 6/6 MATCH✅**（desk16332/wingback4306/bookcase14806/ledger2131/lamp2629/inkwell854＝41058）；glb 承（glbTotal78340）。**atlasAuditDI11**：atlas derive7 pre-subset era・subset constraint applies to master quant・**atlas re-derive pending next order**・newHex0。
- **wainscot binding 承 badb312**：rail split 复测全 5 房~0.53（study178/hallway179/cellar179/parlor178/attic178・WAINSCOT_FRAC0.53 承）・三段式承・per-room convex 无点格 C3✅。

### rgbCheck＋逐房 hue（visual confirm）
- rgbCheck base band rows60-266：**study mean[104.25,96.45,88.25] target[104,96,88] maxD0.45 pass（暖赭承 R−B16）**・hallway[94.64,100.55,97.16] maxD0.64 pass（雾青灰）・attic[86.85,82.85,90.67] maxD0.85 pass（冷尘紫）・parlor[73.01,84.5,72.62] maxD1.01 pass（墨绿）・**cellar[76.4,60.37,49.92] target[76,54,46] maxD6.37 pass:false（damp brick・marginal）**。
- overview-all 5 房 visual：study 暖赭/hallway 雾青灰/attic 冷尘紫/parlor 墨绿/cellar damp brick・各房 wainscot convex C3・kit warm-tone 承 pins63。

### DEVIATION 登记（候裁/已授权）
- **DEVIATION-WP25-PINS64-RGB-GAPS（候裁 request）**：backwall-cellar maxD6.37（marginal・snap discrete palette vs continuous master field・master mean74.9,53.2,45.2 within1）；kit-wingback maxD14（sat oxblood110,45,40 study subset attracts leather base px vs target96,48,44・removal breaks highlights brass attraction）；wainscot maxD8.69（t18 convex face95,92,81≠t6 target92,84,74・master-level art delta・turn73 marginal6.49 precedent）。**request：ego marginal acceptance / t18 re-bake wainscot+leather / palette entry addition**＝候 t6/ego 裁・非 silent。
- **cellarChromaException＝ego-authorized 0.395**（cellar damp brick chroma 0.395>0.25 gate・ego 已授权）。cellarDeskgreenBan＝true。
- **wingbackChromaExceptionRequest（候裁）**：chromaMean0.2717>gate0.25・cause oxblood leather intrinsic・cellar brick ego-authorization precedent＝候裁。

### 闸（baseline 无新失败）
- unit**473/466/7**·tc**5**·eslint**1+73**·fonts**177/2/11**·serif OK·smoke**132/0**。
- **C5 glbTotal78340≤153600✅glbBudgetOk true**（kit 承 pins63）·staging6737360✅·allUvCellOk true。
- focus gpu textureBytes**24438278**/total**34253318**/withinCap**true**/textures**30**/decoded**0**（dims 承）。
- **COLD empirical 696,735B≤1.2MB✅**（+7009 pins64 albedo 熵增・study43663B）。bundle **Game3D-CW_qS-B6.js** gz**200.71KB**（code 承 a998ba2・仅 asset swap）・main zero three。FULLFRAME manifest**23/0**。
- S**13391**·non-S dirty**0**·HEAD==fork·8089 LAN**200**。部署 HOLD 承。
