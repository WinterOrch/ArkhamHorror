/* WP25-6 — landscape shell / hand fan / raycast play / cut-in / camera gesture
 * pure-contract anchors (node --test direct). Engine authoritative; portrait does
 * not mount; raycast + fast Playable whitelists; seq-gated cut-in; 44px/500ms. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MIN_TOUCH_TARGET_PX,
  GESTURE_WINDOW_MS,
  shouldMountScene,
  orientationOf,
  pwaConfig,
  touchTargetOk,
  passiveScrollOk,
} from '../src/arkham/components/3d/landscapeContract.ts'
import { fanLayout, dragToNdc, liftedY } from '../src/arkham/components/3d/handFan.ts'
import {
  raycastWhitelistMismatches,
  raycastTargetAllowed,
  fastHighlightSet,
  adjudicatePlay,
  bounceBackSlot,
} from '../src/arkham/components/3d/raycastPlay.ts'
import {
  shouldShowCutIn,
  autoCollapsed,
  activeCutIn,
  isOwnPlay,
} from '../src/arkham/components/3d/cutInContract.ts'
import {
  isDoubleTap,
  isLongPress,
  pinchScale,
  toggleCameraMode,
  longPressFace,
} from '../src/arkham/components/3d/cameraGesture.ts'

test('portrait DOES NOT mount; landscape mounts (orientation gate)', () => {
  assert.equal(shouldMountScene('portrait'), false)
  assert.equal(shouldMountScene('landscape'), true)
  assert.equal(orientationOf(844, 390), 'landscape')
  assert.equal(orientationOf(390, 844), 'portrait')
  assert.equal(orientationOf(1440, 900), 'landscape')
})

test('PWA manifest-only, NO service worker', () => {
  const c = pwaConfig()
  assert.equal(c.manifestOnly, true)
  assert.equal(c.serviceWorker, false)
})

test('44px touch target + 500ms gesture window (A17 ergonomics)', () => {
  assert.equal(MIN_TOUCH_TARGET_PX, 44)
  assert.equal(GESTURE_WINDOW_MS, 500)
  assert.equal(touchTargetOk(44), true)
  assert.equal(touchTargetOk(43), false)
})

test('A17 passive scroll: delta>0 and horizontal shift 0', () => {
  assert.equal(passiveScrollOk(10, 0), true)
  assert.equal(passiveScrollOk(0, 0), false)
  assert.equal(passiveScrollOk(10, 5), false)
})

test('hand fan: deterministic spread, centred, tilted, z-ordered', () => {
  const cards = fanLayout({ count: 5, stageWidth: 844, baseY: 350 })
  assert.equal(cards.length, 5)
  /* centre card near stage centre, zero tilt. */
  assert.ok(Math.abs(cards[2].x - 422) < 1)
  assert.equal(cards[2].rotationDeg, 0)
  /* edges tilt opposite signs; z increases left-to-right. */
  assert.ok(cards[0].rotationDeg < 0)
  assert.ok(cards[4].rotationDeg > 0)
  assert.deepEqual(
    cards.map((c) => c.z),
    [0, 1, 2, 3, 4],
  )
  /* single card centred, no tilt. */
  const one = fanLayout({ count: 1, stageWidth: 844, baseY: 350 })
  assert.equal(one[0].rotationDeg, 0)
})

test('drag release -> NDC raycast coord; lifted card rises', () => {
  const ndc = dragToNdc(422, 195, 844, 390)
  assert.ok(Math.abs(ndc.x) < 1e-9)
  assert.ok(Math.abs(ndc.y) < 1e-9)
  assert.equal(liftedY(350), 230)
})

test('raycast whitelist subset revealed union spawned (mismatched 0)', () => {
  assert.deepEqual(raycastWhitelistMismatches(['study', 'ghoul'], ['study'], ['ghoul']), [])
  assert.deepEqual(raycastWhitelistMismatches(['study', 'attic'], ['study'], ['ghoul']), ['attic'])
  assert.equal(raycastTargetAllowed('study', ['study'], []), true)
  assert.equal(raycastTargetAllowed('cellar', ['study'], []), false)
})

test('fast highlight ONLY engine Playable whitelist (not full hand)', () => {
  const hand = ['c1', 'c2', 'c3']
  const playable = ['c2']
  assert.deepEqual(fastHighlightSet(hand, playable), ['c2'])
  assert.deepEqual(fastHighlightSet(hand, []), [])
})

test('engine adjudication: accepted iff Playable; else bounce-back', () => {
  assert.equal(adjudicatePlay('c2', ['c2']), 'accepted')
  assert.equal(adjudicatePlay('c1', ['c2']), 'rejected-bounce')
  assert.equal(bounceBackSlot(3), 3)
})

test('cut-in: result-beat or own-play; seq-gated auto-collapse', () => {
  assert.equal(shouldShowCutIn('result-beat', false), true)
  assert.equal(shouldShowCutIn('own-play', true), true)
  assert.equal(shouldShowCutIn('own-play', false), false)
  assert.equal(autoCollapsed(5, 3), true)
  assert.equal(autoCollapsed(3, 3), false)
  assert.equal(isOwnPlay('p1', 'p1'), true)
  assert.equal(isOwnPlay('p2', 'p1'), false)
  assert.equal(isOwnPlay('p1', null), false)
  const cutIns = [
    { seq: 3, trigger: 'result-beat' },
    { seq: 5, trigger: 'own-play' },
  ]
  assert.equal(activeCutIn(cutIns, 4)?.seq, 5)
  assert.equal(activeCutIn([{ seq: 3, trigger: 'result-beat' }], 2)?.seq, 3)
  assert.equal(activeCutIn(cutIns, 6), null)
})

test('camera gestures: double-tap modal toggle, pinch clamp, long-press back only', () => {
  assert.equal(isDoubleTap(100, 350), true)
  assert.equal(isDoubleTap(100, 500), false)
  assert.equal(isLongPress(500), true)
  assert.equal(isLongPress(499), false)
  assert.equal(pinchScale(100, 150), 1.5)
  assert.equal(pinchScale(100, 400), 2.0)
  assert.equal(pinchScale(100, 10), 0.5)
  assert.equal(toggleCameraMode('focus'), 'overview')
  assert.equal(toggleCameraMode('overview'), 'focus')
  assert.equal(longPressFace(), 'back')
})
