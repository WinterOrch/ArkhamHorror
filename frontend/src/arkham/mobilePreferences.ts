/* Pure readers for the mobile preferences (plan §4 P3), kept free of Vue/DOM
 * imports so tests/mobilePreferences.test.mjs runs them under plain
 * `node --test`, the same split as touchGestures.ts. The localStorage wiring
 * lives in stores/settings.ts; the consumers are Scenario.vue (default zoom,
 * pinch/inertia switches) and tokens.css (compact card density root class).
 *
 * Never trust what comes back out of localStorage: it survives a rename, and
 * a value the app does not understand must fall back to the default rather
 * than gate behaviour on a comparison that can never be true. */

import { clampBoardZoom } from './touchGestures'

/* Board zoom a game starts at when it has no saved zoom of its own. Clamped
 * into the slider's range so a stale stored value cannot strand the board
 * outside what pinch, double-tap and the slider can reach. */
export function readMobileBoardZoom(value: string | null): number {
  if (value === null) return 1
  return clampBoardZoom(parseFloat(value))
}

/* Compact trades the phone card-size floor for board overview; standard IS
 * the P0 floor (72px), so it must be the default. */
export type MobileCardDensity = 'compact' | 'standard'

export function readMobileCardDensity(value: string | null): MobileCardDensity {
  return value === 'compact' ? 'compact' : 'standard'
}

/* Gesture switches (pinch zoom, pan inertia) are on unless explicitly turned
 * off -- they are the P1 defaults. */
export function readMobileGestureEnabled(value: string | null): boolean {
  return value !== 'false'
}

/* Scenario.vue's locationsZoom init: a game's own persisted zoom always wins;
 * the mobile default only fills in for a game that has none, and only on a
 * phone viewport -- desktop keeps its historical implicit 1. */
export function resolveInitialBoardZoom(
  storedZoom: string | null,
  mobileDefaultZoom: number,
  isMobile: boolean,
): number {
  if (storedZoom !== null) return parseFloat(storedZoom)
  return isMobile ? clampBoardZoom(mobileDefaultZoom) : 1
}