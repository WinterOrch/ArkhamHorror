/* WP25-3 — kit pipeline pure-function anchors (metric / revealed gate / stagger /
 * instancing budget / secondary cutout discipline). Pure TS, imported directly. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PROP_METRICS,
  KIT_GLB_BUDGET_BYTES,
  STAGGER_MAX_MS,
  METRIC_TOLERANCE,
  STUDY_KIT_MANIFEST,
  revealedGated,
  staggerDelay,
  staggerGapMs,
  metricScale,
  withinMetricTolerance,
  secondaryCutoutConfig,
  silhouettePlaneMetrics,
  silhouetteProjectionOk,
  uvAspectCorrect,
  edgeNotGreenBleed,
  STUDY_PROP_METRICS,
  STUDY_SILHOUETTE_R_B,
  STUDY_SUBLEDGER,
  STUDY_SIGMA,
  STUDY_DEVIATIONS,
  MANTEL_SHELL,
  MANTEL_ALBEDO_SIL_W,
  MANTEL_OVERHANG_PCT,
  OVERHANG_DISCLOSURE_MAX_PCT,
  mantelOverhangOk,
} from '../src/arkham/components/3d/kitContract.ts'

test('A1 revealed gate: only revealed rooms receive props', () => {
  assert.equal(revealedGated('revealed'), true)
  assert.equal(revealedGated('unrevealed-in-play'), false)
  assert.equal(revealedGated('set-aside'), false)
})

test('stagger gap <= 50ms for every insert', () => {
  assert.ok(staggerGapMs() <= STAGGER_MAX_MS)
  for (let i = 0; i < 8; i++) {
    const gap = staggerDelay(i + 1) - staggerDelay(i)
    assert.ok(gap <= STAGGER_MAX_MS, `gap ${gap} <= 50`)
  }
})

test('metric scale fits measured extent to target', () => {
  assert.equal(metricScale(0.75, 0.75), 1)
  assert.ok(Math.abs(metricScale(0.75, 1.5) - 0.5) < 1e-9)
  assert.equal(metricScale(0.75, 0), 1) /* guard */
})

test('metric tolerance +-2%', () => {
  assert.equal(METRIC_TOLERANCE, 0.02)
  assert.equal(withinMetricTolerance(2.0, 2.04), true) /* +2% */
  assert.equal(withinMetricTolerance(2.0, 1.96), true) /* -2% */
  assert.equal(withinMetricTolerance(2.0, 2.1), false) /* +5% */
})

test('kit glb budget 150KB (v1.3.1 ATLAS-BUDGET-V13 retired, cap restored)', () => {
  assert.equal(KIT_GLB_BUDGET_BYTES, 150 * 1024)
})

test('secondary cutout discipline: alphaTest + no transparent sort', () => {
  const c = secondaryCutoutConfig()
  assert.equal(c.alphaTest, 0.5)
  assert.equal(c.transparent, false)
  assert.equal(c.depthWrite, true)
})

test('study manifest: instanced chair (>=2), metric props exist', () => {
  const chair = STUDY_KIT_MANIFEST.find((p) => p.prop === 'chair')
  assert.ok((chair?.instances ?? 1) >= 2)
  for (const p of STUDY_KIT_MANIFEST) assert.ok(PROP_METRICS[p.prop])
})

test('prop metrics are physical metres (desk 0.75h, bookcase 2.0h)', () => {
  assert.equal(PROP_METRICS.desk.h, 0.75)
  assert.equal(PROP_METRICS.bookcase.h, 2.0)
  assert.equal(PROP_METRICS.fireplace.h, 1.2)
})

/* ---- R-B: aspect-correct silhouette geometry + UV + A4 green-bleed guard ---- */
test('R-B silhouette geometry: aspect-correct, no anisotropic stretch', () => {
  const m = silhouettePlaneMetrics({ silhouetteW: 261, silhouetteH: 734 }, 1.0)
  assert.equal(m.heightM, 1.0)
  assert.ok(Math.abs(m.aspect - 261 / 734) < 1e-9)
  assert.ok(Math.abs(m.widthM - 261 / 734) < 1e-9)
  /* a wide silhouette stays wide (not forced square). */
  const wide = silhouettePlaneMetrics({ silhouetteW: 400, silhouetteH: 100 }, 0.5)
  assert.equal(wide.widthM, 2.0)
})

test('R-B +-2% re-measure on silhouette projection height', () => {
  assert.equal(silhouetteProjectionOk(1.0, 1.0), true)
  assert.equal(silhouetteProjectionOk(1.0, 1.019), true)
  assert.equal(silhouetteProjectionOk(1.0, 1.03), false)
})

test('R-B aspect-correct UV: UV aspect matches geometry aspect (no stretch)', () => {
  assert.equal(uvAspectCorrect(261, 734, 261 / 734, 1.0), true)
  /* a square UV on a tall geometry would be anisotropic stretch -> rejected. */
  assert.equal(uvAspectCorrect(1, 1, 0.35, 1.0), false)
})

test('R-B secondary material declares depthWrite:true (handover assertion)', () => {
  const cfg = secondaryCutoutConfig()
  assert.equal(cfg.depthWrite, true)
  assert.equal(cfg.transparent, false)
  assert.equal(cfg.alphaTest, 0.5)
})

test('A4 edge-extend guard: green-dominant bleed detected, normal edge passes', () => {
  assert.equal(edgeNotGreenBleed(40, 200, 40), false) /* green bleed */
  assert.equal(edgeNotGreenBleed(120, 110, 90), true) /* pulp ink, no bleed */
  assert.equal(edgeNotGreenBleed(0, 0, 0), true) /* black volume */
  assert.equal(
    edgeNotGreenBleed(60, 85, 60),
    true,
  ) /* banker-lamp green shade: legitimate prop, NOT placeholder bleed */
  assert.equal(edgeNotGreenBleed(0, 255, 0), false) /* bright green-screen placeholder: flagged */
})

/* ==== SIGNOFF-study real kit contract (t1c r5 10/10 PASS + convergence) ==== */

test('study sub-ledger: glb 78340<=150KB, transfer/staging/GPU declared (v1.3.1 pins63)', () => {
  assert.equal(STUDY_SUBLEDGER.glbBytes, 78340)
  assert.ok(STUDY_SUBLEDGER.glbBytes <= KIT_GLB_BUDGET_BYTES)
  assert.equal(STUDY_SUBLEDGER.transferBytes, 111540)
  assert.equal(STUDY_SUBLEDGER.decodedAlbedoStaging, 6737360)
  assert.equal(STUDY_SUBLEDGER.gpuTextureResident, 8980901)
})

test('study silhouetteProjectionR_B: pixel aspect == metre aspect +-2% (no anisotropic stretch)', () => {
  for (const [name, s] of Object.entries(STUDY_SILHOUETTE_R_B)) {
    const [bw, bh] = s.cutoutBboxPx
    const pxAspect = bw / bh
    const mAspect = s.silhouetteW / s.silhouetteH
    assert.ok(
      Math.abs(pxAspect - mAspect) / mAspect <= METRIC_TOLERANCE + 1e-9,
      `${name} pixel vs metre aspect`,
    )
    /* geometry from pixel silhouette at axisMetricM height reproduces silW/H */
    const { widthM, heightM } = silhouettePlaneMetrics(
      { silhouetteW: bw, silhouetteH: bh },
      s.axisMetricM,
    )
    if (s.registeredAxis === 'H') {
      assert.ok(silhouetteProjectionOk(s.silhouetteH, heightM), `${name} H projection`)
      assert.ok(uvAspectCorrect(bw, bh, widthM, heightM), `${name} UV aspect-correct`)
    }
  }
})

test('study mantel shell procedural W1.5 D0.25 H1.2 + overhang +6.2% <=8% disclosed', () => {
  assert.equal(MANTEL_SHELL.w, 1.5)
  assert.equal(MANTEL_SHELL.d, 0.25)
  assert.equal(MANTEL_SHELL.h, 1.2)
  assert.equal(MANTEL_ALBEDO_SIL_W, 1.5925)
  assert.ok(mantelOverhangOk(MANTEL_ALBEDO_SIL_W, MANTEL_SHELL.w))
  const pct = ((MANTEL_ALBEDO_SIL_W - MANTEL_SHELL.w) / MANTEL_SHELL.w) * 100
  assert.ok(Math.abs(pct - MANTEL_OVERHANG_PCT) < 0.1) /* ~6.17 disclosed 6.2 */
  assert.ok(pct <= OVERHANG_DISCLOSURE_MAX_PCT)
  assert.equal(mantelOverhangOk(1.7, 1.5), false) /* +13.3% over 8% gate */
})

test('study prop metrics: desk-lamp cluster 1.20 / wingback 1.0 / bookcase 2.2 / mantel 1.2', () => {
  assert.equal(STUDY_PROP_METRICS['desk-lamp'].h, 1.2)
  assert.equal(STUDY_PROP_METRICS.wingback.h, 1.0)
  assert.equal(STUDY_PROP_METRICS.bookcase.h, 2.2)
  assert.equal(STUDY_PROP_METRICS.mantel.h, 1.2)
})

test('study sigma: inkwell PASS @200 (derive7), wingback FAIL (WOBBLE-SIGMA-EXT), others PASS; deviations registered', () => {
  assert.equal(STUDY_SIGMA.inkwell.status, 'PASS') /* derive7 micro-band n44>=30 @200px/m */
  assert.equal(STUDY_SIGMA.inkwell.pxPerM, 200)
  assert.equal(STUDY_SIGMA.wingback.status, 'FAIL') /* WOBBLE-SIGMA-EXT turn74 concession */
  assert.equal(STUDY_SIGMA.wingback.ratio, 0.3037)
  for (const k of [
    'desk',
    'lamp-front',
    'lamp-side',
    'ledger',
    'bookcase',
    'mantel',
    'candlestick',
    'portraits',
  ]) {
    assert.equal(STUDY_SIGMA[k].status, 'PASS', `${k} sigma PASS`)
  }
  assert.ok(STUDY_DEVIATIONS['DEVIATION-WP25-ART-RES'])
  assert.ok(STUDY_DEVIATIONS['DEVIATION-WP25-SIGMA-MICRO'])
  assert.ok(STUDY_DEVIATIONS['DEVIATION-WP25-V131-WOBBLE-SIGMA-EXT'])
})
