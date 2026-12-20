<script setup lang="ts">
/* WP25-1 · Three.js diorama wrapper (decision-gate spike).
 *
 * Mounts the imperative ThreeScene engine into a container, builds the
 * procedural single-room shell + a 3D alpha paper-doll (Roland) + the 2D LOS fog
 * overlay. Only the rendering layer is Three.js; the Vue UI / WS / engine are
 * unchanged. Lazy-loaded behind the same opt-in gate as the 2D diorama, so the
 * main bundle ships zero three bytes when the gate is OFF.
 */
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import * as THREE from 'three'
import { ThreeScene } from './threeScene'
import { buildRoomShell, tokenColor } from './roomShell'
import { loadAlphaPlane, type AlphaPlane } from './alphaPlane'
import { loadKit, type LoadedKit } from './kitLoader'
import FogOverlay2D from './FogOverlay2D.vue'
import { SPRITE_METRICS } from '@/arkham/components/2d/dioramaManifest'

const containerRef = ref<HTMLDivElement | null>(null)
const fogRef = ref<InstanceType<typeof FogOverlay2D> | null>(null)
const posterOn = ref(false)
const ready = ref(false)
const error = ref<string | null>(null)

const engine = shallowRef<ThreeScene | null>(null)
let shell: ReturnType<typeof buildRoomShell> | null = null
let plane: AlphaPlane | null = null
let kit: LoadedKit | null = null
let lastDisposeInfo: { textures: number; geometries: number } | null = null
let fogDirty = true

const fogColor = 'color-mix(in srgb, var(--surface-deep) 92%, black)'
let resolvedFog = ''

function reprojectFog(): void {
  const e = engine.value
  const fog = fogRef.value
  if (!e || !fog) return
  fogDirty = false
  /* WP25-1 spike: visibility hole centred on the figure mid-height. The full
   * boundary-aware LOS clip (room cross-section) is refined in WP25-5; here an
   * empty boundary skips the clip so the hole reveals the whole figure + shell. */
  const center = plane ? plane.mesh.position.clone() : new THREE.Vector3(0, 0.85, 0)
  fog.reproject({ camera: e.camera, boundary: [], center, radiusM: 3.0, fogColor: resolvedFog })
}

onMounted(async () => {
  const container = containerRef.value
  if (!container) return
  try {
    resolvedFog = `#${tokenColor(fogColor).getHexString()}`
    const e = new ThreeScene(container, {
      onPoster: (show) => (posterOn.value = show),
      onAfterRender: () => {
        if (fogDirty) reprojectFog()
      },
    })
    engine.value = e
    shell = buildRoomShell()
    e.scene.add(shell.group)

    const metric = SPRITE_METRICS['char-investigator']
    plane = await loadAlphaPlane({
      colorUrl: '/diorama/char-investigator.avif',
      maskUrl: '/diorama/char-investigator-mask.avif',
      bbox: metric.alphaBBox,
      heightM: 1.7,
      scene: e.scene,
      registerTexture: (t) => e.registerTexture(t),
    })
    plane.mesh.position.set(0.4, 1.7 / 2, 0.6)

    const fog = fogRef.value
    if (fog) fog.setSize(container.clientWidth, container.clientHeight, e.renderer.getPixelRatio())
    e.resize()
    await e.compile()
    fogDirty = true
    reprojectFog()
    e.start()
    window.addEventListener('resize', onWindowResize)
    ready.value = true
  } catch (err) {
    error.value = String(err)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onWindowResize)
  kit?.dispose()
  plane?.dispose()
  shell?.dispose()
  engine.value?.dispose()
  engine.value = null
})

function resizeFog(): void {
  const e = engine.value
  const c = containerRef.value
  if (e && c && fogRef.value) {
    fogRef.value.setSize(c.clientWidth, c.clientHeight, e.renderer.getPixelRatio())
    fogDirty = true
  }
}

function onWindowResize(): void {
  resizeFog()
}

defineExpose({
  ready: () => ready.value,
  error: () => error.value,
  engine: () => engine.value,
  mode: () => engine.value?.currentMode ?? 'paused',
  rafCount: () => engine.value?.rafCallbackCount ?? 0,
  frameStats: () => engine.value?.frameStats() ?? null,
  gpuInfo: () => engine.value?.gpuInfo() ?? null,
  infoSnapshot: () => engine.value?.infoSnapshot() ?? null,
  resetMetrics: () => engine.value?.resetMetrics(),
  startInteract: () => engine.value?.startInteract(),
  endInteract: () => engine.value?.endInteract(),
  setPaused: (p: boolean) => engine.value?.setPaused(p),
  simulateContextLoss: (ms?: number) => engine.value?.simulateContextLoss(ms),
  contextLostEvents: () => engine.value?.contextLostEvents ?? 0,
  contextUnrecovered: () => engine.value?.contextUnrecovered ?? false,
  restoreTimes: () => engine.value?.restoreTimesMs ?? [],
  posterOn: () => posterOn.value,
  dpr: () => engine.value?.renderer.getPixelRatio() ?? 0,
  planeHeightM: () => plane?.heightM ?? 0,
  loadKit: async (url: string) => {
    const e = engine.value
    if (!e) return null
    kit = await loadKit(url, e.scene, (t) => e.registerTexture(t))
    e.invalidate()
    return { children: kit.scene.children.length }
  },
  kitChildCount: () => kit?.scene.children.length ?? 0,
  resizeFog,
  postDisposeInfo: () => engine.value?.afterDisposeInfo ?? lastDisposeInfo,
  dispose: () => {
    kit?.dispose()
    plane?.dispose()
    shell?.dispose()
    const e = engine.value
    e?.dispose()
    lastDisposeInfo = e?.afterDisposeInfo ?? null
    engine.value = null
    ready.value = false
  },
})
</script>

<template>
  <div class="dk3-stage" data-three-stage>
    <div ref="containerRef" class="dk3-canvas" data-three-canvas />
    <FogOverlay2D ref="fogRef" />
    <div v-if="posterOn" class="dk3-poster" data-context-poster>
      <span>3D 上下文丢失 · 恢复中…</span>
    </div>
    <p v-if="error" class="dk3-error" data-three-error>{{ error }}</p>
  </div>
</template>

<style scoped>
.dk3-stage {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 320px;
  overflow: hidden;
  background: var(--surface-deep);
}
.dk3-canvas {
  position: absolute;
  inset: 0;
  z-index: 0;
}
.dk3-poster {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--parchment-dim);
  background: var(--surface-deep);
  font-size: 14px;
}
.dk3-error {
  position: absolute;
  bottom: 8px;
  left: 8px;
  z-index: 6;
  color: var(--stamp-oxide);
  font-size: 13px;
}
</style>
