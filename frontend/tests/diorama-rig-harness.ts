/* WP25-4 — dev/test-only harness for the 3D paper-doll rig (Roland v6).
 * Mounts ThreeScene + buildPaperDoll (5-layer v6 rig) + enemy placeholder,
 * exposes window.__dioramaRig for the Playwright WP25-4 spec: A13/A18/A22/A24
 * anchors, rig motion declaration, sway>=1px, engaged ring, facedown back,
 * texture upload visibility, GPU + dispose parity. */
import '@/styles/tokens.css'
import { createApp, h, ref, shallowRef, onMounted, type Ref } from 'vue'
import * as THREE from 'three'
import { ThreeScene } from '@/arkham/components/3d/threeScene'
import {
  buildPaperDoll,
  buildGhoulDoll,
  buildLitaDoll,
  type PaperDoll,
} from '@/arkham/components/3d/PaperDoll3D'
import {
  PX_PER_M,
  type LayerName,
  type RigConfig,
  type RigLayer,
  type RigMotion,
} from '@/arkham/components/3d/rigContract'
import litaProc from './fixtures/diorama/chars-lita-proc.json'

/* TEST-ONLY staging (t6 staging-source ruling): ?staging=lita-lane loads the t1b
 * pinned lane-edit lita bytes from /tests-staging/lita-lane/ (sha-verified copy of
 * ~/diorama-art/out/lane-pinned/lita/). Production public/diorama is NEVER touched;
 * the lita integration commit stays deferred until v6r3 PASS + ego convergence.
 * Rig geometry comes from the lane-edit-v2 proc fixture; rig motion per proc.rig
 * (lita armR SWAYS, unlike Roland/ghoul armR LOCKED). */
const STAGING = new URLSearchParams(location.search).get('staging')
/* TEST-ONLY production-path verification (v6r3): ?char=lita builds the default
 * doll via buildLitaDoll from public/diorama/chars/01117/ (production assets,
 * NOT staging). Roland remains the no-param default (zero behavior change). */
const CHAR = new URLSearchParams(location.search).get('char')
const LITA_MOTION: Record<LayerName, RigMotion> = {
  legs: 'static',
  torso: 'breath',
  armL: 'sway',
  armR: 'sway',
  head: 'sway',
}
function litaStagingRig(): { config: RigConfig; layers: RigLayer[]; heightM: number } {
  const config: RigConfig = {
    groundPivotNative: litaProc.groundPivotNative as [number, number],
    globalScale: litaProc.globalScale,
    pxPerM: PX_PER_M,
    charHeightPx: litaProc.charHeightPx,
  }
  const layers: RigLayer[] = litaProc.layers.map((l) => {
    const name = l.name.replace(/^v1-lita-/, '') as LayerName
    return {
      name,
      z: l.z,
      scaled: l.scaled as [number, number],
      offsetScaled: l.offsetScaled as [number, number],
      pivotScaledInLayer: l.pivotScaledInLayer as [number, number],
      pivotNative: l.pivotNative as [number, number],
      nativeBbox: l.nativeBbox as [number, number, number, number],
      cornersAlpha: l.cornersAlpha as [number, number, number, number],
      decodedBytes: l.decodedBytes,
      motion: LITA_MOTION[name],
    }
  })
  return { config, layers, heightM: litaProc.charHeightPx / PX_PER_M }
}

const engineRef: Ref<ThreeScene | null> = shallowRef(null)
const ready = ref(false)
const error = ref<string | null>(null)
let doll: PaperDoll | null = null
let enemy: PaperDoll | null = null
let lastDisposeInfo: { textures: number; geometries: number } | null = null
const clockStart = performance.now()

const Stage = {
  setup() {
    const container = ref<HTMLDivElement | null>(null)
    onMounted(async () => {
      try {
        const e = new ThreeScene(container.value!, {
          onAfterRender: () => {
            const t = (performance.now() - clockStart) / 1000
            doll?.update(t)
            enemy?.update(t)
          },
        })
        engineRef.value = e
        /* frame the doll: camera looks at character mid-height. */
        e.camera.position.set(0, 1.0, 4)
        e.camera.lookAt(0, 0.85, 0)
        if (STAGING === 'lita-lane') {
          const rig = litaStagingRig()
          doll = await buildPaperDoll({
            scene: e.scene,
            registerTexture: (t) => e.registerTexture(t),
            position: [0, 0, 0.6],
            assetPrefix: '/tests-staging/lita-lane/lita-lane-',
            layers: rig.layers,
            config: rig.config,
            heightM: rig.heightM,
          })
        } else if (CHAR === 'lita') {
          /* production path: lita v6r3 from public/diorama/chars/01117/. */
          doll = await buildLitaDoll({
            scene: e.scene,
            registerTexture: (t) => e.registerTexture(t),
            position: [0, 0, 0.6],
          })
        } else {
          doll = await buildPaperDoll({
            scene: e.scene,
            registerTexture: (t) => e.registerTexture(t),
            position: [0, 0, 0.6],
          })
        }
        enemy = await buildGhoulDoll({
          scene: e.scene,
          position: [1.4, 0, 0.6],
          registerTexture: (t) => e.registerTexture(t),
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

;(window as unknown as Record<string, unknown>).__dioramaRig = {
  ready: () => ready.value,
  error: () => error.value,
  stagingMode: () => STAGING,
  charMode: () => CHAR,
  /** test-only dual-domain re-shoot: set scene background (white/dark) for lita
   * (dark coat) visibility; runtime colour param, no baked token. */
  setStagingBg: (hex: string) => {
    const e = engineRef.value
    if (!e) return
    e.scene.background = new THREE.Color(hex)
    e.invalidate()
  },
  litaStagingInfo: () =>
    STAGING === 'lita-lane'
      ? {
          version: litaProc.version,
          card: litaProc.card,
          assetPrefix: '/tests-staging/lita-lane/lita-lane-',
          charHeightPx: litaProc.charHeightPx,
          heightM: litaProc.charHeightPx / PX_PER_M,
          globalScale: litaProc.globalScale,
          groundPivotNative: litaProc.groundPivotNative,
        }
      : null,
  heightM: () => doll?.heightM ?? 0,
  feetY: () => doll?.feetY ?? -1,
  /** re-measured world-space bbox of the whole doll (Y-up). */
  measureWorldHeightM: () => {
    if (!doll) return 0
    const box = new THREE.Box3().setFromObject(doll.root)
    return box.max.y - box.min.y
  },
  measureFeetWorldY: () => {
    if (!doll) return -1
    return new THREE.Box3().setFromObject(doll.root).min.y
  },
  update: (t: number) => doll?.update(t),
  swayDeg: () => doll?.swayDeg ?? 0,
  pivotRotationZ: (name: string) => doll?.pivots[name as LayerName]?.rotation.z ?? 0,
  torsoScaleY: () => doll?.pivots.torso.scale.y ?? 1,
  setEngaged: (on: boolean) => doll?.setEngaged(on),
  setFacedown: (on: boolean) => doll?.setFacedown(on),
  isEngaged: () => doll?.isEngaged() ?? false,
  isFacedown: () => doll?.isFacedown() ?? false,
  flinch: () => doll?.flinch(),
  enemyRenderHeightM: () => enemy?.heightM ?? 0,
  enemySetEngaged: (on: boolean) => enemy?.setEngaged(on),
  enemyFeetY: () => enemy?.feetY ?? 0,
  enemySwayDeg: () => enemy?.swayDeg ?? 0,
  enemyPivotRotationZ: (name: string) => enemy?.pivots[name as LayerName]?.rotation.z ?? 0,
  enemyTorsoScaleY: () => enemy?.pivots.torso.scale.y ?? 1,
  enemyIsEngaged: () => enemy?.isEngaged() ?? false,
  frameFull: () => {
    const e = engineRef.value
    if (!e) return
    e.camera.position.set(0, 0.85, 7)
    e.camera.fov = 40
    e.camera.lookAt(0, 0.85, 0)
    e.camera.updateProjectionMatrix()
    e.invalidate()
  },
  frameEnemy: () => {
    const e = engineRef.value
    if (!e) return
    e.camera.position.set(1.4, 0.9, 6)
    e.camera.fov = 40
    e.camera.lookAt(1.4, 0.9, 0)
    e.camera.updateProjectionMatrix()
    e.invalidate()
  },
  gpuInfo: () => engineRef.value?.gpuInfo() ?? null,
  canvasDims: () => {
    const e = engineRef.value
    return e ? { w: e.canvas.width, h: e.canvas.height } : null
  },
  infoSnapshot: () => engineRef.value?.infoSnapshot() ?? null,
  dpr: () => engineRef.value?.renderer.getPixelRatio() ?? 0,
  dispose: () => {
    doll?.dispose()
    enemy?.dispose()
    const e = engineRef.value
    e?.dispose()
    lastDisposeInfo = e?.afterDisposeInfo ?? null
    engineRef.value = null
    ready.value = false
  },
  postDisposeInfo: () => engineRef.value?.afterDisposeInfo ?? lastDisposeInfo,
}
