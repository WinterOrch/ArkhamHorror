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
import {
  buildWingbackVisual,
  buildLampShadeVisual,
  buildInstancedBooks,
  buildInstancedKnobs,
  buildCandlestickVisual,
  buildLedgerProxy,
  buildVolumeLight,
  addContactShadow,
  type AuthoredProp,
} from './studyKitShapes'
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

/* SPEC v1.2 F2 (VERDICT-SCENE-SPEC-v12 focus texture sub-cap FAIL, t6 override):
 * the former D6 nearest-x2 full-res kit focus swap (focus/atlas-<key>.png) added
 * ~20.25MiB at focus -> gpuInfo textureBytes 38.01MiB > the 36MiB sub-cap. Retired
 * (upscale-focus-nearest2.mjs removed). Focus residency is now the focused room
 * strips full-res (studyAlbedo, owned by BuildingDiorama) + the kit atlas at 1x
 * half-res (the embedded glb atlas, never upscaled). Overview evicts full-res
 * (decoded=0). The kit shells keep their half-res map in every camera mode. */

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
  /* SPEC v1.3 T6: geometric volume light rendered tris (<=30/room) + one-shot flicker. */
  volumeLightTris: number
  flickerVolumeLight: () => void
  setFocusResidency: (focus: boolean) => Promise<void>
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
  /* threejs-skills authored silhouette shapes (wingback ExtrudeGeometry / lamp
   * LatheGeometry) + collision proxies + contact shadows. */
  const authoredShapes: AuthoredProp[] = []
  /* model-recipes ③④ instanced repeated detail + contact-shadow discs. */
  const instancedDetails: { dispose: () => void }[] = []
  const contactShadows: { dispose: () => void }[] = []
  /* SPEC v1.1 R8: candlestick / ledger 3D UV proxies (not 2D cutouts). */
  const candlestickVisuals: { dispose: () => void }[] = []
  const ledgerProxies: { dispose: () => void }[] = []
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
    volumeLightTris: 0,
    flickerVolumeLight: () => {},
    setFocusResidency: async () => {},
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
    /* WP25-10 ② (DEVIATION-WP25-FURN-2D correction): the glb shells now carry
     * per-face atlas UV (regen-kit-uv.mjs ①) + half-res atlas baseColorTexture.
     * Render them TRUE-3D opaque (visible) — the FURN-2D shell-hide + desk-top
     * secondary cutout planes are retired (removed from the glb by regen). Only
     * the wall-mounted mantel cutouts (portraits/candlestick whitelist) remain,
     * inserted procedurally below. kitLoader's unlit conversion preserves the
     * atlas map on a MeshBasicMaterial (transparent:false, opaque). */
    kit.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const mat = mesh.material as THREE.MeshBasicMaterial
      if (mat.type !== 'MeshBasicMaterial') unlit = false
      /* track the atlas map for dispose GPU-ledger unregister + disposal (kitLoader
       * registers it but its dispose only frees geometry/material, not textures). */
      if (mat.map && !studyTextures.includes(mat.map)) {
        studyTextures.push(mat.map)
        disposables.push(mat.map)
      }
    })
    /* place the whole glb group as a unit (internal composition baked in glb). */
    opts.scene.remove(kit.scene)
    kit.scene.position.set(...pl.position)
    if (pl.rotationY) kit.scene.rotation.y = pl.rotationY
    kit.scene.name = pl.group
    group.add(kit.scene)
    placed.push({ name: pl.group, obj: kit.scene })
    /* threejs-skills silhouette-first (model-recipes): replace the wingback
     * box-proxy shell with authored ExtrudeGeometry (curved back / wings / rolled
     * arms + seat cushion), named children + separate collision proxy + contact
     * shadow; the banker-lamp shade becomes a LatheGeometry dome. The glb atlas
     * material is reused (UV remapped to cells); the glb asset UV contract (C5)
     * is unchanged. */
    if (pl.group === 'wingback') {
      const shell = kit.scene.getObjectByName('wingback-chair') as THREE.Mesh | undefined
      if (shell?.isMesh) {
        const mat = shell.material as THREE.MeshBasicMaterial
        const authored = buildWingbackVisual(mat)
        kit.scene.remove(shell)
        shell.geometry.dispose()
        kit.scene.add(authored.group)
        authoredShapes.push(authored)
      }
    }
    if (pl.group === 'desk-lamp') {
      const shell = kit.scene.getObjectByName('banker-lamp-shade') as THREE.Mesh | undefined
      if (shell?.isMesh) {
        const mat = shell.material as THREE.MeshBasicMaterial
        shell.geometry.computeBoundingBox()
        const bb = shell.geometry.boundingBox!
        const cx = (bb.min.x + bb.max.x) / 2 + shell.position.x
        const cz = (bb.min.z + bb.max.z) / 2 + shell.position.z
        const baseY = bb.min.y + shell.position.y
        const r = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2 || 0.15
        const authored = buildLampShadeVisual(mat, cx, baseY, cz, r, 1.2)
        kit.scene.remove(shell)
        shell.geometry.dispose()
        kit.scene.add(authored.group)
        authoredShapes.push(authored)
      }
    }
  }
  if (glbBytes > KIT_GLB_BUDGET_BYTES) {
    throw new Error(`study kit glb ${glbBytes}B over ${KIT_GLB_BUDGET_BYTES}B budget`)
  }

  /* model-recipes ③: shared geometry + InstancedMesh for repeated detail (book
   * spines on the bookcase shelves, drawer knobs on the desk pedestals). ④: cheap
   * contact-shadow discs grounding the desk / bookcase / mantel on the floor. */
  const deskGroup = placed.find((p) => p.name === 'desk-lamp')?.obj
  if (deskGroup) {
    const stem = deskGroup.getObjectByName('banker-lamp-stem') as THREE.Mesh | undefined
    const brassMat =
      (stem?.material as THREE.Material) ??
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0x846227) })
    const knobs = buildInstancedKnobs(brassMat)
    deskGroup.add(knobs.mesh)
    instancedDetails.push(knobs)
    contactShadows.push(addContactShadow(deskGroup, 0.8, 0.45))
    /* SPEC v1.1 R8: ledger 3D UV proxy on the desk top (atlas-mapped thin box). */
    const ledgerTex = await new Promise<THREE.Texture>((resolve, reject) => {
      new THREE.TextureLoader().load(
        '/diorama/kit-study/atlas-ledger-half.png',
        (t) => {
          t.flipY = true
          t.colorSpace = THREE.SRGBColorSpace
          opts.registerTexture?.(t)
          resolve(t)
        },
        undefined,
        reject,
      )
    })
    const ledger = buildLedgerProxy(ledgerTex)
    ledger.mesh.position.set(0.3, 0.78, 0.1)
    deskGroup.add(ledger.mesh)
    studyTextures.push(ledgerTex)
    ledgerProxies.push({
      dispose: () => {
        ledger.dispose()
        ;(ledger.mesh.material as THREE.Material).dispose()
        ledgerTex.dispose()
      },
    })
  }
  const bookGroup = placed.find((p) => p.name === 'bookcase')?.obj
  if (bookGroup) {
    const bookShell = bookGroup.getObjectByName('bookcase') as THREE.Mesh | undefined
    if (bookShell) {
      const books = buildInstancedBooks(bookShell.material as THREE.Material)
      bookGroup.add(books.mesh)
      instancedDetails.push(books)
    }
    contactShadows.push(addContactShadow(bookGroup, 0.65, 0.25))
  }
  const mantelGroup = placed.find((p) => p.name === 'mantel')?.obj
  if (mantelGroup) contactShadows.push(addContactShadow(mantelGroup, 0.8, 0.2))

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

    /* SPEC v1.1 R8: candlestick x2 = 3D UV proxies on the mantel shelf (top y1.2),
     * replacing the retired 2D cutouts (offset [-0.5,1.2,0.13], spacing 0.225). */
    for (let k = 0; k < 2; k++) {
      const cs = buildCandlestickVisual()
      cs.group.position.set(
        mantelPl.position[0] - 0.5 + k * 0.225,
        MANTEL_SHELL.h,
        mantelPl.position[2] + 0.13,
      )
      group.add(cs.group)
      candlestickVisuals.push(cs)
    }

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
  /* SPEC v1.3 pins60: letter-scatter desk-top cutout (200x120 albedo+mask, flat
   * on the desk surface; alphaTest hard cutout, depthWrite:true, flipY=true). */
  const letterLoader = new THREE.TextureLoader()
  const loadLetterTex = (url: string, srgb: boolean): Promise<THREE.Texture> =>
    new Promise((resolve, reject) => {
      letterLoader.load(
        url,
        (t) => {
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
          t.flipY = true
          opts.registerTexture?.(t)
          studyTextures.push(t)
          disposables.push(t)
          resolve(t)
        },
        undefined,
        reject,
      )
    })
  const [letterAlbedo, letterMask] = await Promise.all([
    loadLetterTex('/diorama/v13/letter-scatter-albedo.avif', true),
    loadLetterTex('/diorama/v13/letter-scatter-mask.avif', false),
  ])
  const letterGeo = new THREE.PlaneGeometry(0.3, 0.18)
  const letterMat = new THREE.MeshBasicMaterial({
    map: letterAlbedo,
    alphaMap: letterMask,
    alphaTest: 0.5,
    transparent: false,
    depthWrite: true,
  })
  const letter = new THREE.Mesh(letterGeo, letterMat)
  letter.rotation.x = -Math.PI / 2
  letter.position.set(-1.2, 0.752, -0.9)
  letter.name = 'letter-scatter'
  group.add(letter)
  disposables.push(letterGeo, letterMat)

  /* SPEC v1.3 T6: geometric volume light into the revealed study (banker-lamp
   * warm cone + fireplace 3 flame pyramids + halo; idle static, <=30 tris). */
  const lampPl = layout.find((p) => p.group === 'desk-lamp')
  const mantelPlV = layout.find((p) => p.group === 'mantel')
  const volumeLight = buildVolumeLight(
    lampPl ? lampPl.position : [-1.5, 0, -1.05],
    mantelPlV ? mantelPlV.position : [0.4, 0, -1.8],
  )
  group.add(volumeLight.group)

  opts.scene.add(group)

  /* P2 DISPOSE-LEDGER: cache each group's bbox height for the metric. WP25-10 ②:
   * the glb shells are now TRUE-3D visible (atlas UV), so their geometry is retained
   * (no hidden-shell release); the bbox metric survives until kit dispose. */
  for (const p of placed) {
    const box = new THREE.Box3().setFromObject(p.obj)
    heightCache.set(p.name, box.max.y - box.min.y)
  }

  const measureHeightM = (prop: StudyPropId): number => heightCache.get(prop) ?? 0

  /* SPEC v1.2 F2: the kit atlas stays at 1x half-res (the embedded glb map) in
   * every camera mode — the former D6 nearest-x2 full-res focus swap is retired
   * (it pushed gpuInfo textureBytes to 38.01MiB > the 36MiB sub-cap). Focus
   * material detail comes from the focused room strips full-res (studyAlbedo,
   * BuildingDiorama-owned); overview evicts full-res (decoded=0). Kept as a no-op
   * so the BuildingDiorama camera-mode call site stays stable. */
  const setFocusResidency = async (_focus: boolean): Promise<void> => {}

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
    volumeLightTris: volumeLight.tris,
    flickerVolumeLight: volumeLight.flicker,
    setFocusResidency,
    dispose: () => {
      opts.scene.remove(group)
      loadedKits.forEach((k) => k.dispose())
      authoredShapes.forEach((a) => a.dispose())
      instancedDetails.forEach((d) => d.dispose())
      contactShadows.forEach((d) => d.dispose())
      candlestickVisuals.forEach((d) => d.dispose())
      ledgerProxies.forEach((d) => d.dispose())
      volumeLight.dispose()
      disposables.forEach((d) => d.dispose())
      /* P2: decrement the GPU byte ledger synchronously for every study texture. */
      studyTextures.forEach((t) => opts.unregisterTexture?.(t))
      studyTextures.length = 0
      placed.length = 0
    },
  }
}
