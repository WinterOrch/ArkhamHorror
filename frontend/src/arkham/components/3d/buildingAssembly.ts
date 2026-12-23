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
import { buildRoomShell, tokenColor, type StudyAlbedo, type WallOpening } from './roomShell'
import {
  HOUSE_ROOMS,
  SLAB_T,
  SHELL,
  WALL_PLACEMENTS,
  ROOM_D,
  Z_ORBIT,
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
  /* SPEC v1.3 pins60: rail-door picture-rail / door-trim albedo (600x10). */
  rail: THREE.Texture
  dispose: () => void
}
const SHELL_STRIP_URLS = {
  /* SPEC v1.3 pins60 (bake-v13 T1 wobble/T2 grain): roof-shingle + clapboard
   * rebound to the pal32 AVIF masters (frozen UV periods unchanged). facade/seal
   * carry (not in pins60). */
  roof: '/diorama/v13/roof-shingle-albedo.avif',
  facade: '/diorama/shell-strips/facade.png',
  clapboard: '/diorama/v13/clapboard-albedo.avif',
  seal: '/diorama/shell-strips/seal.png',
  rail: '/diorama/v13/rail-door-albedo.avif',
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
  const [roof, facade, clapboard, seal, rail] = await Promise.all([
    load(SHELL_STRIP_URLS.roof),
    load(SHELL_STRIP_URLS.facade),
    load(SHELL_STRIP_URLS.clapboard),
    load(SHELL_STRIP_URLS.seal),
    load(SHELL_STRIP_URLS.rail),
  ])
  const all = [roof, facade, clapboard, seal, rail]
  return {
    roof,
    facade,
    clapboard,
    seal,
    rail,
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

/* SPEC v1.1 R7: true window/door openings for a revealed room (WALL_PLACEMENTS
 * single source; x from room cx, y from floor). Cellar has no public window. */
function openingsFor(room: HouseRoom): WallOpening[] {
  const out: WallOpening[] = []
  if (room.key === 'cellar') return out
  const wx = WALL_PLACEMENTS.windowX[room.key]
  if (wx !== undefined)
    out.push({
      x: wx,
      y: WALL_PLACEMENTS.window.y,
      w: WALL_PLACEMENTS.window.w,
      h: WALL_PLACEMENTS.window.h,
      kind: 'window',
    })
  const dx = WALL_PLACEMENTS.doorX[room.key]
  if (dx !== undefined)
    out.push({
      x: dx,
      y: WALL_PLACEMENTS.door.y,
      w: WALL_PLACEMENTS.door.w,
      h: WALL_PLACEMENTS.door.h,
      kind: 'door',
    })
  return out
}

function revealedVolume(
  room: HouseRoom,
  studyAlbedo?: StudyAlbedo,
  roomAlbedos?: Record<string, StudyAlbedo>,
): RoomVolume {
  /* WP25-10 ④ + SPEC v1.3 pins60 T3/T4: the study binds the D9 wall/ceiling/floor
   * albedo; the other revealed rooms bind their per-room back-wall master (shared
   * wainscot/ceiling/floor). R7: true openings + glass. */
  const albedo = room.key === 'study' ? studyAlbedo : roomAlbedos?.[room.key]
  const shell = buildRoomShell(albedo, openingsFor(room))
  shell.group.position.set(room.cx, room.floorY, 0)
  return { key: room.key, state: 'revealed', group: shell.group, dispose: shell.dispose }
}

function volumeFor(
  room: HouseRoom,
  state: RoomState,
  studyAlbedo?: StudyAlbedo,
  strips?: ShellStrips,
  roomAlbedos?: Record<string, StudyAlbedo>,
): RoomVolume {
  if (state === 'revealed') return revealedVolume(room, studyAlbedo, roomAlbedos)
  if (state === 'unrevealed-in-play') return blackVolume(room)
  return sealedVolume(room, strips)
}

export interface HouseAssembly {
  group: THREE.Group
  rooms: Record<RoomKey, RoomVolume>
  /* procedural assembly carries no decoded image bytes. */
  decodedBytes: number
  setRoomState: (key: RoomKey, state: RoomState) => void
  /* D4 FLOOR/WALL-BIND: the landscape shell reveals the study POST-mount
   * (setGame fixture); the albedo/strips load after buildHouse, so the assembly
   * must accept them later and rebuild the study room shell with the bake. */
  setStudyAlbedo: (
    albedo?: StudyAlbedo,
    strips?: ShellStrips,
    roomAlbedos?: Record<string, StudyAlbedo>,
  ) => void
  dispose: () => void
}

export function buildHouse(
  states: Record<RoomKey, RoomState>,
  studyAlbedo?: StudyAlbedo,
  strips?: ShellStrips,
  roomAlbedos?: Record<string, StudyAlbedo>,
): HouseAssembly {
  const group = new THREE.Group()
  const disposables: { dispose: () => void }[] = []
  const rooms = {} as Record<RoomKey, RoomVolume>
  /* mutable refs so setStudyAlbedo (post-mount landscape reveal) rebinds. */
  let albedoRef = studyAlbedo
  let stripsRef = strips
  let backwallsRef = roomAlbedos

  for (const room of HOUSE_ROOMS) {
    const vol = volumeFor(room, states[room.key], albedoRef, stripsRef, backwallsRef)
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
  const ridgeY = SHELL.ridgeDatum /* 5.7554m registered facade/ridge datum (R1') */
  const eaveY = ridgeY - SHELL.roofRise /* 4.25m eave */
  /* SPEC v1.2 R1' roof single source: half-span = (ROOM_D 4.0 + 2x cornice 0.15)/2
   * = 2.15 INDEPENDENT constant (FORBIDDEN facadeW derivation; 3.00/9.00 void);
   * rise 1.5054 / 35deg / slope 2.6246 (=2.15/cos35; 3.66/4.03 void); ridge =
   * eave 4.25 + rise = 5.7554. facadeW = 3 bay x ROOM_W 6.00 = 18.00; plan span =
   * facadeW + 2x cornice = 18.30. Ridge runs along X (the full facade); the two
   * shingle slopes face +/-Z so the front camera reads shingles; gable triangles
   * face +/-X (clapboard). UV divisor = slope 2.6246 / per-bay 6.00 (roof-bay
   * strip 600x262). */
  const facadeWidth = SHELL.facadeW /* 18.00 full three-bay facade */
  const roofW = facadeWidth + 2 * SHELL.cornice /* 18.30 plan span (X ridge) */
  const halfDepth = SHELL.roofHalfSpan /* 2.15 slope half-span (Z), independent (R1') */
  const slopeLen = SHELL.roofSlope /* 2.6246 = 2.15/cos35 (R1') */
  const slopeAng = Math.atan2(SHELL.roofRise, halfDepth) /* 35deg */
  const roofColor = tokenColor('color-mix(in srgb, var(--surface-panel) 70%, var(--ink))')
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(roofW, 0.12, slopeLen)
    g.rotateX(s * slopeAng)
    g.translate(attic.cx, eaveY + SHELL.roofRise / 2, (s * halfDepth) / 2)
    let m: THREE.Mesh
    /* SPEC v1.2 R1' full-span: the ridge runs the full X 18.30 and both +/-Z
     * slopes span the whole facade. The attic set-aside seal plane (z~1.22,
     * nearer the below-eave overview camera) otherwise perspective-occludes the
     * farther ridge (z~0) over the middle bay, reading as a left-only roof in
     * the poster. Render the roof planes over the room volumes (depthTest off,
     * renderOrder 1); the chimney pierces above them (renderOrder 2). */
    if (strips) {
      const mat = new THREE.MeshBasicMaterial({ map: strips.roof, depthTest: false })
      const uv = g.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, uv.getX(i) * (roofW / 6.0), uv.getY(i) * (slopeLen / 2.6246))
      uv.needsUpdate = true
      m = new THREE.Mesh(g, mat)
      disposables.push(mat)
    } else {
      m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: roofColor, depthTest: false }))
      disposables.push(m.material as THREE.Material)
    }
    m.renderOrder = 1
    group.add(m)
    disposables.push(g)
  }
  /* gable end triangles (+/-X) — clapboard facade. */
  const gableShape = new THREE.Shape()
  gableShape.moveTo(-halfDepth, 0)
  gableShape.lineTo(halfDepth, 0)
  gableShape.lineTo(0, SHELL.roofRise)
  gableShape.closePath()
  const gableGeo = new THREE.ShapeGeometry(gableShape)
  const gableMat = strips
    ? new THREE.MeshBasicMaterial({ map: strips.clapboard, depthTest: false })
    : new THREE.MeshBasicMaterial({
        color: tokenColor('color-mix(in srgb, var(--parchment-dim) 60%, var(--warm-dim))'),
        depthTest: false,
      })
  for (const s of [-1, 1]) {
    const gable = new THREE.Mesh(gableGeo, gableMat)
    gable.rotation.y = Math.PI / 2
    gable.position.set(attic.cx + (s * roofW) / 2, eaveY, 0)
    gable.renderOrder = 1 /* co-planar with the roof planes (R1' full span) */
    group.add(gable)
  }
  disposables.push(gableGeo, gableMat)
  /* SPEC v1.2 R5' chimney: base y2.10 / height 3.9554 / cap 6.0554 (=ridge
   * 5.7554+0.30), piercing the front (+Z) roof slope; local clearance >= 0.15. */
  const chimH = SHELL.chimneyTop - SHELL.chimneyBase /* 3.9554 (R5') */
  const chimGeo = box(0.5, chimH, 0.5, attic.cx + 1.0, SHELL.chimneyBase + chimH / 2, 1.5)
  const chimMat = new THREE.MeshBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--stamp-oxide) 45%, var(--surface-panel))'),
  })
  const chimMesh = new THREE.Mesh(chimGeo, chimMat)
  chimMesh.renderOrder = 2 /* pierces the roof planes (renderOrder 1) */
  group.add(chimMesh)
  disposables.push(chimGeo, chimMat)
  /* cornice bands at the front/back eave (projection 0.15). */
  const trimColor = tokenColor('color-mix(in srgb, var(--parchment-dim) 70%, var(--warm-dim))')
  const corniceMat = new THREE.MeshBasicMaterial({ color: trimColor })
  for (const s of [-1, 1]) {
    const corniceGeo = box(roofW + 0.4, SHELL.cornice, 0.2, attic.cx, eaveY, s * halfDepth)
    group.add(new THREE.Mesh(corniceGeo, corniceMat))
    disposables.push(corniceGeo)
  }
  disposables.push(corniceMat)
  /* D3 RAIL-BEAM: baseboard (0.12) / picture rail (0.90) / water table are
   * wall-attached strips on the back-wall plane (depth 0.025m), per room —
   * never beams crossing the room volume. P2: pal8 wood/ink tone (ink + oxide
   * red-brown), not the previous gray (ink + warm-dim). */
  const trimMat2 = new THREE.MeshBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--ink) 60%, var(--stamp-oxide) 40%)'),
  })
  /* SPEC v1.3 pins60: picture rail binds the rail-door albedo (600x10 strip);
   * baseboard / water table keep the procedural ink-oxide trim color. */
  const railMat = strips?.rail ? new THREE.MeshBasicMaterial({ map: strips.rail }) : trimMat2
  if (railMat !== trimMat2) disposables.push(railMat)
  const wz = WALL_PLACEMENTS.wallZ + WALL_PLACEMENTS.stripDepth / 2 + 0.06
  for (const room of HOUSE_ROOMS) {
    /* SPEC v1.1 R7/A2: rail strip breaks at window x±0.40 / door x±0.45 (per
     * bay); baseboard breaks at the doorway (door x±0.45). Emit segments. */
    const x0 = room.cx - room.w / 2
    const x1 = room.cx + room.w / 2
    const wx = WALL_PLACEMENTS.windowX[room.key]
    const dx = WALL_PLACEMENTS.doorX[room.key]
    const railBreaks: [number, number][] = []
    if (wx !== undefined) railBreaks.push([room.cx + wx - 0.4, room.cx + wx + 0.4])
    if (dx !== undefined) railBreaks.push([room.cx + dx - 0.45, room.cx + dx + 0.45])
    const baseBreaks: [number, number][] =
      dx !== undefined ? [[room.cx + dx - 0.45, room.cx + dx + 0.45]] : []
    const emit = (
      y: number,
      h: number,
      breaks: [number, number][],
      mat: THREE.Material = trimMat2,
    ) => {
      const bs = breaks.slice().sort((a, b) => a[0] - b[0])
      let cur = x0
      for (const [b0, b1] of bs) {
        if (b0 > cur) {
          const g = box(b0 - cur, h, WALL_PLACEMENTS.stripDepth, (cur + b0) / 2, y, wz)
          group.add(new THREE.Mesh(g, mat))
          disposables.push(g)
        }
        cur = Math.max(cur, b1)
      }
      if (x1 > cur) {
        const g = box(x1 - cur, h, WALL_PLACEMENTS.stripDepth, (cur + x1) / 2, y, wz)
        group.add(new THREE.Mesh(g, mat))
        disposables.push(g)
      }
    }
    emit(room.floorY + SHELL.baseboard / 2, SHELL.baseboard, baseBreaks)
    emit(room.floorY + SHELL.railH, 0.06, railBreaks, railMat)
  }
  const waterGeo = box(spanW + 0.4, 0.18, WALL_PLACEMENTS.stripDepth, midX, 0.09, wz)
  group.add(new THREE.Mesh(waterGeo, trimMat2))
  disposables.push(waterGeo, trimMat2)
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
  /* D2 FRAME-PLACEMENT: public window + door openings ON the back-wall plane
   * (WALL_PLACEMENTS single source), never floating in the room volume. Ink
   * frames flush with the back wall (z = -ROOM_D/2). */
  const winColor = tokenColor('color-mix(in srgb, var(--ink) 80%, black)')
  const winParts: THREE.BufferGeometry[] = []
  const { window: win, door } = WALL_PLACEMENTS
  const frameZ = WALL_PLACEMENTS.wallZ + 0.07
  const ft = 0.1 /* frame member thickness */
  const fd = 0.06 /* frame depth (flush wall trim) */
  const addFrame = (cx: number, cy: number, w: number, h: number) => {
    winParts.push(box(w + ft, ft, fd, cx, cy + h / 2, frameZ))
    winParts.push(box(w + ft, ft, fd, cx, cy - h / 2, frameZ))
    winParts.push(box(ft, h, fd, cx - w / 2, cy, frameZ))
    winParts.push(box(ft, h, fd, cx + w / 2, cy, frameZ))
  }
  for (const room of HOUSE_ROOMS) {
    if (room.key === 'cellar') continue
    const wx = WALL_PLACEMENTS.windowX[room.key]
    if (wx !== undefined) addFrame(room.cx + wx, room.floorY + win.y, win.w, win.h)
    const dx = WALL_PLACEMENTS.doorX[room.key]
    if (dx !== undefined) addFrame(room.cx + dx, room.floorY + door.y, door.w, door.h)
  }
  const winGeo = mergeGeometries(winParts, false)
  winParts.forEach((g) => g.dispose())
  const winMat = new THREE.MeshBasicMaterial({ color: winColor })
  group.add(new THREE.Mesh(winGeo, winMat))
  disposables.push(winGeo, winMat)

  /* Comic panel frames (SPEC v1.3 T7): a THICK clean pal8-ink pure-black border
   * around each room cell at the T8 section-cut layer (FRONT_Z 1.72; the former
   * cream / thin ink-85 frame at room.d/2+0.05 is void). Reads as the cutaway
   * comic panel black frame; color-mix --ink toward black ~ pal8 ink, zero new hex. */
  const frameColor = tokenColor('color-mix(in srgb, var(--ink) 60%, black)')
  const frameParts: THREE.BufferGeometry[] = []
  const FT = 0.18
  for (const room of HOUSE_ROOMS) {
    const z = Z_ORBIT.sectionCut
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
    const vol = volumeFor(room, state, albedoRef, stripsRef, backwallsRef)
    rooms[key] = vol
    vol.group.userData.roomKey = key
    group.add(vol.group)
  }

  return {
    group,
    rooms,
    decodedBytes: 0,
    setRoomState,
    setStudyAlbedo: (
      albedo?: StudyAlbedo,
      strips?: ShellStrips,
      roomAlbedos?: Record<string, StudyAlbedo>,
    ) => {
      albedoRef = albedo
      stripsRef = strips
      if (roomAlbedos) backwallsRef = roomAlbedos
    },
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
