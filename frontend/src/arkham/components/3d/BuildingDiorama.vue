<script setup lang="ts">
/* WP25-2 · whole-building diorama (The Gathering house cross-section).
 *
 * Mounts the ThreeScene engine + procedural house assembly (three-state volumes
 * from the wire) + the dual-mode low-FOV camera rig + the <=2-resident texture
 * room manager. Overview carries zero decoded image bytes (procedural volumes);
 * focus mode may texture at most two revealed rooms. Only the rendering layer is
 * Three.js; Vue UI / WS / engine unchanged. Lazy behind the same opt-in gate.
 */
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import * as THREE from 'three'
import { ThreeScene } from './threeScene'
import { buildHouse, TextureRoomManager, type HouseAssembly } from './buildingAssembly'
import { CameraRig, type CameraMode } from './cameraRig'
import { loadAlphaPlane, type AlphaPlane } from './alphaPlane'
import { insertRoomKit, STUDY_KIT_MANIFEST, type InsertedKit } from './kitPipeline'
import {
  houseStates,
  publicEdges,
  ROOM_BY_KEY,
  ROOM_H,
  type RoomKey,
  type WireLocation,
} from './houseLayout'
import { boardNameFor } from '@/arkham/components/2d/roomBoards'
import { SPRITE_METRICS } from '@/arkham/components/2d/dioramaManifest'

const props = defineProps<{
  locations: Record<string, WireLocation>
  initialMode?: CameraMode
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const posterOn = ref(false)
const ready = ref(false)
const error = ref<string | null>(null)
const cameraMode = ref<CameraMode>('overview')

const engine = shallowRef<ThreeScene | null>(null)
let house: HouseAssembly | null = null
let rig: CameraRig | null = null
let textures: TextureRoomManager | null = null
let plane: AlphaPlane | null = null
let studyKit: InsertedKit | null = null
let lastDisposeInfo: { textures: number; geometries: number } | null = null
let lastPromoteMs = 0
let lastPromoteTotalMs = 0
const roomTextures = new Map<RoomKey, THREE.Mesh>()

function states() {
  return houseStates(props.locations)
}
function edges() {
  return publicEdges(props.locations)
}

async function promoteRoom(key: RoomKey): Promise<{ evicted: RoomKey | null; ms: number }> {
  const e = engine.value
  if (!e || !textures) return { evicted: null, ms: 0 }
  const room = ROOM_BY_KEY[key]
  const board = boardNameFor(room.cardCode)
  if (!board) return { evicted: null, ms: 0 }
  const tTotal = performance.now()
  const url = `/diorama/${board}.avif`
  const resp = await fetch(url)
  const blob = await resp.blob()
  /* Downscale during off-main-thread decode (the building cross-section does not
   * need the full 1400x800 board). createImageBitmap runs OFF the main thread, so
   * the decode does not stall a render frame; the <=33ms promote budget covers
   * the synchronous main-thread commit below (mesh + texture + bookkeeping). */
  const bmp = await createImageBitmap(blob, { resizeWidth: 1024, resizeQuality: 'medium' })
  const t0 = performance.now()
  const tex = new THREE.Texture(bmp)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  const decodedBytes = bmp.width * bmp.height * 4
  /* apply to the revealed room back wall as a plane */
  const geo = new THREE.PlaneGeometry(room.w * 0.96, room.h * 0.96)
  const mat = new THREE.MeshBasicMaterial({ map: tex })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(room.cx, room.floorY + room.h / 2, -room.d / 2 + 0.14)
  e.scene.add(mesh)
  const prev = roomTextures.get(key)
  if (prev) {
    e.scene.remove(prev)
    ;(prev.material as THREE.MeshBasicMaterial).map?.dispose()
    prev.geometry.dispose()
    ;(prev.material as THREE.Material).dispose()
  }
  roomTextures.set(key, mesh)
  const evicted = textures.promote(key, tex, decodedBytes)
  if (evicted && evicted !== key) removeRoomMesh(evicted)
  lastPromoteMs = performance.now() - t0
  lastPromoteTotalMs = performance.now() - tTotal
  e.invalidate()
  return { evicted, ms: lastPromoteMs }
}

function removeRoomMesh(key: RoomKey) {
  const e = engine.value
  const mesh = roomTextures.get(key)
  if (!e || !mesh) return
  e.scene.remove(mesh)
  ;(mesh.material as THREE.MeshBasicMaterial).map?.dispose()
  mesh.geometry.dispose()
  ;(mesh.material as THREE.Material).dispose()
  roomTextures.delete(key)
}

function evictAllTextures() {
  for (const key of [...roomTextures.keys()]) removeRoomMesh(key)
  textures?.evictAll()
  engine.value?.invalidate()
}

async function setCameraMode(mode: CameraMode, room?: RoomKey) {
  if (!rig) return
  await rig.setMode(mode, room)
  cameraMode.value = rig.mode
  if (mode === 'overview') evictAllTextures() /* overview decoded = 0 */
}

onMounted(async () => {
  const container = containerRef.value
  if (!container) return
  try {
    const e = new ThreeScene(container, { onPoster: (show) => (posterOn.value = show) })
    engine.value = e
    house = buildHouse(states())
    e.scene.add(house.group)
    textures = new TextureRoomManager((t) => e.registerTexture(t))
    rig = new CameraRig(e.camera, e)

    /* focus-room investigator paper-doll for the metric anchor (1.70m). */
    const metric = SPRITE_METRICS['char-investigator']
    plane = await loadAlphaPlane({
      colorUrl: '/diorama/char-investigator.avif',
      maskUrl: '/diorama/char-investigator-mask.avif',
      bbox: metric.alphaBBox,
      heightM: 1.7,
      scene: e.scene,
      registerTexture: (t) => e.registerTexture(t),
    })
    const study = ROOM_BY_KEY['study']
    plane.mesh.position.set(study.cx + 0.4, study.floorY + 1.7 / 2, 0.6)

    /* WP25-3: era-prop kit into the revealed study (revealed-gated; placeholder
     * kit until t18 assets pass t1c scene v5 + supervision sign-off). */
    if (states().study === 'revealed') {
      studyKit = await insertRoomKit({
        url: '/diorama/kit-study-placeholder.glb',
        state: 'revealed',
        manifest: STUDY_KIT_MANIFEST,
        scene: e.scene,
        registerTexture: (t) => e.registerTexture(t),
        origin: [study.cx, study.floorY, 0],
      })
    }

    e.resize()
    await e.compile()
    await rig.setMode(props.initialMode ?? 'overview', 'study', false)
    cameraMode.value = rig.mode
    e.start()
    window.addEventListener('resize', onWindowResize)
    ready.value = true
  } catch (err) {
    error.value = String(err)
  }
})

watch(
  () => props.locations,
  (loc) => {
    if (!house) return
    const s = houseStates(loc)
    for (const key of Object.keys(s) as RoomKey[]) house.setRoomState(key, s[key])
    engine.value?.invalidate()
  },
  { deep: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('resize', onWindowResize)
  evictAllTextures()
  studyKit?.dispose()
  plane?.dispose()
  rig?.dispose()
  house?.dispose()
  engine.value?.dispose()
  engine.value = null
})

function onWindowResize() {
  engine.value?.resize()
}

defineExpose({
  ready: () => ready.value,
  error: () => error.value,
  states: () => states(),
  edges: () => edges(),
  cameraMode: () => cameraMode.value,
  cameraTransitionMs: () => rig?.lastTransitionMs ?? 0,
  setCameraMode,
  truck: (dx: number, dy: number) => rig?.truck(dx, dy),
  decodedBytes: () => textures?.decodedBytes ?? 0,
  textureRoomCount: () => textures?.count ?? 0,
  textureKeys: () => textures?.keys() ?? [],
  promoteRoom,
  evictAllTextures,
  lastPromoteMs: () => lastPromoteMs,
  lastPromoteTotalMs: () => lastPromoteTotalMs,
  transitionConfigMs: () => 270,
  gpuInfo: () => engine.value?.gpuInfo() ?? null,
  frameStats: () => engine.value?.frameStats() ?? null,
  mode: () => engine.value?.currentMode ?? 'paused',
  rafCount: () => engine.value?.rafCallbackCount ?? 0,
  resetMetrics: () => engine.value?.resetMetrics(),
  dpr: () => engine.value?.renderer.getPixelRatio() ?? 0,
  planeHeightM: () => plane?.heightM ?? 0,
  roomHeightM: () => ROOM_H,
  roomWidthM: () => ROOM_BY_KEY['study'].w,
  kitPropCount: () => studyKit?.propCount ?? 0,
  simulateContextLoss: (ms?: number) => engine.value?.simulateContextLoss(ms),
  posterOn: () => posterOn.value,
  postDisposeInfo: () => engine.value?.afterDisposeInfo ?? lastDisposeInfo,
  dispose: () => {
    evictAllTextures()
    studyKit?.dispose()
    plane?.dispose()
    rig?.dispose()
    house?.dispose()
    const e = engine.value
    e?.dispose()
    lastDisposeInfo = e?.afterDisposeInfo ?? null
    engine.value = null
    ready.value = false
  },
})
</script>

<template>
  <div class="dkb-stage" data-building-stage>
    <div ref="containerRef" class="dkb-canvas" data-building-canvas />
    <div v-if="posterOn" class="dkb-poster" data-context-poster>
      <span>3D 上下文丢失 · 恢复中…</span>
    </div>
    <p v-if="error" class="dkb-error" data-building-error>{{ error }}</p>
  </div>
</template>

<style scoped>
.dkb-stage {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 320px;
  overflow: hidden;
  background: var(--surface-deep);
}
.dkb-canvas {
  position: absolute;
  inset: 0;
  z-index: 0;
}
.dkb-poster {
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
.dkb-error {
  position: absolute;
  bottom: 8px;
  left: 8px;
  z-index: 6;
  color: var(--stamp-oxide);
  font-size: 13px;
}
</style>
