<script setup lang="ts">
/* WP25-6 — landscape PWA shell (scene-as-table, U1-REV).
 *
 * PORTRAIT DOES NOT MOUNT: below the landscape gate the shell shows a rotate
 * prompt + a link back to the classic Game.vue and renders NO 3D (zero three
 * bytes mounted). Landscape mounts the building diorama + hand drawer fan +
 * comic cut-in, with pinch / double-tap camera gestures (modal). PWA is
 * manifest-only (no service worker). The engine stays authoritative: fast
 * highlight + play adjudication read the engine Playable whitelist; a rejected
 * play bounces back. The WS beat choreography lands in WP25-7.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDioramaGame } from '@/arkham/composables/useDioramaGame'
import { useCardStore } from '@/stores/cards'
import { asCardCode } from '@/arkham/types/Card'
import type { CardDef } from '@/arkham/types/CardDef'
import BuildingDiorama from './BuildingDiorama.vue'
import HandDrawer from './HandDrawer.vue'
import ComicCutIn from './ComicCutIn.vue'
import { shouldMountScene, orientationOf, pwaConfig } from './landscapeContract'
import { adjudicatePlay } from './raycastPlay'
import { isDoubleTap, pinchScale, toggleCameraMode } from './cameraGesture'
import { isOwnPlay, type CutIn } from './cutInContract'
import { useBeatPresenter3D } from './BeatPresenter3D'
import { HOUSE_ROOMS } from './houseLayout'
import { isSpawned, enemyRoomId } from '@/arkham/components/2d/DirectorQueue'
import { choices } from '@/arkham/types/Game'
import { MessageType } from '@/arkham/types/Message'

const props = withDefaults(defineProps<{ gameId: string; spectate?: boolean }>(), {
  spectate: false,
})

const { t } = useI18n()
const cards = useCardStore()
const handle = useDioramaGame(props.gameId, props.spectate)
const { game, playerId, answer, dispose } = handle
/* WP25-7: beat presenter reuses the 2D Director zero change; mode=Combat iff
 * spawned@focus; transport beats rebuild from the snapshot. */
const presenter = useBeatPresenter3D(handle, { spectate: props.spectate, initialFocus: 'study' })
const sceneMode = computed(() => presenter.sceneMode.value)
onBeforeUnmount(() => {
  presenter.dispose()
  dispose()
})

/* ---- orientation gate (portrait does not mount) ---- */
const orientation = ref(orientationOf(window.innerWidth, window.innerHeight))
function onResize(): void {
  orientation.value = orientationOf(window.innerWidth, window.innerHeight)
}
onMounted(() => {
  window.addEventListener('resize', onResize)
  void cards.fetchCards()
  /* best-effort landscape lock (iOS Safari rejects -> try/catch). */
  try {
    const o = screen.orientation as unknown as { lock?: (s: string) => Promise<void> }
    if (pwaConfig().manifestOnly && typeof o?.lock === 'function') {
      void o.lock('landscape').catch(() => {})
    }
  } catch {
    /* orientation.lock unsupported — the resize gate still enforces landscape. */
  }
})
onBeforeUnmount(() => window.removeEventListener('resize', onResize))
const mountScene = computed(() => shouldMountScene(orientation.value))

/* ---- hand + engine Playable whitelist ---- */
const norm = (c: string): string => c.replace(/^c/, '')
const defByCode = computed(() => {
  const m = new Map<string, CardDef>()
  for (const d of cards.cards) m.set(norm(d.cardCode), d)
  return m
})
const localInvestigator = computed(() => {
  const g = game.value
  if (!g || !playerId.value) return null
  return Object.values(g.investigators).find((i) => i.playerId === playerId.value) ?? null
})
const handDefs = computed<CardDef[]>(() => {
  const inv = localInvestigator.value
  if (!inv) return []
  const out: CardDef[] = []
  for (const card of inv.hand) {
    const def = defByCode.value.get(norm(asCardCode(card)))
    if (def) out.push(def)
  }
  return out
})
const playableIds = computed<string[]>(() => {
  const g = game.value
  if (!g) return []
  const codes: string[] = []
  for (const q of Object.values(g.question)) {
    const cc = (q as unknown as { cardCodes?: string[] }).cardCodes
    if (Array.isArray(cc)) codes.push(...cc.map(norm))
  }
  return codes
})

/* ---- comic cut-in (seq-gated) ---- */
const cutIns = ref<CutIn[]>([])
const currentSeq = computed(() => game.value?.scenarioSteps ?? 0)
function pushCutIn(trigger: CutIn['trigger'], playPlayerId?: string): void {
  if (trigger === 'own-play' && !isOwnPlay(playPlayerId ?? '', playerId.value)) return
  cutIns.value = [...cutIns.value, { seq: currentSeq.value, trigger, playerId: playPlayerId }]
}

/* ---- play adjudication + bounce-back ---- */
const bouncing = ref<string | null>(null)
const buildingRef = ref<InstanceType<typeof BuildingDiorama> | null>(null)
/* WP25-8 FOLLOWUP-WP25-RAYCAST-TARGET: spawned-enemy room keys (whitelist union).
 * enemyRoomId is the wire location id -> its cardCode -> the house RoomKey. */
const spawnedRoomKeys = computed<string[]>(() => {
  const g = game.value
  if (!g) return []
  const keys: string[] = []
  for (const e of Object.values(g.enemies ?? {})) {
    if (!isSpawned(e)) continue
    const locId = enemyRoomId(e)
    const cc = (g.locations[locId ?? ''] as unknown as { cardCode?: string })?.cardCode
    const room = HOUSE_ROOMS.find((r) => r.cardCode === cc)
    if (room && !keys.includes(room.key)) keys.push(room.key)
  }
  return keys
})

/* The resolved raycast target (RoomKey) of the last drag-release; null when the
 * drop hit nothing whitelisted (unrevealed / unspawned -> bounce). */
const resolvedTarget = ref<string | null>(null)
/* WP25-8 addendum GAMEFIX: record the engine answer choice index of the last
 * accepted play (harness verifies idx>=0 without a live socket). */
const lastAnswerChoice = ref<number | null>(null)

/* Map the resolved RoomKey to the engine answer choice index: the engine
 * publishes TARGET_LABEL choices whose target contents is the room cardCode.
 * The client never invents a choice — it indexes the engine-published list. */
function choiceIndexForTarget(roomKey: string): number {
  const g = game.value
  const pid = playerId.value
  if (!g || !pid) return -1
  const cc = HOUSE_ROOMS.find((r) => r.key === roomKey)?.cardCode
  const cs = choices(g, pid)
  for (let i = 0; i < cs.length; i++) {
    const m = cs[i] as unknown as { tag?: string; target?: { contents?: unknown } }
    if (m.tag === MessageType.TARGET_LABEL) {
      const contents = m.target?.contents
      if (contents === cc || contents === roomKey) return i
    }
  }
  return -1
}

function onPlay(cardCode: string, ndc: { x: number; y: number }): void {
  /* consume the drag-release NDC: raycast the live scene -> whitelist target. */
  const target = buildingRef.value?.raycastTarget(ndc, spawnedRoomKeys.value) ?? null
  resolvedTarget.value = target
  const outcome = adjudicatePlay(norm(cardCode), playableIds.value)
  const choiceIdx = target ? choiceIndexForTarget(target) : -1
  if (outcome === 'accepted' && target && choiceIdx >= 0) {
    pushCutIn('own-play', playerId.value ?? undefined)
    /* WS answer choreography: engine adjudicates the choice index. */
    lastAnswerChoice.value = choiceIdx
    answer(choiceIdx)
  } else {
    bouncing.value = cardCode
    setTimeout(() => (bouncing.value = null), 300)
  }
}

/* ---- camera gestures (pinch / double-tap modal) ---- */
const cameraMode = ref<'focus' | 'overview'>('overview')
let lastTap = 0
let pinchStart = 0
function onTap(): void {
  const now = performance.now()
  if (isDoubleTap(lastTap, now)) {
    cameraMode.value = toggleCameraMode(cameraMode.value)
    void buildingRef.value?.setCameraMode(cameraMode.value, 'study')
    lastTap = 0
  } else {
    lastTap = now
  }
}
function onPointerDown(ev: PointerEvent): void {
  if (ev.isPrimary) onTap()
}
function onTouchStart(ev: TouchEvent): void {
  if (ev.touches.length === 2) {
    pinchStart = Math.hypot(
      ev.touches[0].clientX - ev.touches[1].clientX,
      ev.touches[0].clientY - ev.touches[1].clientY,
    )
  }
}
function onTouchMove(ev: TouchEvent): void {
  if (ev.touches.length === 2 && pinchStart > 0) {
    const d = Math.hypot(
      ev.touches[0].clientX - ev.touches[1].clientX,
      ev.touches[0].clientY - ev.touches[1].clientY,
    )
    /* WP25-7: pinch real-connects the rig (focus fov zoom within [22,28]). */
    buildingRef.value?.pinchZoom(pinchScale(pinchStart, d))
  }
}

/* WP25-8: expose the raycast-target consumption path for the gate harness. */
defineExpose({
  resolvedTarget: () => resolvedTarget.value,
  raycastAt: (ndc: { x: number; y: number }) =>
    buildingRef.value?.raycastTarget(ndc, spawnedRoomKeys.value) ?? null,
  playAt: (code: string, ndc: { x: number; y: number }) => onPlay(code, ndc),
  /* GAMEFIX hook: inject a PublicGame fixture (+ seat) so the shell-level
   * ndc->target->answer path is verifiable without a live backend. */
  setGame: (g: unknown, pid: string | null) => {
    game.value = g as typeof game.value
    playerId.value = pid
    lastAnswerChoice.value = null
  },
  lastAnswerChoice: () => lastAnswerChoice.value,
  bouncingCard: () => bouncing.value,
  focusRoom: (room: string) => {
    cameraMode.value = 'focus'
    return buildingRef.value?.setCameraMode('focus', room as never)
  },
  states: () => buildingRef.value?.states() ?? null,
  /* TEST-ONLY (SC-14① staging): delegate the building scene for the lita insert. */
  stagingScene: () => buildingRef.value?.stagingScene() ?? null,
  raycastHits: (ndc: { x: number; y: number }) => buildingRef.value?.raycastHits(ndc) ?? [],
})
</script>

<template>
  <div class="dk6-shell" data-landscape-shell :data-orientation="orientation">
    <!-- PORTRAIT: no 3D mount; rotate prompt + back to classic. -->
    <div v-if="!mountScene" class="dk6-rotate" data-rotate-prompt>
      <p>{{ t('diorama.rotatePrompt') }}</p>
      <router-link class="dk6-back" :to="`/games/${gameId}`" data-back-to-classic>
        {{ t('diorama.classicView') }}
      </router-link>
    </div>
    <!-- LANDSCAPE: scene-as-table. -->
    <div
      v-else
      class="dk6-stage"
      data-scene-stage
      :data-scene-mode="sceneMode"
      :data-resolved-target="resolvedTarget ?? ''"
      @pointerdown="onPointerDown"
      @touchstart.passive="onTouchStart"
      @touchmove.passive="onTouchMove"
    >
      <BuildingDiorama
        ref="buildingRef"
        :locations="game?.locations ?? {}"
        initial-mode="overview"
      />
      <ComicCutIn :cut-ins="cutIns" :current-seq="currentSeq" :label="t('diorama.cutInLabel')" />
      <HandDrawer
        :cards="handDefs"
        :playable-ids="playableIds"
        :stage-width="844"
        :base-y="310"
        @play="onPlay"
      />
      <span v-if="bouncing" class="dk6-bounce" data-bounce-back>{{ bouncing }}</span>
    </div>
  </div>
</template>

<style scoped>
.dk6-shell {
  height: 100dvh;
  background: var(--surface-deep);
}
.dk6-rotate {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 16px;
  align-items: center;
  justify-content: center;
  color: var(--parchment-dim);
  padding: 24px;
  text-align: center;
}
.dk6-back {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  padding: 8px 18px;
  color: var(--paper-bright);
  background: var(--surface-panel);
  border: 1px solid var(--warm-dim);
  border-radius: 4px;
  text-decoration: none;
}
.dk6-stage {
  position: relative;
  height: 100%;
  overflow: hidden;
}
.dk6-bounce {
  position: absolute;
  bottom: 8px;
  left: 8px;
  font-size: 12px;
  color: var(--stamp-oxide);
}
</style>
