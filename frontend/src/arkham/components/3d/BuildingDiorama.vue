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
import {
  buildHouse,
  loadShellStrips,
  TextureRoomManager,
  type HouseAssembly,
  type ShellStrips,
} from './buildingAssembly'
import { loadStudyAlbedo, loadRoomAlbedos, type StudyAlbedo, type RoomAlbedoMap } from './roomShell'
import { CameraRig, type CameraMode } from './cameraRig'
import { buildPaperDoll, type PaperDoll } from './PaperDoll3D'
import { addContactShadow } from './studyKitShapes'
import { insertStudyKit, type InsertedStudyKit } from './kitPipeline'
import { resolveRaycastTarget } from './raycastPlay'
import { OBSERVER_EYE_HEIGHT_M } from './landscapeContract'
import FogOverlay2D from './FogOverlay2D.vue'
import type { FogMode } from './losContract'
import {
  houseStates,
  publicEdges,
  ROOM_BY_KEY,
  ROOM_H,
  ROOM_D,
  Z_ORBIT,
  type RoomKey,
  type WireLocation,
} from './houseLayout'
import { boardNameFor } from '@/arkham/components/2d/roomBoards'

const props = defineProps<{
  locations: Record<string, WireLocation>
  initialMode?: CameraMode
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const posterOn = ref(false)
const ready = ref(false)
const error = ref<string | null>(null)
const cameraMode = ref<CameraMode>('overview')
const fogRef = ref<InstanceType<typeof FogOverlay2D> | null>(null)
let fogDirty = true

const engine = shallowRef<ThreeScene | null>(null)
let house: HouseAssembly | null = null
let rig: CameraRig | null = null
let textures: TextureRoomManager | null = null
let doll: PaperDoll | null = null
/* model-recipes ④: cheap contact-shadow disc grounding the investigator. */
let charContactShadow: { dispose: () => void } | null = null
const clockStart = performance.now()
let studyKit: InsertedStudyKit | null = null
/* WP25-10 ④: study wall/ceiling/floor albedo (D9 strips), owned here so the
 * textures persist across study room-state rebuilds (setRoomState). */
let studyAlbedo: StudyAlbedo | null = null
let shellStrips: ShellStrips | null = null
/* SPEC v1.3 pins60 T3/T4: per-room back-wall albedo (non-study revealed rooms). */
let roomAlbedos: RoomAlbedoMap | null = null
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
  fogDirty = true
  /* SPEC v1.2 F2 (retires D6 nearest-x2 kit focus swap): focus residency = the
   * focused room strips full-res (studyAlbedo below) + the kit atlas at 1x half-res
   * (setFocusResidency is now a no-op; the kit never upscales). Overview evicts the
   * full-res room-board textures for decoded=0. gpuInfo textureBytes sub-cap 36MiB. */
  await studyKit?.setFocusResidency(mode === 'focus')
  if (mode === 'overview') evictAllTextures() /* overview decoded = 0 */
}

/* WP25-5: reproject the LOS fog (follow) / per-room revealed fog (overview) over
 * the focus study. Hard hole inset 1px; pointer-events:none; no per-frame
 * readback. Re-runs only when fogDirty (camera / state / resize change). */
function reprojectFogSweep(): void {
  const e = engine.value
  const fog = fogRef.value
  if (!e || !fog) return
  fogDirty = false
  const study = ROOM_BY_KEY['study']
  const mode: FogMode = cameraMode.value === 'overview' ? 'overview' : 'follow'
  const fogColor =
    getComputedStyle(document.documentElement).getPropertyValue('--surface-deep').trim() ||
    '#101511'
  fog.reprojectSweep({
    camera: e.camera,
    observer: new THREE.Vector3(study.cx + 0.4, OBSERVER_EYE_HEIGHT_M, 0.6),
    bounds: { x: study.cx - study.w / 2, z: -ROOM_D / 2, width: study.w, depth: ROOM_D },
    floorY: study.floorY,
    mode,
    revealed: states().study === 'revealed',
    fogColor,
  })
}

/* WP25-10 ⑦ (DEFECT-WP25-16 LANDSCAPE-KIT-MISSING): the study kit insert is
 * reactive to the revealed state, not a one-shot at mount. The landscape shell
 * sets its game fixture post-mount (setGame), so the study becomes revealed
 * AFTER onMounted; the locations watch must insert the kit then, parity with the
 * building harness path (which has locations at mount). A1 revealed-gate kept. */
let kitMounting = false
async function mountStudyKit(): Promise<void> {
  const e = engine.value
  if (!e || studyKit || kitMounting) return
  if (states().study !== 'revealed') return
  kitMounting = true
  try {
    const study = ROOM_BY_KEY['study']
    studyKit = await insertStudyKit({
      state: 'revealed',
      scene: e.scene,
      registerTexture: (t) => e.registerTexture(t),
      unregisterTexture: (t) => e.unregisterTexture(t),
      origin: [study.cx, study.floorY, 0],
      stagger: true,
    })
    e.invalidate()
  } finally {
    kitMounting = false
  }
}

onMounted(async () => {
  const container = containerRef.value
  if (!container) return
  try {
    const e = new ThreeScene(container, {
      onPoster: (show) => (posterOn.value = show),
      onAfterRender: () => {
        doll?.update((performance.now() - clockStart) / 1000)
        if (fogDirty) reprojectFogSweep()
      },
    })
    engine.value = e
    /* WP25-10 ④ (I10): study wall/ceiling/floor albedo, revealed-gated (A1). */
    if (states().study === 'revealed') {
      studyAlbedo = await loadStudyAlbedo(
        (t) => e.registerTexture(t),
        (t) => e.unregisterTexture(t),
      )
    }
    /* WP25-10 ②③: half-res shell strips (roof/facade/clapboard/seal) bind the
     * procedural shell upgrade; loaded for overview + focus (static assembly). */
    shellStrips = await loadShellStrips(
      (t) => e.registerTexture(t),
      (t) => e.unregisterTexture(t),
    )
    /* SPEC v1.3 pins60: per-room back-wall albedo (hallway/attic/cellar/parlor). */
    roomAlbedos = await loadRoomAlbedos(
      (t) => e.registerTexture(t),
      (t) => e.unregisterTexture(t),
    )
    house = buildHouse(
      states(),
      studyAlbedo ?? undefined,
      shellStrips ?? undefined,
      roomAlbedos?.rooms,
    )
    e.scene.add(house.group)
    textures = new TextureRoomManager((t) => e.registerTexture(t))
    rig = new CameraRig(e.camera, e)

    /* focus-room investigator: Roland v6 5-layer paper-doll rig (WP25-4,
     * sign-off SO-2026-12-21-C; 680px->1.70m, padded pivot feet==floorY). */
    const study = ROOM_BY_KEY['study']
    doll = await buildPaperDoll({
      scene: e.scene,
      registerTexture: (t) => e.registerTexture(t),
      position: [study.cx + 0.4, study.floorY, Z_ORBIT.character] /* T8 walk layer +0.72 */,
    })
    charContactShadow = addContactShadow(e.scene, 0.35, 0.25, study.cx + 0.4, Z_ORBIT.character)

    /* SIGNOFF-study: real era-prop kit into the revealed study (t1c r5 10/10
     * PASS + supervision convergence). glb x3 + procedural mantel shell + t18
     * albedo cutouts; revealed-gated (A1), unlit, metric +-2%, stagger <=50ms.
     * WP25-10 ⑦: reactive insert (also re-triggered by the locations watch). */
    await mountStudyKit()

    e.resize()
    fogRef.value?.setSize(container.clientWidth, container.clientHeight, e.renderer.getPixelRatio())
    await e.compile()
    await rig.setMode(props.initialMode ?? 'overview', 'study', false)
    cameraMode.value = rig.mode
    await studyKit?.setFocusResidency(cameraMode.value === 'focus')
    /* Warm-up render: upload kit textures + generate mipmaps during mount so the
     * first camera-focus tween is not stalled by first-render GPU upload (heavy
     * under swiftshader). Keeps the first interact promote within budget. */
    e.renderer.render(e.scene, e.camera)
    e.start()
    window.addEventListener('resize', onWindowResize)
    ready.value = true
  } catch (err) {
    error.value = String(err)
  }
})

watch(
  () => props.locations,
  async (loc) => {
    if (!house) return
    const s = houseStates(loc)
    /* D4 FLOOR/WALL-BIND: the landscape shell reveals the study POST-mount
     * (setGame fixture), so the albedo was not loaded at mount. Load it here
     * and rebind the assembly BEFORE the room-state rebuild so the study shell
     * carries the wall/floor/ceiling bake (building + landscape parity). */
    if (s.study === 'revealed' && !studyAlbedo && engine.value) {
      const e = engine.value
      studyAlbedo = await loadStudyAlbedo(
        (t) => e.registerTexture(t),
        (t) => e.unregisterTexture(t),
      )
      house.setStudyAlbedo(studyAlbedo ?? undefined, shellStrips ?? undefined, roomAlbedos?.rooms)
    }
    for (const key of Object.keys(s) as RoomKey[]) house.setRoomState(key, s[key])
    /* WP25-10 ⑦: study revealed post-mount (landscape setGame) -> insert kit. */
    if (s.study === 'revealed') void mountStudyKit()
    fogDirty = true
    engine.value?.invalidate()
  },
  { deep: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('resize', onWindowResize)
  evictAllTextures()
  studyKit?.dispose()
  studyAlbedo?.dispose()
  shellStrips?.dispose()
  roomAlbedos?.dispose()
  doll?.dispose()
  charContactShadow?.dispose()
  charContactShadow = null
  rig?.dispose()
  house?.dispose()
  engine.value?.dispose()
  engine.value = null
})

function onWindowResize() {
  engine.value?.resize()
  const c = containerRef.value
  const e = engine.value
  if (c && e) fogRef.value?.setSize(c.clientWidth, c.clientHeight, e.renderer.getPixelRatio())
  fogDirty = true
}

/* WP25-8 FOLLOWUP-WP25-RAYCAST-TARGET: drag-release NDC -> Raycaster through the
 * live camera -> nearest-first room-volume hits (userData.roomKey) -> whitelist
 * resolve (revealed union spawned). Unrevealed/unspawned hits resolve to null. */
function raycastHits(ndc: { x: number; y: number }): string[] {
  const e = engine.value
  if (!e || !house) return []
  const ray = new THREE.Raycaster()
  ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), e.camera)
  const hits = ray.intersectObject(house.group, true)
  const keys: string[] = []
  for (const h of hits) {
    let obj: THREE.Object3D | null = h.object
    while (obj) {
      const k = obj.userData.roomKey as string | undefined
      if (k) {
        if (!keys.includes(k)) keys.push(k)
        break
      }
      obj = obj.parent
    }
  }
  return keys
}

function raycastTarget(ndc: { x: number; y: number }, spawned: string[] = []): string | null {
  const keys = raycastHits(ndc)
  /* whitelist: revealed room keys (from the wire-driven house states) union
   * spawned-enemy room keys. Unrevealed hits resolve to null (bounce). */
  const s = states()
  const revealed = (Object.keys(s) as RoomKey[]).filter((k) => s[k] === 'revealed')
  return resolveRaycastTarget(keys, revealed, spawned)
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
  pinchZoom: (scale: number) => rig?.pinchZoom(scale),
  raycastTarget,
  raycastHits,
  decodedBytes: () => textures?.decodedBytes ?? 0,
  textureRoomCount: () => textures?.count ?? 0,
  textureKeys: () => textures?.keys() ?? [],
  promoteRoom,
  evictAllTextures,
  lastPromoteMs: () => lastPromoteMs,
  lastPromoteTotalMs: () => lastPromoteTotalMs,
  transitionConfigMs: () => 270,
  gpuInfo: () => engine.value?.gpuInfo() ?? null,
  gpuTextureBreakdown: () => engine.value?.gpuTextureBreakdown() ?? [],
  frameStats: () => engine.value?.frameStats() ?? null,
  mode: () => engine.value?.currentMode ?? 'paused',
  rafCount: () => engine.value?.rafCallbackCount ?? 0,
  resetMetrics: () => engine.value?.resetMetrics(),
  dpr: () => engine.value?.renderer.getPixelRatio() ?? 0,
  planeHeightM: () => doll?.heightM ?? 0,
  /* SPEC v1.3 T8: investigator walk-layer Z (Z_ORBIT.character +0.72). */
  dollZ: () => doll?.root.position.z ?? 0,
  /* TEST-ONLY (SC-14① staging): expose the live scene so the harness can insert
   * the pinned lita PaperDoll at the study seat. Inert accessor — production
   * rendering is unchanged (no staging param -> no lita insert). */
  stagingScene: () => engine.value,
  roomHeightM: () => ROOM_H,
  roomWidthM: () => ROOM_BY_KEY['study'].w,
  kitPropCount: () => studyKit?.propCount ?? 0,
  fogLosMs: () => fogRef.value?.losMs() ?? 0,
  fogReprojectMs: () => fogRef.value?.reprojectMs() ?? 0,
  fogPointerEventsNone: () => {
    const c = containerRef.value?.querySelector('canvas[data-fog-overlay]') as HTMLElement | null
    return c ? getComputedStyle(c).pointerEvents === 'none' : false
  },
  simulateContextLoss: (ms?: number) => engine.value?.simulateContextLoss(ms),
  posterOn: () => posterOn.value,
  postDisposeInfo: () => engine.value?.afterDisposeInfo ?? lastDisposeInfo,
  dispose: () => {
    evictAllTextures()
    studyKit?.dispose()
    doll?.dispose()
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
    <FogOverlay2D ref="fogRef" />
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
  align-items: flex-end;
  justify-content: center;
  padding-bottom: 12px;
  color: var(--parchment-dim);
  /* WP25-10 ③⑤: overview render bake 844x390 (true derivation, decoded 0;
   * static CSS background, no runtime 3D decode). C1 cross-check t1g. */
  background: var(--surface-deep) url('/diorama/poster-overview-844x390.png') center / cover
    no-repeat;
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
