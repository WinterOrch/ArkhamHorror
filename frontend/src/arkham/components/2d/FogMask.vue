<script setup lang="ts">
/* WP19 S0 — fog.
 *
 * A3: opacity is a PURE function of `revealed` (fogOpacity in DirectorQueue).
 * There is no second heuristic -- not clue count, not proximity, not a timer.
 * The only thing that removes fog is the revealed transition itself.
 *
 * The fill is one even-odd path: the room rect minus the visibility hole. The
 * hole is INSET 1px against the token bounds so anti-aliasing on the token edge
 * cannot bleed a hidden pixel out from under the fog (the pixel gate asserts a
 * hidden token reads back as 100% fog colour). Hard edge, no blur, no gradient:
 * the fog colour is opaque by construction (dioramaStyles.scss).
 *
 * S1 replaces the rectangular hole with the angular-sweep visibility polygon;
 * the path/fill/inset contract stays the same.
 */
import { computed } from 'vue'
import { fogOpacity } from './DirectorQueue'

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
  }>(),
  { width: 1400, height: 800, hole: null },
)

const opacity = computed(() => fogOpacity({ revealed: props.revealed }))

const FOG_INSET = 1

const path = computed(() => {
  const outer = `M0 0H${props.width}V${props.height}H0Z`
  const hole = props.hole
  if (!hole || opacity.value === 0) return outer
  const x = hole.x + FOG_INSET
  const y = hole.y + FOG_INSET
  const w = Math.max(0, hole.width - FOG_INSET * 2)
  const h = Math.max(0, hole.height - FOG_INSET * 2)
  if (w <= 0 || h <= 0) return outer
  return `${outer}M${x} ${y}H${x + w}V${y + h}H${x}Z`
})
</script>

<template>
  <svg
    class="dk2-fog"
    data-fog
    :data-fog-opacity="opacity"
    :data-fog-hole="hole ? 'true' : 'false'"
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
