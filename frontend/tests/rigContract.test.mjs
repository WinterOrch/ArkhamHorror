/* WP25-4 — paper-doll rig contract anchors (pure math, node --test direct).
 * Roland v6 sign-off SO-2026-12-21-C: F2 680px->1.70m (forbid 698), F1 padded
 * ground pivot [508,1511], rig motion declaration, A18 corners, sway margin. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PX_PER_M,
  CHAR_HEIGHT_PX,
  CHAR_TOP_SCALED,
  ANATOMY_HEIGHT_M,
  GROUND_PIVOT_NATIVE,
  SWAY_MAX_DEG,
  ROLAND_V6_LAYERS,
  GHOUL_ANATOMY_HEIGHT_M,
  GHOUL_PLACEHOLDER_RENDER_HEIGHT_M,
  GHOUL_POSE_REDUCTION,
  groundPivotScaled,
  layerMetricSize,
  layerWorldCenter,
  layerWorldPivot,
  layerPlaneOffset,
  characterHeightM,
  withinMetricTolerance,
  clampSway,
  cornersAllZero,
  dollDecodedBytes,
} from '../src/arkham/components/3d/rigContract.ts'

test('F2 metric: 680px -> 1.70m @400px/m, FORBID 698 mapping', () => {
  assert.equal(PX_PER_M, 400)
  assert.equal(CHAR_HEIGHT_PX, 680)
  assert.equal(CHAR_TOP_SCALED, 18)
  assert.equal(characterHeightM(), 1.7)
  assert.equal(ANATOMY_HEIGHT_M, 1.7)
  /* 698 would give 1.745m — explicitly not the mapping. */
  assert.notEqual(698 / PX_PER_M, 1.7)
  assert.ok(Math.abs(698 / PX_PER_M - 1.745) < 1e-9)
})

test('F1 ground pivot: padded-frame [508,1511] -> scaled bottom', () => {
  assert.deepEqual(GROUND_PIVOT_NATIVE, [508, 1511])
  const [gx, gy] = groundPivotScaled()
  assert.ok(Math.abs(gx - 234.68) < 0.1)
  assert.ok(Math.abs(gy - 698.0) < 0.1) /* canvas bottom = feet line */
})

test('A24-3D feet==floorY: legs bottom at world y=0', () => {
  const legs = ROLAND_V6_LAYERS.find((l) => l.name === 'legs')
  const [, cy] = layerWorldCenter(legs)
  const { h } = layerMetricSize(legs)
  const feetY = cy - h / 2
  assert.ok(Math.abs(feetY) < 0.005, `feet ${feetY} ~= 0`)
})

test('A13-3D height: head top at 1.70m +-2%', () => {
  const head = ROLAND_V6_LAYERS.find((l) => l.name === 'head')
  const [, cy] = layerWorldCenter(head)
  const { h } = layerMetricSize(head)
  const top = cy + h / 2
  assert.ok(withinMetricTolerance(1.7, top), `head top ${top} within 2% of 1.70`)
})

test('rig motion declaration: torso breath / armR locked / armL+head sway / legs static', () => {
  const m = Object.fromEntries(ROLAND_V6_LAYERS.map((l) => [l.name, l.motion]))
  assert.equal(m.legs, 'static')
  assert.equal(m.torso, 'breath')
  assert.equal(m.armR, 'locked')
  assert.equal(m.armL, 'sway')
  assert.equal(m.head, 'sway')
})

test('sway clamped to asset-safe +/-2.5deg', () => {
  assert.equal(SWAY_MAX_DEG, 2.5)
  assert.equal(clampSway(5), 2.5)
  assert.equal(clampSway(-5), -2.5)
  assert.equal(clampSway(1.2), 1.2)
})

test('A22-3D sway tip displacement >= 1px (armL/head)', () => {
  for (const name of ['armL', 'head']) {
    const layer = ROLAND_V6_LAYERS.find((l) => l.name === name)
    const tipPx = layer.scaled[1] * Math.sin((SWAY_MAX_DEG * Math.PI) / 180)
    assert.ok(tipPx >= 1, `${name} sway tip ${tipPx}px >= 1`)
  }
})

test('A18-3D corners: all five layers four-corner alpha 0', () => {
  for (const layer of ROLAND_V6_LAYERS) assert.ok(cornersAllZero(layer), layer.name)
})

test('pivot math: plane offset recentres layer about its pivot', () => {
  for (const layer of ROLAND_V6_LAYERS) {
    const [cx, cy] = layerWorldCenter(layer)
    const [px, py] = layerWorldPivot(layer)
    const [ox, oy] = layerPlaneOffset(layer)
    assert.ok(Math.abs(cx - (px + ox)) < 1e-9)
    assert.ok(Math.abs(cy - (py + oy)) < 1e-9)
  }
})

test('decoded ledger: resident doll 929716B (separate from GPU)', () => {
  assert.equal(dollDecodedBytes(), 929716)
})

test('ghoul placeholder: anatomical 1.90m, hunched render 1.8825m, reduction explicit', () => {
  assert.equal(GHOUL_ANATOMY_HEIGHT_M, 1.9)
  assert.equal(GHOUL_PLACEHOLDER_RENDER_HEIGHT_M, 1.8825)
  assert.ok(Math.abs(GHOUL_POSE_REDUCTION - 1.8825 / 1.9) < 1e-9)
  assert.ok(GHOUL_POSE_REDUCTION < 1) /* hunched renders shorter than anatomical */
})
