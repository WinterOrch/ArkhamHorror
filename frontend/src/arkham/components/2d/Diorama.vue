<script setup lang="ts">
/* WP19 S0/S1 — the diorama stage.
 *
 * B2: DOM/CSS parallax room boards + ONE Canvas2D overlay for dynamic tokens +
 * DOM UI. Zero WebGL, zero engine bundle. Panning is a compositor transform on
 * the world strip; there is no scroll hook anywhere in this component.
 *
 * Layer order matters for disclosure: rooms -> token canvas -> fog -> sprites.
 * Fog sits ABOVE the canvas so a token in an unrevealed room is fully covered
 * (the pixel gate reads it back as 100% fog colour), while investigator sprites
 * stay above fog because a seat's position is public information.
 *
 * C12: at most two rooms are resident; the rest are evicted. The canvas backing
 * store is capped at DPR 2. The render loop is invalidate-driven, so an idle
 * stage costs 0 rAF -- the only frames are the ones a beat actually asks for.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Game } from '@/arkham/types/Game'
import {
  publicEnemyView,
  publicInvestigatorView,
  publicRoomView,
  roomDetailFace,
  selectResidentRooms,
  type Beat,
  type PublicRoomView,
  type RoomDetail,
} from './DirectorQueue'
import { installDioramaMessages } from './dioramaMessages'
import { useRenderLoop } from '@/arkham/composables/useRenderLoop'
import {
  boardNameFor,
  boardObjectUrl,
  boardMaskObjectUrl,
  boardVersion,
  assetUrl,
  assetMaskUrl,
  INVESTIGATOR_SPRITE,
} from './roomBoards'
import { visibilityPolygon, type Point } from './fogSweep'
import { SPRITE_METRICS, BOARD_SCALE } from './dioramaManifest'
import type { BoardScaleRecord } from './scaleContract'
import type { ObjectLayer } from './objectLayers'
import RoomLayer from './RoomLayer.vue'
import FogMask from './FogMask.vue'
import InvestigatorSprite from './InvestigatorSprite.vue'
import ScaleRuler from './ScaleRuler.vue'
import RoomHud from './RoomHud.vue'
import type { RoomPlacement } from '@/arkham/composables/useDioramaDirector'

const props = withDefaults(
  defineProps<{
    game: Game
    viewerInvestigatorId?: string | null
    focusRoomId?: string | null
    panX?: number
    panY?: number
    beats?: readonly Beat[]
    /* S1: the live Director supplies the BFS layout, the residency decision and
     * the beat currently animating. Absent (S0 harness) the stage derives them
     * itself, so the prototype assertions keep working unchanged. */
    layout?: Map<string, RoomPlacement> | null
    residentRooms?: PublicRoomView[] | null
    activeBeat?: Beat | null
    paused?: boolean
    /* S1-B dev-only calibration overlay; the parent gates it on isDevBuild(). */
    showRuler?: boolean
  }>(),
  {
    viewerInvestigatorId: null,
    focusRoomId: null,
    panX: 0,
    panY: 0,
    beats: () => [],
    layout: null,
    residentRooms: null,
    activeBeat: null,
    paused: false,
    showRuler: false,
  },
)

const emit = defineEmits<{
  /* S1 wires this to CardDetailsModal (prop-scoped, body untouched). A9: an
   * unrevealed room only ever produces the back face. */
  (e: 'detail', detail: RoomDetail, roomId: string): void
  (e: 'focus', roomId: string): void
}>()

installDioramaMessages()

const DESIGN_WIDTH = 1400
const DESIGN_HEIGHT = 800
const LONG_PRESS_MS = 450

const stage = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const scale = ref(1)

const rooms = computed<PublicRoomView[]>(() =>
  Object.values(props.game.locations ?? {}).map(publicRoomView),
)

const resident = computed(
  () => props.residentRooms ?? selectResidentRooms(rooms.value, props.focusRoomId, 2),
)

/* F2: an unrevealed room's generic back plate carries NO identity, so it must be
 * visible -- a black void is not a disclosure-safe representation, it is an
 * empty screen. The unrevealed rooms therefore paint in a world ABOVE the fog,
 * while revealed rooms stay below it (so the LOS gate still works on them).
 * The token canvas stays below both, so a token in an unrevealed room is covered
 * by the fog AND by the opaque back plate: hidden twice, never by identity. */
const revealedResident = computed(() => resident.value.filter((r) => r.revealed))
const unrevealedResident = computed(() => resident.value.filter((r) => !r.revealed))

const residentIndex = computed(() => {
  const map = new Map<string, number>()
  resident.value.forEach((room, index) => map.set(room.id, index))
  return map
})

const focusedRoomId = computed(() => props.focusRoomId ?? resident.value[0]?.id ?? null)

/* Layout position: the Director's BFS strip when present, otherwise the S0
 * residency slot. Both are public geometry only. */
const roomX = (roomId: string): number =>
  props.layout?.get(roomId)?.x ?? (residentIndex.value.get(roomId) ?? 0) * DESIGN_WIDTH

const worldStyle = computed(() => ({
  transform: `translate3d(${-props.panX}px, ${-props.panY}px, 0) scale(${scale.value})`,
  transition: props.paused ? 'none' : 'transform 420ms cubic-bezier(0.32, 0.72, 0.28, 1)',
}))

/* A21: clue pips for the HUD safe-area layer (revealed rooms only). */
const cluePipsFor = (room: PublicRoomView): number =>
  room.revealed ? Math.max(0, room.clueCount) : 0

const investigators = computed(() =>
  Object.values(props.game.investigators ?? {})
    .map((inv) => publicInvestigatorView(inv, props.viewerInvestigatorId))
    .filter((inv) => inv.roomId != null && residentIndex.value.has(inv.roomId)),
)

const enemies = computed(() =>
  Object.values(props.game.enemies ?? {})
    .map(publicEnemyView)
    /* A2: only instantiated, published enemies. Nothing is preloaded from the
     * encounter deck or the scenario definition. */
    .filter(
      (enemy) => enemy.spawned && enemy.roomId != null && residentIndex.value.has(enemy.roomId),
    ),
)

/* A24: per-room standing calibration (floor contact line + open walk-band spot).
 * Falls back to the foreground floor if a board has not been calibrated. */
const calibrationFor = (roomId: string): BoardScaleRecord | null => {
  const room = rooms.value.find((r) => r.id === roomId)
  if (!room) return null
  const name = boardNameFor(room.cardCode)
  return name ? (BOARD_SCALE[name] ?? null) : null
}

/* Object-layer assembly (spike): a room whose object layers are ready composites
 * L0 + objects; otherwise it keeps the v2 interim composite plate. */
const objectLayersFor = (room: PublicRoomView): ObjectLayer[] => {
  const name = boardNameFor(room.cardCode)
  const rec = name ? BOARD_SCALE[name] : null
  return rec?.objectLayersReady ? ((rec.objectLayers ?? []) as ObjectLayer[]) : []
}
const bgUrlFor = (room: PublicRoomView): string | null =>
  objectLayersFor(room).length > 0 ? '/diorama/v4-obj-study-bg.avif' : null

const spritePosition = (roomId: string, index: number): { x: number; y: number } => {
  const cal = calibrationFor(roomId)
  const floorY = cal?.floorY ?? DESIGN_HEIGHT - 60
  const baseX = cal?.spriteX ?? 220
  return {
    x: roomX(roomId) + baseX + index * 90,
    /* feet pinned to the floor contact line -- no floating (A24). */
    y: floorY - investigatorTargetPx,
  }
}

const enemyPosition = (roomId: string, index: number): { x: number; y: number } => ({
  x: roomX(roomId) + 760 + index * 110,
  y: DESIGN_HEIGHT - 200,
})

/* ------------------------------------------------------------------- boards */

/* Reactive only through boardVersion: a discrete load/evict, never per frame. */
const boardFor = (room: PublicRoomView): string | null => {
  void boardVersion.value
  if (!room.revealed) return null
  const name = boardNameFor(room.cardCode)
  return name ? boardObjectUrl(name) : null
}

const portraitUrl = assetUrl(INVESTIGATOR_SPRITE)
const portraitMaskUrl = assetMaskUrl(INVESTIGATOR_SPRITE)

/* S1-B: normalize by the cutout's alpha bbox, so the figure is 1.70m tall
 * regardless of how much transparent margin the asset carries. */
const investigatorMetric = SPRITE_METRICS[INVESTIGATOR_SPRITE] ?? null
/* A13: the figure is normalized to its contract height (340 design px = 1.70m)
 * by the MASK alpha bbox; the rendered element is cropped to that bbox. */
const investigatorTargetPx = investigatorMetric?.targetPx ?? 340
const investigatorBbox = investigatorMetric?.alphaBBox ?? null

const boardMaskFor = (room: PublicRoomView): string | null => {
  void boardVersion.value
  if (!room.revealed) return null
  const name = boardNameFor(room.cardCode)
  return name ? boardMaskObjectUrl(name) : null
}

/* --------------------------------------------------------------------- fog */

/* LOS inside a revealed room. S1 rooms carry no semantic occluders (furniture
 * masks are S4), so the polygon is the room interior; the sweep is real and is
 * unit-tested with occluders. An unrevealed room gets NO hole at all. */
const losPolygon = (room: PublicRoomView): Point[] | null => {
  if (!room.revealed) return null
  const observer = { x: DESIGN_WIDTH / 2, y: DESIGN_HEIGHT - 240 }
  return visibilityPolygon(
    observer,
    { x: 0, y: 0, width: DESIGN_WIDTH, height: DESIGN_HEIGHT },
    [],
    48,
  )
}

/* ------------------------------------------------------------------- beats */

const beatKind = computed(() => props.activeBeat?.kind ?? null)
const beatTarget = computed(() => props.activeBeat?.target ?? null)

const flippingRoom = computed(() => (beatKind.value === 'RoomRevealed' ? beatTarget.value : null))
const glowingRoom = computed(() => (beatKind.value === 'DoorGlow' ? beatTarget.value : null))

const pose = computed(() => {
  switch (beatKind.value) {
    case 'InvestigatePose':
      return 'investigate'
    case 'ChaosTokenFly':
      return 'investigate'
    case 'EnemySpawn':
    case 'EngageTether':
      return 'fight'
    case 'PanTo':
      return 'walk'
    default:
      return 'idle'
  }
})

/* ChaosTokenFly: the one bounded canvas animation. It asks for frames only
 * while it runs, then stops -- idle is still 0 rAF. */
let flyStart = 0
const FLY_MS = 620
const flying = computed(() => beatKind.value === 'ChaosTokenFly')

const draw = (): void => {
  const el = canvas.value
  if (!el) return
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, el.width, el.height)
  const dpr = loop.dpr.value || 1
  const s = scale.value * dpr
  ctx.setTransform(s, 0, 0, s, -props.panX * dpr, -props.panY * dpr)
  /* One style read per frame, not per token. */
  const styles = getComputedStyle(el)
  const enemyFill = styles.getPropertyValue('--dk2-enemy').trim()
  const backFill = styles.getPropertyValue('--dk2-back').trim()
  const lineStroke = styles.getPropertyValue('--dk2-sprite-line').trim()
  const chaosFill = styles.getPropertyValue('--dk2-clue').trim()
  for (const [index, enemy] of enemies.value.entries()) {
    const pos = enemyPosition(enemy.roomId as string, index)
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, 26, 0, Math.PI * 2)
    /* A face-down or fogged-placement enemy keeps a generic back: no art, no
     * identity. The colour is a token-derived mix, never a new hex. */
    ctx.fillStyle = enemy.faceUp ? enemyFill : backFill
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = lineStroke
    ctx.stroke()
  }
  if (flying.value && !props.paused) {
    const t = Math.min(1, (performance.now() - flyStart) / FLY_MS)
    const room = focusedRoomId.value
    if (room) {
      const from = { x: roomX(room) + DESIGN_WIDTH - 140, y: 120 }
      const to = { x: roomX(room) + 260, y: DESIGN_HEIGHT - 300 }
      const ease = 1 - Math.pow(1 - t, 3)
      const x = from.x + (to.x - from.x) * ease
      const y = from.y + (to.y - from.y) * ease - Math.sin(t * Math.PI) * 90
      ctx.beginPath()
      ctx.arc(x, y, 18, 0, Math.PI * 2)
      ctx.fillStyle = chaosFill
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = lineStroke
      ctx.stroke()
    }
    if (t < 1) loop.invalidate()
  }
}

const loop = useRenderLoop({ draw, canvas, stage })

const measure = (): void => {
  const el = stage.value
  if (!el) return
  const width = el.clientWidth || DESIGN_WIDTH
  scale.value = width / DESIGN_WIDTH
  loop.resize(width, Math.round((width * DESIGN_HEIGHT) / DESIGN_WIDTH))
  loop.invalidate()
}

onMounted(() => {
  measure()
  window.addEventListener('resize', measure)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  /* C12 dispose: stop frames, release the backing store. */
  loop.dispose()
  const el = canvas.value
  if (el) {
    el.width = 0
    el.height = 0
  }
})

watch(
  () =>
    [
      props.panX,
      props.panY,
      props.focusRoomId,
      props.beats,
      props.game,
      boardVersion.value,
    ] as const,
  () => loop.invalidate(),
  { deep: false },
)

watch(beatKind, (kind) => {
  if (kind === 'ChaosTokenFly') flyStart = performance.now()
  loop.invalidate()
})

/* ------------------------------------------------------------------ input */

let pressTimer: ReturnType<typeof setTimeout> | null = null
let longFired = false

const openDetail = (room: PublicRoomView): void => {
  emit('detail', roomDetailFace(room), room.id)
}

const onPressStart = (room: PublicRoomView): void => {
  longFired = false
  pressTimer = setTimeout(() => {
    longFired = true
    openDetail(room)
  }, LONG_PRESS_MS)
}

const onPressEnd = (): void => {
  if (pressTimer) clearTimeout(pressTimer)
  pressTimer = null
}

const onRoomClick = (room: PublicRoomView): void => {
  /* A long press already opened the details; the click that follows it must not
   * open them a second time. A short click/tap is the desktop path to the same
   * modal, and also recentres the stage on that room. */
  if (longFired) {
    longFired = false
    return
  }
  emit('focus', room.id)
  openDetail(room)
}

/* Viewport rects of the tokens the canvas drew, for the screenshot pixel gate.
 * Read once per assertion, never per frame (C12: no per-frame getImageData). */
const tokenRects = (): { id: string; x: number; y: number; width: number; height: number }[] => {
  const el = stage.value
  if (!el) return []
  const box = el.getBoundingClientRect()
  const s = scale.value
  return enemies.value.map((enemy, index) => {
    const pos = enemyPosition(enemy.roomId as string, index)
    return {
      id: enemy.id,
      x: box.left + (pos.x - props.panX) * s - 26 * s,
      y: box.top + (pos.y - props.panY) * s - 26 * s,
      width: 52 * s,
      height: 52 * s,
    }
  })
}

defineExpose({ measure, invalidate: loop.invalidate, resident, rooms, tokenRects })
</script>

<template>
  <div
    ref="stage"
    class="dk2-stage"
    data-diorama-stage
    :data-resident-count="resident.length"
    :data-active-beat="beatKind ?? ''"
  >
    <div class="dk2-world dk2-revealed-world" data-world :style="worldStyle">
      <RoomLayer
        v-for="room in revealedResident"
        :key="room.id"
        :room="room"
        :pan-x="panX"
        :pan-y="panY"
        :board-url="boardFor(room)"
        :board-mask-url="boardMaskFor(room)"
        :object-layers="objectLayersFor(room)"
        :bg-url="bgUrlFor(room)"
        :flipping="flippingRoom === room.id"
        :glowing="glowingRoom === room.id"
        :style="{
          left: `${roomX(room.id)}px`,
          width: `${DESIGN_WIDTH}px`,
          height: `${DESIGN_HEIGHT}px`,
        }"
        @pointerdown="onPressStart(room)"
        @pointerup="onPressEnd"
        @pointercancel="onPressEnd"
        @pointerleave="onPressEnd"
        @click="onRoomClick(room)"
      />
    </div>

    <canvas ref="canvas" class="dk2-overlay" data-token-overlay />

    <div class="dk2-world dk2-fog-world" data-fog-world :style="worldStyle">
      <FogMask
        v-for="room in resident"
        :key="`fog-${room.id}`"
        :revealed="room.revealed"
        :width="DESIGN_WIDTH"
        :height="DESIGN_HEIGHT"
        :style="{
          left: `${roomX(room.id)}px`,
          width: `${DESIGN_WIDTH}px`,
          height: `${DESIGN_HEIGHT}px`,
        }"
      />
      <!-- The second gate: line of sight inside a revealed room. -->
      <FogMask
        v-for="room in resident"
        :key="`los-${room.id}`"
        los
        :revealed="room.revealed"
        :polygon="losPolygon(room)"
        :width="DESIGN_WIDTH"
        :height="DESIGN_HEIGHT"
        :style="{
          left: `${roomX(room.id)}px`,
          width: `${DESIGN_WIDTH}px`,
          height: `${DESIGN_HEIGHT}px`,
        }"
      />
    </div>

    <!-- F2: the generic back plates, above the fog so they are actually seen. -->
    <div class="dk2-world dk2-back-world" data-back-world :style="worldStyle">
      <RoomLayer
        v-for="room in unrevealedResident"
        :key="`back-${room.id}`"
        :room="room"
        :pan-x="panX"
        :pan-y="panY"
        :glowing="glowingRoom === room.id"
        :style="{
          left: `${roomX(room.id)}px`,
          width: `${DESIGN_WIDTH}px`,
          height: `${DESIGN_HEIGHT}px`,
        }"
        @pointerdown="onPressStart(room)"
        @pointerup="onPressEnd"
        @pointercancel="onPressEnd"
        @pointerleave="onPressEnd"
        @click="onRoomClick(room)"
      />
    </div>

    <div class="dk2-world" data-sprite-world :style="worldStyle">
      <InvestigatorSprite
        v-for="(inv, index) in investigators"
        :key="inv.id"
        :investigator="inv"
        :x="spritePosition(inv.roomId as string, index).x"
        :y="spritePosition(inv.roomId as string, index).y"
        :pose="pose"
        :portrait="portraitUrl"
        :portrait-mask="portraitMaskUrl"
        :bbox="investigatorBbox"
        :asset-width="investigatorMetric?.assetWidth ?? 570"
        :asset-height="investigatorMetric?.assetHeight ?? 736"
        :target-px="investigatorTargetPx"
      />
      <div
        v-if="beatKind === 'FastWindowHalo'"
        class="dk2-halo"
        data-fast-window-halo
        :style="{
          left: `${roomX(beatTarget ?? focusedRoomId ?? '') + 200}px`,
          top: `${DESIGN_HEIGHT - 300}px`,
        }"
      />
      <div
        v-if="beatKind === 'SkillResultBadge' && activeBeat"
        class="dk2-badge"
        data-skill-result-badge
        :style="{
          left: `${roomX(beatTarget ?? focusedRoomId ?? '') + 300}px`,
          top: `${DESIGN_HEIGHT - 380}px`,
        }"
      >
        {{ activeBeat.payload.label ?? '' }}
      </div>
    </div>

    <!-- A21: HUD safe-area, above every scene layer (fog, back plates,
         vignette, pulse). Counter-scaled so chips stay readable and inside the
         viewport at both forms. -->
    <div class="dk2-world dk2-hud-world" data-hud-world :style="worldStyle">
      <RoomHud
        v-for="room in resident"
        :key="`hud-${room.id}`"
        :room="room"
        :clue-pips="cluePipsFor(room)"
        :hud-scale="1 / (scale || 1)"
        :width="DESIGN_WIDTH"
        :height="DESIGN_HEIGHT"
        :style="{
          left: `${roomX(room.id)}px`,
          width: `${DESIGN_WIDTH}px`,
          height: `${DESIGN_HEIGHT}px`,
        }"
      />
    </div>

    <ScaleRuler
      v-if="showRuler"
      :width="DESIGN_WIDTH"
      :height="DESIGN_HEIGHT"
      :calibration="calibrationFor(focusedRoomId || '')"
    />

    <div v-if="beatKind === 'PhaseBanner'" class="dk2-banner" data-phase-banner>
      {{ activeBeat?.payload.label ?? '' }}
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use './dioramaStyles' as dk;

.dk2-stage {
  @include dk.diorama-tokens;
  position: relative;
  width: 100%;
  aspect-ratio: 1400 / 800;
  overflow: hidden;
  background: var(--dk2-board-far);
  /* No scroll-jacking: the stage never owns the page scroll. */
  touch-action: pan-y;
}

.dk2-world {
  position: absolute;
  left: 0;
  top: 0;
  width: 1400px;
  height: 800px;
  transform-origin: 0 0;
}

/* Disclosure-safe paint order (F2 + S1-ADD PIXELGATE-BACKPLATE):
 *   1 revealed room boards -> 2 token canvas -> [3 ambient, static clip: M3]
 *   -> 3 fog (disclosure + LOS) -> 4 unrevealed generic back plates
 *   -> 5 investigator sprites -> 6 ruler (dev) -> 7 HUD safe-area (A21).
 * A token in an unrevealed room is under both the fog and the opaque back
 * plate; a seat's position is public, so sprites stay on top; the HUD is above
 * everything so no scene layer can clip it (D4). */
.dk2-revealed-world {
  z-index: 1;
}
.dk2-overlay {
  z-index: 2;
}
.dk2-fog-world {
  z-index: 3;
}
.dk2-back-world {
  z-index: 4;
}
[data-sprite-world] {
  z-index: 5;
}
.dk2-hud-world {
  z-index: 7;
  pointer-events: none;
}

.dk2-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.dk2-fog-world {
  pointer-events: none;
}

.dk2-halo {
  position: absolute;
  width: 120px;
  height: 120px;
  border: 3px solid var(--dk2-clue);
  border-radius: 50%;
  animation: dk2-halo 320ms ease-out 1;
  pointer-events: none;
}
@keyframes dk2-halo {
  0% {
    transform: scale(0.6);
    opacity: 0.9;
  }
  100% {
    transform: scale(1.25);
    opacity: 0;
  }
}

.dk2-badge {
  position: absolute;
  padding: 2px 8px;
  font-size: 13px;
  color: var(--dk2-ink);
  background: var(--dk2-clue);
  border-radius: 4px;
  pointer-events: none;
}

.dk2-banner {
  position: absolute;
  top: 6%;
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 14px;
  font-size: 14px;
  letter-spacing: 0.08em;
  color: var(--dk2-ink);
  background: color-mix(in srgb, var(--dk2-clue) 82%, transparent);
  border-radius: 4px;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .dk2-world {
    transition: none;
  }
  .dk2-halo {
    animation: none;
  }
}
</style>
