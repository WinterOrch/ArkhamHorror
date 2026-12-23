/* WP25-2 — dev/test-only harness for the whole-building diorama.
 * Mounts BuildingDiorama with the real gathering-replay wire (study revealed,
 *其余四房 set-aside) and exposes window.__dioramaBuilding for the Playwright
 * WP25-2 spec: three-state graph, A23 edges, overview decoded=0, <=2 texture
 * eviction, promote<=33ms, metric, camera transition, GPU baseline. */
import '@/styles/tokens.css'
import { createApp, h, ref, type Ref } from 'vue'
import BuildingDiorama from '@/arkham/components/3d/BuildingDiorama.vue'
import fixture from './fixtures/diorama/gathering-replay.json'
import { ROOM_BY_KEY } from '@/arkham/components/3d/houseLayout'
import type { PaperDoll } from '@/arkham/components/3d/PaperDoll3D'
import {
  STAGING,
  insertLitaStagingDoll,
  litaStagingInfo,
  setStagingBg,
} from './diorama-staging-lita'

type Wire = Record<string, { cardCode: string; revealed: boolean; connectedLocations?: string[] }>
const step10 = fixture.replay.find((s) => s.replayStep === 10) as { game: { locations: Wire } }
const locations = ref<Wire>(step10.game.locations)

const dioramaRef: Ref<InstanceType<typeof BuildingDiorama> | null> = ref(null)

const Controls = {
  setup() {
    const overview = () => dioramaRef.value?.setCameraMode('overview')
    const focus = () => dioramaRef.value?.setCameraMode('focus', 'study')
    const promoteStudy = () => dioramaRef.value?.promoteRoom('study')
    const promoteHallway = () => dioramaRef.value?.promoteRoom('hallway')
    const promoteAttic = () => dioramaRef.value?.promoteRoom('attic')
    const evict = () => dioramaRef.value?.evictAllTextures()
    const dispose = () => dioramaRef.value?.dispose()
    /* inject a synthetic wire: hallway + attic in play (revealed) to exercise
     * the A23 dynamic edge + three-state transition. */
    const twoRooms = () => {
      locations.value = {
        a: { cardCode: 'c01112', revealed: true, connectedLocations: ['c01113'] },
        b: { cardCode: 'c01113', revealed: false, connectedLocations: ['c01112'] },
      }
    }
    return () =>
      h('div', { id: 'harness' }, [
        h('div', { class: 'harness-controls' }, [
          h('button', { class: 'harness-btn', id: 'hb-overview', onClick: overview }, 'overview'),
          h('button', { class: 'harness-btn', id: 'hb-focus', onClick: focus }, 'focus study'),
          h(
            'button',
            { class: 'harness-btn', id: 'hb-promote-study', onClick: promoteStudy },
            'promote study',
          ),
          h(
            'button',
            { class: 'harness-btn', id: 'hb-promote-hallway', onClick: promoteHallway },
            'promote hallway',
          ),
          h(
            'button',
            { class: 'harness-btn', id: 'hb-promote-attic', onClick: promoteAttic },
            'promote attic',
          ),
          h('button', { class: 'harness-btn', id: 'hb-evict', onClick: evict }, 'evict all'),
          h(
            'button',
            { class: 'harness-btn', id: 'hb-two-rooms', onClick: twoRooms },
            'two rooms wire',
          ),
          h('button', { class: 'harness-btn', id: 'hb-dispose', onClick: dispose }, 'dispose'),
          h(
            'span',
            { class: 'harness-label', id: 'hb-mode' },
            () => dioramaRef.value?.cameraMode() ?? '…',
          ),
        ]),
        h('div', { id: 'stage-wrap' }, [
          h(BuildingDiorama, {
            ref: dioramaRef,
            locations: locations.value,
            initialMode: 'overview',
          }),
        ]),
      ])
  },
}

const app = createApp(Controls)
app.mount('#app')

/* TEST-ONLY (SC-14①): ?staging=lita-lane inserts the pinned lita PaperDoll at the
 * study spawn/observer seat for the four-composition-view re-shoot. Production
 * (no staging param) is unchanged. Neutral build pose; motion lane = rig harness. */
let stagingDoll: PaperDoll | null = null
async function bootStaging(): Promise<void> {
  if (STAGING !== 'lita-lane') return
  for (let i = 0; i < 600 && !(dioramaRef.value?.ready() ?? false); i++) {
    await new Promise((r) => setTimeout(r, 50))
  }
  const engine = dioramaRef.value?.stagingScene()
  if (!engine) return
  const study = ROOM_BY_KEY['study']
  stagingDoll = await insertLitaStagingDoll({
    scene: engine.scene,
    registerTexture: (t) => engine.registerTexture(t),
    position: [study.cx - 0.6, study.floorY, 0.7],
  })
  engine.invalidate()
}
void bootStaging()

;(window as unknown as Record<string, unknown>).__dioramaBuilding = {
  ready: () => dioramaRef.value?.ready() ?? false,
  error: () => dioramaRef.value?.error() ?? null,
  states: () => dioramaRef.value?.states() ?? null,
  edges: () => dioramaRef.value?.edges() ?? [],
  cameraMode: () => dioramaRef.value?.cameraMode() ?? 'overview',
  cameraTransitionMs: () => dioramaRef.value?.cameraTransitionMs() ?? 0,
  setCameraMode: (m: 'focus' | 'overview', room?: string) =>
    dioramaRef.value?.setCameraMode(m, room as never),
  truck: (dx: number, dy: number) => dioramaRef.value?.truck(dx, dy),
  decodedBytes: () => dioramaRef.value?.decodedBytes() ?? 0,
  textureRoomCount: () => dioramaRef.value?.textureRoomCount() ?? 0,
  textureKeys: () => dioramaRef.value?.textureKeys() ?? [],
  promoteRoom: (k: string) => dioramaRef.value?.promoteRoom(k as never),
  evictAllTextures: () => dioramaRef.value?.evictAllTextures(),
  lastPromoteMs: () => dioramaRef.value?.lastPromoteMs() ?? 0,
  lastPromoteTotalMs: () => dioramaRef.value?.lastPromoteTotalMs() ?? 0,
  transitionConfigMs: () => dioramaRef.value?.transitionConfigMs() ?? 0,
  gpuInfo: () => dioramaRef.value?.gpuInfo() ?? null,
  gpuTextureBreakdown: () => dioramaRef.value?.gpuTextureBreakdown() ?? [],
  frameStats: () => dioramaRef.value?.frameStats() ?? null,
  mode: () => dioramaRef.value?.mode() ?? 'paused',
  rafCount: () => dioramaRef.value?.rafCount() ?? 0,
  resetMetrics: () => dioramaRef.value?.resetMetrics(),
  dpr: () => dioramaRef.value?.dpr() ?? 0,
  planeHeightM: () => dioramaRef.value?.planeHeightM() ?? 0,
  dollZ: () => dioramaRef.value?.dollZ() ?? 0,
  roomHeightM: () => dioramaRef.value?.roomHeightM() ?? 0,
  roomWidthM: () => dioramaRef.value?.roomWidthM() ?? 0,
  simulateContextLoss: (ms?: number) => dioramaRef.value?.simulateContextLoss(ms),
  posterOn: () => dioramaRef.value?.posterOn() ?? false,
  dispose: () => dioramaRef.value?.dispose(),
  postDisposeInfo: () => dioramaRef.value?.postDisposeInfo() ?? null,
  setLocations: (w: Wire) => (locations.value = w),
  raycastTarget: (ndc: { x: number; y: number }, spawned: string[] = []) =>
    dioramaRef.value?.raycastTarget(ndc, spawned) ?? null,
  stagingMode: () => STAGING,
  litaStagingInfo: () => litaStagingInfo(),
  stagingDollHeightM: () => stagingDoll?.heightM ?? 0,
  setStagingBg: (hex: string) => setStagingBg(dioramaRef.value?.stagingScene() ?? null, hex),
}
