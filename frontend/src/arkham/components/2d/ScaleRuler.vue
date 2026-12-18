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
import type { BoardScaleRecord } from './scaleContract'

const props = withDefaults(
  defineProps<{ width?: number; height?: number; calibration?: BoardScaleRecord | null }>(),
  { width: BOARD_WIDTH, height: BOARD_HEIGHT, calibration: null },
)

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
    <!-- A24 calibration: floor contact line + walk band + furniture footprints. -->
    <g v-if="calibration" class="dk2-ruler-floor" data-ruler="floor">
      <rect
        class="dk2-walkband"
        data-walkband
        :x="0"
        :y="calibration.walkBand[0]"
        :width="width"
        :height="calibration.walkBand[1] - calibration.walkBand[0]"
      />
      <line data-floor-line :x1="0" :y1="calibration.floorY" :x2="width" :y2="calibration.floorY" />
      <text :x="width - 150" :y="calibration.floorY - 6">floorY {{ calibration.floorY }}</text>
      <rect
        v-for="(f, i) in calibration.furnitureFootprints"
        :key="`fp${i}`"
        class="dk2-footprint"
        data-footprint
        :x="f.x"
        :y="f.y"
        :width="f.w"
        :height="f.h"
      />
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
.dk2-walkband {
  fill: color-mix(in srgb, var(--dk2-clue) 12%, transparent);
}
.dk2-ruler-floor line {
  stroke: var(--dk2-clue);
  stroke-width: 2;
  stroke-dasharray: 6 4;
}
.dk2-footprint {
  fill: color-mix(in srgb, var(--stamp-oxide) 22%, transparent);
  stroke: var(--stamp-oxide);
  stroke-width: 1;
}
</style>
