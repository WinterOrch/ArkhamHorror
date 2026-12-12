<script lang="ts" setup>
/* Stat pip (R2 §4.3): the printed card-face parchment plate — parchment
 * ground, ink serif numeral, data-color glyph. Replaces the bright color-block
 * pills (willpower/sanity white-on-base was 4.28:1); every glyph now sits
 * >=3:1 on parchment and the numeral >=4.5:1. The `dark` variant is for
 * skill kinds only (light tokens exist for those); vitals always render on
 * parchment because no health/sanity light tokens exist. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BRAIN_PATH, GLYPH_PATHS, HEART_PATH } from '@/arkham/glyphPaths'

const props = withDefaults(
  defineProps<{
    kind: 'willpower' | 'intellect' | 'combat' | 'agility' | 'health' | 'sanity'
    value: number
    compact?: boolean
    variant?: 'parchment' | 'dark'
  }>(),
  { compact: false, variant: 'parchment' },
)

const { t } = useI18n()

const vital = computed(() => props.kind === 'health' || props.kind === 'sanity')
const dark = computed(() => props.variant === 'dark' && !vital.value)
const label = computed(() =>
  vital.value
    ? t(`deckBuilder.investigator.${props.kind}`)
    : t(`deckBuilder.investigator.skillNames.${props.kind}`),
)
const glyph = computed(() =>
  props.kind === 'health'
    ? HEART_PATH
    : props.kind === 'sanity'
      ? BRAIN_PATH
      : GLYPH_PATHS[`skill-${props.kind}`],
)
const glyphSize = computed(() =>
  vital.value ? (props.compact ? 14 : 18) : props.compact ? 12 : 13,
)
const glyphColor = computed(() =>
  dark.value ? `var(--${props.kind}-light)` : `var(--${props.kind})`,
)
</script>

<template>
  <span
    class="stat-pip"
    :class="[kind, { compact, dark }]"
    role="img"
    :aria-label="`${label} ${value}`"
    :title="`${label} ${value}`"
  >
    <svg
      class="pip-glyph"
      :width="glyphSize"
      :height="glyphSize"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      :style="{ color: glyphColor }"
    >
      <path
        v-if="vital"
        :d="glyph"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <path v-else :d="glyph" fill="currentColor" />
    </svg>
    <span class="pip-value">{{ value }}</span>
  </span>
</template>

<style scoped>
.stat-pip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 40px;
  padding: 3px 8px;
  border-radius: 2px;
  background: var(--parchment-card);
  border: 1px solid color-mix(in srgb, var(--brass-border) 60%, transparent);
  color: var(--ink);
}
.stat-pip.dark {
  background: var(--willpower-dark);
  border-color: transparent;
  color: var(--parchment-bright);
}
.stat-pip.dark.intellect {
  background: var(--intellect-dark);
}
.stat-pip.dark.combat {
  background: var(--combat-dark);
}
.stat-pip.dark.agility {
  background: var(--agility-dark);
}
.pip-glyph {
  display: block;
  flex: none;
}
.pip-value {
  /* Display numeral: bundled latin serif face (D11), tabular so plates
     align across the row. */
  font-family:
    'Arkham Serif SC', 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.stat-pip.compact {
  min-width: 0;
  gap: 3px;
  padding: 2px 6px;
}
.stat-pip.compact .pip-value {
  /* Mobile reading size stays on the UI stack (D12: serif is display-only
     at desktop sizes; the compact plate is a control, not a nameplate). */
  font-family: inherit;
  font-size: 12.5px;
}
</style>
