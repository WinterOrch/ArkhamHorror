<script lang="ts" setup>
/* Faction shield badge (R2 §4.1): the printed card's top-left carrier.
 * Shield fill = the frozen data-color `-extra-dark` token, rim = the base
 * token, symbol = the font-derived canonical glyph on parchment. No new
 * color tokens, no bare hex. Multiclass carries no font glyph, so its badge
 * is the shield alone with an ink rim-less fill per §4.1. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { GLYPH_PATHS, SHIELD_PATH } from '@/arkham/glyphPaths'

const props = withDefaults(
  defineProps<{
    faction: string
    size?: 'lg' | 'sm' | 'chip'
    /* Decorative repeats (filter rows, summary bar) hide from AT: the
       adjacent text already names the faction. */
    decorative?: boolean
  }>(),
  { size: 'lg', decorative: false },
)

const { t } = useI18n()

const dims = computed(() =>
  props.size === 'lg'
    ? { w: 28, h: 32 }
    : props.size === 'sm'
      ? { w: 20, h: 23 }
      : { w: 16, h: 18 },
)
const symbol = computed(() => GLYPH_PATHS[`faction-${props.faction}`] ?? '')
/* Centered on the shield axis: the outer viewBox is 24 wide (shield cx=12),
 * so x = (24 - s) / 2; vertically the shield body spans 1.5..26.5 (cy=14). */
const symbolBox = computed(() =>
  props.size === 'lg'
    ? { x: 5, y: 7, s: 14 }
    : props.size === 'sm'
      ? { x: 7, y: 9, s: 10 }
      : { x: 8, y: 10, s: 8 },
)
const fill = computed(() =>
  props.faction === 'multiclass' ? 'var(--multiclass-dark)' : `var(--${props.faction}-extra-dark)`,
)
const rim = computed(() => `var(--${props.faction})`)
const symbolFill = computed(() =>
  props.faction === 'multiclass' ? 'var(--ink)' : 'var(--parchment)',
)
const label = computed(() => t(`classNames.${props.faction}`))
</script>

<template>
  <svg
    class="faction-badge"
    :width="dims.w"
    :height="dims.h"
    viewBox="0 0 24 28"
    :role="decorative ? undefined : 'img'"
    :aria-label="decorative ? undefined : label"
    :aria-hidden="decorative || undefined"
    focusable="false"
  >
    <path :d="SHIELD_PATH" :fill="fill" :stroke="rim" stroke-width="1.5" />
    <svg
      v-if="symbol"
      :x="symbolBox.x"
      :y="symbolBox.y"
      :width="symbolBox.s"
      :height="symbolBox.s"
      viewBox="0 0 24 24"
    >
      <path :d="symbol" :fill="symbolFill" />
    </svg>
  </svg>
</template>

<style scoped>
.faction-badge {
  display: block;
  flex: none;
}
</style>
