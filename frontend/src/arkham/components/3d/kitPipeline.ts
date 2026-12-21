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
import { loadSecondaryCutout, loadCutoutMaps, type AlphaPlane } from './alphaPlane'
import type { RoomState } from './houseLayout'
import {
  PROP_METRICS,
  KIT_GLB_BUDGET_BYTES,
  revealedGated,
  staggerGapMs,
  metricScale,
  uvAspectCorrect,
  STUDY_KIT_LAYOUT,
  STUDY_GLB_URLS,
  STUDY_SILHOUETTE_R_B,
  STUDY_SUBLEDGER,
  MANTEL_SHELL,
  MANTEL_GROUP_CUTOUTS,
  STUDY_SECONDARY_MASKS,
  secondaryCutoutConfig,
  type PropId,
  type StudyPropId,
  type StudyPlacement,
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
  STUDY_PROP_METRICS,
  STUDY_KIT_LAYOUT,
  STUDY_GLB_URLS,
  STUDY_SILHOUETTE_R_B,
  STUDY_SUBLEDGER,
  STUDY_SIGMA,
  STUDY_DEVIATIONS,
  MANTEL_SHELL,
  MANTEL_ALBEDO_SIL_W,
  MANTEL_OVERHANG_PCT,
  MANTEL_GROUP_CUTOUTS,
  STUDY_SECONDARY_MASKS,
  mantelOverhangOk,
  type StudyPropId,
  type StudyPlacement,
  type StudySilhouette,
  type MantelCutout,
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

/* ==== SIGNOFF-study real era-prop kit insertion (t1c r5 10/10 PASS). ====
 * glb x3 (desk-lamp / wingback / bookcase) render the 3D shells + their embedded
 * silhouette-correct secondary planes (unlit, metric by construction maxDev 0.0).
 * The mantel group shell is t14 PROCEDURAL (W1.5 D0.25 H1.2, glbBytes 0) + t18
 * albedo cutouts (mantel-wide / candlestick x2 / over-mantel portraits) loaded via
 * the R-B aspect-correct secondary discipline (depthWrite:true). The 10 albedo
 * AVIF masters are delivered + retained (ART-RES: 400px/m masters, glb embeds
 * 200px/m pal8); the declared sub-ledger is registered into the global budget. */
export interface InsertedStudyKit {
  propCount: number
  glbBytes: number
  staggerMaxGapMs: number
  unlit: boolean
  group: THREE.Group
  measureHeightM: (prop: StudyPropId) => number
  mantelShellHeightM: number
  cutoutCount: number
  cutoutDepthWrite: boolean
  cutoutAspectCorrect: boolean
  subledger: typeof STUDY_SUBLEDGER
  dispose: () => void
}

export interface InsertStudyKitOptions {
  state: RoomState
  scene: THREE.Scene
  registerTexture?: (t: THREE.Texture) => void
  unregisterTexture?: (t: THREE.Texture) => void
  origin?: [number, number, number]
  stagger?: boolean
  layout?: StudyPlacement[]
}

export async function insertStudyKit(opts: InsertStudyKitOptions): Promise<InsertedStudyKit> {
  const origin = opts.origin ?? [0, 0, 0]
  const layout = opts.layout ?? STUDY_KIT_LAYOUT
  const group = new THREE.Group()
  group.position.set(...origin)
  const disposables: { dispose: () => void }[] = []
  const placed: { name: StudyPropId; obj: THREE.Object3D }[] = []
  /* P2 DISPOSE-LEDGER: track every study texture so dispose can unregister it from
   * the GPU byte ledger (synchronous textureBytes decrement on partial dispose).
   * heightCache caches bbox dims so hidden shell geometry can be released. */
  const studyTextures: THREE.Texture[] = []
  const heightCache = new Map<StudyPropId, number>()
  const empty: InsertedStudyKit = {
    propCount: 0,
    glbBytes: 0,
    staggerMaxGapMs: 0,
    unlit: true,
    group,
    measureHeightM: () => 0,
    mantelShellHeightM: 0,
    cutoutCount: 0,
    cutoutDepthWrite: true,
    cutoutAspectCorrect: true,
    subledger: STUDY_SUBLEDGER,
    dispose: () => {},
  }
  /* A1: unrevealed / set-aside rooms get ZERO props. */
  if (!revealedGated(opts.state)) return empty

  let glbBytes = 0
  let unlit = true
  let maxGap = 0
  let insertIndex = 0
  const loadedKits: { dispose: () => void }[] = []

  const stagger = async () => {
    if (opts.stagger && insertIndex > 0) {
      const gap = staggerGapMs()
      maxGap = Math.max(maxGap, gap)
      await wait(gap)
    }
    insertIndex++
  }

  /* glb x3 groups (mantel has no glb). */
  for (const pl of layout) {
    if (pl.group === 'mantel') continue
    await stagger()
    const url = STUDY_GLB_URLS[pl.group]
    const resp = await fetch(url)
    const buf = await resp.arrayBuffer()
    glbBytes += buf.byteLength
    const blobUrl = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' }))
    let kit: LoadedKit
    try {
      kit = await loadKit(blobUrl, opts.scene, opts.registerTexture)
    } finally {
      URL.revokeObjectURL(blobUrl)
    }
    loadedKits.push(kit)
    const secondaryMeshes: THREE.Mesh[] = []
    kit.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      if ((mesh.material as THREE.Material).type !== 'MeshBasicMaterial') unlit = false
      if (STUDY_SECONDARY_MASKS[mesh.name]) {
        secondaryMeshes.push(mesh)
      } else {
        /* DEFECT-WP25-KIT-ALPHA-RECT: the glb low-poly shell volumes (partner-desk,
         * wingback-chair, bookcase, banker-lamp-base/stem/shade, inkwell) are opaque
         * boxes whose embedded albedo has no alpha -> they render as maroon/brown
         * rectangles behind the cutouts. Hide them in the diorama render; the
         * silhouette-correct t18 albedo cutouts (alphaMap-bound below) provide the
         * prop visual (black-background see-through, rectangles cleared), matching
         * the mantel group where the procedural shell is covered by albedo cutouts.
         * Geometry is retained for the bbox metric + dispose parity. */
        mesh.visible = false
      }
    })
    /* DEFECT-WP25-KIT-ALPHA-RECT: the glb-embedded secondary albedo is opaque
     * (no alpha) and retains a green placeholder border. Replace it with the t18
     * SIGNOFF cutout master (albedo AVIF edge-extended A4 + mask AVIF alphaMap) so
     * alphaTest 0.5 cuts the rectangle (black-background see-through) AND
     * greenBleed=false. transparent:false / depthWrite:true inherited. */
    const cutCfg = secondaryCutoutConfig()
    for (const mesh of secondaryMeshes) {
      const spec = STUDY_SECONDARY_MASKS[mesh.name]
      const sil = STUDY_SILHOUETTE_R_B[spec.silhouette]
      const [bw, bh] = sil.cutoutBboxPx
      const { map, alphaMap } = await loadCutoutMaps(
        `/diorama/kit-study/${spec.asset}.avif`,
        `/diorama/kit-study/${spec.asset}-mask.avif`,
        [0, 0, bw, bh],
        opts.registerTexture,
      )
      const mat = mesh.material as THREE.MeshBasicMaterial
      const oldMap = mat.map
      mat.map = map
      mat.alphaMap = alphaMap
      mat.alphaTest = cutCfg.alphaTest
      mat.transparent = cutCfg.transparent
      mat.depthWrite = cutCfg.depthWrite
      mat.side = THREE.DoubleSide
      mat.needsUpdate = true
      if (oldMap) {
        disposables.push(oldMap) /* orphaned glb pal8 bake */
        studyTextures.push(oldMap)
      }
      disposables.push(map, alphaMap)
      studyTextures.push(map, alphaMap)
    }
    /* place the whole glb group as a unit (internal composition baked in glb). */
    opts.scene.remove(kit.scene)
    kit.scene.position.set(...pl.position)
    if (pl.rotationY) kit.scene.rotation.y = pl.rotationY
    kit.scene.name = pl.group
    group.add(kit.scene)
    placed.push({ name: pl.group, obj: kit.scene })
  }
  if (glbBytes > KIT_GLB_BUDGET_BYTES) {
    throw new Error(`study kit glb ${glbBytes}B over ${KIT_GLB_BUDGET_BYTES}B budget`)
  }

  /* mantel group: t14 procedural shell (W1.5 D0.25 H1.2, base y=0). */
  const mantelPl = layout.find((p) => p.group === 'mantel')
  let mantelShellHeightM = 0
  let cutoutCount = 0
  let cutoutDepthWrite = true
  let cutoutAspectCorrect = true
  if (mantelPl) {
    await stagger()
    const shellGeo = new THREE.BoxGeometry(MANTEL_SHELL.w, MANTEL_SHELL.h, MANTEL_SHELL.d)
    const shellMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a2f28) })
    const shell = new THREE.Mesh(shellGeo, shellMat)
    shell.position.set(mantelPl.position[0], MANTEL_SHELL.h / 2, mantelPl.position[2])
    shell.name = 'mantel'
    group.add(shell)
    placed.push({ name: 'mantel', obj: shell })
    disposables.push(shellGeo, shellMat)
    mantelShellHeightM = MANTEL_SHELL.h

    /* mantel-group albedo cutouts (R-B aspect-correct, depthWrite:true). */
    for (const co of MANTEL_GROUP_CUTOUTS) {
      const sil = STUDY_SILHOUETTE_R_B[co.silhouette]
      const [bw, bh] = sil.cutoutBboxPx
      const count = co.instances ?? 1
      for (let k = 0; k < count; k++) {
        await stagger()
        const x = mantelPl.position[0] + co.offset[0] + k * (sil.silhouetteW + 0.1)
        const plane = await insertSecondaryCutout({
          colorUrl: `/diorama/kit-study/${co.asset}.avif`,
          maskUrl: `/diorama/kit-study/${co.asset}-mask.avif`,
          bbox: [0, 0, bw, bh],
          /* pixel silhouette drives geometry aspect (== metre aspect, no stretch). */
          silhouette: { silhouetteW: bw, silhouetteH: bh },
          heightM: co.heightM,
          position: [
            x,
            mantelPl.position[1] + co.offset[1] + co.heightM / 2,
            mantelPl.position[2] + co.offset[2],
          ],
          scene: group as unknown as THREE.Scene,
          registerTexture: opts.registerTexture,
        })
        const mat = plane.mesh.material as THREE.MeshBasicMaterial
        if (!mat.depthWrite) cutoutDepthWrite = false
        if (!uvAspectCorrect(bw, bh, plane.widthM, plane.heightM)) cutoutAspectCorrect = false
        cutoutCount++
        disposables.push(plane)
        studyTextures.push(...plane.textures)
      }
    }
  }
  opts.scene.add(group)

  /* P2 DISPOSE-LEDGER: cache each group's bbox height, then release the hidden
   * glb shell geometry (visible=false, never rendered) — bbox dims are cached so
   * the metric survives geometry disposal. Shell geometry memory is freed at
   * insert rather than lingering until kit dispose. */
  for (const p of placed) {
    const box = new THREE.Box3().setFromObject(p.obj)
    heightCache.set(p.name, box.max.y - box.min.y)
  }
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.isMesh && !mesh.visible && mesh.geometry) mesh.geometry.dispose()
  })

  const measureHeightM = (prop: StudyPropId): number => heightCache.get(prop) ?? 0

  return {
    propCount: placed.length,
    glbBytes,
    staggerMaxGapMs: maxGap,
    unlit,
    group,
    measureHeightM,
    mantelShellHeightM,
    cutoutCount,
    cutoutDepthWrite,
    cutoutAspectCorrect,
    subledger: STUDY_SUBLEDGER,
    dispose: () => {
      opts.scene.remove(group)
      loadedKits.forEach((k) => k.dispose())
      disposables.forEach((d) => d.dispose())
      /* P2: decrement the GPU byte ledger synchronously for every study texture. */
      studyTextures.forEach((t) => opts.unregisterTexture?.(t))
      studyTextures.length = 0
      placed.length = 0
    },
  }
}
