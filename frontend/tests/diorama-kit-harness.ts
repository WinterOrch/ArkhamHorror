/* WP25-3 — dev/test-only harness for the glTF kit pipeline.
 * Mounts a ThreeScene + insertRoomKit (study revealed) and an unrevealed-room
 * control, exposes window.__dioramaKit for the Playwright WP25-3 spec: metric
 * Y-up re-measure +-2%, revealed-gated (unrevealed props=0), instancing, stagger
 * <=50ms, glb <=150KB, unlit, secondary cutout, GPU + dispose parity. */
import '@/styles/tokens.css'
import { createApp, h, ref, onMounted, type Ref } from 'vue'
import * as THREE from 'three'
import { ThreeScene } from '@/arkham/components/3d/threeScene'
import {
  insertRoomKit,
  insertSecondaryCutout,
  withinMetricTolerance,
  uvAspectCorrect,
  edgeNotGreenBleed,
  silhouetteProjectionOk,
  PROP_METRICS,
  STUDY_KIT_MANIFEST,
  type InsertedKit,
  type PropId,
} from '@/arkham/components/3d/kitPipeline'
import type { AlphaPlane } from '@/arkham/components/3d/alphaPlane'
import { SPRITE_METRICS } from '@/arkham/components/2d/dioramaManifest'

const engineRef: Ref<ThreeScene | null> = ref(null)
const ready = ref(false)
const error = ref<string | null>(null)
let kit: InsertedKit | null = null
let unrevealedKit: InsertedKit | null = null
let secondary: AlphaPlane | null = null
let lastDisposeInfo: { textures: number; geometries: number } | null = null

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
  dispose: () => {
    secondary?.dispose()
    kit?.dispose()
    unrevealedKit?.dispose()
    const e = engineRef.value
    e?.dispose()
    lastDisposeInfo = e?.afterDisposeInfo ?? null
    engineRef.value = null
    ready.value = false
  },
  postDisposeInfo: () => engineRef.value?.afterDisposeInfo ?? lastDisposeInfo,
}
