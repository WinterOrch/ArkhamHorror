<script setup lang="ts">
/* WP19 S1 / A21 — the HUD safe-area layer.
 *
 * The room name, shroud and clue pips live in their OWN layer above the fog,
 * the back plates, the vignette and any pulse, with a color-mix scrim behind
 * them. Keeping them inside the room layer (S0) let the fog and the letterbox
 * clip them (defect D4); a separate top layer with a safe inset cannot be
 * occluded by scene content.
 *
 * Counter-scaled by 1/worldScale so the chips keep a readable pixel size at
 * every viewport, and every chip is placed inside the safe inset.
 */
import { computed } from 'vue'
import type { PublicRoomView } from './DirectorQueue'

const props = withDefaults(
  defineProps<{
    room: PublicRoomView
    cluePips?: number
    hudScale?: number
    width: number
    height: number
  }>(),
  { cluePips: 0, hudScale: 1 },
)

const SAFE_INSET_PX = 8

const nameStyle = computed(() => ({
  transform: `scale(${props.hudScale})`,
  left: `${SAFE_INSET_PX}px`,
  top: `${SAFE_INSET_PX}px`,
}))
const shroudStyle = computed(() => ({
  transform: `scale(${props.hudScale})`,
  right: `${SAFE_INSET_PX}px`,
  top: `${SAFE_INSET_PX}px`,
}))
const pipsStyle = computed(() => ({
  transform: `scale(${props.hudScale})`,
  left: `${SAFE_INSET_PX}px`,
  bottom: `${SAFE_INSET_PX}px`,
}))
</script>

<template>
  <div class="dk2-hud" data-hud-layer :data-room-id="room.id">
    <div class="dk2-room-name" data-room-name :style="nameStyle">{{ room.name }}</div>
    <div v-if="room.shroud != null" class="dk2-shroud" data-shroud :style="shroudStyle">
      {{ room.shroud }}
    </div>
    <div
      v-if="cluePips > 0"
      class="dk2-clues"
      data-clue-pips
      :data-count="cluePips"
      :style="pipsStyle"
    >
      <span v-for="n in cluePips" :key="n" class="dk2-clue" />
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use './dioramaStyles' as dk;

.dk2-hud {
  @include dk.diorama-tokens;
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.dk2-room-name,
.dk2-shroud,
.dk2-clues {
  position: absolute;
  padding: 2px 8px;
  /* A21: a scrim derived from frozen tokens, so the chips keep >=4.5 contrast
   * over any board, at every tension tier. */
  background: color-mix(in srgb, var(--surface-deep) 88%, transparent);
  border-radius: 4px;
  color: var(--parchment-dim);
  font-size: 14px;
  letter-spacing: 0.04em;
}
.dk2-room-name {
  transform-origin: 0 0;
}
.dk2-shroud {
  transform-origin: 100% 0;
}
.dk2-clues {
  display: flex;
  gap: 5px;
  padding: 3px 6px;
  border-radius: 8px;
  transform-origin: 0 100%;
}
.dk2-clue {
  width: 12px;
  height: 12px;
  background: var(--dk2-clue);
  border-radius: 50%;
}
</style>
