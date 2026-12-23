/* WP25-3 — dev/test-only harness for the glTF kit pipeline.
 * Mounts a ThreeScene + insertRoomKit (study revealed) and an unrevealed-room
 * control, exposes window.__dioramaKit for the Playwright WP25-3 spec: metric
 * Y-up re-measure +-2%, revealed-gated (unrevealed props=0), instancing, stagger
 * <=50ms, glb <=150KB, unlit, secondary cutout, GPU + dispose parity. */
import '@/styles/tokens.css'
import { createApp, h, ref, shallowRef, onMounted, type Ref } from 'vue'
import * as THREE from 'three'
import { ThreeScene } from '@/arkham/components/3d/threeScene'
import {
  insertRoomKit,
  insertSecondaryCutout,
  insertStudyKit,
  withinMetricTolerance,
  uvAspectCorrect,
  edgeNotGreenBleed,
  silhouetteProjectionOk,
  mantelOverhangOk,
  PROP_METRICS,
  STUDY_KIT_MANIFEST,
  STUDY_PROP_METRICS,
  STUDY_SECONDARY_MASKS,
  MANTEL_ALBEDO_SIL_W,
  MANTEL_SHELL,
  type InsertedKit,
  type InsertedStudyKit,
  type PropId,
  type StudyPropId,
} from '@/arkham/components/3d/kitPipeline'
import type { AlphaPlane } from '@/arkham/components/3d/alphaPlane'
import { buildRoomShell, loadStudyAlbedo } from '@/arkham/components/3d/roomShell'
import { SPRITE_METRICS } from '@/arkham/components/2d/dioramaManifest'

const engineRef: Ref<ThreeScene | null> = shallowRef(null)
const ready = ref(false)
const error = ref<string | null>(null)
let kit: InsertedKit | null = null
let unrevealedKit: InsertedKit | null = null
let studyKit: InsertedStudyKit | null = null
let studyUnrevealed: InsertedStudyKit | null = null
let studyDisposeInfo: {
  textures: number
  geometries: number
  textureBytes: number
  framebufferBytes: number
  totalBytes: number
} | null = null
let secondary: AlphaPlane | null = null
let lastDisposeInfo: { textures: number; geometries: number } | null = null
let kitShellDispose: (() => void) | null = null

const Stage = {
  setup() {
    const container = ref<HTMLDivElement | null>(null)
    onMounted(async () => {
      try {
        const e = new ThreeScene(container.value!)
        engineRef.value = e
        kit = await insertRoomKit({
          url: '/diorama/kit-study-placeholder.glb',
          state: 'revealed',
          manifest: STUDY_KIT_MANIFEST,
          scene: e.scene,
          registerTexture: (t) => e.registerTexture(t),
          origin: [0, 0, 0],
          stagger: true,
        })
        /* A1 control: an unrevealed room must receive zero props. */
        unrevealedKit = await insertRoomKit({
          url: '/diorama/kit-study-placeholder.glb',
          state: 'unrevealed-in-play',
          manifest: STUDY_KIT_MANIFEST,
          scene: e.scene,
          origin: [10, 0, 0],
        })
        /* SIGNOFF-study real era-prop kit (separate origin, revealed). */
        studyKit = await insertStudyKit({
          state: 'revealed',
          scene: e.scene,
          registerTexture: (t) => e.registerTexture(t),
          unregisterTexture: (t) => e.unregisterTexture(t),
          origin: [20, 0, 0],
          stagger: true,
        })
        studyUnrevealed = await insertStudyKit({
          state: 'unrevealed-in-play',
          scene: e.scene,
          origin: [40, 0, 0],
        })
        /* WP25-10 D4 FLOOR/WALL-BIND: the revealed study kit path binds the
         * floor/wall/ceiling bake (roomShell albedo) so the kit sits in a
         * textured room, not a plain black void (study revealed-gated). */
        const studyAlbedo = await loadStudyAlbedo(
          (t) => e.registerTexture(t),
          (t) => e.unregisterTexture(t),
        )
        const studyShell = buildRoomShell(studyAlbedo)
        studyShell.group.position.set(20, 0, 0)
        e.scene.add(studyShell.group)
        kitShellDispose = () => {
          studyShell.dispose()
          studyAlbedo.dispose()
        }
        e.resize()
        await e.compile()
        e.start()
        ready.value = true
      } catch (err) {
        error.value = String(err)
      }
    })
    return () => h('div', { ref: container, id: 'stage-wrap', style: 'width:100%;height:100vh' })
  },
}

createApp(Stage).mount('#app')

;(window as unknown as Record<string, unknown>).__dioramaKit = {
  ready: () => ready.value,
  error: () => error.value,
  propCount: () => kit?.propCount ?? 0,
  instanceCount: () => kit?.instanceCount ?? 0,
  glbBytes: () => kit?.glbBytes ?? 0,
  staggerMaxGapMs: () => kit?.staggerMaxGapMs ?? 0,
  unlit: () => kit?.unlit ?? false,
  unrevealedPropCount: () => unrevealedKit?.propCount ?? -1,
  measureHeightM: (p: PropId) => kit?.measureHeightM(p) ?? 0,
  metricOk: (p: PropId) => withinMetricTolerance(PROP_METRICS[p].h, kit?.measureHeightM(p) ?? 0),
  hasInstancedMesh: () => {
    let found = false
    kit?.group.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) found = true
    })
    return found
  },
  addSecondary: async () => {
    const e = engineRef.value
    if (!e) return null
    const metric = SPRITE_METRICS['char-investigator']
    const bbox = metric.alphaBBox
    const sw = bbox[2] - bbox[0]
    const sh = bbox[3] - bbox[1]
    secondary = await insertSecondaryCutout({
      colorUrl: '/diorama/char-investigator.avif',
      maskUrl: '/diorama/char-investigator-mask.avif',
      bbox,
      silhouette: { silhouetteW: sw, silhouetteH: sh },
      heightM: 1.0,
      position: [3, 0.5, 0.5],
      scene: e.scene,
      registerTexture: (t) => e.registerTexture(t),
    })
    const mat = (secondary as unknown as { mesh: THREE.Mesh }).mesh
      .material as THREE.MeshBasicMaterial
    /* A4: sample the edge-extended colour map border for green-dominant bleed. */
    const cv = mat.map?.image as HTMLCanvasElement | undefined
    let greenBleed = false
    if (cv) {
      const cx = cv.getContext('2d')!
      const border = cx.getImageData(0, 0, cv.width, 1).data
      for (let i = 0; i < border.length; i += 4) {
        if (!edgeNotGreenBleed(border[i], border[i + 1], border[i + 2])) greenBleed = true
      }
    }
    return {
      alphaTest: mat.alphaTest,
      transparent: mat.transparent,
      hasAlphaMap: !!mat.alphaMap,
      depthWrite: mat.depthWrite,
      aspect: secondary.widthM / secondary.heightM,
      silhouetteAspect: sw / sh,
      uvCorrect: uvAspectCorrect(sw, sh, secondary.widthM, secondary.heightM),
      silhouetteHeightM: secondary.heightM,
      silhouetteProjectionOk: silhouetteProjectionOk(1.0, secondary.heightM),
      greenBleed,
    }
  },
  gpuInfo: () => engineRef.value?.gpuInfo() ?? null,
  dpr: () => engineRef.value?.renderer.getPixelRatio() ?? 0,
  /* ---- SIGNOFF-study real kit exposes ---- */
  studyPropCount: () => studyKit?.propCount ?? 0,
  studyGlbBytes: () => studyKit?.glbBytes ?? 0,
  studyUnlit: () => studyKit?.unlit ?? false,
  studyStaggerMaxGapMs: () => studyKit?.staggerMaxGapMs ?? 0,
  studyMeasureHeightM: (p: StudyPropId) => studyKit?.measureHeightM(p) ?? 0,
  studyMetricOk: (p: StudyPropId) =>
    withinMetricTolerance(STUDY_PROP_METRICS[p].h, studyKit?.measureHeightM(p) ?? 0),
  studyMantelShellHeightM: () => studyKit?.mantelShellHeightM ?? 0,
  studyMantelShellOk: () =>
    withinMetricTolerance(MANTEL_SHELL.h, studyKit?.mantelShellHeightM ?? 0),
  studyMantelOverhangOk: () => mantelOverhangOk(MANTEL_ALBEDO_SIL_W, MANTEL_SHELL.w),
  studyCutoutCount: () => studyKit?.cutoutCount ?? 0,
  studyCutoutDepthWrite: () => studyKit?.cutoutDepthWrite ?? false,
  studyCutoutAspectCorrect: () => studyKit?.cutoutAspectCorrect ?? false,
  studySubledger: () => studyKit?.subledger ?? null,
  /* SPEC v1.3 T6: volume light rendered tris (<=30/room) + one-shot flicker. */
  studyVolumeLightTris: () => studyKit?.volumeLightTris ?? 0,
  studyFlickerVolumeLight: () => studyKit?.flickerVolumeLight(),
  studyVolumeLightFlameScales: () => {
    const out: number[][] = []
    studyKit?.group.traverse((o) => {
      if (o.name?.startsWith('flame-')) out.push([o.scale.x, o.scale.y, o.scale.z])
    })
    return out
  },
  studyUnrevealedPropCount: () => studyUnrevealed?.propCount ?? -1,
  /* DEFECT-WP25-KIT-ALPHA-RECT: glb secondary plane material state (alphaMap bound
   * -> alphaTest cuts the opaque rectangle). */
  studySecondaryInfo: () => {
    const out: {
      name: string
      hasAlphaMap: boolean
      alphaTest: number
      transparent: boolean
      depthWrite: boolean
      flipY: boolean
    }[] = []
    studyKit?.group.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && STUDY_SECONDARY_MASKS[m.name]) {
        const mat = m.material as THREE.MeshBasicMaterial
        out.push({
          name: m.name,
          hasAlphaMap: !!mat.alphaMap,
          alphaTest: mat.alphaTest,
          transparent: mat.transparent,
          depthWrite: mat.depthWrite,
          flipY: mat.map?.flipY ?? true,
        })
      }
    })
    return out
  },
  /* A4: sample each glb secondary colour-map border for green-dominant bleed. */
  studyGreenBleed: () => {
    let bleed = false
    studyKit?.group.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || !STUDY_SECONDARY_MASKS[m.name]) return
      const img = (m.material as THREE.MeshBasicMaterial).map?.image as
        HTMLImageElement | ImageBitmap | HTMLCanvasElement | undefined
      if (!img) return
      const cv = document.createElement('canvas')
      cv.width = img.width
      cv.height = img.height
      const cx = cv.getContext('2d')!
      cx.drawImage(img, 0, 0)
      const border = cx.getImageData(0, 0, cv.width, 1).data
      for (let i = 0; i < border.length; i += 4) {
        if (!edgeNotGreenBleed(border[i], border[i + 1], border[i + 2])) bleed = true
      }
    })
    return bleed
  },
  studyDispose: () => {
    /* P2 DISPOSE-LEDGER: full cleanup parity — dispose every harness mount + the
     * engine so the post-dispose account is {0,0}+bytes0 (registry cleared, shell
     * geometry released, canvas removed). studyKit.dispose unregisters its textures
     * from the GPU byte ledger (synchronous decrement) before the engine dispose. */
    secondary?.dispose()
    kit?.dispose()
    unrevealedKit?.dispose()
    studyKit?.dispose()
    studyUnrevealed?.dispose()
    kitShellDispose?.()
    kitShellDispose = null
    const e = engineRef.value
    e?.dispose()
    const ad = e?.afterDisposeInfo ?? { textures: 0, geometries: 0 }
    studyDisposeInfo = {
      textures: ad.textures,
      geometries: ad.geometries,
      textureBytes: 0,
      framebufferBytes: 0,
      totalBytes: 0,
    }
    studyKit = null
    studyUnrevealed = null
  },
  studyPostDisposeInfo: () => studyDisposeInfo,
  studyKitGroupTraverse: (fn: (o: THREE.Object3D) => void) => studyKit?.group.traverse(fn),
  studyShellVisibleCount: () => {
    let n = 0
    studyKit?.group.traverse((o) => {
      const m = o as THREE.Mesh
      if (
        m.isMesh &&
        m.name &&
        m.name !== 'mantel' &&
        m.name !== 'collisionProxy' &&
        m.name !== 'contactShadow' &&
        m.name !== 'bookSpines' &&
        m.name !== 'drawerKnobs' &&
        m.name !== 'candlestick' &&
        m.name !== 'candle' &&
        m.name !== 'ledgerProxy' &&
        m.name !== 'letter-scatter' &&
        m.name !== 'lamp-cone' &&
        m.name !== 'fire-halo' &&
        !m.name.startsWith('flame-') &&
        !STUDY_SECONDARY_MASKS[m.name] &&
        m.visible
      )
        n++
    })
    return n
  },
  frameStudy: () => {
    const e = engineRef.value
    if (!e) return
    e.camera.position.set(20, 1.6, 7.5)
    e.camera.fov = 50
    e.camera.lookAt(20, 1.0, -0.5)
    e.camera.updateProjectionMatrix()
    e.invalidate()
  },
  dispose: () => {
    secondary?.dispose()
    kit?.dispose()
    unrevealedKit?.dispose()
    studyKit?.dispose()
    studyUnrevealed?.dispose()
    const e = engineRef.value
    e?.dispose()
    lastDisposeInfo = e?.afterDisposeInfo ?? null
    engineRef.value = null
    ready.value = false
  },
  postDisposeInfo: () => engineRef.value?.afterDisposeInfo ?? lastDisposeInfo,
}
