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
const handRef = ref<HTMLElement | null>(null)
let pressTimer: ReturnType<typeof setTimeout> | null = null
let pressStart = 0
let pressPos = { x: 0, y: 0 }
let maxMovement = 0
let capturedEl: HTMLElement | null = null
let capturedId = -1

function isPlayable(code: string): boolean {
  return highlight.value.includes(norm(code))
}

function onPointerDown(i: number, ev: PointerEvent): void {
  /* DEFECT-WP25-6-DRAG fix 1: capture the pointer so mouse/pen releases OUTSIDE
   * the card still commit (touch has implicit capture; mouse/pen do not). */
  const el = ev.currentTarget as HTMLElement
  capturedEl = el
  capturedId = ev.pointerId
  try {
    el.setPointerCapture(ev.pointerId)
  } catch {
    /* capture unsupported — window listeners still commit the drag. */
  }
  dragging.value = i
  dragPos.value = { x: ev.clientX, y: ev.clientY }
  pressStart = performance.now()
  pressPos = { x: ev.clientX, y: ev.clientY }
  maxMovement = 0
  /* Window-level listeners guarantee the drag commits even if the card-level
   * pointerup is not delivered (slow software-rendered event path, FPS-ENV). */
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerCancel)
  const code = props.cards[i].cardCode
  pressTimer = setTimeout(() => {
    if (isLongPress(performance.now() - pressStart)) {
      emit('longpress', code, longPressFace())
    }
  }, 500)
}

function removeWindowListeners(): void {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerCancel)
}

function onPointerMove(ev: PointerEvent): void {
  if (dragging.value === null) return
  dragPos.value = { x: ev.clientX, y: ev.clientY }
  maxMovement = Math.max(maxMovement, Math.hypot(ev.clientX - pressPos.x, ev.clientY - pressPos.y))
  /* A drag is not a long-press: cancel the back-face hold once the pointer moves
   * past a small threshold (a slow software-rendered drag still commits). */
  if (maxMovement > 8 && pressTimer) {
    clearTimeout(pressTimer)
    pressTimer = null
  }
}

function releaseCapture(): void {
  try {
    if (capturedEl && capturedId >= 0 && capturedEl.hasPointerCapture(capturedId)) {
      capturedEl.releasePointerCapture(capturedId)
    }
  } catch {
    /* ignore */
  }
  capturedEl = null
  capturedId = -1
}

function onPointerUp(ev: PointerEvent): void {
  if (pressTimer) clearTimeout(pressTimer)
  removeWindowListeners()
  releaseCapture()
  const i = dragging.value
  dragging.value = null
  if (i === null) return
  /* A drag (movement > 8px) ALWAYS commits the play, even if the 500ms hold
   * timer fired first under slow software-rendered event delivery (FPS-ENV). */
  if (maxMovement <= 8) return
  const code = props.cards[i].cardCode
  const rect = handRef.value?.getBoundingClientRect()
  const w = rect?.width || props.stageWidth
  const h = rect?.height || props.baseY + 120
  const ndc = dragToNdc(ev.clientX - (rect?.left ?? 0), ev.clientY - (rect?.top ?? 0), w, h)
  emit('play', code, ndc)
}

function onPointerCancel(): void {
  if (pressTimer) clearTimeout(pressTimer)
  removeWindowListeners()
  releaseCapture()
  dragging.value = null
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
  <div ref="handRef" class="dk6-hand" data-hand-drawer>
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
/* DEFECT-WP25-CAMERA-FRAMING: CardImage .card-container is width:fit-content
 * (max 250px) and ignores the 96px parent, rendering huge cards that cover the
 * scene. Constrain it to the hand-card width so the fan is a small bottom drawer
 * (CardImage body zero-diff preserved; wrapper CSS only). */
.dk6-hand-card :deep(.card-container) {
  width: 96px;
  max-width: 96px;
  margin: 0;
}
.dk6-hand-card :deep(.card-container .card) {
  width: 100%;
  height: auto;
  display: block;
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
