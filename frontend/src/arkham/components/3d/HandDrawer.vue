<script setup lang="ts">
/* WP25-6 — hand drawer fan (landscape scene-as-table).
 *
 * Wraps the shared CardImage UNCHANGED (body zero-diff red line). The hand is a
 * bottom fan; dragging a card lifts it and the release point becomes a raycast
 * NDC coordinate emitted to the shell for engine adjudication. Fast highlight is
 * gated to the engine Playable whitelist ONLY. Long-press (>=500ms) reveals the
 * card BACK only (A9). A rejected play bounces back to its fan slot.
 */
import { computed, ref } from 'vue'
import CardImage from '@/arkham/components/CardImage.vue'
import type { CardDef } from '@/arkham/types/CardDef'
import { fanLayout, dragToNdc, liftedY } from './handFan'
import { fastHighlightSet } from './raycastPlay'
import { isLongPress, longPressFace } from './cameraGesture'
import { MIN_TOUCH_TARGET_PX } from './landscapeContract'

const props = defineProps<{
  cards: CardDef[]
  /** engine-published Playable cardCodes (fast highlight whitelist). */
  playableIds: string[]
  stageWidth: number
  baseY: number
}>()

const emit = defineEmits<{
  (e: 'play', cardCode: string, ndc: { x: number; y: number }): void
  (e: 'longpress', cardCode: string, face: 'back'): void
}>()

const fan = computed(() =>
  fanLayout({ count: props.cards.length, stageWidth: props.stageWidth, baseY: props.baseY }),
)
const norm = (c: string): string => c.replace(/^c/, '')
const highlight = computed(() =>
  fastHighlightSet(
    props.cards.map((c) => norm(c.cardCode)),
    props.playableIds.map(norm),
  ),
)

const dragging = ref<number | null>(null)
const dragPos = ref({ x: 0, y: 0 })
let pressTimer: ReturnType<typeof setTimeout> | null = null
let pressStart = 0
let longPressFired = false

function isPlayable(code: string): boolean {
  return highlight.value.includes(norm(code))
}

function onPointerDown(i: number, ev: PointerEvent): void {
  dragging.value = i
  dragPos.value = { x: ev.clientX, y: ev.clientY }
  pressStart = performance.now()
  longPressFired = false
  const code = props.cards[i].cardCode
  pressTimer = setTimeout(() => {
    if (isLongPress(performance.now() - pressStart)) {
      longPressFired = true
      emit('longpress', code, longPressFace())
    }
  }, 500)
}

function onPointerMove(ev: PointerEvent): void {
  if (dragging.value === null) return
  dragPos.value = { x: ev.clientX, y: ev.clientY }
}

function onPointerUp(ev: PointerEvent): void {
  if (pressTimer) clearTimeout(pressTimer)
  const i = dragging.value
  dragging.value = null
  if (i === null || longPressFired) return
  const code = props.cards[i].cardCode
  const ndc = dragToNdc(ev.clientX, ev.clientY, props.stageWidth, props.baseY + 120)
  emit('play', code, ndc)
}

function cardStyle(i: number) {
  const f = fan.value[i]
  const lifted = dragging.value === i
  return {
    left: `${lifted ? dragPos.value.x : f.x}px`,
    top: `${lifted ? liftedY(props.baseY) : f.y}px`,
    transform: `translate(-50%, -50%) rotate(${lifted ? 0 : f.rotationDeg}deg)`,
    zIndex: lifted ? 100 : f.z,
    minWidth: `${MIN_TOUCH_TARGET_PX}px`,
    minHeight: `${MIN_TOUCH_TARGET_PX}px`,
  }
}
</script>

<template>
  <div
    class="dk6-hand"
    data-hand-drawer
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointerleave="onPointerUp"
  >
    <div
      v-for="(card, i) in cards"
      :key="card.cardCode + i"
      class="dk6-hand-card"
      :class="{ 'dk6-playable': isPlayable(card.cardCode), 'dk6-dragging': dragging === i }"
      :data-card-code="card.cardCode"
      :data-playable="isPlayable(card.cardCode)"
      :style="cardStyle(i)"
      @pointerdown="onPointerDown(i, $event)"
    >
      <CardImage :card="card" />
    </div>
  </div>
</template>

<style scoped>
.dk6-hand {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 6;
}
.dk6-hand-card {
  position: absolute;
  width: 96px;
  pointer-events: auto;
  touch-action: none;
  cursor: grab;
  transition:
    top 0.18s ease,
    left 0.18s ease;
  border-radius: 6px;
}
.dk6-hand-card.dk6-playable {
  /* engine Playable fast highlight — runtime color-mix, zero new hex. */
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dk2-clue) 80%, transparent);
}
.dk6-hand-card.dk6-dragging {
  cursor: grabbing;
  transition: none;
}
</style>
