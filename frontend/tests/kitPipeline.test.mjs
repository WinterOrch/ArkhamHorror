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

test('kit glb budget 150KB', () => {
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
