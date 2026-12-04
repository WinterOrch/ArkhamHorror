/* Pure gesture math for the mobile touch standards (plan §3.3 / §4 P1).
 *
 * Deliberately free of Vue/DOM imports so tests/touchGestures.test.mjs can run
 * it under plain `node --test`. The stateful wiring lives in the components:
 * Scenario.vue (board pan/pinch), CardOverlay.vue (preview pinch/swipe) and
 * MobileCardSheet.vue (tap vs long-press).
 *
 * Arbitration contract (§3.3, made explicit here):
 *   - two fingers on the board      -> board pinch zoom (never card clicks);
 *   - one finger on blank board     -> pan (with release inertia);
 *   - one finger on a card, moving  -> location drag when unlocked, else pan;
 *   - one finger on a card, still   -> long-press preview after LONG_PRESS_MS;
 *   - one finger on a card, lifted
 *     before LONG_PRESS_MS          -> tap (bottom-sheet details).
 */

export interface GesturePoint {
  x: number
  y: number
}

/* The board zoom slider's range (Scenario.vue `.zoom-slider`); pinch must land
 * inside it so the slider, localStorage persistence and double-tap toggle all
 * keep describing the same zoom state. */
export const BOARD_ZOOM_MIN = 0.25
export const BOARD_ZOOM_MAX = 6

export function clampBoardZoom(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(BOARD_ZOOM_MAX, Math.max(BOARD_ZOOM_MIN, value))
}

export function pinchDistance(a: GesturePoint, b: GesturePoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function pinchMidpoint(a: GesturePoint, b: GesturePoint): GesturePoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export function pinchZoom(startZoom: number, startDistance: number, distance: number): number {
  if (startDistance <= 0) return clampBoardZoom(startZoom)
  return clampBoardZoom(startZoom * (distance / startDistance))
}

/* Scroll offset that keeps a natural (unscaled) board point under the finger
 * midpoint after a zoom change. `layoutOrigin` is the grid's content-space
 * origin, invariant under scale() with transform-origin 0 0; `pointerClient`
 * and `scrollerClient` are the midpoint and the scroller's edge in client
 * coordinates. Mirrors the centering math in Scenario.vue's toggleZoom. */
export function anchoredScroll(
  layoutOrigin: number,
  naturalPoint: number,
  zoom: number,
  pointerClient: number,
  scrollerClient: number,
): number {
  return layoutOrigin + naturalPoint * zoom - (pointerClient - scrollerClient)
}

/* Whether a single finger starting on this kind of board target owns a pan.
 * Controls (buttons, inputs, poppers) never pan; blank board always pans; a
 * card only pans for touch -- a mouse drag starting on a card keeps its
 * desktop meaning (click / HTML5 drag), and an unlocked location drag stops
 * propagation before the scroller ever sees it. */
export type StageTargetKind = 'control' | 'card' | 'blank'

export function allowsStagePan(targetKind: StageTargetKind, pointerType: string): boolean {
  if (targetKind === 'control') return false
  if (targetKind === 'blank') return true
  return pointerType === 'touch'
}

/* Tap vs long-press split. CardOverlay opens its preview at LONG_PRESS_MS;
 * a lift before that with no real movement is a tap (MobileCardSheet). */
export const LONG_PRESS_MS = 200
export const TAP_MAX_DISTANCE_PX = 10

export function isTap(durationMs: number, distancePx: number): boolean {
  return durationMs < LONG_PRESS_MS && distancePx <= TAP_MAX_DISTANCE_PX
}

/* Release-inertia sampling: only the last VELOCITY_WINDOW_MS of pointer moves
 * describe the flick; a finger that paused before lifting must not fling. */
export interface VelocitySample {
  t: number
  x: number
  y: number
}

export const VELOCITY_WINDOW_MS = 100

export function pushVelocitySample(samples: VelocitySample[], sample: VelocitySample): void {
  samples.push(sample)
  while (samples.length > 2 && sample.t - samples[0].t > VELOCITY_WINDOW_MS) samples.shift()
}

/* Pointer velocity in px/ms at lift-off. Zero when there is nothing recent to
 * measure (paused finger, single sample, or a stale last sample). */
export function releaseVelocity(samples: VelocitySample[], now: number): GesturePoint {
  if (samples.length < 2) return { x: 0, y: 0 }
  const last = samples[samples.length - 1]
  if (now - last.t > VELOCITY_WINDOW_MS) return { x: 0, y: 0 }
  const first = samples[0]
  const dt = last.t - first.t
  if (dt <= 0) return { x: 0, y: 0 }
  return { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt }
}

/* Exponential friction: velocity decays to 1/e every INERTIA_DECAY_MS. */
export const INERTIA_DECAY_MS = 325
export const INERTIA_STOP_SPEED = 0.02 // px/ms

export function decayVelocity(v: GesturePoint, dtMs: number): GesturePoint {
  const k = Math.exp(-dtMs / INERTIA_DECAY_MS)
  return { x: v.x * k, y: v.y * k }
}

export function inertiaDone(v: GesturePoint): boolean {
  return Math.hypot(v.x, v.y) < INERTIA_STOP_SPEED
}