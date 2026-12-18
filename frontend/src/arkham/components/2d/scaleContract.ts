import type { ObjectLayer } from './objectLayers'
/* WP19 S1-B — the world scale ruler. SINGLE SOURCE for every size in the
 * diorama. Nothing else may hard-code a pixel height for a person, a door or a
 * piece of furniture.
 *
 * 1 design px = 5mm, i.e. 200px per metre. The 1400x800 board is therefore a
 * 7.0m x 4.0m room. Sprites are normalized by their CUTOUT ALPHA BBOX height,
 * never by a fixed width (a fixed width scales the transparent margin too, and
 * before the D1 fix the black background polluted the bbox as well).
 */

export const MM_PER_DESIGN_PX = 5
export const PX_PER_METER = 1000 / MM_PER_DESIGN_PX
export const BOARD_WIDTH = 1400
export const BOARD_HEIGHT = 800
export const BOARD_METRES = {
  width: BOARD_WIDTH / PX_PER_METER,
  height: BOARD_HEIGHT / PX_PER_METER,
}

/* Standard heights, in design px, from the user's scale ruling. */
export const STANDARD_PX = {
  investigator: 340, // 1.70m
  door: 400, // 2.00m
  ceiling: 560, // 2.80m clear
  desk: 150, // 0.75m
  chairBack: 200, // 1.00m
  bookcase: 440, // 2.20m
  windowsill: 180, // 0.90m
  ghoulPriest: 380, // 1.90m
} as const

/* Generation-side pre-checks: a board whose door/ceiling ratios fall outside
 * these bands must be uniformly resized / cover-cropped or regenerated. Never
 * stretched. */
export const DOOR_RATIO_BAND: readonly [number, number] = [0.45, 0.55]
export const CEILING_RATIO_BAND: readonly [number, number] = [0.65, 0.75]
/* DEVIATION-WP19-A13-BAND (object-layer model): the door lives in L0 at k_bg
 * (0.85), so 2.0m -> 340px / 800 = 0.425, and ceiling 2.8m -> 476px / 800 =
 * 0.595. The composite-board bands above stay for the v2 interim boards. */
export const OBJECT_DOOR_RATIO_BAND: readonly [number, number] = [0.4, 0.46]
export const OBJECT_CEILING_RATIO_BAND: readonly [number, number] = [0.57, 0.63]
export const SPRITE_HEIGHT_TOLERANCE = 0.02
export const SPRITE_DOOR_RATIO = 0.85
export const SPRITE_DOOR_TOLERANCE = 0.03
export const FURNITURE_TOLERANCE = 0.05

export interface Footprint {
  x: number
  y: number
  w: number
  h: number
}

export interface BoardScaleRecord {
  doorHeightPx: number
  ceilingPx: number
  pxPerMeter: number
  spriteTargetPx: number
  /* A24 standing contract (scale-ruler.md §6). */
  floorY: number
  walkBand: [number, number]
  spriteX: number
  furnitureFootprints: Footprint[]
  /* Measured furniture, when the board has been surveyed. */
  deskPx?: number
  chairBackPx?: number
  bookcasePx?: number
  windowsillPx?: number
  /* True when the measured art cannot meet the bands under any uniform scale
   * and is awaiting regeneration through the supervisor's pipeline. */
  pendingRegeneration?: boolean
  /* Object-layer assembly (S4-early spike). Present once a room's object
   * cutouts are delivered; objectLayersReady gates the composite fallback. */
  objectLayers?: ObjectLayer[]
  objectLayersReady?: boolean
  objectBgDecodedBytes?: number
}

export function boardScaleCheck(record: BoardScaleRecord): {
  doorRatio: number
  ceilingRatio: number
  doorOk: boolean
  ceilingOk: boolean
  spriteDoorRatio: number
  spriteDoorOk: boolean
} {
  const doorRatio = record.doorHeightPx / BOARD_HEIGHT
  const ceilingRatio = record.ceilingPx / BOARD_HEIGHT
  const spriteDoorRatio = record.spriteTargetPx / record.doorHeightPx
  return {
    doorRatio,
    ceilingRatio,
    doorOk: doorRatio >= DOOR_RATIO_BAND[0] && doorRatio <= DOOR_RATIO_BAND[1],
    ceilingOk: ceilingRatio >= CEILING_RATIO_BAND[0] && ceilingRatio <= CEILING_RATIO_BAND[1],
    spriteDoorRatio,
    spriteDoorOk: Math.abs(spriteDoorRatio - SPRITE_DOOR_RATIO) <= SPRITE_DOOR_TOLERANCE,
  }
}

/* The rendered BOX height for a cutout whose alpha bbox is `bboxHeight` px tall
 * inside an asset of `assetHeight` px: scale so the FIGURE is targetPx, then
 * carry the transparent margin along at the same uniform scale. */
export function spriteBoxHeight(targetPx: number, bboxHeight: number, assetHeight: number): number {
  if (bboxHeight <= 0) return targetPx
  return (targetPx * assetHeight) / bboxHeight
}

/* A24: the sprite's floor-contact (feet) box -- a shallow box at the feet, not
 * the full body. The body naturally rises in front of the furniture; what must
 * stay clear of furniture floor footprints is the FEET, pinned to floorY. */
export const FEET_BOX_HEIGHT = 24

export function feetBox(x: number, width: number, floorY: number): Footprint {
  return { x, y: floorY - FEET_BOX_HEIGHT, w: width, h: FEET_BOX_HEIGHT }
}

export function intersects(a: Footprint, b: Footprint): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

export function feetClearOfFurniture(
  x: number,
  width: number,
  floorY: number,
  footprints: Footprint[],
): boolean {
  const feet = feetBox(x, width, floorY)
  return footprints.every((f) => !intersects(feet, f))
}

export function withinTolerance(actual: number, expected: number, tolerance: number): boolean {
  if (expected <= 0) return false
  return Math.abs(actual - expected) / expected <= tolerance
}
