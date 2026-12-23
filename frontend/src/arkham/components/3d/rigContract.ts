/* WP25-4 — paper-doll rig contract (pure data + math, no three / no relative
 * imports so node --test loads it directly).
 *
 * Roland v6 part-split rig, supervision sign-off SO-2026-12-21-C (VERDICT-01001-
 * v6 PASS). Source of truth: t18 out/raw/chars-roland-proc.json (version=v6) +
 * F1/F2 approvals:
 *   F1 DEVIATION-CHAR-ACCEPT-02: groundPivotNative = [508,1511] (v6 PADDED frame);
 *      A24-3D feet==floorY consumes the padded-frame pivot.
 *   F2: charHeightPx=680 / charTopScaled=18; runtime 680px -> 1.70m (400px/m).
 *      FORBID 698 -> 1.745m (canvas 698 = 680 + 18 headroom).
 *
 * Rig declaration (supervisor): torso BREATH-ONLY; armR LOCKED; armL + head SWAY
 * +/-2.5deg; legs static base. Asset cutouts are at the SCALED resolution (the
 * cutout PNG dims equal proc `scaled` exactly), so plane metric dims = scaled/400
 * with no aspect stretch.
 */

export const PX_PER_M = 400 /* 680px / 1.70m */
export const CHAR_HEIGHT_PX = 680
export const CHAR_TOP_SCALED = 18
export const ANATOMY_HEIGHT_M = 1.7
export const GLOBAL_SCALE = 0.46196
export const GROUND_PIVOT_NATIVE: readonly [number, number] = [508, 1511]
export const CANVAS_SCALED: readonly [number, number] = [527, 698]
export const SWAY_MAX_DEG = 2.5
export const METRIC_TOLERANCE = 0.02

export type LayerName = 'legs' | 'torso' | 'armL' | 'armR' | 'head'
export type RigMotion = 'static' | 'breath' | 'sway' | 'locked'

/* Per-character rig metric config (Roland v6 / ghoul v6r6 share the construction
 * math; both are 400px/m). Default config keeps Roland calls unchanged. */
export interface RigConfig {
  groundPivotNative: readonly [number, number]
  globalScale: number
  pxPerM: number
  charHeightPx: number
}
export const ROLAND_CONFIG: RigConfig = {
  groundPivotNative: GROUND_PIVOT_NATIVE,
  globalScale: GLOBAL_SCALE,
  pxPerM: PX_PER_M,
  charHeightPx: CHAR_HEIGHT_PX,
}

export interface RigLayer {
  name: LayerName
  z: number
  /** cutout asset pixel dims == proc scaled (design px). */
  scaled: [number, number]
  /** layer top-left in the scaled canvas. */
  offsetScaled: [number, number]
  /** rotation pivot within the scaled layer (from its top-left). */
  pivotScaledInLayer: [number, number]
  pivotNative: [number, number]
  nativeBbox: [number, number, number, number]
  cornersAlpha: [number, number, number, number]
  decodedBytes: number
  motion: RigMotion
}

/* v6 proc layers + supervisor rig motion declaration. */
export const ROLAND_V6_LAYERS: RigLayer[] = [
  {
    name: 'legs',
    z: 1,
    scaled: [197, 356],
    offsetScaled: [176, 342],
    pivotScaledInLayer: [82, -46],
    pivotNative: [560, 640],
    nativeBbox: [382, 740, 808, 1512],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 280528,
    motion: 'static',
  },
  {
    name: 'torso',
    z: 2,
    scaled: [202, 504],
    offsetScaled: [158, 18],
    pivotScaledInLayer: [100, 277],
    pivotNative: [560, 640],
    nativeBbox: [343, 40, 779, 1130],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 407232,
    motion: 'breath',
  },
  {
    name: 'armL',
    z: 3,
    scaled: [101, 291],
    offsetScaled: [151, 150],
    pivotScaledInLayer: [30, 7],
    pivotNative: [390, 340],
    nativeBbox: [326, 325, 545, 955],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 117564,
    motion: 'sway',
  },
  {
    name: 'armR',
    z: 4,
    scaled: [66, 157],
    offsetScaled: [296, 134],
    pivotScaledInLayer: [9, 13],
    pivotNative: [660, 320],
    nativeBbox: [641, 291, 784, 630],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 41448,
    motion: 'locked',
  },
  {
    name: 'head',
    z: 5,
    scaled: [144, 144],
    offsetScaled: [189, 18],
    pivotScaledInLayer: [84, 125],
    pivotNative: [590, 310],
    nativeBbox: [409, 40, 720, 350],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 82944,
    motion: 'sway',
  },
]

/* Ground pivot in scaled canvas coords (padded frame, F1). */
export function groundPivotScaled(cfg: RigConfig = ROLAND_CONFIG): [number, number] {
  return [cfg.groundPivotNative[0] * cfg.globalScale, cfg.groundPivotNative[1] * cfg.globalScale]
}

/* Metric plane dims (metres) for a layer — asset is at scaled resolution. */
export function layerMetricSize(
  layer: RigLayer,
  cfg: RigConfig = ROLAND_CONFIG,
): { w: number; h: number } {
  return { w: layer.scaled[0] / cfg.pxPerM, h: layer.scaled[1] / cfg.pxPerM }
}

/* Layer centre in world space (Y-up, feet y=0, ground pivot x=0). */
export function layerWorldCenter(
  layer: RigLayer,
  cfg: RigConfig = ROLAND_CONFIG,
): [number, number] {
  const [gx, gy] = groundPivotScaled(cfg)
  const cx = layer.offsetScaled[0] + layer.scaled[0] / 2
  const cy = layer.offsetScaled[1] + layer.scaled[1] / 2
  return [(cx - gx) / cfg.pxPerM, (gy - cy) / cfg.pxPerM]
}

/* Rotation pivot in world space (the Object3D pivot origin). */
export function layerWorldPivot(layer: RigLayer, cfg: RigConfig = ROLAND_CONFIG): [number, number] {
  const [gx, gy] = groundPivotScaled(cfg)
  const px = layer.offsetScaled[0] + layer.pivotScaledInLayer[0]
  const py = layer.offsetScaled[1] + layer.pivotScaledInLayer[1]
  return [(px - gx) / cfg.pxPerM, (gy - py) / cfg.pxPerM]
}

/* Plane centre relative to its pivot Object3D (so rotation is about the pivot). */
export function layerPlaneOffset(
  layer: RigLayer,
  cfg: RigConfig = ROLAND_CONFIG,
): [number, number] {
  const [cx, cy] = layerWorldCenter(layer, cfg)
  const [px, py] = layerWorldPivot(layer, cfg)
  return [cx - px, cy - py]
}

/* Character full height in metres from the declared charHeightPx. */
export function characterHeightM(cfg: RigConfig = ROLAND_CONFIG): number {
  return cfg.charHeightPx / cfg.pxPerM
}

export function withinMetricTolerance(target: number, measured: number): boolean {
  return Math.abs(measured - target) / target <= METRIC_TOLERANCE + 1e-9
}

/* Sway angle clamped to the asset-safe +/-2.5deg margin (G4). */
export function clampSway(deg: number): number {
  return Math.max(-SWAY_MAX_DEG, Math.min(SWAY_MAX_DEG, deg))
}

/* A18-3D: every layer's four corners must be alpha 0 (asset QA). */
export function cornersAllZero(layer: RigLayer): boolean {
  return layer.cornersAlpha.every((a) => a === 0)
}

/* Total decoded bytes for the resident doll (separate from GPU ledger). */
export function dollDecodedBytes(layers: RigLayer[] = ROLAND_V6_LAYERS): number {
  return layers.reduce((s, l) => s + l.decodedBytes, 0)
}

/* Ghoul Priest v6r6 — t1b VERDICT-01116-v6r6 lane PASS + supervision convergence
 * SIGNOFF-CHAR-01116-v6r6 (final sign pending ego 3D frameEnemy visual). Source:
 * t18 out/raw/chars-ghoul-proc.json (version=v6r6). WHITEWEDGE fix: whiteOpaque
 * 5889px -> 8px (identity/ink highlights preserved); robe right-edge/staff gap is
 * correct see-through to the dark background (G1 1.0 / restVsSourceXor 2px).
 * Geometry IDENTICAL to v6r5 (asset pixels only re-cut). Anatomical 1.90m/760px
 * registered (400px/m); hunched RENDER
 * height bbox 753px -> 1.8825m (staff-tip-inclusive), bodyRenderH 702 (bodyTop 85),
 * poseReduction 702/760 = 0.9237; groundPivotNative [536,1524] (ACCEPT-03 padded
 * frame). Rig motion: legs static / torso BREATH-ONLY / armL+head SWAY +/-2.5deg /
 * armR LOCKED (antler staff planted). A13-3D +-2% against the DECLARED render
 * height 1.8825m. Asset cutouts at SCALED resolution (== proc scaled). */
export const GHOUL_ANATOMY_HEIGHT_M = 1.9
export const GHOUL_ANATOMY_HEIGHT_PX = 760
export const GHOUL_GLOBAL_SCALE = 0.5163
export const GHOUL_GROUND_PIVOT_NATIVE: readonly [number, number] = [536, 1524]
export const GHOUL_CANVAS_SCALED: readonly [number, number] = [589, 791]
export const GHOUL_CHAR_HEIGHT_PX = 753 /* bboxRenderH, staff-tip-inclusive */
export const GHOUL_CHAR_TOP_SCALED = 34
export const GHOUL_BODY_RENDER_H = 702
export const GHOUL_BODY_TOP_SCALED = 85
export const GHOUL_RENDER_HEIGHT_M = 1.8825 /* 753px / 400 */
export const GHOUL_POSE_REDUCTION = 0.9237 /* bodyRenderH 702 / 760 */
export const GHOUL_CONFIG: RigConfig = {
  groundPivotNative: GHOUL_GROUND_PIVOT_NATIVE,
  globalScale: GHOUL_GLOBAL_SCALE,
  pxPerM: PX_PER_M,
  charHeightPx: GHOUL_CHAR_HEIGHT_PX,
}

export const GHOUL_V6R6_LAYERS: RigLayer[] = [
  {
    name: 'legs',
    z: 1,
    scaled: [434, 374],
    offsetScaled: [54, 413],
    pivotScaledInLayer: [215, -21],
    pivotNative: [520, 760],
    nativeBbox: [104, 800, 946, 1525],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 649264,
    motion: 'static',
  },
  {
    name: 'torso',
    z: 2,
    scaled: [378, 524],
    offsetScaled: [55, 85],
    pivotScaledInLayer: [213, 308],
    pivotNative: [520, 760],
    nativeBbox: [107, 164, 838, 1180],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 792288,
    motion: 'breath',
  },
  {
    name: 'armL',
    z: 3,
    scaled: [234, 586],
    offsetScaled: [55, 85],
    pivotScaledInLayer: [115, 101],
    pivotNative: [330, 360],
    nativeBbox: [107, 164, 560, 1300],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 548496,
    motion: 'sway',
  },
  {
    name: 'armR',
    z: 4,
    scaled: [199, 752],
    offsetScaled: [358, 34],
    pivotScaledInLayer: [35, 214],
    pivotNative: [760, 480],
    nativeBbox: [693, 66, 1078, 1522],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 598592,
    motion: 'locked',
  },
  {
    name: 'head',
    z: 5,
    scaled: [227, 290],
    offsetScaled: [196, 82],
    pivotScaledInLayer: [134, 238],
    pivotNative: [640, 620],
    nativeBbox: [380, 164, 820, 720],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 263320,
    motion: 'sway',
  },
]

/* Backward-compatible alias for the prior placeholder render-height anchor. */
export const GHOUL_PLACEHOLDER_RENDER_HEIGHT_M = GHOUL_RENDER_HEIGHT_M

/* Lita Chantler five-layer rig (VERDICT-01117-v6r3 PASS + REPORT-54 t18
 * full-chain confirmation; lane-edit-v4 pinned bytes, t1b VERDICT-01117-v6r4
 * supplemental PASS / SC-15 zero-regression, public/diorama/chars/01117/).
 * v3 integration (R11): armR sway restored +/-2.5deg; armR plane spans the
 * padded 79x263 texture. v4 rebind (t1b v3-source-fix SO-AU): masks are binary
 * lossless from the source (byte-identical to the R11 re-derive) and the pinned
 * layerPlacement.armR carries the padded scaled [79,263] dims — both former
 * deviations (LITA-V3-MASK-LOSSY / LITA-V3-ARMR-GEOM) RESOLVED & RETIRED.
 * Metric config from the lane proc: 400px/m, ground pivot [557,1510], declared
 * render height 706px/400 = 1.765m (anatomical 1.65m, poseReduction 1.0). Motion:
 * legs static / torso breath / armL+armR+head sway (lita armR SWAYS, unlike
 * Roland/ghoul armR LOCKED); torch+flame rigid on armL (D5). */
export const LITA_RENDER_HEIGHT_M = 1.765 /* 706px / 400 */

export const LITA_CONFIG: RigConfig = {
  groundPivotNative: [557, 1510],
  globalScale: 0.48673,
  pxPerM: PX_PER_M,
  charHeightPx: 706,
}

export const LITA_V6R3_LAYERS: RigLayer[] = [
  {
    name: 'legs',
    z: 1,
    scaled: [302, 187],
    offsetScaled: [142, 550],
    pivotScaledInLayer: [135, -234],
    pivotNative: [570, 650],
    nativeBbox: [296, 1134, 909, 1510],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 225896,
    motion: 'static',
  },
  {
    name: 'torso',
    z: 2,
    scaled: [327, 620],
    offsetScaled: [115, 29],
    pivotScaledInLayer: [163, 287],
    pivotNative: [570, 650],
    nativeBbox: [236, 60, 909, 1334],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 810960,
    motion: 'breath',
  },
  {
    name: 'armL',
    z: 3,
    scaled: [143, 327],
    offsetScaled: [104, 22],
    pivotScaledInLayer: [105, 170],
    pivotNative: [429, 395],
    nativeBbox: [236, 60, 505, 715],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 170772,
    motion: 'sway',
  },
  {
    name: 'armR',
    z: 4,
    /* lane-edit-v3: armR cutout carries a transparent sway pad (content bbox
     * [11,2,68,261] in a 79x263 frame = pad L11/T2/R11/B2). The plane spans the
     * FULL padded texture so the +/-2.5deg sway (R11) has rotation headroom;
     * offset/pivot shift by the pad so the content + world pivot [352,199]
     * (pivotNative [724,409]) stay anchored exactly as v6r3. The pinned
     * manifest layerPlacement still labels the stale content bbox [58,260]
     * (DEVIATION-WP25-LITA-V3-ARMR-GEOM, reported to t6/t1b). */
    scaled: [79, 263],
    offsetScaled: [327, 189],
    pivotScaledInLayer: [25, 10],
    pivotNative: [724, 409],
    nativeBbox: [672, 388, 834, 929],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 83108,
    motion: 'sway',
  },
  {
    name: 'head',
    z: 5,
    scaled: [190, 204],
    offsetScaled: [184, 31],
    pivotScaledInLayer: [103, 152],
    pivotNative: [590, 375],
    nativeBbox: [380, 71, 766, 480],
    cornersAlpha: [0, 0, 0, 0],
    decodedBytes: 155040,
    motion: 'sway',
  },
]
