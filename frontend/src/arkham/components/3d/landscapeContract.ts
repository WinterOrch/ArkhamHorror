/* WP25-6 — landscape PWA shell contract (pure, node --test direct; no three / no
 * DOM / no relative imports).
 *
 * Landscape-only scene-as-table (U1-REV). PORTRAIT DOES NOT MOUNT: the shell
 * shows a rotate prompt / link back to the classic Game.vue and renders no 3D.
 * PWA is manifest-only (NO service worker). Landscape lock is best-effort
 * (try/catch — iOS Safari rejects orientation.lock). Touch targets >= 44px;
 * long-press / double-tap window 500ms.
 */

export const MIN_TOUCH_TARGET_PX = 44
export const GESTURE_WINDOW_MS = 500
export const LONG_PRESS_MS = 500
export const DOUBLE_TAP_GAP_MS = 300
/* WP25-7: the focus observer eye-height (~1.5m standing eye level). The camera
 * rig focus camera sits at floorY + OBSERVER_EYE_HEIGHT_M; tuning anchor. */
export const OBSERVER_EYE_HEIGHT_M = 1.5

export type Orientation = 'landscape' | 'portrait'

/* The shell mounts the 3D scene ONLY in landscape. Portrait => rotate prompt. */
export function shouldMountScene(orientation: Orientation): boolean {
  return orientation === 'landscape'
}

export function orientationOf(width: number, height: number): Orientation {
  return width >= height ? 'landscape' : 'portrait'
}

/* PWA manifest-only: a service worker must NOT be registered (MVP). */
export function pwaConfig() {
  return { manifestOnly: true, serviceWorker: false }
}

/* Best-effort landscape lock; callers wrap in try/catch (iOS rejects). Returns
 * whether the lock API is available; never throws. */
export function landscapeLockSupported(): boolean {
  return (
    typeof screen !== 'undefined' &&
    typeof (screen as unknown as { orientation?: { lock?: unknown } }).orientation?.lock ===
      'function'
  )
}

/* A touch target meets the 44px minimum (A17 ergonomics). */
export function touchTargetOk(sizePx: number): boolean {
  return sizePx >= MIN_TOUCH_TARGET_PX
}

/* A passive scroll listener must not cancel vertical scroll: scroll delta > 0
 * and horizontal shift == 0 (A17). */
export function passiveScrollOk(deltaY: number, deltaX: number): boolean {
  return deltaY > 0 && deltaX === 0
}
