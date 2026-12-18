/* WP19 · object-layer assembly (S4-early spike, study first).
 *
 * The baked composite board froze every object's size and depth (v2 study:
 * person/chair = 1.08 vs the 1.7 it should be). The fix is to composite an EMPTY
 * background shell (L0) with independently-scaled object cutouts (L1..L4) and an
 * occluder front (L5), so each object's size and depth are controlled in 2D --
 * approaching 3D -- and A25 holds BY CONSTRUCTION.
 *
 * Scale by construction: every object cutout is normalized by its alpha bbox to
 *   targetPx = physicalM * PX_PER_METER * k_band
 * with signed depth-band coefficients. The sprite stands in the foreground walk
 * band, so it matches k_foreground. Doors live in L0 (background) -> k_bg, which
 * is why the A13 door/ceiling bands are revised (DEVIATION-WP19-A13-BAND).
 *
 * C12: <= 6 board layers per room (L0 + L1..L4 + L5). Disclosure: object layers
 * are inserted ONLY once the room is revealed (A1); unrevealed = generic back,
 * set-aside = sealed node; overview thumbnails are composite posters (0 decoded).
 */
import { PX_PER_METER } from './scaleContract'

export type DepthBand = 'foreground' | 'mid' | 'background'

/* Signed depth-band coefficients (object-layer-architecture.md §2). */
export const K_BAND: Record<DepthBand, number> = {
  foreground: 1.0,
  mid: 0.92,
  background: 0.85,
}

/* Physical heights in metres (signed table). */
export const PHYSICAL_M: Record<string, number> = {
  desk: 0.75,
  chairBack: 1.0,
  bookcase: 2.2,
  fireplaceMantel: 1.2,
  door: 2.0,
  investigator: 1.7,
  ghoulPriest: 1.9,
}

/* Parallax coefficient per band (L0 0.85, mid 0.92, fore 1.0, occluder 1.0-1.3). */
export const BAND_PARALLAX: Record<DepthBand, number> = {
  background: 0.85,
  mid: 0.92,
  foreground: 1.0,
}

export const MAX_BOARD_LAYERS = 6
export const A25_TOLERANCE = 0.02
export const A25_BAND_SPREAD = 0.08

export interface ObjectLayer {
  name: string
  src: string
  maskSrc?: string | null
  physicalM: number
  band: DepthBand
  targetPx: number
  x: number
  baseY: number
  z: number
  parallax: number
  /* cutout bbox aspect (w/h); box width = targetPx * aspect. */
  aspect: number
  /* Decoded footprint once loaded (w*h*4); 0 until measured. */
  decodedBytes?: number
}

/* The contract height for an object: physical metres * px/m * band coefficient. */
export function targetPxFor(physicalM: number, band: DepthBand): number {
  return physicalM * PX_PER_METER * K_BAND[band]
}

/* Build a layer record with its by-construction target height. */
export function makeObjectLayer(
  name: string,
  src: string,
  physicalM: number,
  band: DepthBand,
  x: number,
  baseY: number,
  z: number,
  aspect: number,
  maskSrc: string | null = null,
): ObjectLayer {
  return {
    name,
    src,
    maskSrc,
    physicalM,
    band,
    targetPx: targetPxFor(physicalM, band),
    x,
    baseY,
    z,
    parallax: BAND_PARALLAX[band],
    aspect,
  }
}

/* A25 ②: band coefficients must be ordered bg <= mid <= fore and bg >= 0.8*fore. */
export function bandOrderingOk(): boolean {
  return (
    K_BAND.background <= K_BAND.mid &&
    K_BAND.mid <= K_BAND.foreground &&
    K_BAND.background >= 0.8 * K_BAND.foreground
  )
}

/* A25 ①: same-band objects' implied px/m must agree within 8%. The implied
 * px/m of a rendered object is renderedHeight / physicalM. */
export function sameBandSpreadOk(rendered: { band: DepthBand; pxPerMeter: number }[]): boolean {
  const byBand = new Map<DepthBand, number[]>()
  for (const r of rendered) {
    const list = byBand.get(r.band) ?? []
    list.push(r.pxPerMeter)
    byBand.set(r.band, list)
  }
  for (const list of byBand.values()) {
    if (list.length < 2) continue
    const min = Math.min(...list)
    const max = Math.max(...list)
    if (min <= 0) return false
    if ((max - min) / min > A25_BAND_SPREAD) return false
  }
  return true
}

/* A25 ③: the sprite's implied px/m (spritePx / 1.7) must match k_foreground's
 * px/m (200 * k_fore) within 8%. */
export function spriteMatchesForeground(spritePx: number): boolean {
  const spritePxPerMeter = spritePx / PHYSICAL_M.investigator
  const forePxPerMeter = PX_PER_METER * K_BAND.foreground
  return Math.abs(spritePxPerMeter - forePxPerMeter) / forePxPerMeter <= A25_BAND_SPREAD
}

/* A25 ④: same-layer person/object ratios. */
export function personObjectRatioOk(
  spritePx: number,
  objectPx: number,
  lo: number,
  hi: number,
): boolean {
  if (objectPx <= 0) return false
  const r = spritePx / objectPx
  return r >= lo && r <= hi
}

/* Decoded budget for a room's object layers (L0 bg + objects + occluder). */
export function objectLayersDecodedBytes(layers: { decodedBytes?: number }[]): number {
  return layers.reduce((sum, l) => sum + (l.decodedBytes ?? 0), 0)
}

export function withinBoardLayerCap(layerCount: number): boolean {
  return layerCount <= MAX_BOARD_LAYERS
}
