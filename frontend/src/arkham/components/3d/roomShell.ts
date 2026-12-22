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
  wallpaper: '/diorama/study-albedo/wallpaper.png',
  wainscot: '/diorama/study-albedo/wainscot.png',
  ceiling: '/diorama/study-albedo/ceiling.png',
  floor: '/diorama/study-albedo/floor.png',
} as const

/* strip physical tile widths in metres (single source for UV tiling, derived
 * from the D9 texture pattern counts x the scale-ruler period targets, t1c
 * C5-turn47 bake pin: wallpaper stripe 0.10m (strip bakes 15 stripes -> 1.5m),
 * wainscot panel 0.50m (10 panels -> 5.0m), floor board width 0.10m (strip bakes
 * 30 boards -> 3.0m) x plank length 0.60m (6 rows -> 3.6m). The 3.00m generic
 * strip stays for the plain plaster ceiling. */
const STRIP_W = 3.0
const WALLPAPER_TILE_W = 1.5 /* 15 stripes x 0.10m period (C5-turn47 pin) */
const WAINSCOT_TILE_W = 5.0 /* 10 panels x 0.50m panel width */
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
  const [wallpaper, wainscot, ceiling, floor] = await Promise.all([
    load(STUDY_ALBEDO_URLS.wallpaper),
    load(STUDY_ALBEDO_URLS.wainscot),
    load(STUDY_ALBEDO_URLS.ceiling),
    load(STUDY_ALBEDO_URLS.floor),
  ])
  const all = [wallpaper, wainscot, ceiling, floor]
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

/* A plane whose UVs are scaled to tile a 3.00m strip across the surface metres. */
function albedoPlane(
  w: number,
  h: number,
  rx: number,
  ry: number,
  mat: THREE.Material,
): THREE.Mesh {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry)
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

export function buildRoomShell(albedo?: StudyAlbedo): RoomShell {
  const { width: W, depth: D, height: H } = ROOM_METRES
  const group = new THREE.Group()
  const disposables: { dispose: () => void }[] = []

  const wallColor = tokenColor('color-mix(in srgb, var(--parchment-dim) 70%, var(--warm-dim))')
  const floorColor = tokenColor('color-mix(in srgb, var(--surface-panel) 70%, var(--ink))')
  const beamColor = tokenColor('color-mix(in srgb, var(--ink) 80%, var(--surface-deep))')

  /* Floor + back wall + two side walls merged into one static geometry. */
  const T = 0.12 /* slab thickness (floor-plate thickness cue) */
  const parts: THREE.BufferGeometry[] = [
    box(W, T, D, 0, -T / 2, 0) /* floor slab, top at y=0 */,
    box(W, H, T, 0, H / 2, -D / 2) /* back wall */,
    box(T, H, D, -W / 2, H / 2, 0) /* left wall */,
    box(T, H, D, W / 2, H / 2, 0) /* right wall */,
  ]
  const shellGeo = mergeGeometries(parts, false)
  parts.forEach((p) => p.dispose())
  const shellMat = new THREE.MeshBasicMaterial({ color: wallColor })
  const shell = new THREE.Mesh(shellGeo, shellMat)
  group.add(shell)
  disposables.push(shellGeo, shellMat)

  /* Floor surface (separate colour) + ceiling beams. */
  const floorGeo = new THREE.PlaneGeometry(W, D)
  floorGeo.rotateX(-Math.PI / 2)
  const floorMat = new THREE.MeshBasicMaterial({ color: floorColor })
  const floor = new THREE.Mesh(floorGeo, floorMat)
  floor.position.y = 0.001
  group.add(floor)
  disposables.push(floorGeo, floorMat)

  const beamParts: THREE.BufferGeometry[] = []
  for (let i = -1; i <= 1; i++) beamParts.push(box(W, 0.14, 0.14, 0, H - 0.07, i * (D / 3)))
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
    const wainMat = new THREE.MeshBasicMaterial({ map: albedo.wainscot })
    const wallMat = new THREE.MeshBasicMaterial({ map: albedo.wallpaper, color: creamTint })
    const ceilMat = new THREE.MeshBasicMaterial({ map: albedo.ceiling, color: creamTint })
    const flrMat = new THREE.MeshBasicMaterial({ map: albedo.floor })
    const rxWallW = W / WALLPAPER_TILE_W
    const rxWallD = D / WALLPAPER_TILE_W
    const rxWainW = W / WAINSCOT_TILE_W
    const rxWainD = D / WAINSCOT_TILE_W
    const rxFloor = W / FLOOR_TILE_W
    const ryFloor = D / FLOOR_TILE_D
    const rxCE = W / STRIP_W
    const ryWall = 1 /* strip height == band height -> no vertical stretch */
    const ryCeil = D / CEIL_STRIP_H
    const planes: THREE.Mesh[] = []
    const add = (m: THREE.Mesh): void => {
      group.add(m)
      planes.push(m)
      disposables.push(m.geometry)
    }
    /* back wall (inner face z = -D/2 + inset, facing +z) */
    const bw = albedoPlane(W, WAINSCOT_H, rxWainW, ryWall, wainMat)
    bw.position.set(0, WAINSCOT_H / 2, -D / 2 + inset)
    add(bw)
    const bp = albedoPlane(W, WALLPAPER_H, rxWallW, ryWall, wallMat)
    bp.position.set(0, WAINSCOT_H + WALLPAPER_H / 2, -D / 2 + inset)
    add(bp)
    /* left wall (inner face x = -W/2 + inset, facing +x) */
    const lw = albedoPlane(D, WAINSCOT_H, rxWainD, ryWall, wainMat)
    lw.rotation.y = Math.PI / 2
    lw.position.set(-W / 2 + inset, WAINSCOT_H / 2, 0)
    add(lw)
    const lp = albedoPlane(D, WALLPAPER_H, rxWallD, ryWall, wallMat)
    lp.rotation.y = Math.PI / 2
    lp.position.set(-W / 2 + inset, WAINSCOT_H + WALLPAPER_H / 2, 0)
    add(lp)
    /* right wall (inner face x = W/2 - inset, facing -x) */
    const rw = albedoPlane(D, WAINSCOT_H, rxWainD, ryWall, wainMat)
    rw.rotation.y = -Math.PI / 2
    rw.position.set(W / 2 - inset, WAINSCOT_H / 2, 0)
    add(rw)
    const rp = albedoPlane(D, WALLPAPER_H, rxWallD, ryWall, wallMat)
    rp.rotation.y = -Math.PI / 2
    rp.position.set(W / 2 - inset, WAINSCOT_H + WALLPAPER_H / 2, 0)
    add(rp)
    /* ceiling (y = H - 0.004, facing down) */
    const ce = albedoPlane(W, D, rxCE, ryCeil, ceilMat)
    ce.rotation.x = Math.PI / 2
    ce.position.set(0, H - 0.004, 0)
    add(ce)
    /* floor (y = 0.003, facing up; overlays the generic floor colour) */
    const fl = albedoPlane(W, D, rxFloor, ryFloor, flrMat)
    fl.rotation.x = -Math.PI / 2
    fl.position.set(0, 0.003, 0)
    add(fl)
    disposables.push(wainMat, wallMat, ceilMat, flrMat)
  }

  return {
    group,
    metres: ROOM_METRES,
    dispose: () => disposables.forEach((d) => d.dispose()),
  }
}
