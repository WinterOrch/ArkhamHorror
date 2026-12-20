/* WP25-3 — glTF era-prop kit insertion pipeline (code face).
 *
 * GLTFLoader + Meshopt (no DRACO download) via kitLoader.ts; unlit conversion;
 * metric by construction (glTF Y-up, 1 unit = 1 metre, re-measured +-2% after
 * placement); shared geometry + InstancedMesh for repeated props (atlas +
 * instancing discipline); revealed-gated insert (an unrevealed / set-aside room
 * gets ZERO props, A1); secondary flat props = cutout alphaMap plane (alphaTest,
 * transparent:false); kit glb <= 150KB/room; staggered insert <= 50ms gap.
 *
 * Real era props arrive from t18 through the supervision sign-off list (t1c
 * scene v5 PASS). This module is proven with a placeholder kit until then.
 */
import * as THREE from 'three'
import { loadKit, type LoadedKit } from './kitLoader'
import { loadSecondaryCutout, type AlphaPlane } from './alphaPlane'
import type { RoomState } from './houseLayout'
import {
  PROP_METRICS,
  KIT_GLB_BUDGET_BYTES,
  revealedGated,
  staggerGapMs,
  metricScale,
  type PropId,
  type KitPlacement,
  type SecondarySilhouette,
} from './kitContract'

export {
  PROP_METRICS,
  KIT_GLB_BUDGET_BYTES,
  STAGGER_MAX_MS,
  STAGGER_STEP_MS,
  METRIC_TOLERANCE,
  STUDY_KIT_MANIFEST,
  revealedGated,
  staggerDelay,
  staggerGapMs,
  metricScale,
  withinMetricTolerance,
  secondaryCutoutConfig,
  silhouettePlaneMetrics,
  silhouetteProjectionOk,
  uvAspectCorrect,
  edgeNotGreenBleed,
  type PropId,
  type KitPlacement,
  type SecondarySilhouette,
} from './kitContract'

export interface InsertedKit {
  propCount: number
  instanceCount: number
  glbBytes: number
  staggerMaxGapMs: number
  unlit: boolean
  group: THREE.Group
  /** re-measured world-space height of the first desk prop (Y-up metric). */
  measureHeightM: (prop: PropId) => number
  dispose: () => void
}

export interface InsertKitOptions {
  url: string
  state: RoomState
  manifest: KitPlacement[]
  scene: THREE.Scene
  registerTexture?: (t: THREE.Texture) => void
  /** room origin in world space (props are placed relative to it). */
  origin?: [number, number, number]
  stagger?: boolean
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function insertRoomKit(opts: InsertKitOptions): Promise<InsertedKit> {
  const origin = opts.origin ?? [0, 0, 0]
  const group = new THREE.Group()
  group.position.set(...origin)
  const empty: InsertedKit = {
    propCount: 0,
    instanceCount: 0,
    glbBytes: 0,
    staggerMaxGapMs: 0,
    unlit: true,
    group,
    measureHeightM: () => 0,
    dispose: () => {},
  }
  /* A1: unrevealed / set-aside rooms get ZERO props. */
  if (!revealedGated(opts.state)) return empty

  const resp = await fetch(opts.url)
  const buf = await resp.arrayBuffer()
  const glbBytes = buf.byteLength
  if (glbBytes > KIT_GLB_BUDGET_BYTES) {
    throw new Error(`kit glb ${glbBytes}B over ${KIT_GLB_BUDGET_BYTES}B budget`)
  }
  const blobUrl = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' }))
  let kit: LoadedKit
  try {
    kit = await loadKit(blobUrl, opts.scene, opts.registerTexture)
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
  /* index kit meshes by prop name; detach from the loader root into our group. */
  const byName = new Map<string, THREE.Mesh>()
  let unlit = true
  kit.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    byName.set(mesh.name, mesh)
    if ((mesh.material as THREE.Material).type !== 'MeshBasicMaterial') unlit = false
  })
  /* detach the raw loader root: props are re-placed as metric-scaled copies /
   * instances below, so the unscaled kit at the origin must not double-render. */
  opts.scene.remove(kit.scene)

  const placed: THREE.Object3D[] = []
  const disposables: { dispose: () => void }[] = []
  let instanceCount = 0
  let maxGap = 0
  const meshes: THREE.Mesh[] = []

  for (let i = 0; i < opts.manifest.length; i++) {
    if (opts.stagger && i > 0) {
      const gap = staggerGapMs()
      maxGap = Math.max(maxGap, gap)
      await wait(gap)
    }
    const pl = opts.manifest[i]
    const src = byName.get(pl.prop)
    if (!src) continue
    const target = PROP_METRICS[pl.prop]
    /* metric by construction: re-measure the source bbox and scale to target. */
    src.geometry.computeBoundingBox()
    const bb = src.geometry.boundingBox!
    const measuredH = bb.max.y - bb.min.y
    const s = metricScale(target.h, measuredH)
    const count = pl.instances ?? 1
    const mat = src.material as THREE.MeshBasicMaterial
    let obj: THREE.Object3D
    if (count > 1) {
      /* shared geometry + material via InstancedMesh (atlas + instancing). */
      const inst = new THREE.InstancedMesh(src.geometry, mat, count)
      const m4 = new THREE.Matrix4()
      for (let k = 0; k < count; k++) {
        m4.makeScale(s, s, s)
        m4.setPosition(pl.position[0] + k * (target.w + 0.15), pl.position[1], pl.position[2])
        inst.setMatrixAt(k, m4)
      }
      inst.instanceMatrix.needsUpdate = true
      obj = inst
      instanceCount += count
      disposables.push(inst)
    } else {
      const mesh = new THREE.Mesh(src.geometry, mat)
      mesh.scale.setScalar(s)
      mesh.position.set(...pl.position)
      if (pl.rotationY) mesh.rotation.y = pl.rotationY
      obj = mesh
      instanceCount += 1
    }
    obj.name = pl.prop
    group.add(obj)
    placed.push(obj)
    meshes.push(src)
  }
  opts.scene.add(group)

  const measureHeightM = (prop: PropId): number => {
    const obj = placed.find((o) => o.name === prop)
    if (!obj) return 0
    const box = new THREE.Box3().setFromObject(obj)
    return box.max.y - box.min.y
  }

  return {
    propCount: placed.length,
    instanceCount,
    glbBytes,
    staggerMaxGapMs: maxGap,
    unlit,
    group,
    measureHeightM,
    dispose: () => {
      opts.scene.remove(group)
      /* geometries/materials are owned by the kit loader root; dispose via kit. */
      kit.dispose()
      disposables.forEach((d) => d.dispose())
      placed.length = 0
    },
  }
}

/* Secondary flat cutout prop (poster/rug) via the alphaMap plane discipline.
 * R-B: aspect-correct silhouette geometry + UV (no anisotropic stretch),
 * edge-extend colour (A4 mip green-bleed guard), depthWrite:true declared. */
export async function insertSecondaryCutout(opts: {
  colorUrl: string
  maskUrl: string
  bbox: [number, number, number, number]
  silhouette: SecondarySilhouette
  heightM: number
  position: [number, number, number]
  scene: THREE.Scene
  registerTexture?: (t: THREE.Texture) => void
}): Promise<AlphaPlane> {
  const plane = await loadSecondaryCutout(opts)
  plane.mesh.position.set(...opts.position)
  return plane
}
