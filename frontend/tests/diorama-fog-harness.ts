/* WP25-5 dev/test-only harness — LOS fog overlay over the 3D study.
 * Exposes reprojectSweep (follow LOS / overview per-room revealed), perf metrics
 * (LOS ms, reproject ms), a ONE-TIME composite pixel gate readback (A11
 * bidirectional; per-frame readback is forbidden in the module), pointer-events.
 */
import { createApp, h, ref, type Ref } from 'vue'
import { ThreeScene } from '@/arkham/components/3d/threeScene'
import { buildRoomShell } from '@/arkham/components/3d/roomShell'
import { ROOM_BY_KEY } from '@/arkham/components/3d/houseLayout'
import FogOverlay2D from '@/arkham/components/3d/FogOverlay2D.vue'
import { whitelistMismatched } from '@/arkham/components/3d/losContract'
import { OBSERVER_EYE_HEIGHT_M } from '@/arkham/components/3d/landscapeContract'
import '@/styles/tokens.css'
import type { PaperDoll } from '@/arkham/components/3d/PaperDoll3D'
import {
  STAGING,
  insertLitaStagingDoll,
  litaStagingInfo,
  setStagingBg,
} from './diorama-staging-lita'

interface FogApi {
  setSize(w: number, h: number, r: number): void
  reprojectSweep(args: Record<string, unknown>): void
  clear(): void
  losMs(): number
  reprojectMs(): number
}

const container = document.getElementById('stage') as HTMLDivElement
const scene = new ThreeScene(container)
const study = ROOM_BY_KEY['study']
const room = buildRoomShell()
room.group.position.x = study.cx
scene.scene.add(room.group)
scene.camera.position.set(study.cx, 1.4, 12)
scene.camera.lookAt(study.cx, 1.4, 0)
scene.resize()

let fog: FogApi | null = null
const fogRef = ref<InstanceType<typeof FogOverlay2D> | null>(null) as Ref<FogApi | null>
const app = createApp({
  setup() {
    return () => h(FogOverlay2D, { ref: fogRef })
  },
})
app.mount('#fog-mount')

function fogColor(): string {
  return (
    getComputedStyle(document.documentElement).getPropertyValue('--surface-deep').trim() ||
    '#101511'
  )
}

function sweep(mode: 'follow' | 'overview', revealed: boolean, eyeY = OBSERVER_EYE_HEIGHT_M): void {
  fog = fogRef.value
  if (!fog) return
  const c = scene.renderer.domElement
  fog.setSize(c.clientWidth, c.clientHeight, scene.renderer.getPixelRatio())
  fog.reprojectSweep({
    camera: scene.camera,
    /* WP25-8 FOLLOWUP-WP25-OBSERVER-FOG: observer at standing eye-height (1.5m),
     * not floor level — the visibility hole expands with eye height. */
    observer: { x: study.cx, y: eyeY, z: 0.6 },
    bounds: { x: study.cx - 3, z: -2, width: 6, depth: 4 },
    floorY: 0,
    mode,
    revealed,
    fogColor: fogColor(),
  })
}

/* ONE-TIME composite pixel gate (NOT per-frame): count fog pixels (alpha>0) vs
 * hole pixels (alpha==0) on the fog canvas. A11 bidirectional: both non-empty. */
function fogPixelGate(): { fogPixels: number; holePixels: number; total: number } {
  const c = document.querySelector('canvas[data-fog-overlay]') as HTMLCanvasElement | null
  if (!c) return { fogPixels: 0, holePixels: 0, total: 0 }
  const ctx = c.getContext('2d')
  if (!ctx) return { fogPixels: 0, holePixels: 0, total: 0 }
  const data = ctx.getImageData(0, 0, c.width, c.height).data
  let fogPixels = 0
  let holePixels = 0
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 0) fogPixels++
    else holePixels++
  }
  return { fogPixels, holePixels, total: c.width * c.height }
}

function pointerEventsNone(): boolean {
  const c = document.querySelector('canvas[data-fog-overlay]') as HTMLElement | null
  return c ? getComputedStyle(c).pointerEvents === 'none' : false
}

async function boot(): Promise<void> {
  await scene.compile()
  sweep('follow', true)
  /* TEST-ONLY (SC-14①): ?staging=lita-lane inserts the pinned lita PaperDoll at
   * the study seat for the fog-composition re-shoot. Production unchanged. */
  if (STAGING === 'lita-lane') {
    stagingDoll = await insertLitaStagingDoll({
      scene: scene.scene,
      registerTexture: (t) => scene.registerTexture(t),
      position: [study.cx - 0.6, 0, 0.7],
    })
  }
  scene.start()
  window.__dioramaFog = {
    ready: () => true,
    error: () => null,
    sweep,
    losMs: () => fog?.losMs() ?? 0,
    reprojectMs: () => fog?.reprojectMs() ?? 0,
    fogPixelGate,
    pointerEventsNone,
    whitelistMismatched: () =>
      whitelistMismatched(['study', 'back'], ['study'], ['study'], ['ghoul'], ['back']),
    cameraMode: () => 'focus',
    gpuInfo: () => scene.gpuInfo(),
    lightCount: () => {
      let n = 0
      scene.scene.traverse((o) => {
        if ((o as unknown as { isLight?: boolean }).isLight) n++
      })
      return n
    },
    infoSnapshot: () => scene.infoSnapshot(),
    dispose: () => {
      app.unmount()
      room.dispose()
      scene.dispose()
    },
    postDisposeInfo: () => scene.afterDisposeInfo,
    stagingMode: () => STAGING,
    litaStagingInfo: () => litaStagingInfo(),
    stagingDollHeightM: () => stagingDoll?.heightM ?? 0,
    setStagingBg: (hex: string) => setStagingBg(scene, hex),
  }
}
let stagingDoll: PaperDoll | null = null
void boot()

declare global {
  interface Window {
    __dioramaFog?: Record<string, (...a: never[]) => unknown>
  }
}
