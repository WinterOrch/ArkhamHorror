<script setup lang="ts">
/* WP19 S1-B — dev-only scale ruler overlay.
 *
 * Metre grid + a 1.70m human ruler + a 2.00m door ruler, drawn in the board's
 * design space so a board's internal scale can be eyeballed against the
 * contract. NEVER rendered in a production build: the parent gates it on
 * isDevBuild() plus an explicit toggle, and this component asserts the same.
 */
import { computed } from 'vue'
import { isDevBuild } from '@/arkham/displayRules'
import { PX_PER_METER, STANDARD_PX, BOARD_WIDTH, BOARD_HEIGHT } from './scaleContract'

const props = withDefaults(defineProps<{ width?: number; height?: number }>(), {
  width: BOARD_WIDTH,
  height: BOARD_HEIGHT,
})

const enabled = computed(() => isDevBuild())

const metreLines = computed(() => {
  const xs: number[] = []
  const ys: number[] = []
  for (let x = PX_PER_METER; x < props.width; x += PX_PER_METER) xs.push(x)
  for (let y = PX_PER_METER; y < props.height; y += PX_PER_METER) ys.push(y)
  return { xs, ys }
})

/* Rulers stand on the board's floor line so they compare against the art. */
const FLOOR = props.height - 60
</script>

<template>
  <svg
    v-if="enabled"
    class="dk2-ruler"
    data-scale-ruler
    :viewBox="`0 0 ${width} ${height}`"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <g class="dk2-ruler-grid">
      <line v-for="x in metreLines.xs" :key="`x${x}`" :x1="x" :y1="0" :x2="x" :y2="height" />
      <line v-for="y in metreLines.ys" :key="`y${y}`" :x1="0" :y1="y" :x2="width" :y2="y" />
    </g>
    <g class="dk2-ruler-human" data-ruler="human">
      <line :x1="60" :y1="FLOOR" :x2="60" :y2="FLOOR - STANDARD_PX.investigator" />
      <line :x1="48" :y1="FLOOR" :x2="72" :y2="FLOOR" />
      <line
        :x1="48"
        :y1="FLOOR - STANDARD_PX.investigator"
        :x2="72"
        :y2="FLOOR - STANDARD_PX.investigator"
      />
      <text :x="78" :y="FLOOR - STANDARD_PX.investigator + 16">1.70m</text>
    </g>
    <g class="dk2-ruler-door" data-ruler="door">
      <line :x1="120" :y1="FLOOR" :x2="120" :y2="FLOOR - STANDARD_PX.door" />
      <line :x1="108" :y1="FLOOR" :x2="132" :y2="FLOOR" />
      <line :x1="108" :y1="FLOOR - STANDARD_PX.door" :x2="132" :y2="FLOOR - STANDARD_PX.door" />
      <text :x="138" :y="FLOOR - STANDARD_PX.door + 16">2.00m</text>
    </g>
  </svg>
</template>

<style lang="scss" scoped>
@use './dioramaStyles' as dk;

.dk2-ruler {
  @include dk.diorama-tokens;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 6;
}
.dk2-ruler-grid line {
  stroke: color-mix(in srgb, var(--dk2-clue) 40%, transparent);
  stroke-width: 1;
}
.dk2-ruler-human line,
.dk2-ruler-door line {
  stroke: var(--dk2-clue);
  stroke-width: 3;
}
.dk2-ruler text {
  fill: var(--dk2-clue);
  font-size: 16px;
  font-family: monospace;
}
</style>
