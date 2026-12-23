/* WP25-3 — kit contract: pure constants + predicates (no three / no relative
 * imports, so node --test loads it directly). The three-dependent insertion
 * pipeline lives in kitPipeline.ts and re-exports these. */

export const PROP_METRICS = {
  desk: { w: 1.5, h: 0.75, d: 0.8 } /* SPEC v1.2 R9': W/D regen 1.5/0.8 (1.4/0.7 void) */,
  chair: { w: 0.5, h: 0.9, d: 0.5 },
  bookcase: { w: 1.2, h: 2.0, d: 0.35 },
  fireplace: { w: 1.5, h: 1.2, d: 0.4 },
} as const
export type PropId = keyof typeof PROP_METRICS

/* SPEC v1.2 R9' + F1 (VERDICT-F1EXEC-turn61, pins59): the six atlases are the F1
 * deltas-v4 composite re-derive (white-bg halo fix; desk front halo 1730->0).
 * Embedded-atlas glb sum = 154752B (bookcase atlas grew 58838->65444 from the F1
 * alpha-over detail), OVER the original 150KB cap (153600) -> the registered
 * DEVIATION-WP25-GLB-BUDGET-REBIND 160KB cap (163840) holds (154752 <= 163840).
 * Atlas dims unchanged (v1 §12.11), staging decoded stays 6737360. Re-measured on
 * final bytes (R14'); public atlas + glb-embedded == pins59 sha. */
/* SPEC v1.3 ATLAS-BUDGET-V13 (t6 ruling): atlas cap <=300KB (atlasTotal 286167
 * carried, derive5 real-art spatial entropy at v1 frozen dims). glb total gate
 * raised 160->320KB to accommodate glb structure overhead (glbTotal 322444 =
 * embedded atlas 283015 + 39429 geometry/UV/JSON; ledger 3152 separate cutout). */
export const KIT_GLB_BUDGET_BYTES = 320 * 1024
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
  /* green bleed = the BRIGHT saturated green-screen placeholder (g>150) clearly
   * exceeds both red and blue by a margin. Legitimate green props (e.g. the
   * banker-lamp green glass shade ~[60,85,60], g<=92) are NOT placeholder bleed
   * and must not be flagged (DEFECT-WP25-KIT-ALPHA-RECT refinement). */
  return !(g > 150 && g > r + 24 && g > b + 24)
}

/* ==== SIGNOFF-study real era-prop kit (t1c r5 10/10 PASS + supervision
 * convergence). Source: t18 out/kit/study/ledger.json (authoritative sub-ledger).
 * study 4 groups: desk-lamp / wingback-chair / bookcase / mantel. The mantel
 * group shell geometry is t14 PROCEDURAL (glbBytes 0); albedo custody t18.
 * glb x3 = 97,300B <= 150KB; unlit KHR_materials_unlit; secondary MASK +
 * doubleSided + alphaCutoff 0.5, depthWrite engine-side (t14). ==== */

/* Real prop group metrics (metres, Y-up). desk-lamp is the combined desk+lamp
 * cluster (composition top 1.20m per sign-off); wingback/bookcase single shells;
 * mantel shell t14 procedural W1.5 D0.25 H1.2. */
export const STUDY_PROP_METRICS = {
  'desk-lamp': { w: 1.5, h: 1.2, d: 0.8 },
  wingback: { w: 0.75, h: 1.0, d: 0.8 },
  bookcase: { w: 1.2, h: 2.2, d: 0.35 },
  mantel: { w: 1.5, h: 1.2, d: 0.25 },
} as const
export type StudyPropId = keyof typeof STUDY_PROP_METRICS

/* Mantel shell procedural dims (t14 geometry; albedo mantel-wide t18). The
 * mantel-wide albedo silhouetteW 1.5925 covers shell W1.5 -> shelf overhang
 * +6.2% disclosed (<= 8% same-band disclosure gate). */
export const MANTEL_SHELL = { w: 1.5, d: 0.25, h: 1.2 } as const
export const MANTEL_ALBEDO_SIL_W = 1.5925
export const MANTEL_OVERHANG_PCT = 6.2 /* (1.5925-1.5)/1.5*100 ~= 6.17 disclosed */
export const OVERHANG_DISCLOSURE_MAX_PCT = 8

/* R-B silhouette projection registered per item (ledger silhouetteProjectionR_B).
 * silhouetteW/H are METRES (the registered physical silhouette); cutoutBboxPx is
 * the asset-pixel crop. registeredAxis drives the metric re-measure axis. */
export interface StudySilhouette {
  cutoutBboxPx: [number, number]
  silhouetteW: number
  silhouetteH: number
  registeredAxis: 'W' | 'H'
  axisMetricM: number
}
export const STUDY_SILHOUETTE_R_B: Record<string, StudySilhouette> = {
  desk: {
    cutoutBboxPx: [476, 300],
    silhouetteW: 1.19,
    silhouetteH: 0.75,
    registeredAxis: 'H',
    axisMetricM: 0.75,
  },
  'lamp-front': {
    cutoutBboxPx: [151, 180],
    silhouetteW: 0.3775,
    silhouetteH: 0.45,
    registeredAxis: 'H',
    axisMetricM: 0.45,
  },
  'lamp-side': {
    cutoutBboxPx: [104, 180],
    silhouetteW: 0.26,
    silhouetteH: 0.45,
    registeredAxis: 'H',
    axisMetricM: 0.45,
  },
  ledger: {
    cutoutBboxPx: [100, 177],
    silhouetteW: 0.25,
    silhouetteH: 0.4425,
    registeredAxis: 'W',
    axisMetricM: 0.25,
  },
  inkwell: {
    cutoutBboxPx: [16, 24],
    silhouetteW: 0.04,
    silhouetteH: 0.06,
    registeredAxis: 'H',
    axisMetricM: 0.06,
  },
  wingback: {
    cutoutBboxPx: [324, 400],
    silhouetteW: 0.81,
    silhouetteH: 1.0,
    registeredAxis: 'H',
    axisMetricM: 1.0,
  },
  bookcase: {
    cutoutBboxPx: [528, 880],
    silhouetteW: 1.32,
    silhouetteH: 2.2,
    registeredAxis: 'H',
    axisMetricM: 2.2,
  },
  mantel: {
    cutoutBboxPx: [637, 480],
    silhouetteW: 1.5925,
    silhouetteH: 1.2,
    registeredAxis: 'H',
    axisMetricM: 1.2,
  },
  candlestick: {
    cutoutBboxPx: [50, 100],
    silhouetteW: 0.125,
    silhouetteH: 0.25,
    registeredAxis: 'H',
    axisMetricM: 0.25,
  },
  portraits: {
    cutoutBboxPx: [139, 200],
    silhouetteW: 0.3475,
    silhouetteH: 0.5,
    registeredAxis: 'H',
    axisMetricM: 0.5,
  },
}

/* Real study layout (t14 integration placement; glb groups placed as units, the
 * internal node composition is baked in the glb). Mantel group on the fireplace
 * wall; candlestick x2 + over-mantel portraits are mantel-group cutouts. */
export interface StudyPlacement {
  group: StudyPropId
  position: [number, number, number]
  rotationY?: number
}
export const STUDY_KIT_LAYOUT: StudyPlacement[] = [
  /* SPEC v1.3 T8 Z orbit: wall-attached furniture at Z_ORBIT.wallFurniture -1.05;
   * mantel on the back-wall layer Z_ORBIT.backWall -1.80 (values mirror houseLayout
   * Z_ORBIT; kitContract stays import-free for node --test). */
  { group: 'desk-lamp', position: [-1.5, 0, -1.05] },
  { group: 'wingback', position: [-0.3, 0, 0.3] },
  /* SPEC v1.1 §14 A2: bookcase against the LEFT wall, x = -ROOM_W/2 + D/2 =
   * -3.00 + 0.175 = -2.825; rotated +90deg so its back (-Z local) faces the left
   * wall (-X) and the shelf front (+Z local, books) faces into the room (+X).
   * Instanced bookSpines + contact disc are children of the group (rotate along). */
  { group: 'bookcase', position: [-2.825, 0, -1.05], rotationY: Math.PI / 2 },
  { group: 'mantel', position: [0.4, 0, -1.8] },
]

/* Mantel-group secondary cutouts (no glb; t14 procedural shell + t18 albedo).
 * silhouette key -> STUDY_SILHOUETTE_R_B; asset prefix under kit-study/. */
export interface MantelCutout {
  silhouette: string
  asset: string
  heightM: number
  /** offset relative to the mantel group origin. */
  offset: [number, number, number]
  instances?: number
}
export const MANTEL_GROUP_CUTOUTS: MantelCutout[] = [
  { silhouette: 'mantel', asset: 'v9-mantel-wide', heightM: 1.2, offset: [0, 0, 0.13] },
  {
    silhouette: 'portraits',
    asset: 'v9-obj-portraits-reink',
    heightM: 0.5,
    offset: [0, 1.45, 0.13],
  },
]

/* Declared sub-ledger (t18 ledger.json authoritative; integrated into the global
 * budget: assets <=940KB / chunk <=250KB gz / GPU <=60MB / staging limit). */
export const STUDY_SUBLEDGER = {
  /* WP25-10 ①② true-3D correction: shells carry per-face atlas UV + half-res
   * atlas baseColorTexture (regen-kit-uv.mjs); desk-top secondary cutouts retired
   * (stray paper removed), mantel wall-cutout whitelist retained. */
  /* SPEC v1.2 R9' rebind (lane v1 half-res atlas + desk 1.5/0.8 regen + brass
   * base/stem bake, brass palUnique 2): re-measured on final bytes. glbBytes = sum of the 3 glb;
   * transferBytes = glb + ledger-half + mantel/portrait cutouts (cold overview);
   * decodedAlbedoStaging = study-kit resident albedo+mask decoded (group traverse
   * map+alphaMap); gpuTextureResident = decodedAlbedoStaging x 1.333.
   * pins58 (WINGBACK-PIN-UPDATE c2d4b914 512x512): staging 5950928->6737360
   * (+786432 = 512^2-256^2 x4). pins59 (F1 deltas-v4 composite, white-bg fix):
   * dims unchanged so staging stays 6737360; glb 150224->154752 (bookcase atlas
   * +6606 detail), transfer 186262->190751 (glb + ledger-half 4969->4930).
   * pins61 (derive5 bake-v13 real-art masters, ATLAS-BUDGET-V13): dims unchanged
   * so staging stays 6737360; glb 154752->322444 (bookcase 126589/desk 78825/
   * wingback 69322 atlas entropy), transfer 190751->356665 (glb + ledger-half
   * 4930->3152 + mantel 23006 + portraits 8063). */
  glbBytes: 322444,
  transferBytes: 356665,
  decodedAlbedoStaging: 6737360,
  gpuTextureResident: 8980901,
} as const

/* Per-item sigma (ink density) final-bytes reruns; inkwell PASS-by-exemption. */
export const STUDY_SIGMA: Record<
  string,
  { ratio: number; n: number; status: string; pxPerM: number }
> = {
  desk: { ratio: 0.2355, n: 266, status: 'PASS', pxPerM: 200 },
  'lamp-front': { ratio: 0.23, n: 238, status: 'PASS', pxPerM: 200 },
  'lamp-side': { ratio: 0.2391, n: 132, status: 'PASS', pxPerM: 200 },
  ledger: { ratio: 0.1987, n: 834, status: 'PASS', pxPerM: 400 },
  inkwell: { ratio: 0.2284, n: 24, status: 'INSUFFICIENT', pxPerM: 400 },
  wingback: { ratio: 0.2492, n: 495, status: 'PASS', pxPerM: 200 },
  bookcase: { ratio: 0.2153, n: 3907, status: 'PASS', pxPerM: 200 },
  mantel: { ratio: 0.2095, n: 565, status: 'PASS', pxPerM: 200 },
  candlestick: { ratio: 0.1375, n: 88, status: 'PASS', pxPerM: 200 },
  portraits: { ratio: 0.2466, n: 327, status: 'PASS', pxPerM: 200 },
}

/* Deviations registered per item (carry into the global ledger). */
export const STUDY_DEVIATIONS = {
  'DEVIATION-WP25-ART-RES':
    'R-C approved: kit textures 200px/m MVP <=32-color pal8 (400px/m albedo masters retained); chars 400px/m; green placeholder REPLACED by edge-extend opaque color under alpha0 (mip-safe).',
  'DEVIATION-WP25-SIGMA-MICRO':
    'R-A(ii) inkwell H<20px micro-band exemption APPROVED: @200 H13 n16 ratio 0.1925 / @400 H26 n24 ratio 0.2284; PASS-by-exemption (dual evidence on final bytes + visual style QA).',
  'DEVIATION-WP25-ATLAS-BUDGET-V13':
    't6 ruling APPROVED: atlas cap raised <=300KB (atlasTotal 286167 carried; derive5 real-art spatial entropy wobble/spine-tilt/selective-edges at v1 frozen atlas dims; procedural derive4 fit 120274 but real-art cannot). glb total gate 160->320KB accommodates glb structure overhead (glbTotal 322444 = embedded atlas 283015 + 39429 geometry/UV/JSON; ledger 3152 separate cutout). staging/texture sub-cap <=36MiB carried.',
  'DEVIATION-WP25-DERIVE5-DESKTOP':
    't6 art-concession APPROVED: desk-top sigma ratio 0.3152 / n33 FAIL (native 200 n15 INSUFFICIENT -> x2 sparse n-floor); root cause wobble segment-offset joints (F1 sub-threshold art feature); 25/26 faces PASS. No silent gate change.',
} as const

/* glb group asset URLs (the 3 signed glb). */
export const STUDY_GLB_URLS: Record<Exclude<StudyPropId, 'mantel'>, string> = {
  'desk-lamp': '/diorama/kit-study/desk-lamp.glb',
  wingback: '/diorama/kit-study/wingback-chair.glb',
  bookcase: '/diorama/kit-study/bookcase.glb',
}

/* DEFECT-WP25-KIT-ALPHA-RECT fix: the glb-embedded secondary front planes carry
 * an OPAQUE albedo (no alpha channel) and no alphaMap was bound, so alphaTest was
 * ineffective and the full rectangle (maroon/brown patch) rendered. Bind the t18
 * SIGNOFF mask AVIF as alphaMap (silhouette crop) so alphaTest 0.5 cuts the
 * rectangle -> black-background see-through. alphaTest 0.5 / transparent:false /
 * depthWrite:true inherited (secondaryCutoutConfig). Node name -> mask asset +
 * silhouette key (STUDY_SILHOUETTE_R_B cutoutBboxPx drives the crop). */
export const STUDY_SECONDARY_MASKS: Record<string, { asset: string; silhouette: string }> = {
  'partner-desk-front': { asset: 'v9-desk-nolamp', silhouette: 'desk' },
  'banker-lamp-front': { asset: 'v8-prop-banker-lamp-front-v2', silhouette: 'lamp-front' },
  'banker-lamp-side': { asset: 'v9-lamp-side-reink-reink', silhouette: 'lamp-side' },
  'inkwell-front': { asset: 'v9-obj-inkwell-reink', silhouette: 'inkwell' },
  'wingback-front': { asset: 'v9-wingback-gen', silhouette: 'wingback' },
  'bookcase-front': { asset: 'v4-obj-bookcase', silhouette: 'bookcase' },
}

/* Mantel overhang disclosure gate: albedo silhouetteW covers shell W within the
 * same-band <=8% disclosure. */
export function mantelOverhangOk(albedoSilW: number, shellW: number): boolean {
  const pct = ((albedoSilW - shellW) / shellW) * 100
  return pct >= 0 && pct <= OVERHANG_DISCLOSURE_MAX_PCT + 1e-9
}
