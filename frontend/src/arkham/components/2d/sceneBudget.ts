/* WP19 S0 — scene memory budget.
 *
 * DEVIATION-WP19-BUDGET-2ROOM (reported, awaiting approval): the work order's
 * two constraints are arithmetically incompatible if read literally.
 *   U5  : one room board = 1400x800 x 6 layers = 26.9MB decoded, ~5MB left for
 *         the character atlas, hard cap 32MB per scene.
 *   C12 : at most TWO rooms resident.
 * Two rooms each holding six decoded layers is 53.8MB, which breaks the cap.
 *
 * Resolution implemented here (conservative -- it ENFORCES the cap rather than
 * relaxing it): residency is about being mounted and ready, not about holding
 * full-resolution pixels. The FOCUSED room owns the six image-backed layers;
 * the neighbour is resident as geometry + a flat CSS poster with ZERO decoded
 * image bytes, and is promoted to full detail when the pan lands on it (the
 * previous focus is demoted/evicted in the same step).
 *   26.9MB (focus) + 0MB (neighbour poster) + <=5MB (atlas) = 31.9MB <= 32MB.
 *
 * S0's placeholder boards are pure CSS, so image bytes are zero today; this
 * accounting is what S4's AVIF boards must satisfy, and the test pins it now so
 * the budget cannot drift silently when the art lands.
 */

export const BOARD_WIDTH = 1400
export const BOARD_HEIGHT = 800
export const LAYERS_PER_ROOM = 6
export const BYTES_PER_PIXEL = 4
export const DECODED_CAP_BYTES = 32 * 1024 * 1024
export const ATLAS_ALLOWANCE_BYTES = 5 * 1024 * 1024
export const MAX_RESIDENT_ROOMS = 2

export function layerBytes(layers: number): number {
  return layers * BOARD_WIDTH * BOARD_HEIGHT * BYTES_PER_PIXEL
}

export interface SceneBudget {
  focusedLayers: number
  neighbourLayers: number
  imageBytes: number
  atlasBytes: number
  totalBytes: number
  withinCap: boolean
}

/* `resident` is the number of mounted rooms (1 or 2). Only the focus decodes
 * board pixels; a resident neighbour is a poster. */
export function sceneBudget(resident: number, atlasBytes = ATLAS_ALLOWANCE_BYTES): SceneBudget {
  const focusedLayers = LAYERS_PER_ROOM
  const neighbourLayers = 0
  const imageBytes =
    layerBytes(focusedLayers) + Math.max(0, resident - 1) * layerBytes(neighbourLayers)
  const totalBytes = imageBytes + atlasBytes
  return {
    focusedLayers,
    neighbourLayers,
    imageBytes,
    atlasBytes,
    totalBytes,
    withinCap: totalBytes <= DECODED_CAP_BYTES,
  }
}

/* What the naive reading would cost, kept explicit so the deviation is visible
 * in the test output rather than buried in a comment. */
export function naiveTwoRoomBytes(): number {
  return MAX_RESIDENT_ROOMS * layerBytes(LAYERS_PER_ROOM)
}
