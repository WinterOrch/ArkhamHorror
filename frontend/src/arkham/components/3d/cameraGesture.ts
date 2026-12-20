/* WP25-6 — camera gestures (pure, node --test direct).
 *
 * Pinch zooms the low-FOV camera (dolly / fov); double-tap toggles the camera
 * mode (focus <-> overview) as a MODAL gesture. Thresholds: double-tap gap
 * <= 300ms; long-press >= 500ms (A9 long-press shows the card BACK only).
 * Gestures are passive where they scroll (A17); the camera truck clamps to the
 * house bounds (no scroll-jack).
 */

export const DOUBLE_TAP_GAP_MS = 300
export const LONG_PRESS_MS = 500
export const PINCH_MIN_SCALE = 0.5
export const PINCH_MAX_SCALE = 2.0

/* Two taps within the gap form a double-tap (modal camera-mode toggle). */
export function isDoubleTap(firstTapMs: number, secondTapMs: number): boolean {
  const gap = secondTapMs - firstTapMs
  return gap > 0 && gap <= DOUBLE_TAP_GAP_MS
}

/* A press held >= 500ms is a long-press (A9: reveals the card BACK only). */
export function isLongPress(heldMs: number): boolean {
  return heldMs >= LONG_PRESS_MS
}

/* Pinch scale from two-finger distance ratio, clamped to [0.5, 2.0]. */
export function pinchScale(startDist: number, endDist: number): number {
  if (startDist <= 0) return 1
  const raw = endDist / startDist
  return Math.max(PINCH_MIN_SCALE, Math.min(PINCH_MAX_SCALE, raw))
}

/* Double-tap toggles the camera mode modally. */
export function toggleCameraMode(mode: 'focus' | 'overview'): 'focus' | 'overview' {
  return mode === 'focus' ? 'overview' : 'focus'
}

/* A long-press shows ONLY the back face (A9 — no front identity leak). */
export function longPressFace(): 'back' {
  return 'back'
}
