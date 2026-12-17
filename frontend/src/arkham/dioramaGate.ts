/* WP19 S1 — the opt-in gate for the 2D diorama presentation.
 *
 * Default OFF. Two independent conditions, both required:
 *   1. route meta  -- only a route that declares `diorama: true` may render it;
 *   2. localStorage opt-in -- the same shape as the `arkhamUseVariants`
 *      precedent in stores/settings.ts, but kept in its own module so no
 *      existing store or view changes behaviour.
 *
 * With the flag OFF the classic `/games/:gameId` view and the deckbuilder are
 * byte-for-byte the experience they were: the switch entry renders nothing, the
 * route guard redirects, and no diorama chunk is fetched.
 */

export const DIORAMA_FLAG_KEY = 'arkhamDiorama2D'

/* Safari < 16.4 has no AVIF decode; App.vue already refuses to render the app
 * at all in that case, so the diorama only needs the canvas capability check. */
export function dioramaCapability(): { ok: boolean; reason: string | null } {
  if (typeof document === 'undefined') return { ok: false, reason: 'no-document' }
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return { ok: false, reason: 'no-canvas-2d' }
  if (typeof createImageBitmap !== 'function') return { ok: false, reason: 'no-imagebitmap' }
  return { ok: true, reason: null }
}

export function isDioramaOptedIn(): boolean {
  try {
    return localStorage.getItem(DIORAMA_FLAG_KEY) === 'true'
  } catch {
    return false
  }
}

export function setDioramaOptedIn(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(DIORAMA_FLAG_KEY, 'true')
    else localStorage.removeItem(DIORAMA_FLAG_KEY)
  } catch {
    /* Private mode / blocked storage: the flag simply stays off. */
  }
}

/* The single predicate the route guard and the switch entry both use. */
export function dioramaAllowed(routeMeta: Record<string, unknown> | undefined): boolean {
  if (!routeMeta || routeMeta.diorama !== true) return false
  if (!isDioramaOptedIn()) return false
  return dioramaCapability().ok
}

/* A static poster fallback for a browser that cannot run the canvas overlay.
 * The DOM layers still render; only the token overlay is skipped. */
export function dioramaStaticPoster(): boolean {
  return !dioramaCapability().ok
}
