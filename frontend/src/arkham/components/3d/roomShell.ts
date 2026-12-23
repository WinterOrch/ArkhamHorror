/* WP25-1 · procedural single-room shell (decision-gate spike).
 *
 * Metric: 1 world unit = 1 metre (scale-ruler single source). The shell is an
 * empty cross-section box (floor + walls + ceiling beams) built from merged
 * geometry (mergeGeometries) with unlit MeshBasicMaterial. Colours come from
 * runtime color-mix of frozen tokens -> THREE.Color (zero new hex, F3 tokens
 * loaded first). Large-building assembly (WP25-2) extends this same primitive.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Z_ORBIT } from './houseLayout'

export const ROOM_METRES = { width: 6, depth: 4, height: 2.8 }

/* Resolve a color-mix(token) expression to a THREE.Color at runtime by probing
 * computed style -- no hardcoded hex enters the 3D layer. */
export function tokenColor(expr: string): THREE.Color {
  const probe = document.createElement('span')
  probe.style.color = expr
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const rgb = getComputedStyle(probe).color
  probe.remove()
  /* Chrome resolves color-mix() to the modern `color(srgb r g b)` form (0-1
   * floats); older engines return `rgb()/rgba()` (0-255). Parse both and convert
   * sRGB -> the renderer's linear working space. */
  const cm = rgb.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/)
  if (cm) return new THREE.Color().setRGB(+cm[1], +cm[2], +cm[3], THREE.SRGBColorSpace)
  const m = rgb.match(/rgba?\(([^)]+)\)/)
  if (!m) return new THREE.Color(0x1c1b1a)
  const [r, g, b] = m[1].split(',').map((v) => parseFloat(v) / 255)
  return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace)
}

export interface RoomShell {
  group: THREE.Group
  metres: typeof ROOM_METRES
  dispose: () => void
}

/* SPEC v1.1 R7: a true window/door opening cut into the back wall (x/y relative
 * to the room centre / floor; w/h metres). kind 'window' gets a cheap glass pane;
 * 'door' is an open doorway. */
export interface WallOpening {
  x: number
  y: number
  w: number
  h: number
  kind: 'window' | 'door'
}

/* WP25-10 ④ (I10 study wall/ceiling/floor albedo, D9 t18 strips). The study
 * shell binds baked RGB albedo: wainscot lower 0.90m + wallpaper field upper
 * 1.90m on the three inner wall faces, plaster ceiling, ink-line floor. Other
 * rooms keep the generic color-mix shell (unrevealed = black volume, C1/E).
 * Strips are 3.00m-wide tileable @200 (wallpaper/wainscot) / @100 half-res
 * (ceiling/floor); per-plane UV scaling tiles them to the surface metres with a
 * SINGLE shared RepeatWrapping texture per type (no clones -> gpuInfo counts each
 * once via the texture registry). Textures are owned by the loader caller. */
export interface StudyAlbedo {
  wallpaper: THREE.Texture
  wainscot: THREE.Texture
  ceiling: THREE.Texture
  floor: THREE.Texture
  dispose: () => void
}

export const STUDY_ALBEDO_URLS = {
  /* SPEC v1.3.1 pins62 (bake-v131 calibration C1-C6): study back wall =
   * backwall-study (full three-band master); floor = floor-plank. The wainscot
   * plane samples the back-wall master lower section via UV y-range
   * (WAINSCOT_FRAC) -> no separate wainscot.png (C3 convex value-step, no
   * dot-grid). ceiling carries (not in pins62). */
  wallpaper: '/diorama/v13/backwall-study-albedo.avif',
  ceiling: '/diorama/study-albedo/ceiling.png',
  floor: '/diorama/v13/floor-plank-albedo.avif',
} as const

/* SPEC v1.3 pins60 T3/T4: per-room back-wall albedo (five narrative palettes).
 * study carries via STUDY_ALBEDO_URLS.wallpaper; the other four revealed rooms
 * bind their own back-wall master (wainscot/ceiling/floor shared). */
export const ROOM_BACKWALL_URLS: Record<string, string> = {
  study: '/diorama/v13/backwall-study-albedo.avif',
  hallway: '/diorama/v13/backwall-hallway-albedo.avif',
  attic: '/diorama/v13/backwall-attic-albedo.avif',
  cellar: '/diorama/v13/backwall-cellar-albedo.avif',
  parlor: '/diorama/v13/backwall-parlor-albedo.avif',
}

/* strip physical tile widths in metres (single source for UV tiling, derived
 * from the D9 texture pattern counts x the scale-ruler period targets, t1c
 * C5-turn47 bake pin: wallpaper stripe 0.10m (strip bakes 15 stripes -> 1.5m),
 * wainscot panel 0.50m (10 panels -> 5.0m), floor board width 0.10m (strip bakes
 * 30 boards -> 3.0m) x plank length 0.60m (6 rows -> 3.6m). The 3.00m generic
 * strip stays for the plain plaster ceiling. */
const STRIP_W = 3.0
/* SPEC v1.3.1 wainscot binding: the pins62 back-wall master is the full
 * three-band facade 600x380 @200 = 3.00m wide x 1.90m. Tile widths match the
 * master width (3.00m); frozen periods preserved (wallpaper stripe 0.10m =
 * 30 stripes, wainscot panel 0.50m = 6 panels). The picture-rail splits the
 * master at texture-v WAINSCOT_FRAC from the bottom (measured railY 178-179 /
 * 380 across all 5 rooms): wainscot samples v[0,0.53], wallpaper v[0.53,1]. */
const WALLPAPER_TILE_W = 3.0 /* master 600px = 30 stripes x 0.10m period */
const WAINSCOT_TILE_W = 3.0 /* master 600px = 6 panels x 0.50m panel width */
const WAINSCOT_FRAC = 0.53 /* picture-rail texture-v split (wainscot lower band) */
const FLOOR_TILE_W = 3.0 /* 30 boards x 0.10m board width (C5-turn47 pin) */
const FLOOR_TILE_D = 3.6 /* 6 rows x 0.60m board length (plank 0.10x0.60m) */
const WAINSCOT_H = 0.9
const WALLPAPER_H = 1.9
const CEIL_STRIP_H = 1.5

export async function loadStudyAlbedo(
  registerTexture: (t: THREE.Texture) => void,
  unregisterTexture: (t: THREE.Texture) => void,
): Promise<StudyAlbedo> {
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
  const [wallpaper, ceiling, floor] = await Promise.all([
    load(STUDY_ALBEDO_URLS.wallpaper),
    load(STUDY_ALBEDO_URLS.ceiling),
    load(STUDY_ALBEDO_URLS.floor),
  ])
  /* v1.3.1 wainscot binding: wainscot plane samples the back-wall master lower
   * section via UV y-range (WAINSCOT_FRAC); wainscot === wallpaper texture. */
  const wainscot = wallpaper
  const all = [wallpaper, ceiling, floor]
  return {
    wallpaper,
    wainscot,
    ceiling,
    floor,
    dispose: () =>
      all.forEach((t) => {
        unregisterTexture(t)
        t.dispose()
      }),
  }
}

/* SPEC v1.3 pins60 T3/T4: per-room back-wall albedo map for the four non-study
 * revealed rooms (hallway/attic/cellar/parlor). Each binds its own back-wall
 * master; wainscot/ceiling/floor are shared (loaded once). The study carries via
 * loadStudyAlbedo. The map owns texture dispose; per-room StudyAlbedo.dispose is
 * a no-op (roomShell disposes materials/geometry, the map disposes textures). */
export interface RoomAlbedoMap {
  rooms: Record<string, StudyAlbedo>
  dispose: () => void
}

export async function loadRoomAlbedos(
  registerTexture: (t: THREE.Texture) => void,
  unregisterTexture: (t: THREE.Texture) => void,
): Promise<RoomAlbedoMap> {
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
  const [ceiling, floor] = await Promise.all([
    load(STUDY_ALBEDO_URLS.ceiling),
    load(STUDY_ALBEDO_URLS.floor),
  ])
  const keys = Object.keys(ROOM_BACKWALL_URLS).filter((k) => k !== 'study')
  const backwalls = await Promise.all(keys.map((k) => load(ROOM_BACKWALL_URLS[k])))
  const all = [ceiling, floor, ...backwalls]
  const rooms: Record<string, StudyAlbedo> = {}
  keys.forEach((k, i) => {
    /* v1.3.1: per-room wainscot samples the room's own back-wall master lower
     * section (UV y-range); wainscot === wallpaper texture. */
    rooms[k] = {
      wallpaper: backwalls[i],
      wainscot: backwalls[i],
      ceiling,
      floor,
      dispose: () => {},
    }
  })
  return {
    rooms,
    dispose: () =>
      all.forEach((t) => {
        unregisterTexture(t)
        t.dispose()
      }),
  }
}

/* A plane whose UVs are scaled to tile a strip across the surface metres.
 * v1.3.1: y0 offsets the UV v-origin so a band can sample a sub-range of the
 * back-wall master (wainscot lower [0,WAINSCOT_FRAC], wallpaper upper). */
function albedoPlane(
  w: number,
  h: number,
  rx: number,
  ry: number,
  mat: THREE.Material,
  y0 = 0,
): THREE.Mesh {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, y0 + uv.getY(i) * ry)
  uv.needsUpdate = true
  return new THREE.Mesh(g, mat)
}

/* SPEC v1.1 R7: an albedo plane (local 0..w x 0..h) with rectangular holes cut
 * for wall openings; ShapeGeometry UVs (= local position) scaled to tile. */
function albedoHoledPlane(
  w: number,
  h: number,
  holes: { x: number; y: number; w: number; h: number }[],
  rx: number,
  ry: number,
  mat: THREE.Material,
  y0 = 0,
): THREE.Mesh {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.lineTo(w, 0)
  shape.lineTo(w, h)
  shape.lineTo(0, h)
  shape.closePath()
  for (const o of holes) {
    const p = new THREE.Path()
    p.moveTo(o.x, o.y)
    p.lineTo(o.x + o.w, o.y)
    p.lineTo(o.x + o.w, o.y + o.h)
    p.lineTo(o.x, o.y + o.h)
    p.closePath()
    shape.holes.push(p)
  }
  const g = new THREE.ShapeGeometry(shape)
  const uv = g.attributes.uv as THREE.BufferAttribute
  /* ShapeGeometry UVs are raw local position (0..w, 0..h); normalise by w/h so
   * the plane tiles rx/ry times (matching albedoPlane), then offset v by y0 to
   * sample the wallpaper upper sub-range of the back-wall master. */
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) / w) * rx, y0 + (uv.getY(i) / h) * ry)
  uv.needsUpdate = true
  return new THREE.Mesh(g, mat)
}

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(x, y, z)
  return g
}

export function buildRoomShell(albedo?: StudyAlbedo, openings: WallOpening[] = []): RoomShell {
  const { width: W, height: H } = ROOM_METRES
  /* SPEC v1.3 T8 Z orbit: the room interior spans backWall..sectionCut. The
   * nominal ROOM_METRES.depth (4.0) is carried for reference; the built shell
   * interior depth ID = 3.52 (back -1.80 -> cut +1.72), centred ZC. */
  const BACK_Z = Z_ORBIT.backWall
  const FRONT_Z = Z_ORBIT.sectionCut
  const ID = FRONT_Z - BACK_Z
  const ZC = (BACK_Z + FRONT_Z) / 2
  const group = new THREE.Group()
  const disposables: { dispose: () => void }[] = []

  const wallColor = tokenColor('color-mix(in srgb, var(--parchment-dim) 70%, var(--warm-dim))')
  const floorColor = tokenColor('color-mix(in srgb, var(--surface-panel) 70%, var(--ink))')
  const beamColor = tokenColor('color-mix(in srgb, var(--ink) 80%, var(--surface-deep))')

  /* Floor + two side walls merged into one static geometry. SPEC v1.1 R7: the
   * back wall is built separately as a Shape with true window/door holes. */
  const T = 0.12 /* slab thickness (floor-plate thickness cue) */
  const parts: THREE.BufferGeometry[] = [
    box(W, T, ID, 0, -T / 2, ZC) /* floor slab, top at y=0 (T8 interior depth) */,
    box(T, H, ID, -W / 2, H / 2, ZC) /* left wall */,
    box(T, H, ID, W / 2, H / 2, ZC) /* right wall */,
  ]
  const shellGeo = mergeGeometries(parts, false)
  parts.forEach((p) => p.dispose())
  const shellMat = new THREE.MeshBasicMaterial({ color: wallColor })
  const shell = new THREE.Mesh(shellGeo, shellMat)
  group.add(shell)
  disposables.push(shellGeo, shellMat)

  /* SPEC v1.3 T7: section-cut cross-section faces (left/right wall + floor slab
   * front cut) covered with pal8 ink pure-black planes -> each room reads a thick
   * clean comic-panel black frame (the former cream cut face is void). Cut faces
   * sit at the T8 section-cut layer FRONT_Z; color-mix of frozen --ink toward black
   * approximates pal8 ink [18,15,11] (zero new runtime hex). */
  const cutMat = new THREE.MeshBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--ink) 60%, black)'),
  })
  const cutParts: THREE.BufferGeometry[] = [
    box(T, H, 0.02, -W / 2, H / 2, FRONT_Z) /* left wall cut face */,
    box(T, H, 0.02, W / 2, H / 2, FRONT_Z) /* right wall cut face */,
    box(W + T, T, 0.02, 0, -T / 2, FRONT_Z) /* floor slab cut face */,
  ]
  const cutGeo = mergeGeometries(cutParts, false)
  cutParts.forEach((p) => p.dispose())
  group.add(new THREE.Mesh(cutGeo, cutMat))
  disposables.push(cutGeo, cutMat)

  /* Back wall with true openings (R7): Shape W x H with rectangular holes,
   * extruded to thickness T, centred on the T8 back-wall layer (BACK_Z). */
  const wallShape = new THREE.Shape()
  wallShape.moveTo(-W / 2, 0)
  wallShape.lineTo(W / 2, 0)
  wallShape.lineTo(W / 2, H)
  wallShape.lineTo(-W / 2, H)
  wallShape.closePath()
  for (const o of openings) {
    const hole = new THREE.Path()
    hole.moveTo(o.x - o.w / 2, o.y - o.h / 2)
    hole.lineTo(o.x + o.w / 2, o.y - o.h / 2)
    hole.lineTo(o.x + o.w / 2, o.y + o.h / 2)
    hole.lineTo(o.x - o.w / 2, o.y + o.h / 2)
    hole.closePath()
    wallShape.holes.push(hole)
  }
  const backGeo = new THREE.ExtrudeGeometry(wallShape, { depth: T, bevelEnabled: false })
  backGeo.translate(0, 0, BACK_Z - T / 2) /* T8: back-wall front face at -1.80 */
  const back = new THREE.Mesh(backGeo, shellMat)
  group.add(back)
  disposables.push(backGeo)
  /* cheap glass pane in each window opening (R7); door = open doorway. */
  const glassMat = new THREE.MeshBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--surface-deep) 70%, var(--warm-dim))'),
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
  for (const o of openings) {
    if (o.kind !== 'window') continue
    const gg = new THREE.PlaneGeometry(o.w, o.h)
    const glass = new THREE.Mesh(gg, glassMat)
    glass.position.set(o.x, o.y, BACK_Z)
    group.add(glass)
    disposables.push(gg)
  }
  disposables.push(glassMat)

  /* Floor surface (separate colour) + ceiling beams. */
  const floorGeo = new THREE.PlaneGeometry(W, ID)
  floorGeo.rotateX(-Math.PI / 2)
  const floorMat = new THREE.MeshBasicMaterial({ color: floorColor })
  const floor = new THREE.Mesh(floorGeo, floorMat)
  floor.position.set(0, 0.001, ZC)
  group.add(floor)
  disposables.push(floorGeo, floorMat)

  const beamParts: THREE.BufferGeometry[] = []
  for (let i = -1; i <= 1; i++) beamParts.push(box(W, 0.14, 0.14, 0, H - 0.07, ZC + i * (ID / 3)))
  const beamGeo = mergeGeometries(beamParts, false)
  beamParts.forEach((p) => p.dispose())
  const beamMat = new THREE.MeshBasicMaterial({ color: beamColor })
  const beams = new THREE.Mesh(beamGeo, beamMat)
  group.add(beams)
  disposables.push(beamGeo, beamMat)

  /* Baked ink lines: edge overlay (unlit, zero runtime outline pass). */
  const edgeGeo = new THREE.EdgesGeometry(shellGeo, 30)
  const edgeMat = new THREE.LineBasicMaterial({
    color: tokenColor('color-mix(in srgb, var(--ink) 90%, black)'),
  })
  const edges = new THREE.LineSegments(edgeGeo, edgeMat)
  group.add(edges)
  disposables.push(edgeGeo, edgeMat)

  /* WP25-10 ④: study albedo overlay (wainscot + wallpaper wall bands, plaster
   * ceiling, ink-line floor) on the inner faces. Generic color-mix shell stays
   * behind as the thickness/edge cue. */
  if (albedo) {
    const inset = T / 2 + 0.004
    /* DEFECT-WP25-WALL-BAKE-SCALE: the D9 kit-pal "cream" (#fcfcf9) reads as a
     * bright near-white; tint wallpaper + ceiling by the frozen --parchment token
     * (no new runtime hex) so the white field settles to a 1930s cream. Wainscot /
     * floor brown stays untinted. */
    const creamTint = tokenColor('var(--parchment)')
    /* v1.3.1: wainscot === wallpaper back-wall master texture; the wainscot
     * plane samples its lower section via UV y-range (no cream tint, convex
     * value-step). wallpaper upper section carries the cream tint. */
    const wainMat = new THREE.MeshBasicMaterial({ map: albedo.wainscot })
    const wallMat = new THREE.MeshBasicMaterial({ map: albedo.wallpaper, color: creamTint })
    const ceilMat = new THREE.MeshBasicMaterial({ map: albedo.ceiling, color: creamTint })
    const flrMat = new THREE.MeshBasicMaterial({ map: albedo.floor })
    const rxWallW = W / WALLPAPER_TILE_W
    const rxWallD = ID / WALLPAPER_TILE_W
    const rxWainW = W / WAINSCOT_TILE_W
    const rxWainD = ID / WAINSCOT_TILE_W
    const rxFloor = W / FLOOR_TILE_W
    const ryFloor = ID / FLOOR_TILE_D
    const rxCE = W / STRIP_W
    const ryWain = WAINSCOT_FRAC /* wainscot samples master lower v[0,0.53] */
    const ryWall = 1 - WAINSCOT_FRAC /* wallpaper samples master upper v[0.53,1] */
    const ryCeil = ID / CEIL_STRIP_H
    const planes: THREE.Mesh[] = []
    const add = (m: THREE.Mesh): void => {
      group.add(m)
      planes.push(m)
      disposables.push(m.geometry)
    }
    /* back wall (inner face z = -D/2 + inset, facing +z). R7: wallpaper carries
     * true window holes; wainscot (0..0.9) sits below the window sill (0.9). */
    const bw = albedoPlane(W, WAINSCOT_H, rxWainW, ryWain, wainMat, 0)
    bw.position.set(0, WAINSCOT_H / 2, BACK_Z + inset)
    add(bw)
    const wallHoles: { x: number; y: number; w: number; h: number }[] = []
    for (const o of openings) {
      if (o.kind !== 'window') continue
      const hy0 = Math.max(0, o.y - o.h / 2 - WAINSCOT_H)
      const hy1 = Math.min(WALLPAPER_H, o.y + o.h / 2 - WAINSCOT_H)
      if (hy1 > hy0) wallHoles.push({ x: o.x - o.w / 2 + W / 2, y: hy0, w: o.w, h: hy1 - hy0 })
    }
    const bp = albedoHoledPlane(W, WALLPAPER_H, wallHoles, rxWallW, ryWall, wallMat, WAINSCOT_FRAC)
    bp.position.set(-W / 2, WAINSCOT_H, BACK_Z + inset)
    add(bp)
    /* left wall (inner face x = -W/2 + inset, facing +x) */
    const lw = albedoPlane(ID, WAINSCOT_H, rxWainD, ryWain, wainMat, 0)
    lw.rotation.y = Math.PI / 2
    lw.position.set(-W / 2 + inset, WAINSCOT_H / 2, ZC)
    add(lw)
    const lp = albedoPlane(ID, WALLPAPER_H, rxWallD, ryWall, wallMat, WAINSCOT_FRAC)
    lp.rotation.y = Math.PI / 2
    lp.position.set(-W / 2 + inset, WAINSCOT_H + WALLPAPER_H / 2, ZC)
    add(lp)
    /* right wall (inner face x = W/2 - inset, facing -x) */
    const rw = albedoPlane(ID, WAINSCOT_H, rxWainD, ryWain, wainMat, 0)
    rw.rotation.y = -Math.PI / 2
    rw.position.set(W / 2 - inset, WAINSCOT_H / 2, ZC)
    add(rw)
    const rp = albedoPlane(ID, WALLPAPER_H, rxWallD, ryWall, wallMat, WAINSCOT_FRAC)
    rp.rotation.y = -Math.PI / 2
    rp.position.set(W / 2 - inset, WAINSCOT_H + WALLPAPER_H / 2, ZC)
    add(rp)
    /* ceiling (y = H - 0.004, facing down) */
    const ce = albedoPlane(W, ID, rxCE, ryCeil, ceilMat)
    ce.rotation.x = Math.PI / 2
    ce.position.set(0, H - 0.004, ZC)
    add(ce)
    /* floor (y = 0.003, facing up; overlays the generic floor colour) */
    const fl = albedoPlane(W, ID, rxFloor, ryFloor, flrMat)
    fl.rotation.x = -Math.PI / 2
    fl.position.set(0, 0.003, ZC)
    add(fl)
    disposables.push(wainMat, wallMat, ceilMat, flrMat)
  }

  return {
    group,
    metres: ROOM_METRES,
    dispose: () => disposables.forEach((d) => d.dispose()),
  }
}
