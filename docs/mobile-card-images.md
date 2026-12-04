# 卡图 DPR/srcset 管线调查（P4 项 1）

结论先行：**上游卡图管线是"每卡单一尺寸 AVIF"，不存在尺寸变体路径规则；本次不添加假 srcset**（方案 §4 P4 项 1 的裁剪分支）。以下为调查证据与建议，供后续在资产管线侧实施。

## 1. 现有管线（证据均已核实）

### URL 形态（frontend/src/arkham/helpers.ts）

- `cardImgPath(art)`（helpers.ts:256–277）→ `cards/<art>.avif`；homebrew 卡 → `homebrew/<campaign>/cards/<code>.avif`。
- `cardImg(art)` = `imgsrc(cardImgPath(art))`（helpers.ts:279–281）。
- `imgsrc(src)`（helpers.ts:181–213）→ `{assetHost}/img/arkham/[<lang>/]<path>`：
  - `assetHost` 生产为 `https://assets.arkhamhorror.app`（helpers.ts `baseUrl`，`stores/site_settings.ts` 可由后端下发覆盖）；
  - 本地化图按 `src/digests/<lang>.json` 清单 + 可抓取标记决定是否走 `<lang>/` 子目录，失败回退英文（`installLocalizedImageFallback`，helpers.ts:101–131）。
- 卡面 `<img>`：`Card.vue:263–277` 仅 `:src="image"`，**无 srcset/sizes**；地点卡 `Location.vue`、放大预览 `CardOverlay.vue`/`MobileCardSheet.vue` 同源。

### 资产生成侧（经 jsDelivr 取 upstream @7f1e094 到 /tmp 查看，不入仓库）

- `scripts/watermark-cards.sh`：master → 水印 + **短边上限 940px**（`CAP=940`）→ 单一 AVIF（`QUALITY=50`）。每卡只产出一个文件，无 `-small`/`@2x`/宽度目录等变体。
- `frontend/scripts/digest.cjs`：本地化清单按 `cards/*.avif` 单文件枚举，无变体维度。
- `frontend/scripts/slim-cards.cjs`：是**卡牌 JSON 数据**瘦身（ArkhamDB 导出裁剪 + gz/br 预压缩），与图片无关——方案原文"cardImg/slim-cards 管线"中 slim-cards 不构成图片变体来源。
- `mini-cards/` 目录是**另一种卡牌类型**（concealed mini 卡背，`.jpg`，见 `types/ConcealedCard.ts:44–56`），不是常规卡面的尺寸变体。

### 线上探测（assets.arkhamhorror.app，HEAD/GET 实测）

| URL | 结果 |
|---|---|
| `/img/arkham/cards/01001.avif` | **200**，36,287 字节 |
| `/img/arkham/cards/01001-small.avif` | 404 |
| `/img/arkham/cards/small/01001.avif` | 404 |
| `/img/arkham/cards/01001@2x.avif` | 404 |
| `/img/arkham/cards/01001-2x.avif` | 404 |

全前端源码 `grep srcset` 仅命中 helpers.ts:125（本地化回退时**清除** srcset 的防御代码）——无任何消费端使用变体。

## 2. 为什么不做假 srcset

没有变体文件时，`srcset` 只能指向同一 URL 或 404：前者无收益，后者让浏览器在 DPR 选择时踩回退链，破坏现有 `data-fallback-chain`/本地化回退语义。按任务指令改为留档建议。

## 3. 建议（资产管线侧实施，前端随后接线）

1. **变体生成**：在 `watermark-cards.sh` 同一 magick 流程中追加短边档位（建议 **360px / 720px** 两档，AVIF 同质量）：
   - 棋盘缩略卡宽 72px（P0 后）：DPR2 需 144px、DPR3 需 216px → 360px 档足够；
   - 手牌条 96–120px：DPR3 需 360px → 360px 档覆盖；
   - 放大预览/底部抽屉 ≥300px 宽：DPR2 需 600px → 720px 档覆盖；
   - 原 940px 档保留为预览 DPR3 与桌面大图。
   路径规则建议 `cards/w360/<code>.avif`、`cards/w720/<code>.avif`（目录式，避免与现有 `-b`/`a` 后缀语义冲突）。
2. **清单与回退**：`digest.cjs` 增加变体目录枚举；`imgsrc` 派生 `cardImgSrcset(art)` 输出候选列表，**保持现有回退链语义**（本地化失败回退英文时清除 srcset 的机制已存在，helpers.ts:125）。
3. **消费端**：`Card.vue`/`Location.vue` 卡面 `<img>` 加 `srcset` + `sizes`（棋盘卡 `sizes` 按 `--card-width` 实际渲染宽声明；预览按视口），桌面 URL 语义不变。
4. **收益估算**：01001.avif（940px 档）36KB；360px 档预计 ≈6–10KB。一屏棋盘 ~20–40 张卡图可从 ~1MB 级降到 ~0.2–0.4MB，支撑方案 §3.5"手机首屏图片传输 ≤1.5MB"。
5. **受阻原因（本次不做）**：master 卡图与水印/资产脚本不在本部分克隆磁盘上，资产主机（S3/CloudFront）发布流程属上游运维范畴，前端 fork 无法单独落地变体文件。