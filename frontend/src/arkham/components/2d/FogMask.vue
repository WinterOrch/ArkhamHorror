<script setup lang="ts">
/* WP19 S0/S1 — fog.
 *
 * A3: the DISCLOSURE fog's opacity is a PURE function of `revealed` (fogOpacity
 * in DirectorQueue). No second heuristic -- not clue count, not proximity, not
 * a timer. The only thing that removes it is the revealed transition itself.
 *
 * S1 adds the second gate of the double gate (game state AND line of sight): a
 * separate LOS fog inside a revealed room, whose hole is the angular-sweep
 * visibility polygon. It is a different element with a different data attribute
 * so the A3 contract on the disclosure fog is untouched.
 *
 * Both are ONE even-odd path: the room rect minus the hole, hard edge, no blur,
 * no gradient. The hole is INSET 1px so anti-aliasing on a token edge cannot
 * bleed a hidden pixel out from under the fog (the pixel gate asserts a hidden
 * token reads back as 100% fog colour).
 */
import { computed } from 'vue'
import { fogOpacity } from './DirectorQueue'
import { fogPathData, FOG_HOLE_INSET, type Point, type Rect } from './fogSweep'

export interface FogHole {
  x: number
  y: number
  width: number
  height: number
}

const props = withDefaults(
  defineProps<{
    revealed: boolean
    width?: number
    height?: number
    hole?: FogHole | null
    /* S1 LOS mode: always opaque, hole is the visibility polygon. */
    los?: boolean
    polygon?: Point[] | null
  }>(),
  { width: 1400, height: 800, hole: null, los: false, polygon: null },
)

const opacity = computed(() => (props.los ? 1 : fogOpacity({ revealed: props.revealed })))

const bounds = computed<Rect>(() => ({ x: 0, y: 0, width: props.width, height: props.height }))

const path = computed(() => {
  if (props.los) {
    /* No polygon means no line of sight at all: the whole room stays fogged. */
    return fogPathData(bounds.value, props.polygon ?? null, FOG_HOLE_INSET)
  }
  const outer = `M0 0H${props.width}V${props.height}H0Z`
  const hole = props.hole
  if (!hole || opacity.value === 0) return outer
  const x = hole.x + FOG_HOLE_INSET
  const y = hole.y + FOG_HOLE_INSET
  const w = Math.max(0, hole.width - FOG_HOLE_INSET * 2)
  const h = Math.max(0, hole.height - FOG_HOLE_INSET * 2)
  if (w <= 0 || h <= 0) return outer
  return `${outer}M${x} ${y}H${x + w}V${y + h}H${x}Z`
})
</script>

<template>
  <svg
    class="dk2-fog"
    :data-fog="los ? undefined : true"
    :data-los-fog="los ? true : undefined"
    :data-fog-opacity="opacity"
    :data-fog-hole="hole || polygon ? 'true' : 'false'"
    :viewBox="`0 0 ${width} ${height}`"
    preserveAspectRatio="none"
    :style="{ opacity }"
    aria-hidden="true"
  >
    <path :d="path" fill-rule="evenodd" fill="var(--dk2-fog)" />
  </svg>
</template>

<style lang="scss" scoped>
@use './dioramaStyles' as dk;

.dk2-fog {
  @include dk.diorama-tokens;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  /* Above the token overlay, below the DOM UI. Hard edge: no filter, no blur. */
  pointer-events: none;
}
</style>
