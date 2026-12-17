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
/* S1 ships ONE composite board per room (the work order: the supplied art is a
 * single plate used as the mid/near composite layer; six-way separation is S4).
 * The DOM still carries <=6 parallax layers per room, but only one of them is
 * image-backed, so the decoded footprint is a sixth of the S4 layer model. */
export const COMPOSITE_LAYERS_PER_ROOM = 1
export const BYTES_PER_PIXEL = 4
export const DECODED_CAP_BYTES = 32 * 1024 * 1024
export const ATLAS_ALLOWANCE_BYTES = 5 * 1024 * 1024
/* S1-ADD: the pinned scene total must not drift -- focus 6 image layers
 * (26,880,000 B) plus the 5MiB character-atlas allowance. */
export const FOCUS_IMAGE_BYTES = LAYERS_PER_ROOM * BOARD_WIDTH * BOARD_HEIGHT * BYTES_PER_PIXEL
export const SCENE_PIN_BYTES = FOCUS_IMAGE_BYTES + ATLAS_ALLOWANCE_BYTES
/* One decoded cutout: 570x736x4 = 1,678,080 B (~1.68MB). */
export const SPRITE_DECODED_BYTES = 570 * 736 * BYTES_PER_PIXEL
export const MAX_RESIDENT_ROOMS = 2

export function layerBytes(layers: number): number {
  return layers * BOARD_WIDTH * BOARD_HEIGHT * BYTES_PER_PIXEL
}

export interface SceneBudget {
  resident: number
  focusedLayers: number
  neighbourLayers: number
  imageBytes: number
  atlasBytes: number
  totalBytes: number
  withinCap: boolean
}

/* `resident` is the number of mounted rooms (1 or 2).
 *
 * `layersPerRoom` selects the model:
 *   - LAYERS_PER_ROOM (6, the S4 target): the approved DEVIATION-WP19-BUDGET-2ROOM
 *     policy -- focus owns six image layers, a resident neighbour owns none.
 *   - COMPOSITE_LAYERS_PER_ROOM (1, what S1 actually ships): both resident rooms
 *     may hold their single composite plate, which is what lets the incoming
 *     board be pre-decoded at pan START so the promote cannot pop in.
 * Both are asserted in tests so neither can drift. */
export function sceneBudget(
  resident: number,
  atlasBytes = ATLAS_ALLOWANCE_BYTES,
  layersPerRoom: number = LAYERS_PER_ROOM,
): SceneBudget {
  const composite = layersPerRoom <= COMPOSITE_LAYERS_PER_ROOM
  const focusedLayers = layersPerRoom
  const neighbourLayers = composite ? layersPerRoom : 0
  const imageBytes =
    layerBytes(focusedLayers) + Math.max(0, resident - 1) * layerBytes(neighbourLayers)
  const totalBytes = imageBytes + atlasBytes
  return {
    resident,
    focusedLayers,
    neighbourLayers,
    imageBytes,
    atlasBytes,
    totalBytes,
    withinCap: totalBytes <= SCENE_PIN_BYTES,
  }
}

/* What the naive reading would cost, kept explicit so the deviation is visible
 * in the test output rather than buried in a comment. */
export function naiveTwoRoomBytes(): number {
  return MAX_RESIDENT_ROOMS * layerBytes(LAYERS_PER_ROOM)
}
