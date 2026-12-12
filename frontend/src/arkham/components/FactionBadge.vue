<script lang="ts" setup>
/* Faction shield badge (R2 §4.1): the printed card's top-left carrier.
 * Shield fill = the frozen data-color `-extra-dark` token, rim = the base
 * token, symbol = the font-derived canonical glyph on parchment. No new
 * color tokens, no bare hex. Multiclass carries no font glyph, so its badge
 * is the shield alone with an ink rim-less fill per §4.1. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { GLYPH_PATHS, SHIELD_PATH } from '@/arkham/glyphPaths'
import { BADGE_DIMS, badgeSymbolBox, type BadgeSize } from '@/arkham/badgeGeometry'

const props = withDefaults(
  defineProps<{
    faction: string
    size?: BadgeSize
    /* Decorative repeats (filter rows, summary bar) hide from AT: the
       adjacent text already names the faction. */
    decorative?: boolean
  }>(),
  { size: 'lg', decorative: false },
)

const { t } = useI18n()

const dims = computed(() => BADGE_DIMS[props.size])
const symbol = computed(() => GLYPH_PATHS[`faction-${props.faction}`] ?? '')
/* Ink centering is the component contract (badgeGeometry): every size centers
 * the symbol on the shield axis; consumers never patch this per surface. */
const symbolBox = computed(() => badgeSymbolBox(props.size))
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
