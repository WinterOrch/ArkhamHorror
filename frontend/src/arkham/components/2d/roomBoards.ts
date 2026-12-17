/* WP19 S1 — revealed-face room boards.
 *
 * A1 is absolute: an UNREVEALED room never touches this module. The generic
 * flat back is CSS only, so no asset, no silhouette, no identity can leak.
 *
 * S1 ships one composite plate per room (the work order: the supplied art is a
 * single cross-section used as the mid/near composite layer); six-way separation
 * and the derived door_mask are S4. Boards are AVIF (U4), pre-cut and flattened
 * by scripts/build-diorama-assets.mjs.
 *
 * ONE decode path: the bytes are fetched once and handed to the compositor as
 * an object URL on the DOM layer. There is no parallel ImageBitmap copy, so the
 * accounting below is the whole decoded footprint, not half of it. Eviction
 * revokes the URL and drops the layer, which is what frees the pixels.
 */
import { ref } from 'vue'
import { COMPOSITE_LAYERS_PER_ROOM, layerBytes } from './sceneBudget'

/* The Gathering (01104) locations, verified against cards_zh-cn.json. */
export const ROOM_BOARDS: Record<string, string> = {
  '01111': 'room-study',
  '01112': 'room-hallway',
  '01113': 'room-attic',
  '01114': 'room-cellar',
  '01115': 'room-parlor',
}

export const INVESTIGATOR_SPRITE = 'char-investigator'
export const ENEMY_SPRITES: Record<string, string> = {
  '01116': 'enemy-ghoul-priest',
}

export function assetUrl(name: string): string {
  return `${import.meta.env.BASE_URL ?? '/'}diorama/${name}.avif`
}

/* ffmpeg's AV1 encoders have no alpha pixel format, so the cutout's alpha
 * travels as a second AVIF (a luminance mask) applied with CSS mask-mode.
 * AVIF-only is preserved; there is no WebP fallback and no native dependency. */
export function assetMaskUrl(name: string): string {
  return `${import.meta.env.BASE_URL ?? '/'}diorama/${name}-mask.avif`
}

export function boardNameFor(cardCode: string | null | undefined): string | null {
  if (!cardCode) return null
  /* Wire codes are c-prefixed (c01111); the slim table uses bare codes. */
  return ROOM_BOARDS[cardCode.replace(/^c/, '')] ?? null
}

export function enemySpriteFor(cardCode: string | null | undefined): string | null {
  if (!cardCode) return null
  return ENEMY_SPRITES[cardCode.replace(/^c/, '')] ?? null
}

interface BoardEntry {
  url: string | null
  maskUrl: string | null
  promise: Promise<string | null> | null
  bytes: number
}

const boards = new Map<string, BoardEntry>()
/* Bumped on every load/evict so the stage re-renders the layer that changed.
 * Discrete state only -- never read per frame. */
export const boardVersion = ref(0)

export function decodedBoardBytes(): number {
  let total = 0
  for (const entry of boards.values()) total += entry.bytes
  return total
}

export function residentBoardNames(): string[] {
  return [...boards.entries()].filter(([, e]) => e.url !== null).map(([name]) => name)
}

export function boardObjectUrl(name: string): string | null {
  return boards.get(name)?.url ?? null
}

export function boardMaskObjectUrl(name: string): string | null {
  return boards.get(name)?.maskUrl ?? null
}

/* Idempotent: asking twice for the same board shares one fetch. Resolving before
 * the pan lands is what makes the promote pop-in-free (condition 1 of the
 * approved budget deviation). */
export function loadBoard(name: string): Promise<string | null> {
  const existing = boards.get(name)
  if (existing?.url) return Promise.resolve(existing.url)
  if (existing?.promise) return existing.promise
  const entry: BoardEntry = { url: null, maskUrl: null, promise: null, bytes: 0 }
  boards.set(name, entry)
  entry.promise = (async () => {
    try {
      const [res, maskRes] = await Promise.all([fetch(assetUrl(name)), fetch(assetMaskUrl(name))])
      if (!res.ok) return null
      const url = URL.createObjectURL(await res.blob())
      entry.url = url
      if (maskRes.ok) entry.maskUrl = URL.createObjectURL(await maskRes.blob())
      entry.bytes = layerBytes(COMPOSITE_LAYERS_PER_ROOM)
      boardVersion.value += 1
      return url
    } catch {
      /* A missing/undecodable board degrades to the CSS placeholder, never to a
       * broken image and never to a leak. */
      return null
    } finally {
      entry.promise = null
    }
  })()
  return entry.promise
}

/* Eviction: revoke the object URL and drop the entry; the caller removes the
 * layer that referenced it, which releases the decoded pixels. */
export function releaseBoard(name: string): void {
  const entry = boards.get(name)
  if (!entry) return
  if (entry.url) URL.revokeObjectURL(entry.url)
  if (entry.maskUrl) URL.revokeObjectURL(entry.maskUrl)
  boards.delete(name)
  boardVersion.value += 1
}

export function releaseAllBoards(): void {
  for (const name of [...boards.keys()]) releaseBoard(name)
}

/* Keep only the named boards; everything else is evicted. Returns the names
 * actually released so the caller can clear the matching layers. */
export function retainBoards(keep: string[]): string[] {
  const wanted = new Set(keep)
  const released: string[] = []
  for (const name of [...boards.keys()]) {
    if (!wanted.has(name)) {
      releaseBoard(name)
      released.push(name)
    }
  }
  return released
}
