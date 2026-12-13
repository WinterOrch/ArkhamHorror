<script lang="ts" setup>
/* Stat pip (R2 §4.3): the printed card-face parchment plate — parchment
 * ground, ink serif numeral, data-color glyph. Replaces the bright color-block
 * pills (willpower/sanity white-on-base was 4.28:1); every glyph now sits
 * >=3:1 on parchment and the numeral >=4.5:1. The `dark` variant is for
 * skill kinds only (light tokens exist for those); vitals always render on
 * parchment because no health/sanity light tokens exist.
 *
 * WP10 item 5 (user adjudication): the symbol layer is the OFFICIAL game
 * channel, never a self-drawn path. Skills reuse the same `${kind}-icon`
 * classes the game surface uses (SkillTest.vue / Investigator.vue ->
 * styles/icons.css, font "Arkham" = assets/fonts/arkham.woff2); health/sanity
 * have no font glyph, so they reuse the official png icons the game uses
 * (Question.vue traumaIcon -> imgsrc('icons/health-icon.png' / 'horror-icon.png'))
 * as a mask, keeping the shape byte-identical while the ink stays parchment.
 * The WP2 carrier (plate geometry, numeral face, tokens) is unchanged.
 * WP10 item 3: a missing value renders an em dash, never "undefined". */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { imgsrc } from '@/arkham/helpers'

const props = withDefaults(
  defineProps<{
    kind: 'willpower' | 'intellect' | 'combat' | 'agility' | 'health' | 'sanity'
    value?: number | null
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
const glyphSize = computed(() =>
  vital.value ? (props.compact ? 14 : 18) : props.compact ? 12 : 13,
)
const glyphColor = computed(() =>
  dark.value ? `var(--${props.kind}-light)` : `var(--${props.kind})`,
)
/* Official vital icon (same asset the game's trauma rows use). */
const vitalIcon = computed(() =>
  imgsrc(props.kind === 'health' ? 'icons/health-icon.png' : 'icons/horror-icon.png'),
)
const display = computed(() =>
  typeof props.value === 'number' && Number.isFinite(props.value) ? String(props.value) : '—',
)
const missing = computed(() => display.value === '—')
</script>

<template>
  <span
    class="stat-pip"
    :class="[kind, { compact, dark, missing }]"
    role="img"
    :aria-label="`${label} ${display}`"
    :title="`${label} ${display}`"
  >
    <!-- Official skill glyph: the game's own icon class (font "Arkham"). -->
    <span
      v-if="!vital"
      :class="['pip-glyph', 'pip-glyph--font', `${kind}-icon`]"
      :style="{ fontSize: `${glyphSize}px`, color: glyphColor }"
      aria-hidden="true"
    ></span>
    <!-- Official vital icon: png mask, shape identical to the game surface. -->
    <span
      v-else
      class="pip-glyph pip-glyph--mask"
      :style="{
        width: `${glyphSize}px`,
        height: `${glyphSize}px`,
        backgroundColor: glyphColor,
        maskImage: `url(${vitalIcon})`,
        WebkitMaskImage: `url(${vitalIcon})`,
      }"
      aria-hidden="true"
    ></span>
    <span class="pip-value">{{ display }}</span>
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
.pip-glyph--font {
  width: 1em;
  height: 1em;
  line-height: 1;
  text-align: center;
}
.pip-glyph--mask {
  mask-size: contain;
  mask-repeat: no-repeat;
  mask-position: center;
  -webkit-mask-size: contain;
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-position: center;
}
.stat-pip.missing .pip-value {
  color: var(--warm-muted);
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
