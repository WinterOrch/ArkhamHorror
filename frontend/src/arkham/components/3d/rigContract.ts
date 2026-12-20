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
export function groundPivotScaled(): [number, number] {
  return [GROUND_PIVOT_NATIVE[0] * GLOBAL_SCALE, GROUND_PIVOT_NATIVE[1] * GLOBAL_SCALE]
}

/* Metric plane dims (metres) for a layer — asset is at scaled resolution. */
export function layerMetricSize(layer: RigLayer): { w: number; h: number } {
  return { w: layer.scaled[0] / PX_PER_M, h: layer.scaled[1] / PX_PER_M }
}

/* Layer centre in world space (Y-up, feet y=0, ground pivot x=0). */
export function layerWorldCenter(layer: RigLayer): [number, number] {
  const [gx, gy] = groundPivotScaled()
  const cx = layer.offsetScaled[0] + layer.scaled[0] / 2
  const cy = layer.offsetScaled[1] + layer.scaled[1] / 2
  return [(cx - gx) / PX_PER_M, (gy - cy) / PX_PER_M]
}

/* Rotation pivot in world space (the Object3D pivot origin). */
export function layerWorldPivot(layer: RigLayer): [number, number] {
  const [gx, gy] = groundPivotScaled()
  const px = layer.offsetScaled[0] + layer.pivotScaledInLayer[0]
  const py = layer.offsetScaled[1] + layer.pivotScaledInLayer[1]
  return [(px - gx) / PX_PER_M, (gy - py) / PX_PER_M]
}

/* Plane centre relative to its pivot Object3D (so rotation is about the pivot). */
export function layerPlaneOffset(layer: RigLayer): [number, number] {
  const [cx, cy] = layerWorldCenter(layer)
  const [px, py] = layerWorldPivot(layer)
  return [cx - px, cy - py]
}

/* Character full height in metres from the declared 680px (F2, forbid 698). */
export function characterHeightM(): number {
  return CHAR_HEIGHT_PX / PX_PER_M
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

/* Enemy (ghoul) placeholder declaration. Real ghoul v6 awaits t1b VERDICT +
 * supervision convergence (FEATURE-BRIEF-01116 G8 final): anatomical height
 * 1.90m registered, hunched RENDER height declared bbox with explicit pose
 * reduction factor, pivot at feet; A13-3D +-2% against the DECLARED render
 * height. Placeholder uses a single plane until the signed-off parts land. */
export const GHOUL_ANATOMY_HEIGHT_M = 1.9
export const GHOUL_PLACEHOLDER_RENDER_HEIGHT_M = 1.8825 /* hunched declaration */
export const GHOUL_POSE_REDUCTION = GHOUL_PLACEHOLDER_RENDER_HEIGHT_M / GHOUL_ANATOMY_HEIGHT_M
