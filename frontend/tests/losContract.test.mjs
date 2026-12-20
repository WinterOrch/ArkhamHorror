/* WP25-5 — LOS fog + disclosure contract anchors (pure, node --test direct).
 * Double gate, GPU/raycast whitelist (mismatched=0), safe-area HUD clamp, A21
 * contrast >= 4.5, perf budgets. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  LOS_MAX_MS,
  REPROJECT_HUD_MAX_MS,
  FOG_HOLE_INSET_PX,
  A21_MIN_CONTRAST,
  doubleGateDrawn,
  overviewHole,
  holeForMode,
  uploadedMismatches,
  raycastMismatches,
  whitelistMismatched,
  clampToSafeArea,
  doorChipProjection,
  contrastRatio,
  hexToRgb,
} from '../src/arkham/components/3d/losContract.ts'

test('double gate: drawn iff revealed AND LOS', () => {
  assert.equal(doubleGateDrawn(true, true), true)
  assert.equal(doubleGateDrawn(true, false), false)
  assert.equal(doubleGateDrawn(false, true), false)
  assert.equal(doubleGateDrawn(false, false), false)
})

test('mode: follow = double gate; overview = per-room revealed (NOT LOS)', () => {
  assert.equal(holeForMode('follow', true, true), true)
  assert.equal(holeForMode('follow', true, false), false) /* LOS gate applies */
  assert.equal(holeForMode('overview', true, false), true) /* revealed, no LOS */
  assert.equal(holeForMode('overview', false, true), false) /* unrevealed stays fog */
  assert.equal(overviewHole(true), true)
  assert.equal(overviewHole(false), false)
})

test('GPU whitelist: uploaded subset of revealed union spawned union generic', () => {
  const revealed = ['study']
  const spawned = ['ghoul']
  const generic = ['back', 'seal']
  assert.deepEqual(uploadedMismatches(['study', 'ghoul', 'back'], revealed, spawned, generic), [])
  /* an unrevealed room texture uploaded => mismatch (A3/A10). */
  assert.deepEqual(uploadedMismatches(['study', 'cellar'], revealed, spawned, generic), ['cellar'])
})

test('raycast whitelist: targets subset of revealed union spawned', () => {
  assert.deepEqual(raycastMismatches(['study', 'ghoul'], ['study'], ['ghoul']), [])
  assert.deepEqual(raycastMismatches(['study', 'attic'], ['study'], ['ghoul']), ['attic'])
})

test('whitelist mismatched == 0 for compliant sets', () => {
  assert.equal(whitelistMismatched(['study', 'back'], ['study'], ['study'], ['ghoul'], ['back']), 0)
  assert.equal(whitelistMismatched(['cellar'], ['attic'], ['study'], [], []), 2)
})

test('safe-area HUD clamp (door-lintel chips, notch/home bar)', () => {
  const safe = { top: 44, right: 20, bottom: 34, left: 20 }
  const p = clampToSafeArea(-50, -50, 844, 390, safe)
  assert.equal(p.x, 20)
  assert.equal(p.y, 44)
  const q = clampToSafeArea(9999, 9999, 844, 390, safe)
  assert.equal(q.x, 844 - 20)
  assert.equal(q.y, 390 - 34)
})

test('A21 contrast >= 4.5: parchment-dim on surface-deep fog', () => {
  const fg = hexToRgb('#dfd5c1') /* parchment-dim */
  const bg = hexToRgb('#101511') /* surface-deep fog */
  const c = contrastRatio(fg, bg)
  assert.ok(c >= A21_MIN_CONTRAST, `contrast ${c} >= 4.5`)
})

test('door-lintel HUD chip projection: only revealed, safe-area clamped (A1)', () => {
  const safe = { top: 44, right: 20, bottom: 34, left: 20 }
  assert.equal(doorChipProjection(400, 100, 844, 390, safe, false), null)
  assert.deepEqual(doorChipProjection(-10, -10, 844, 390, safe, true), { x: 20, y: 44 })
  assert.deepEqual(doorChipProjection(400, 100, 844, 390, safe, true), { x: 400, y: 100 })
})

test('perf budgets + hole inset constants', () => {
  assert.equal(LOS_MAX_MS, 0.5)
  assert.equal(REPROJECT_HUD_MAX_MS, 4)
  assert.equal(FOG_HOLE_INSET_PX, 1)
  assert.equal(A21_MIN_CONTRAST, 4.5)
})

test('fogSweep angular sweep + inset reuse (hard hole, no boundary peek)', async () => {
  const { visibilityPolygon, insetPolygon } =
    await import('../src/arkham/components/2d/fogSweep.ts')
  const bounds = { x: 0, y: 0, width: 6, height: 4 }
  const poly = visibilityPolygon({ x: 3, y: 2 }, bounds, [{ x: 1, y: 1, width: 1, height: 1 }])
  assert.ok(poly.length >= 3)
  const inset = insetPolygon(poly, 1)
  assert.equal(inset.length, poly.length)
})
