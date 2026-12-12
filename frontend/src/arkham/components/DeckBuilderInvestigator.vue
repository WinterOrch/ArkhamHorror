<script lang="ts" setup>
/* The investigator column (interaction-analysis §3.1, visual-analysis §4.3):
 * portrait, nameplate, the deck_options access text, skill pips, the
 * single-select class filter and the buildable checkbox (the same state the
 * collection's pool toggle binds, so the two never disagree). */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { portraitImage } from '@/arkham/cardImages'
import { localizedInvestigatorName } from '@/arkham/investigatorName'
import type { ArkhamDBCard } from '@/stores/dbCards'
import { accessOptions, availableClasses, type CatalogFilters } from '@/arkham/deckBuilderCatalog'

const props = defineProps<{
  investigator: ArkhamDBCard | null
  filters: CatalogFilters
}>()

const emit = defineEmits<{
  'change-investigator': []
  'update:filters': [filters: CatalogFilters]
}>()

const { t } = useI18n()

const name = computed(() =>
  props.investigator
    ? localizedInvestigatorName(props.investigator.real_name ?? props.investigator.name)
    : '',
)
const portrait = computed(() => (props.investigator ? portraitImage(props.investigator.code) : ''))
const classes = computed(() => availableClasses(props.investigator))
const access = computed(() => accessOptions(props.investigator))
const deckSize = computed(() => props.investigator?.deck_requirements?.size ?? 30)

const skills = computed(() => {
  const inv = props.investigator
  if (!inv) return []
  return [
    { key: 'willpower', value: inv.skill_willpower },
    { key: 'intellect', value: inv.skill_intellect },
    { key: 'combat', value: inv.skill_combat },
    { key: 'agility', value: inv.skill_agility },
  ]
})

function patch(part: Partial<CatalogFilters>) {
  emit('update:filters', { ...props.filters, ...part })
}

const accessText = computed(() =>
  access.value
    .map(
      (a) =>
        `${t(`classNames.${a.faction}`)} ${t('deckBuilder.investigator.levelRange', { min: a.min, max: a.max })}`,
    )
    .join(' · '),
)
</script>

<template>
  <section class="investigator brass-panel" :aria-label="t('deckBuilder.a11y.investigatorRegion')">
    <template v-if="investigator">
      <img class="portrait" :src="portrait" :alt="name" />
      <div class="nameplate">
        <h2 class="inv-name">{{ name }}</h2>
        <p v-if="investigator.subname" class="inv-subtitle">{{ investigator.subname }}</p>
      </div>

      <div class="stat-row">
        <span
          class="pip"
          :style="{ background: 'var(--health)' }"
          :title="t('deckBuilder.investigator.health')"
        >
          <span class="pip-glyph">♥</span>{{ investigator.health }}
        </span>
        <span
          class="pip"
          :style="{ background: 'var(--sanity)' }"
          :title="t('deckBuilder.investigator.sanity')"
        >
          <span class="pip-glyph">✦</span>{{ investigator.sanity }}
        </span>
      </div>

      <div class="skills">
        <span
          v-for="skill in skills"
          :key="skill.key"
          class="pip"
          :style="{ background: `var(--${skill.key})` }"
          :title="t(`deckBuilder.investigator.skills`)"
        >
          <span :class="`${skill.key}-icon pip-glyph`"></span>{{ skill.value }}
        </span>
      </div>

      <hr class="brass-hairline rule" />

      <div class="access">
        <h3 class="field-label">{{ t('deckBuilder.investigator.access') }}</h3>
        <p class="access-text">{{ accessText }}</p>
        <p class="deck-size">{{ t('deckBuilder.investigator.deckSize') }}: {{ deckSize }}</p>
      </div>

      <div class="class-filter" role="radiogroup" :aria-label="t('deckBuilder.a11y.classFilter')">
        <button
          type="button"
          role="radio"
          class="class-row"
          :aria-checked="filters.classFilter === 'all'"
          @click="patch({ classFilter: 'all' })"
        >
          {{ t('deckBuilder.filters.allClasses') }}
        </button>
        <button
          v-for="cls in classes"
          :key="cls"
          type="button"
          role="radio"
          class="class-row"
          :aria-checked="filters.classFilter === cls"
          @click="patch({ classFilter: cls })"
        >
          <span :class="`${cls}-icon`"></span>
          <span>{{ t(`classNames.${cls}`) }}</span>
        </button>
      </div>

      <label class="buildable-row">
        <input
          type="checkbox"
          :checked="filters.buildableOnly"
          @change="patch({ buildableOnly: ($event.target as HTMLInputElement).checked })"
        />
        <span>{{ t('deckBuilder.filters.buildableOnly') }}</span>
      </label>

      <button type="button" class="brass-secondary change-btn" @click="emit('change-investigator')">
        {{ t('deckBuilder.investigator.change') }}
      </button>
    </template>

    <div v-else class="no-investigator">
      <p>{{ t('deckBuilder.investigator.pickTitle') }}</p>
      <button type="button" class="brass-primary" @click="emit('change-investigator')">
        {{ t('deckBuilder.investigator.change') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.investigator {
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
  min-height: 0;
  scrollbar-width: thin;
  scrollbar-color: var(--brass-scroll) transparent;
}

.portrait {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  object-position: top;
  border-radius: 2px;
  border: 1px solid var(--brass-border);
}

.nameplate {
  background: var(--parchment-card);
  color: var(--ink);
  border-radius: 2px;
  padding: 8px 10px;
  text-align: center;
}
.inv-name {
  font-family: 'Arkham Serif SC', 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
  margin: 0;
}
.inv-subtitle {
  /* No synthetic oblique on CJK (design-language R6): the subname is
     distinguished by size and color instead. */
  font-size: 12.5px;
  margin: 2px 0 0;
  color: color-mix(in srgb, var(--ink) 75%, transparent);
}

.stat-row,
.skills {
  display: flex;
  gap: 8px;
  justify-content: center;
  flex-wrap: wrap;
}
.pip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-width: 40px;
  justify-content: center;
  border-radius: 999px;
  color: white;
  font-size: 14px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 3px 9px;
}
.pip-glyph {
  font-size: 13px;
}

.rule {
  border: none;
  border-bottom: 1px solid color-mix(in srgb, var(--brass-rule) 40%, transparent);
  margin: 2px 0;
}

.field-label {
  color: var(--brass-rule);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.06em;
  margin: 0 0 4px;
}
.access-text {
  color: var(--parchment-dim);
  font-size: 13px;
  line-height: 1.5;
  margin: 0;
}
.deck-size {
  color: var(--warm-muted);
  font-size: 12.5px;
  margin: 4px 0 0;
}

.class-filter {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.class-row {
  display: flex;
  align-items: center;
  gap: 8px;
  background: transparent;
  border: none;
  border-radius: 2px;
  color: var(--warm-muted);
  font-size: 13.5px;
  text-align: left;
  padding: 7px 10px;
  cursor: pointer;
  transition:
    background-color 120ms ease-out,
    color 120ms ease-out;
}
.class-row:hover {
  color: var(--parchment);
}
.class-row[aria-checked='true'] {
  background: var(--surface-tab-on);
  color: var(--parchment);
  box-shadow: inset 2px 0 0 var(--brass-rule);
}

.buildable-row {
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--surface-toggle-on);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--parchment-dim);
  font-size: 13px;
  padding: 8px 10px;
  cursor: pointer;
}
.buildable-row input {
  accent-color: var(--brass-rule);
}

.change-btn {
  align-self: stretch;
}

.no-investigator {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 24px 8px;
  text-align: center;
  color: var(--parchment-dim);
}

@media (prefers-reduced-motion: reduce) {
  .class-row {
    transition-duration: 0.01s;
  }
}
</style>
