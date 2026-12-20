/* WP25-3 — kit contract: pure constants + predicates (no three / no relative
 * imports, so node --test loads it directly). The three-dependent insertion
 * pipeline lives in kitPipeline.ts and re-exports these. */

export const PROP_METRICS = {
  desk: { w: 1.4, h: 0.75, d: 0.7 },
  chair: { w: 0.5, h: 0.9, d: 0.5 },
  bookcase: { w: 1.2, h: 2.0, d: 0.35 },
  fireplace: { w: 1.5, h: 1.2, d: 0.4 },
} as const
export type PropId = keyof typeof PROP_METRICS

export const KIT_GLB_BUDGET_BYTES = 150 * 1024
export const STAGGER_MAX_MS = 50
export const STAGGER_STEP_MS = 16 /* <= 50ms gap between successive inserts */
export const METRIC_TOLERANCE = 0.02 /* +-2% */

export type KitRoomState = 'revealed' | 'unrevealed-in-play' | 'set-aside'

export interface KitPlacement {
  prop: PropId
  position: [number, number, number]
  rotationY?: number
  instances?: number
}

/* Placeholder study manifest (real layout from t18 sign-off list later). */
export const STUDY_KIT_MANIFEST: KitPlacement[] = [
  { prop: 'desk', position: [-1.6, 0, -1.0] },
  { prop: 'chair', position: [-1.6, 0, -0.2], instances: 2 },
  { prop: 'bookcase', position: [2.2, 0, -1.6] },
  { prop: 'fireplace', position: [0.4, 0, -1.8] },
]

/* A1 revealed gate: only a revealed room receives props. */
export function revealedGated(state: KitRoomState): boolean {
  return state === 'revealed'
}

export function staggerDelay(i: number): number {
  return i * STAGGER_STEP_MS
}
export function staggerGapMs(): number {
  return STAGGER_STEP_MS
}

export function metricScale(target: number, measured: number): number {
  if (measured <= 0) return 1
  return target / measured
}

export function withinMetricTolerance(target: number, measured: number): boolean {
  /* +1e-9 absorbs float noise at the exact +-2% boundary (0.04/2.0 rounds just
   * above 0.02); the physical tolerance is unchanged. */
  return Math.abs(measured - target) / target <= METRIC_TOLERANCE + 1e-9
}

/* Secondary flat prop material discipline: hard cutout via alphaMap + alphaTest,
 * no transparent-sorting pass (same as the paper-doll). depthWrite:true is the
 * declared contract (R-B handover: assertion-checked, not assumed). */
export function secondaryCutoutConfig() {
  return { alphaTest: 0.5, transparent: false, depthWrite: true }
}

/* ---- R-B: aspect-correct silhouette geometry + UV (no anisotropic stretch) ----
 * The secondary plane geometry is driven by the t18-registered silhouette bbox
 * (silhouetteW/H), NOT a forced square nor the raw padded alpha bbox. The UV maps
 * the silhouette crop aspect-correctly so the prop is never stretched. The +-2%
 * metric re-measure is taken on the silhouette projection (plane height). */
export interface SecondarySilhouette {
  /** silhouette width in asset pixels (t18 manifest re-registration). */
  silhouetteW: number
  /** silhouette height in asset pixels (t18 manifest re-registration). */
  silhouetteH: number
}

export function silhouettePlaneMetrics(s: SecondarySilhouette, heightM: number) {
  const aspect = s.silhouetteW / s.silhouetteH
  return { widthM: heightM * aspect, heightM, aspect }
}

/* +-2% re-measure on the silhouette projection height (same tolerance as props). */
export function silhouetteProjectionOk(targetH: number, measuredH: number): boolean {
  return withinMetricTolerance(targetH, measuredH)
}

/* Aspect-correct UV: the UV sub-rect aspect must match the geometry aspect within
 * 2% so there is no anisotropic stretch. Full 0..1 UV on a silhouette crop whose
 * aspect equals the geometry aspect is trivially correct. */
export function uvAspectCorrect(uvW: number, uvH: number, geoW: number, geoH: number): boolean {
  if (uvH <= 0 || geoH <= 0) return false
  const uvAspect = uvW / uvH
  const geoAspect = geoW / geoH
  return Math.abs(uvAspect - geoAspect) / geoAspect <= METRIC_TOLERANCE + 1e-9
}

/* A4 green-bleed guard: a cutout edge pixel is "green-bleeding" when green is
 * anomalously dominant over red+blue at a semi-transparent mip edge (the classic
 * premul / edge-extend artefact on a green placeholder). Returns true if the
 * sampled edge rgb is NOT green-dominant bleed. */
export function edgeNotGreenBleed(r: number, g: number, b: number): boolean {
  /* green bleed = green clearly exceeds both red and blue by a margin. */
  return !(g > r + 24 && g > b + 24)
}
