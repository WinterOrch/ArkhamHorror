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
import {
  HOUSE_ROOMS,
  SLAB_T,
  SHELL,
  ROOM_D,
  type HouseRoom,
  type RoomKey,
  type RoomState,
} from './houseLayout'

const ROOM_D_MAX = Math.max(...HOUSE_ROOMS.map((r) => r.d))

/* WP25-10 ②③: half-res shell strips (t18 re-ink, t1g CLOSED turn49). The roof,
 * clapboard facade and boarded seal bind baked RGB albedo; corner boards, water
 * table, cornice, baseboard, picture rail, stair, chimney and window openings
 * are t14 PROCEDURAL (zero decoded bytes). Strips are @100 half-res tileable. */
export interface ShellStrips {
  roof: THREE.Texture
  facade: THREE.Texture
  clapboard: THREE.Texture
  seal: THREE.Texture
  dispose: () => void
}
const SHELL_STRIP_URLS = {
  roof: '/diorama/shell-strips/roof.png',
  facade: '/diorama/shell-strips/facade.png',
  clapboard: '/diorama/shell-strips/clapboard.png',
  seal: '/diorama/shell-strips/seal.png',
}
export async function loadShellStrips(
  registerTexture: (t: THREE.Texture) => void,
  unregisterTexture: (t: THREE.Texture) => void,
): Promise<ShellStrips> {
  const loader = new THREE.TextureLoader()
  const load = (url: string): Promise<THREE.Texture> =>
    new Promise((resolve, reject) => {
      loader.load(
        url,
        (t) => {
          t.wrapS = THREE.RepeatWrapping
          t.wrapT = THREE.RepeatWrapping
          t.colorSpace = THREE.SRGBColorSpace
          t.flipY = true
          registerTexture(t)
          resolve(t)
        },
        undefined,
        reject,
      )
    })
  const [roof, facade, clapboard, seal] = await Promise.all([
    load(SHELL_STRIP_URLS.roof),
    load(SHELL_STRIP_URLS.facade),
    load(SHELL_STRIP_URLS.clapboard),
    load(SHELL_STRIP_URLS.seal),
  ])
  const all = [roof, facade, clapboard, seal]
  return {
    roof,
    facade,
    clapboard,
    seal,
    dispose: () =>
      all.forEach((t) => {
        unregisterTexture(t)
        t.dispose()
      }),
  }
}
/* A plane whose UVs tile a strip across the surface metres (rx,ry repeats). */
function stripPlane(w: number, h: number, rx: number, ry: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry)
  uv.needsUpdate = true
  return new THREE.Mesh(g, mat)
}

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

/* Generic sealed node: a set-aside room. WP25-10 ②: boarded GREY seal + a
 * horizontal seal stripe + a wax ring (replaces the diagonal red-X stripes).
 * The boarded seal binds the t18 seal strip (cream painted boards + oxblood wax
 * disc); the wax ring is a procedural torus around the disc. Name is allowed
 * only from the public setup list (HUD layer, never pips/shroud/traits here). */
function sealedVolume(room: HouseRoom, strips?: ShellStrips): RoomVolume {
  const group = new THREE.Group()
  const w = room.w * 0.82
  const h = room.h * 0.82
  const d = room.d * 0.6
  const cy = h / 2 + (room.h - h) / 2
  const color = tokenColor('color-mix(in srgb, var(--warm-dim) 55%, var(--surface-panel))')
  const geo = box(w, h, d, 0, cy, 0)
  const mat = new THREE.MeshBasicMaterial({ color })
  group.add(new THREE.Mesh(geo, mat))
  const disposables: { dispose: () => void }[] = [geo, mat]
  /* boarded seal albedo on the front face (3.0x3.0m strip tiled to the face). */
  if (strips) {
    const sealMat = new THREE.MeshBasicMaterial({ map: strips.seal })
    const face = stripPlane(w, h, w / 3.0, h / 3.0, sealMat)
    face.position.set(0, cy, d / 2 + 0.02)
    group.add(face)
    disposables.push(sealMat, face.geometry)
  }
  /* horizontal seal stripe across the front (boarded band, not diagonal X). */
  const stripeColor = tokenColor('color-mix(in srgb, var(--stamp-oxide) 60%, var(--warm-dim))')
  const stripeGeo = box(w * 1.02, 0.14, 0.05, 0, cy, d / 2 + 0.05)
  const stripeMat = new THREE.MeshBasicMaterial({ color: stripeColor })
  group.add(new THREE.Mesh(stripeGeo, stripeMat))
  disposables.push(stripeGeo, stripeMat)
  /* wax ring: a procedural torus around the seal disc centre (stamp-oxide). */
  const ringGeo = new THREE.TorusGeometry(0.32, 0.06, 8, 24)
  const ringMat = new THREE.MeshBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--stamp-oxide) 80%, var(--ink))'),
  })
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.position.set(0, cy, d / 2 + 0.07)
  group.add(ring)
  disposables.push(ringGeo, ringMat)
  const edgeGeo = new THREE.EdgesGeometry(geo, 30)
  const edgeMat = new THREE.LineBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--ink) 80%, black)'),
  })
  group.add(new THREE.LineSegments(edgeGeo, edgeMat))
  disposables.push(edgeGeo, edgeMat)
  group.position.set(room.cx, room.floorY, 0)
  return {
    key: room.key,
    state: 'set-aside',
    group,
    dispose: () => disposables.forEach((d) => d.dispose()),
  }
}

function revealedVolume(room: HouseRoom, studyAlbedo?: StudyAlbedo): RoomVolume {
  /* WP25-10 ④: only the study binds the D9 wall/ceiling/floor albedo; other
   * revealed rooms keep the generic color-mix shell. */
  const shell = buildRoomShell(room.key === 'study' ? studyAlbedo : undefined)
  shell.group.position.set(room.cx, room.floorY, 0)
  return { key: room.key, state: 'revealed', group: shell.group, dispose: shell.dispose }
}

function volumeFor(
  room: HouseRoom,
  state: RoomState,
  studyAlbedo?: StudyAlbedo,
  strips?: ShellStrips,
): RoomVolume {
  if (state === 'revealed') return revealedVolume(room, studyAlbedo)
  if (state === 'unrevealed-in-play') return blackVolume(room)
  return sealedVolume(room, strips)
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
  strips?: ShellStrips,
): HouseAssembly {
  const group = new THREE.Group()
  const disposables: { dispose: () => void }[] = []
  const rooms = {} as Record<RoomKey, RoomVolume>

  for (const room of HOUSE_ROOMS) {
    const vol = volumeFor(room, states[room.key], studyAlbedo, strips)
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
  const slabGeo = mergeGeometries(slabParts, false)
  slabParts.forEach((g) => g.dispose())
  const slabMat = new THREE.MeshBasicMaterial({ color: slabColor })
  group.add(new THREE.Mesh(slabGeo, slabMat))
  disposables.push(slabGeo, slabMat)

  /* WP25-10 ② shell geometry upgrade v2 (SHELL registration, single source).
   * Pitched gable roof over the attic (rise 2.10 / ridge datum 6.35 / facade
   * 6.35), chimney, cornice, clapboard facade + corner boards + water table,
   * baseboard + picture rail, the hallway stair (run 4.00 / 16 steps / rise
   * 2.80) and public window openings. Procedural trim carries zero decoded
   * bytes; roof / clapboard / facade bind the t18 half-res strips. */
  const attic = HOUSE_ROOMS.find((r) => r.key === 'attic')!
  const ridgeY = SHELL.ridgeDatum /* 6.35m registered facade/ridge datum */
  const eaveY = ridgeY - SHELL.roofRise /* 4.25m eave */
  const halfSpan = SHELL.facadeW / 2
  const slopeLen = Math.hypot(halfSpan, SHELL.roofRise)
  const slopeAng = Math.atan2(SHELL.roofRise, halfSpan)
  const roofD = ROOM_D + 0.5
  const roofColor = tokenColor('color-mix(in srgb, var(--surface-panel) 70%, var(--ink))')
  /* two sloped roof planes (ridge runs along Z depth). */
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(slopeLen, 0.12, roofD)
    g.rotateZ(-s * slopeAng)
    g.translate(attic.cx + (s * halfSpan) / 2, eaveY + SHELL.roofRise / 2, 0)
    let m: THREE.Mesh
    if (strips) {
      const mat = new THREE.MeshBasicMaterial({ map: strips.roof })
      const uv = g.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, uv.getX(i) * (slopeLen / 6.35), uv.getY(i) * (roofD / 4.03))
      uv.needsUpdate = true
      m = new THREE.Mesh(g, mat)
      disposables.push(mat)
    } else {
      m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: roofColor }))
      disposables.push(m.material as THREE.Material)
    }
    group.add(m)
    disposables.push(g)
  }
  /* gable end triangle (front) — clapboard facade. */
  const gableShape = new THREE.Shape()
  gableShape.moveTo(-halfSpan, 0)
  gableShape.lineTo(halfSpan, 0)
  gableShape.lineTo(0, SHELL.roofRise)
  gableShape.closePath()
  const gableGeo = new THREE.ShapeGeometry(gableShape)
  const gableMat = strips
    ? new THREE.MeshBasicMaterial({ map: strips.clapboard })
    : new THREE.MeshBasicMaterial({
        color: tokenColor('color-mix(in srgb, var(--parchment-dim) 60%, var(--warm-dim))'),
      })
  const gable = new THREE.Mesh(gableGeo, gableMat)
  gable.position.set(attic.cx, eaveY, ROOM_D / 2 + 0.26)
  group.add(gable)
  disposables.push(gableGeo, gableMat)
  /* chimney (base 4.55 / cap 5.75) on the right roof slope. */
  const chimH = SHELL.chimneyTop - SHELL.chimneyBase
  const chimGeo = box(0.5, chimH, 0.5, attic.cx + 2.4, SHELL.chimneyBase + chimH / 2, 0)
  const chimMat = new THREE.MeshBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--stamp-oxide) 45%, var(--surface-panel))'),
  })
  group.add(new THREE.Mesh(chimGeo, chimMat))
  disposables.push(chimGeo, chimMat)
  /* cornice band at the eave (projection 0.15) + water table at ground line. */
  const trimColor = tokenColor('color-mix(in srgb, var(--parchment-dim) 70%, var(--warm-dim))')
  const corniceGeo = box(SHELL.facadeW + 0.3, SHELL.cornice, ROOM_D + 0.6, attic.cx, eaveY, 0)
  const corniceMat = new THREE.MeshBasicMaterial({ color: trimColor })
  group.add(new THREE.Mesh(corniceGeo, corniceMat))
  disposables.push(corniceGeo, corniceMat)
  const waterGeo = box(spanW + 0.4, 0.18, ROOM_D_MAX + 0.5, midX, 0.09, 0)
  const waterMat = new THREE.MeshBasicMaterial({ color: trimColor })
  group.add(new THREE.Mesh(waterGeo, waterMat))
  disposables.push(waterGeo, waterMat)
  /* baseboard (0.12) + picture rail (0.90) on the ground-floor front face. */
  const baseGeo = box(
    spanW + 0.4,
    SHELL.baseboard,
    0.06,
    midX,
    SHELL.baseboard / 2,
    ROOM_D / 2 + 0.08,
  )
  const railGeo = box(spanW + 0.4, 0.06, 0.06, midX, SHELL.railH, ROOM_D / 2 + 0.08)
  const trimMat2 = new THREE.MeshBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--ink) 55%, var(--warm-dim))'),
  })
  group.add(new THREE.Mesh(baseGeo, trimMat2))
  group.add(new THREE.Mesh(railGeo, trimMat2))
  disposables.push(baseGeo, railGeo, trimMat2)
  /* hallway stair: single source run 4.00 / 16 steps / rise 2.80. */
  const hallway = HOUSE_ROOMS.find((r) => r.key === 'hallway')!
  const stepRun = SHELL.stairRun / SHELL.stairSteps
  const stepRise = SHELL.stairRise / SHELL.stairSteps
  const stairParts: THREE.BufferGeometry[] = []
  for (let i = 0; i < SHELL.stairSteps; i++) {
    const sx = hallway.cx - SHELL.stairRun / 2 + stepRun * (i + 0.5)
    const sy = stepRise * (i + 0.5)
    stairParts.push(box(stepRun, stepRise, 1.0, sx, sy, ROOM_D / 2 - 0.6))
  }
  const stairGeo = mergeGeometries(stairParts, false)
  stairParts.forEach((g) => g.dispose())
  const stairMat = new THREE.MeshBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--warm-dim) 60%, var(--surface-panel))'),
  })
  group.add(new THREE.Mesh(stairGeo, stairMat))
  disposables.push(stairGeo, stairMat)
  /* public window openings (setup): ink frames on the facade, ground + upper. */
  const winColor = tokenColor('color-mix(in srgb, var(--ink) 80%, black)')
  const winParts: THREE.BufferGeometry[] = []
  const winW = 0.9
  const winH = 1.2
  for (const room of HOUSE_ROOMS) {
    if (room.key === 'cellar') continue
    const wy = room.floorY + 1.5
    const wz = room.d / 2 + 0.09
    winParts.push(box(winW + 0.12, 0.1, 0.08, room.cx, wy + winH / 2, wz))
    winParts.push(box(winW + 0.12, 0.1, 0.08, room.cx, wy - winH / 2, wz))
    winParts.push(box(0.1, winH, 0.08, room.cx - winW / 2, wy, wz))
    winParts.push(box(0.1, winH, 0.08, room.cx + winW / 2, wy, wz))
  }
  const winGeo = mergeGeometries(winParts, false)
  winParts.forEach((g) => g.dispose())
  const winMat = new THREE.MeshBasicMaterial({ color: winColor })
  group.add(new THREE.Mesh(winGeo, winMat))
  disposables.push(winGeo, winMat)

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
    const vol = volumeFor(room, state, studyAlbedo, strips)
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
