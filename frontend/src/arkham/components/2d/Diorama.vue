<script setup lang="ts">
/* WP19 S0 — the diorama stage.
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
 * stage costs 0 rAF.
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
import RoomLayer from './RoomLayer.vue'
import FogMask from './FogMask.vue'
import InvestigatorSprite from './InvestigatorSprite.vue'

const props = withDefaults(
  defineProps<{
    game: Game
    viewerInvestigatorId?: string | null
    focusRoomId?: string | null
    panX?: number
    panY?: number
    beats?: readonly Beat[]
  }>(),
  { viewerInvestigatorId: null, focusRoomId: null, panX: 0, panY: 0, beats: () => [] },
)

const emit = defineEmits<{
  /* S1 wires this to CardDetailsModal (prop-scoped, body untouched). A9: an
   * unrevealed room only ever produces the back face. */
  (e: 'detail', detail: RoomDetail, roomId: string): void
}>()

installDioramaMessages()

const DESIGN_WIDTH = 1400
const DESIGN_HEIGHT = 800

const stage = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const scale = ref(1)

const rooms = computed<PublicRoomView[]>(() =>
  Object.values(props.game.locations ?? {}).map(publicRoomView),
)

const resident = computed(() => selectResidentRooms(rooms.value, props.focusRoomId, 2))

const residentIndex = computed(() => {
  const map = new Map<string, number>()
  resident.value.forEach((room, index) => map.set(room.id, index))
  return map
})

/* sceneBudget.ts: only the focused room decodes board pixels. */
const focusedRoomId = computed(() => resident.value[0]?.id ?? null)

const worldStyle = computed(() => ({
  transform: `translate3d(${-props.panX}px, ${-props.panY}px, 0) scale(${scale.value})`,
}))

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

const spritePosition = (roomId: string, index: number): { x: number; y: number } => {
  const slot = residentIndex.value.get(roomId) ?? 0
  return { x: slot * DESIGN_WIDTH + 220 + index * 90, y: DESIGN_HEIGHT - 220 }
}

const enemyPosition = (roomId: string, index: number): { x: number; y: number } => {
  const slot = residentIndex.value.get(roomId) ?? 0
  return { x: slot * DESIGN_WIDTH + 760 + index * 110, y: DESIGN_HEIGHT - 200 }
}

/* The single Canvas2D overlay. Draws dynamic tokens only; the room boards and
 * the fog are DOM/SVG so they composite without a per-frame readback. */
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
  () => [props.panX, props.panY, props.focusRoomId, props.beats, props.game] as const,
  () => loop.invalidate(),
  { deep: false },
)

const openDetail = (room: PublicRoomView): void => {
  emit('detail', roomDetailFace(room), room.id)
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
  <div ref="stage" class="dk2-stage" data-diorama-stage :data-resident-count="resident.length">
    <div class="dk2-world" data-world :style="worldStyle">
      <RoomLayer
        v-for="room in resident"
        :key="room.id"
        :room="room"
        :pan-x="panX"
        :pan-y="panY"
        :poster="room.id !== focusedRoomId"
        :style="{
          left: `${(residentIndex.get(room.id) ?? 0) * DESIGN_WIDTH}px`,
          width: `${DESIGN_WIDTH}px`,
          height: `${DESIGN_HEIGHT}px`,
        }"
        @click="openDetail(room)"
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
          left: `${(residentIndex.get(room.id) ?? 0) * DESIGN_WIDTH}px`,
          width: `${DESIGN_WIDTH}px`,
          height: `${DESIGN_HEIGHT}px`,
        }"
      />
    </div>

    <div class="dk2-world" data-sprite-world :style="worldStyle">
      <InvestigatorSprite
        v-for="(inv, index) in investigators"
        :key="inv.id"
        :investigator="inv"
        :x="spritePosition(inv.roomId as string, index).x"
        :y="spritePosition(inv.roomId as string, index).y"
        pose="idle"
      />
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
</style>
