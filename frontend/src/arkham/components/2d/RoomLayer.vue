<script setup lang="ts">
/* WP19 S0 — one room board.
 *
 * Six flat placeholder layers (far / mid / near / foreground occluder /
 * door_mask / light cone) at the 1400x800 design size. S4 swaps the flat fills
 * for AVIF boards without changing the layer names or the disclosure rules.
 *
 * A1/A6: an unrevealed room renders the GENERIC flat back plate and public
 * geometry only. No name, no per-card art, no clue count, no shroud, no
 * silhouette -- a silhouette placeholder would leak the card's identity.
 * The revealed predicate is the single one from DirectorQueue (A3), the same
 * boolean the card view uses for its back face (Location.vue:83-85).
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { fogOpacity, type PublicRoomView } from './DirectorQueue'

const props = withDefaults(
  defineProps<{
    room: PublicRoomView
    panX?: number
    panY?: number
    /* sceneBudget.ts: a resident neighbour is a flat poster with zero decoded
     * image bytes; only the focused room owns the full six-layer board. */
    poster?: boolean
  }>(),
  { panX: 0, panY: 0, poster: false },
)

const { t } = useI18n()

const revealed = computed(() => props.room.revealed)
const full = computed(() => !props.poster)
const fog = computed(() => fogOpacity(props.room))

/* Public geometry: one door affordance per published connection. Nothing here
 * reads revealedConnectedMatchers (A10). */
const doors = computed(() =>
  props.room.connections.map((id, index) => ({
    id,
    left: `${12 + index * 18}%`,
  })),
)

const cluePips = computed(() => (revealed.value ? Math.max(0, props.room.clueCount) : 0))

const layerStyle = computed(() => ({
  '--dk2-pan-x': `${props.panX}px`,
  '--dk2-pan-y': `${props.panY}px`,
}))
</script>

<template>
  <div
    class="dk2-room"
    :class="{ 'dk2-room--back': !revealed }"
    :data-room-id="room.id"
    :data-revealed="revealed ? 'true' : 'false'"
    :data-poster="poster ? 'true' : 'false'"
    :data-room-fog="fog"
    :style="layerStyle"
  >
    <template v-if="revealed">
      <div class="dk2-layer dk2-layer--far" data-layer="far" />
      <template v-if="full">
        <div class="dk2-layer dk2-layer--mid" data-layer="mid" />
        <div class="dk2-layer dk2-layer--near" data-layer="near" />
        <div class="dk2-layer dk2-layer--occluder" data-layer="occluder" />
      </template>
      <div class="dk2-layer dk2-layer--doors" data-layer="door-mask">
        <span v-for="door in doors" :key="door.id" class="dk2-door" :style="{ left: door.left }" />
      </div>
      <div v-if="full" class="dk2-layer dk2-layer--light" data-layer="light-cone" />
      <template v-if="full">
        <div class="dk2-room-name" data-room-name>{{ room.name }}</div>
        <div v-if="room.shroud != null" class="dk2-shroud" data-shroud>{{ room.shroud }}</div>
        <div v-if="cluePips > 0" class="dk2-clues" data-clue-pips :data-count="cluePips">
          <span v-for="n in cluePips" :key="n" class="dk2-clue" />
        </div>
      </template>
    </template>
    <template v-else>
      <!-- A1: one flat generic plate, identical for every unrevealed room. -->
      <div class="dk2-back" data-back-plate="generic" />
      <div class="dk2-layer dk2-layer--doors" data-layer="door-mask">
        <span
          v-for="door in doors"
          :key="door.id"
          class="dk2-door dk2-door--shut"
          :style="{ left: door.left }"
        />
      </div>
      <div class="dk2-back-label" data-back-label>{{ t('diorama.unrevealed') }}</div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
@use './dioramaStyles' as dk;

.dk2-room {
  @include dk.diorama-tokens;
  position: absolute;
  inset: 0;
  overflow: hidden;
  /* The 1400x800 design space; the stage scales it. */
  container-type: size;
}

.dk2-layer {
  @include dk.dk2-layer(1);
}

.dk2-layer--far {
  @include dk.dk2-layer(0.2);
  background: var(--dk2-board-far);
}
.dk2-layer--mid {
  @include dk.dk2-layer(0.45);
  background: var(--dk2-board-mid);
  clip-path: polygon(0 38%, 100% 30%, 100% 100%, 0 100%);
}
.dk2-layer--near {
  @include dk.dk2-layer(0.7);
  background: var(--dk2-board-near);
  clip-path: polygon(0 74%, 100% 68%, 100% 100%, 0 100%);
}
.dk2-layer--occluder {
  @include dk.dk2-layer(1);
  background: var(--dk2-occluder);
  clip-path: polygon(0 92%, 100% 88%, 100% 100%, 0 100%);
}
.dk2-layer--doors {
  @include dk.dk2-layer(0.85);
}
.dk2-layer--light {
  @include dk.dk2-layer(0.9);
  background: var(--dk2-light);
  /* Procedural light cone: cosmetic tint, NOT a disclosure gate. */
  clip-path: polygon(46% 0, 54% 0, 78% 100%, 22% 100%);
}

.dk2-door {
  position: absolute;
  bottom: 18%;
  width: 7%;
  height: 34%;
  background: var(--dk2-door);
}
.dk2-door--shut {
  background: var(--dk2-back-rule);
}

.dk2-room-name {
  position: absolute;
  top: 4%;
  left: 4%;
  color: var(--dk2-ink);
  font-size: 14px;
  letter-spacing: 0.04em;
}
.dk2-shroud {
  position: absolute;
  top: 4%;
  right: 4%;
  color: var(--dk2-ink);
  font-size: 14px;
}
.dk2-clues {
  position: absolute;
  bottom: 8%;
  left: 4%;
  display: flex;
  gap: 4px;
}
.dk2-clue {
  width: 12px;
  height: 12px;
  background: var(--dk2-clue);
  border-radius: 50%;
}

.dk2-back {
  position: absolute;
  inset: 0;
  background: var(--dk2-back);
}
.dk2-back-label {
  position: absolute;
  bottom: 8%;
  left: 4%;
  color: var(--dk2-back-rule);
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
</style>
