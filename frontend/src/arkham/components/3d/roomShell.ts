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

export function buildRoomShell(): RoomShell {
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

  return {
    group,
    metres: ROOM_METRES,
    dispose: () => disposables.forEach((d) => d.dispose()),
  }
}
