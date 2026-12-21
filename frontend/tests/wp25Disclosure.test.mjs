/* WP25-8 — 3D disclosure hardening + raycast-target resolve + observer eye-height
 * fog gain (pure contracts, node --test direct). The engine stays authoritative;
 * the client only resolves whitelisted raycast hits and expands LOS by eye height.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveRaycastTarget,
  raycastWhitelistMismatches,
  raycastTargetAllowed,
  disclosureFace,
  rendersIdentity,
  handVisibleToSeat,
  rendersRevealClues,
} from '../src/arkham/components/3d/raycastPlay.ts'
import {
  eyeHeightGain,
  expandVisibilityByEyeHeight,
  EYE_HEIGHT_GAIN,
} from '../src/arkham/components/3d/losContract.ts'
import { OBSERVER_EYE_HEIGHT_M } from '../src/arkham/components/3d/landscapeContract.ts'

test('resolveRaycastTarget: nearest-first whitelisted hit wins', () => {
  // hits nearest-first: an unrevealed room then a revealed room -> revealed wins
  assert.equal(resolveRaycastTarget(['attic', 'study'], ['study'], []), 'study')
  // a spawned-enemy room is a valid target even if not revealed
  assert.equal(resolveRaycastTarget(['cellar'], [], ['cellar']), 'cellar')
})

test('resolveRaycastTarget: unrevealed/unspawned hit -> null (bounce)', () => {
  assert.equal(resolveRaycastTarget(['attic'], ['study'], []), null)
  assert.equal(resolveRaycastTarget([], ['study'], ['ghoul']), null)
  // whitelist gate: every interactive target must be revealed or spawned
  assert.deepEqual(raycastWhitelistMismatches(['study', 'attic'], ['study'], []), ['attic'])
  assert.equal(raycastTargetAllowed('attic', ['study'], []), false)
  assert.equal(raycastTargetAllowed('study', ['study'], []), true)
})

test('eyeHeightGain: monotonic, ==1 at floor level (WP25-5 baseline)', () => {
  assert.equal(eyeHeightGain(0), 1)
  assert.equal(eyeHeightGain(-1), 1) // clamped non-negative
  assert.ok(eyeHeightGain(OBSERVER_EYE_HEIGHT_M) > 1)
  assert.equal(eyeHeightGain(1.5), 1 + 1.5 * EYE_HEIGHT_GAIN)
  assert.ok(eyeHeightGain(1.5) > eyeHeightGain(0.5))
})

test('expandVisibilityByEyeHeight: hole grows with eye height, clamped to bounds', () => {
  const observer = { x: 0, y: 0 }
  const bounds = { x: -3, y: -2, width: 6, height: 4 }
  const poly = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 0, y: -1 },
  ]
  const base = expandVisibilityByEyeHeight(poly, observer, eyeHeightGain(0), bounds)
  const eye = expandVisibilityByEyeHeight(poly, observer, eyeHeightGain(1.5), bounds)
  // gain==1 reproduces the baseline polygon exactly
  assert.deepEqual(base, poly)
  // eye-height expands radially outward (each point farther from observer)
  const dist = (p) => Math.hypot(p.x - observer.x, p.y - observer.y)
  for (let i = 0; i < poly.length; i++) assert.ok(dist(eye[i]) > dist(base[i]))
  // clamped to bounds (no point escapes the room)
  for (const p of eye) {
    assert.ok(p.x >= bounds.x && p.x <= bounds.x + bounds.width)
    assert.ok(p.y >= bounds.y && p.y <= bounds.y + bounds.height)
  }
})

test('observer eye-height constant is ~1.5m standing eye level', () => {
  assert.equal(OBSERVER_EYE_HEIGHT_M, 1.5)
})

test('A10 disclosure: concealed states -> generic back (no identity)', () => {
  for (const s of ['facedown', 'Unplaced', 'concealed', 'InTheShadows']) {
    assert.equal(disclosureFace(s), 'back')
    assert.equal(rendersIdentity(s), false)
  }
  for (const s of ['faceup', 'revealed']) {
    assert.equal(disclosureFace(s), 'front')
    assert.equal(rendersIdentity(s), true)
  }
})

test('A10 disclosure: hand visible ONLY to own seat; revealClues never rendered', () => {
  assert.equal(handVisibleToSeat('p1', 'p1'), true)
  assert.equal(handVisibleToSeat('p2', 'p1'), false) // other-seat hand never renders
  assert.equal(handVisibleToSeat(null, 'p1'), false) // spectate: no hand
  assert.equal(rendersRevealClues(), false)
})
