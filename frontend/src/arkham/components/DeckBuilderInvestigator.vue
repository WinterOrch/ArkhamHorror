<script lang="ts" setup>
/* The investigator column (interaction-analysis §3.1, visual-analysis §4.3):
 * portrait, nameplate, the deck_options access text, skill pips, the
 * single-select class filter and the buildable checkbox (the same state the
 * collection's pool toggle binds, so the two never disagree). */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { portraitImage } from '@/arkham/cardImages'
import { localizedInvestigatorName } from '@/arkham/investigatorName'
import FactionBadge from '@/arkham/components/FactionBadge.vue'
import StatPip from '@/arkham/components/StatPip.vue'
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

type SkillKey = 'willpower' | 'intellect' | 'combat' | 'agility'

const skills = computed<{ key: SkillKey; value: number }[]>(() => {
  const inv = props.investigator
  if (!inv) return []
  return [
    { key: 'willpower', value: inv.skill_willpower },
    { key: 'intellect', value: inv.skill_intellect },
    { key: 'combat', value: inv.skill_combat },
    { key: 'agility', value: inv.skill_agility },
  ]
})

/* The nameplate shield names the investigator's own faction, not the first
 * entry of the access list. */
const plateFaction = computed(
  () => props.investigator?.faction_code ?? classes.value[0] ?? 'neutral',
)

function patch(part: Partial<CatalogFilters>) {
  emit('update:filters', { ...props.filters, ...part })
}

/* R2 §5: the access prose paragraph is gone; each faction's level range
 * rides in its filter row's right column instead. */
const accessByFaction = computed(() => new Map(access.value.map((a) => [a.faction, a])))

function rangeText(faction: string): string {
  const a = accessByFaction.value.get(faction)
  return a ? t('deckBuilder.investigator.levelRange', { min: a.min, max: a.max }) : ''
}
</script>

<template>
  <section class="investigator brass-panel" :aria-label="t('deckBuilder.a11y.investigatorRegion')">
    <template v-if="investigator">
      <img class="portrait" :src="portrait" :alt="name" loading="eager" decoding="async" />
      <div class="nameplate">
        <FactionBadge class="plate-badge" :faction="plateFaction" size="lg" />
        <h2 class="inv-name">{{ name }}</h2>
        <p v-if="investigator.subname" class="inv-subtitle">{{ investigator.subname }}</p>
      </div>

      <div class="stat-row">
        <StatPip kind="health" :value="investigator.health" />
        <StatPip kind="sanity" :value="investigator.sanity" />
      </div>

      <div class="skills">
        <StatPip v-for="skill in skills" :key="skill.key" :kind="skill.key" :value="skill.value" />
      </div>

      <hr class="brass-hairline rule" />

      <div class="access">
        <div class="access-head">
          <h3 class="field-label">{{ t('deckBuilder.investigator.access') }}</h3>
          <span
            class="brass-badge"
            :aria-label="`${t('deckBuilder.investigator.deckSize')} ${deckSize}`"
            :title="t('deckBuilder.investigator.deckSize')"
            >{{ deckSize }}</span
          >
        </div>
      </div>

      <div class="class-filter" role="radiogroup" :aria-label="t('deckBuilder.a11y.classFilter')">
        <button
          type="button"
          role="radio"
          class="class-row"
          :aria-checked="filters.classFilter === 'all'"
          @click="patch({ classFilter: 'all' })"
        >
          <span class="row-glyph" aria-hidden="true"></span>
          <span>{{ t('deckBuilder.filters.allClasses') }}</span>
          <span></span>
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
          <FactionBadge :faction="cls" size="sm" decorative />
          <span>{{ t(`classNames.${cls}`) }}</span>
          <span class="row-range">{{ rangeText(cls) }}</span>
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
  /* R2 §5 density: the left column runs a tighter rhythm than the other
     panels so the whole stack fits without scrolling at 900px. */
  gap: 10px;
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
  /* R2 §5: portrait and nameplate read as one card object, not two. */
  margin-bottom: -10px;
}

.nameplate {
  position: relative;
  background: var(--parchment-card);
  color: var(--ink);
  border-radius: 2px;
  border: 1px solid var(--brass-border);
  padding: 8px 10px;
  text-align: center;
}
/* Double-line brass frame: inner hairline inset from the outer border. */
.nameplate::after {
  content: '';
  position: absolute;
  inset: 2px;
  border: 1px solid color-mix(in srgb, var(--brass-rule) 55%, transparent);
  border-radius: 1px;
  pointer-events: none;
}
/* Shield straddles the portrait/nameplate seam. */
.plate-badge {
  position: absolute;
  top: -14px;
  left: 10px;
}
.inv-name {
  font-family:
    'Arkham Serif SC', 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
  margin: 0;
}
.inv-subtitle {
  /* No synthetic oblique on CJK (design-language R6): the subname is
     distinguished by size, color and a separator hairline instead. */
  font-size: 12.5px;
  margin: 4px 0 0;
  padding-top: 3px;
  border-top: 1px solid color-mix(in srgb, var(--ink) 25%, transparent);
  color: color-mix(in srgb, var(--ink) 75%, transparent);
}

.stat-row,
.skills {
  display: flex;
  gap: 8px;
  justify-content: center;
  flex-wrap: wrap;
}
.rule {
  border: none;
  border-bottom: 1px solid color-mix(in srgb, var(--brass-rule) 40%, transparent);
  margin: 2px 0;
}

.access-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.field-label {
  color: var(--brass-rule);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.06em;
  margin: 0;
}

.class-filter {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.class-row {
  display: grid;
  grid-template-columns: 20px 1fr auto;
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
.row-range {
  color: var(--warm-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.class-row[aria-checked='true'] .row-range {
  color: var(--parchment-dim);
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
