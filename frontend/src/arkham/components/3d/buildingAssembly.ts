/* WP25-2 — procedural whole-building assembly (The Gathering house).
 *
 * Three-state volumes (engine-authoritative disclosure, houseLayout.ts):
 *   revealed          -> real procedural room shell (roomShell.ts primitive)
 *   unrevealed-in-play-> generic opaque BLACK volume (no name/pips/shroud, A1)
 *   set-aside         -> generic SEALED node (gray + seal stripes, color-mix)
 * Floor-slab thickness, party walls and comic panel frames give the This War of
 * Mine cross-section read. All static geometry is merged (mergeGeometries) per
 * material; every colour is runtime color-mix(token) -> THREE.Color (zero new
 * hex). The assembly itself carries ZERO decoded image bytes (procedural);
 * focus-mode room-board textures live in the <=2-resident TextureRoomManager.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildRoomShell, tokenColor, type StudyAlbedo } from './roomShell'
import { HOUSE_ROOMS, SLAB_T, type HouseRoom, type RoomKey, type RoomState } from './houseLayout'

const ROOM_D_MAX = Math.max(...HOUSE_ROOMS.map((r) => r.d))

function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(x, y, z)
  return g
}

export interface RoomVolume {
  key: RoomKey
  state: RoomState
  group: THREE.Group
  dispose: () => void
}

/* Generic opaque black volume: an in-play but unrevealed room. No identity. */
function blackVolume(room: HouseRoom): RoomVolume {
  const group = new THREE.Group()
  const color = tokenColor('color-mix(in srgb, var(--surface-deep) 80%, var(--ink))')
  const geo = box(room.w, room.h, room.d, 0, room.h / 2, 0)
  const mat = new THREE.MeshBasicMaterial({ color })
  const mesh = new THREE.Mesh(geo, mat)
  group.add(mesh)
  const edgeGeo = new THREE.EdgesGeometry(geo, 30)
  const edgeMat = new THREE.LineBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--ink) 70%, black)'),
  })
  group.add(new THREE.LineSegments(edgeGeo, edgeMat))
  group.position.set(room.cx, room.floorY, 0)
  return {
    key: room.key,
    state: 'unrevealed-in-play',
    group,
    dispose: () => [geo, mat, edgeGeo, edgeMat].forEach((d) => d.dispose()),
  }
}

/* Generic sealed node: a set-aside room. Gray block + diagonal seal stripes.
 * Name is allowed only from the public setup list (rendered by the HUD layer,
 * never pips/shroud/traits here). */
function sealedVolume(room: HouseRoom): RoomVolume {
  const group = new THREE.Group()
  const w = room.w * 0.82
  const h = room.h * 0.82
  const d = room.d * 0.6
  const color = tokenColor('color-mix(in srgb, var(--warm-dim) 55%, var(--surface-panel))')
  const geo = box(w, h, d, 0, h / 2 + (room.h - h) / 2, 0)
  const mat = new THREE.MeshBasicMaterial({ color })
  group.add(new THREE.Mesh(geo, mat))
  /* seal stripes: two thin diagonal bands across the front face. */
  const stripeColor = tokenColor('color-mix(in srgb, var(--stamp-oxide) 60%, var(--warm-dim))')
  const stripes: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(w * 1.05, 0.12, 0.04)
    g.rotateZ((s * Math.PI) / 5)
    g.translate(0, h / 2 + (room.h - h) / 2, d / 2 + 0.03)
    stripes.push(g)
  }
  const stripeGeo = mergeGeometries(stripes, false)
  stripes.forEach((g) => g.dispose())
  const stripeMat = new THREE.MeshBasicMaterial({ color: stripeColor })
  group.add(new THREE.Mesh(stripeGeo, stripeMat))
  const edgeGeo = new THREE.EdgesGeometry(geo, 30)
  const edgeMat = new THREE.LineBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--ink) 80%, black)'),
  })
  group.add(new THREE.LineSegments(edgeGeo, edgeMat))
  group.position.set(room.cx, room.floorY, 0)
  return {
    key: room.key,
    state: 'set-aside',
    group,
    dispose: () => [geo, mat, stripeGeo, stripeMat, edgeGeo, edgeMat].forEach((d) => d.dispose()),
  }
}

function revealedVolume(room: HouseRoom, studyAlbedo?: StudyAlbedo): RoomVolume {
  /* WP25-10 ④: only the study binds the D9 wall/ceiling/floor albedo; other
   * revealed rooms keep the generic color-mix shell. */
  const shell = buildRoomShell(room.key === 'study' ? studyAlbedo : undefined)
  shell.group.position.set(room.cx, room.floorY, 0)
  return { key: room.key, state: 'revealed', group: shell.group, dispose: shell.dispose }
}

function volumeFor(room: HouseRoom, state: RoomState, studyAlbedo?: StudyAlbedo): RoomVolume {
  if (state === 'revealed') return revealedVolume(room, studyAlbedo)
  if (state === 'unrevealed-in-play') return blackVolume(room)
  return sealedVolume(room)
}

export interface HouseAssembly {
  group: THREE.Group
  rooms: Record<RoomKey, RoomVolume>
  /* procedural assembly carries no decoded image bytes. */
  decodedBytes: number
  setRoomState: (key: RoomKey, state: RoomState) => void
  dispose: () => void
}

export function buildHouse(
  states: Record<RoomKey, RoomState>,
  studyAlbedo?: StudyAlbedo,
): HouseAssembly {
  const group = new THREE.Group()
  const disposables: { dispose: () => void }[] = []
  const rooms = {} as Record<RoomKey, RoomVolume>

  for (const room of HOUSE_ROOMS) {
    const vol = volumeFor(room, states[room.key], studyAlbedo)
    rooms[room.key] = vol
    /* WP25-8: tag the room volume so a raycast hit resolves to its room key. */
    vol.group.userData.roomKey = room.key
    group.add(vol.group)
  }

  /* Floor slabs (thickness cue) spanning the house at each level + party walls
   * + comic panel frames, merged per material. */
  const minX = Math.min(...HOUSE_ROOMS.map((r) => r.cx - r.w / 2))
  const maxX = Math.max(...HOUSE_ROOMS.map((r) => r.cx + r.w / 2))
  const spanW = maxX - minX
  const midX = (minX + maxX) / 2
  const levels = [...new Set(HOUSE_ROOMS.map((r) => r.floorY))]
  const slabColor = tokenColor('color-mix(in srgb, var(--surface-panel) 60%, var(--ink))')
  const slabParts: THREE.BufferGeometry[] = []
  for (const y of levels)
    slabParts.push(box(spanW + 0.4, SLAB_T, ROOM_D_MAX + 0.4, midX, y - SLAB_T / 2, 0))
  /* roof slab over the top level */
  const topY = Math.max(...levels)
  slabParts.push(
    box(spanW + 0.4, SLAB_T, ROOM_D_MAX + 0.4, midX, topY + HOUSE_ROOMS[0].h + SLAB_T / 2, 0),
  )
  const slabGeo = mergeGeometries(slabParts, false)
  slabParts.forEach((g) => g.dispose())
  const slabMat = new THREE.MeshBasicMaterial({ color: slabColor })
  group.add(new THREE.Mesh(slabGeo, slabMat))
  disposables.push(slabGeo, slabMat)

  /* Comic panel frames: a thin border around each room cell (front plane). */
  const frameColor = tokenColor('color-mix(in srgb, var(--ink) 85%, black)')
  const frameParts: THREE.BufferGeometry[] = []
  const FT = 0.1
  for (const room of HOUSE_ROOMS) {
    const z = room.d / 2 + 0.05
    const y0 = room.floorY
    const y1 = room.floorY + room.h
    const x0 = room.cx - room.w / 2
    const x1 = room.cx + room.w / 2
    frameParts.push(box(room.w + FT, FT, FT, room.cx, y0, z))
    frameParts.push(box(room.w + FT, FT, FT, room.cx, y1, z))
    frameParts.push(box(FT, room.h, FT, x0, (y0 + y1) / 2, z))
    frameParts.push(box(FT, room.h, FT, x1, (y0 + y1) / 2, z))
  }
  const frameGeo = mergeGeometries(frameParts, false)
  frameParts.forEach((g) => g.dispose())
  const frameMat = new THREE.MeshBasicMaterial({ color: frameColor })
  group.add(new THREE.Mesh(frameGeo, frameMat))
  disposables.push(frameGeo, frameMat)

  const setRoomState = (key: RoomKey, state: RoomState) => {
    const old = rooms[key]
    if (old.state === state) return
    group.remove(old.group)
    old.dispose()
    const room = HOUSE_ROOMS.find((r) => r.key === key)!
    const vol = volumeFor(room, state, studyAlbedo)
    rooms[key] = vol
    vol.group.userData.roomKey = key
    group.add(vol.group)
  }

  return {
    group,
    rooms,
    decodedBytes: 0,
    setRoomState,
    dispose: () => {
      Object.values(rooms).forEach((r) => r.dispose())
      disposables.forEach((d) => d.dispose())
    },
  }
}

/* <=2-resident texture-room manager (BUDGET-2ROOM discipline). Focus mode may
 * texture at most two revealed rooms; promoting a third evicts the LRU.
 * Overview mode evicts all (decoded returns to 0). Decoded bytes are accounted
 * separately from GPU bytes (DEVIATION-WP25-DECODED). */
export interface ResidentTexture {
  key: RoomKey
  texture: THREE.Texture
  decodedBytes: number
  lastUse: number
}

export class TextureRoomManager {
  readonly cap = 2
  private resident = new Map<RoomKey, ResidentTexture>()
  private clock = 0
  constructor(private register: (t: THREE.Texture) => void) {}

  get count() {
    return this.resident.size
  }
  get decodedBytes() {
    let sum = 0
    for (const r of this.resident.values()) sum += r.decodedBytes
    return sum
  }
  keys(): RoomKey[] {
    return [...this.resident.keys()]
  }

  /* Promote a room to textured. Returns the eviction (if any). The caller
   * supplies the uploaded texture + its decoded byte cost; promote itself is
   * synchronous bookkeeping (the <=33ms budget covers upload, measured by the
   * caller around createImageBitmap + texImage2D). */
  promote(key: RoomKey, texture: THREE.Texture, decodedBytes: number): RoomKey | null {
    this.clock += 1
    const existing = this.resident.get(key)
    if (existing) {
      existing.lastUse = this.clock
      return null
    }
    let evicted: RoomKey | null = null
    if (this.resident.size >= this.cap) {
      let lru: ResidentTexture | null = null
      for (const r of this.resident.values()) if (!lru || r.lastUse < lru.lastUse) lru = r
      if (lru) {
        evicted = lru.key
        this.resident.delete(lru.key)
        lru.texture.dispose()
      }
    }
    this.register(texture)
    this.resident.set(key, { key, texture, decodedBytes, lastUse: this.clock })
    return evicted
  }

  evict(key: RoomKey) {
    const r = this.resident.get(key)
    if (!r) return
    this.resident.delete(key)
    r.texture.dispose()
  }

  evictAll() {
    for (const r of this.resident.values()) r.texture.dispose()
    this.resident.clear()
  }
}
