import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BOARD_ZOOM_MAX,
  BOARD_ZOOM_MIN,
  INERTIA_STOP_SPEED,
  LONG_PRESS_MS,
  TAP_MAX_DISTANCE_PX,
  allowsStagePan,
  anchoredScroll,
  clampBoardZoom,
  decayVelocity,
  inertiaDone,
  isTap,
  pinchDistance,
  pinchMidpoint,
  pinchZoom,
  pushVelocitySample,
  releaseVelocity,
} from '../src/arkham/touchGestures.ts'

test('pinch zoom stays inside the board slider range and persists ratio', () => {
  assert.equal(pinchZoom(1, 100, 200), 2)
  assert.equal(pinchZoom(2, 100, 50), 1)
  assert.equal(pinchZoom(4, 100, 400), BOARD_ZOOM_MAX)
  assert.equal(pinchZoom(0.5, 100, 1), BOARD_ZOOM_MIN)
  assert.equal(pinchZoom(1, 0, 100), 1, 'degenerate start distance keeps zoom')
  assert.equal(clampBoardZoom(Number.NaN), 1)
})

test('pinch geometry: distance and midpoint', () => {
  assert.equal(pinchDistance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5)
  assert.deepEqual(pinchMidpoint({ x: 0, y: 0 }, { x: 10, y: 20 }), { x: 5, y: 10 })
})

test('anchored scroll keeps the natural point under the midpoint across zoom', () => {
  // Grid origin at content 100; natural point 50; midpoint 200 client px into
  // a scroller whose left edge is at client 0.
  const at1 = anchoredScroll(100, 50, 1, 200, 0)
  assert.equal(at1, -50)
  const at2 = anchoredScroll(100, 50, 2, 200, 0)
  assert.equal(at2, 0)
  // The same natural point lands under the same client pixel at both zooms:
  // content(atZ) + scrollerLeft == pointerClient - scrollerClient.
  for (const [zoom, scroll] of [[1, at1], [2, at2]]) {
    assert.equal(100 + 50 * zoom - scroll, 200)
  }
})

test('single-finger pan ownership follows the arbitration table', () => {
  assert.equal(allowsStagePan('blank', 'mouse'), true)
  assert.equal(allowsStagePan('blank', 'touch'), true)
  assert.equal(allowsStagePan('card', 'touch'), true, 'touch drag on a locked card pans')
  assert.equal(allowsStagePan('card', 'mouse'), false, 'mouse on a card keeps desktop meaning')
  assert.equal(allowsStagePan('control', 'touch'), false)
  assert.equal(allowsStagePan('control', 'mouse'), false)
})

test('tap vs long-press split matches the 200ms preview timer', () => {
  assert.equal(isTap(120, 2), true)
  assert.equal(isTap(LONG_PRESS_MS, 0), false, '200ms hold is a long-press, not a tap')
  assert.equal(isTap(50, TAP_MAX_DISTANCE_PX + 1), false, 'movement is a drag, not a tap')
})

test('velocity sampling keeps only the recent window', () => {
  const samples = []
  pushVelocitySample(samples, { t: 0, x: 0, y: 0 })
  pushVelocitySample(samples, { t: 60, x: 30, y: 0 })
  pushVelocitySample(samples, { t: 120, x: 90, y: 0 })
  assert.equal(samples.length, 2, 'samples older than the window are dropped')
  const v = releaseVelocity(samples, 130)
  assert.equal(v.x, 1) // 60px over 60ms
  assert.equal(v.y, 0)
})

test('a paused finger does not fling', () => {
  const samples = []
  pushVelocitySample(samples, { t: 0, x: 0, y: 0 })
  pushVelocitySample(samples, { t: 50, x: 100, y: 0 })
  assert.deepEqual(releaseVelocity(samples, 500), { x: 0, y: 0 }, 'stale last sample')
  assert.deepEqual(releaseVelocity([{ t: 0, x: 0, y: 0 }], 0), { x: 0, y: 0 }, 'single sample')
})

test('inertia decays exponentially and stops below the speed floor', () => {
  const v = { x: 1, y: 0 }
  const decayed = decayVelocity(v, 325)
  assert.ok(Math.abs(decayed.x - Math.exp(-1)) < 1e-9)
  assert.equal(inertiaDone(v), false)
  assert.equal(inertiaDone({ x: INERTIA_STOP_SPEED / 2, y: 0 }), true)
  assert.equal(inertiaDone({ x: 0, y: 0 }), true)
})