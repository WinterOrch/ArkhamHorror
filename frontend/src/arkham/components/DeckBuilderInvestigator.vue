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
import { useDbCardStore } from '@/stores/dbCards'
import { accessSummary, availableClasses, type CatalogFilters } from '@/arkham/deckBuilderCatalog'
import type { DeckSelections } from '@/arkham/deckBuilderRules'
import { deckDataGap } from '@/arkham/deckDataSupplements'

const props = defineProps<{
  investigator: ArkhamDBCard | null
  filters: CatalogFilters
  selections: DeckSelections
  /* WP12: current deck slots so the hunch prerequisite badge can count. */
  deckSlots?: Record<string, number>
}>()

const emit = defineEmits<{
  'change-investigator': []
  'update:filters': [filters: CatalogFilters]
  'update:selections': [selections: DeckSelections]
  /* WP10 item 4: clicking the portrait/nameplate opens the read-only details
   * modal for the investigator itself (back-face deckbuilding rules included). */
  details: []
}>()

const { t, te } = useI18n()
const db = useDbCardStore()

const name = computed(() =>
  props.investigator
    ? localizedInvestigatorName(props.investigator.real_name ?? props.investigator.name)
    : '',
)
const portrait = computed(() => (props.investigator ? portraitImage(props.investigator.code) : ''))
const classes = computed(() => availableClasses(props.investigator, props.selections))
const summary = computed(() =>
  accessSummary(props.investigator, props.selections, db.getDbCard, props.deckSlots),
)
const access = computed(() => summary.value.rows)
const edges = computed(() => summary.value.edges)
const selects = computed(() => summary.value.selects)
const dataMissing = computed(() => summary.value.dataMissing)
const deckSize = computed(() => summary.value.size)
const deckSizeText = computed(() => (deckSize.value === null ? '—' : String(deckSize.value)))
const gap = computed(() => (props.investigator ? deckDataGap(props.investigator.code) : null))
const gapNote = computed(() => {
  if (!gap.value) return ''
  return t(`deckBuilder.investigator.gap.${gap.value.kind}`)
})
/* The overlay delegates hover through [data-image-id] (CardOverlay's global
 * CARD_SELECTOR), so the portrait/nameplate only need the target attribute --
 * no shared-component change, WP6's four-prop contract untouched. */
const imageTarget = computed(() =>
  props.investigator ? `c${props.investigator.code.replace(/^c/, '')}` : null,
)

function traitLabel(trait: string): string {
  const cap = trait.charAt(0).toUpperCase() + trait.slice(1)
  return te(`traitNames.${cap}`) ? t(`traitNames.${cap}`) : cap
}

function edgeText(edge: (typeof edges.value)[number]): string {
  const range = t('deckBuilder.investigator.levelRange', { min: edge.min, max: edge.max })
  if (edge.kind === 'trait') {
    return t('deckBuilder.investigator.traitEdge', {
      traits: (edge.traits ?? []).map(traitLabel).join(' / '),
      range,
    })
  }
  if (edge.kind === 'splash') {
    return t('deckBuilder.investigator.splashEdge', { range, limit: edge.limit ?? 0 })
  }
  return t('deckBuilder.investigator.limitEdge', { range, limit: edge.limit ?? 0 })
}

function selectLabel(kind: 'size' | 'faction' | 'option' | 'discipline', fallback: string): string {
  const key = `deckBuilder.investigator.select.${kind}`
  return te(key) ? t(key) : fallback
}

function setSelection(part: Partial<DeckSelections>) {
  emit('update:selections', { ...props.selections, ...part })
}

function setFactionChoice(index: number, value: string) {
  const next = [...(props.selections.factionChoices ?? [])]
  while (next.length <= index) next.push(null)
  next[index] = value
  setSelection({ factionChoices: next })
}

function factionChoice(index: number, options: string[]): string {
  return props.selections.factionChoices?.[index] ?? options[0]
}

function optionChoice(key: string, options: { id: string }[]): string {
  return props.selections.optionChoices?.[key] ?? options[0]?.id
}

/* WP12 (r11 S8): Lily's Discipline multi-choice. Each chosen Discipline is a
 * signature (locked, size-exempt) and adds one Burden of Destiny. */
function disciplineChosen(code: string): boolean {
  return (props.selections.disciplineChoices ?? []).includes(code)
}
function toggleDiscipline(code: string) {
  const current = props.selections.disciplineChoices ?? []
  const next = current.includes(code) ? current.filter((c) => c !== code) : [...current, code]
  setSelection({ disciplineChoices: next })
}
function disciplineName(code: string): string {
  const card = db.getDbCard(code)
  if (!card) return code
  return card.subname ? `${card.name} · ${card.subname}` : card.name
}
const secondary = computed(() => summary.value.secondary)
const spirit = computed(() => summary.value.spirit)
const spiritFixedNames = computed(() =>
  (spirit.value?.fixed ?? []).map((code) => db.getDbCard(code)?.name ?? code).join(' / '),
)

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
  if (a) return t('deckBuilder.investigator.levelRange', { min: a.min, max: a.max })
  /* WP10-adjacent fallback (r10 §4.1): missing deck_options never leaves the
   * range column blank -- an em dash plus the data-missing note below. */
  return dataMissing.value ? '—' : ''
}
</script>

<template>
  <section
    class="investigator brass-panel"
    :aria-label="t('deckBuilder.a11y.investigatorRegion')"
    :data-investigator-code="investigator?.code ?? null"
  >
    <template v-if="investigator">
      <img
        class="portrait"
        :src="portrait"
        :alt="name"
        loading="eager"
        decoding="async"
        :data-image-id="imageTarget"
        role="button"
        tabindex="0"
        :aria-label="t('deckBuilder.investigator.openDetails')"
        @click="emit('details')"
        @keydown.enter="emit('details')"
      />
      <div
        class="nameplate"
        :data-image-id="imageTarget"
        role="button"
        tabindex="0"
        :aria-label="t('deckBuilder.investigator.openDetails')"
        @click="emit('details')"
        @keydown.enter="emit('details')"
      >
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
            :aria-label="`${t('deckBuilder.investigator.deckSize')} ${deckSizeText}`"
            :title="
              deckSize === null
                ? t('deckBuilder.investigator.deckSizeMissing')
                : t('deckBuilder.investigator.deckSize')
            "
            >{{ deckSizeText }}</span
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

      <div v-if="edges.length > 0" class="access-edges">
        <p v-for="(edge, i) in edges" :key="i" class="edge-line">{{ edgeText(edge) }}</p>
      </div>

      <p v-if="dataMissing" class="data-missing">
        {{ gapNote || t('deckBuilder.investigator.dataMissing') }}
      </p>

      <div v-if="selects.length > 0" class="select-rows">
        <template
          v-for="sel in selects"
          :key="
            sel.kind + (sel.kind === 'faction' ? sel.index : sel.kind === 'option' ? sel.key : '')
          "
        >
          <div v-if="sel.kind === 'discipline'" class="select-row discipline-row">
            <span class="select-name">{{ selectLabel(sel.kind, sel.name) }}</span>
            <span class="discipline-options">
              <label v-for="code in sel.options" :key="code" class="discipline-option">
                <input
                  type="checkbox"
                  :checked="disciplineChosen(code)"
                  @change="toggleDiscipline(code)"
                />
                <span>{{ disciplineName(code) }}</span>
              </label>
            </span>
          </div>
          <label v-else class="select-row">
            <span class="select-name">{{ selectLabel(sel.kind, sel.name) }}</span>
            <select
              v-if="sel.kind === 'size'"
              class="brass-select"
              :value="selections.deckSize ?? sel.sizes[0]"
              @change="
                setSelection({ deckSize: parseInt(($event.target as HTMLSelectElement).value, 10) })
              "
            >
              <option v-for="size in sel.sizes" :key="size" :value="size">{{ size }}</option>
            </select>
            <select
              v-else-if="sel.kind === 'faction'"
              class="brass-select"
              :value="factionChoice(sel.index, sel.options)"
              @change="setFactionChoice(sel.index, ($event.target as HTMLSelectElement).value)"
            >
              <option v-for="faction in sel.options" :key="faction" :value="faction">
                {{ t(`classNames.${faction}`) }}
              </option>
            </select>
            <select
              v-else
              class="brass-select"
              :value="optionChoice(sel.key, sel.options)"
              @change="
                setSelection({
                  optionChoices: {
                    ...selections.optionChoices,
                    [sel.key]: ($event.target as HTMLSelectElement).value,
                  },
                })
              "
            >
              <option v-for="opt in sel.options" :key="opt.id" :value="opt.id">
                {{ opt.name }}
              </option>
            </select>
          </label>
        </template>
      </div>

      <p
        v-if="secondary"
        class="hunch-badge"
        :class="{ 'hunch-badge--ok': secondary.have >= secondary.need }"
        aria-live="polite"
      >
        {{
          t('deckBuilder.investigator.hunchBadge', { need: secondary.need, have: secondary.have })
        }}
      </p>
      <p v-if="spirit" class="spirit-info">
        {{
          t('deckBuilder.investigator.spiritInfo', {
            size: spirit.size,
            allies: spirit.allyCount,
            min: spirit.allyLevel[0],
            max: spirit.allyLevel[1],
            fixed: spiritFixedNames,
          })
        }}
      </p>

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

.portrait,
.nameplate {
  cursor: pointer;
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
.access-edges {
  margin: 6px 0 0;
  padding: 6px 8px;
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  background: color-mix(in srgb, var(--surface-deep) 55%, transparent);
}
.edge-line {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--parchment-dim);
}
.data-missing {
  margin: 6px 0 0;
  font-size: 12.5px;
  color: var(--parchment-dim);
}
.select-rows {
  display: grid;
  gap: 6px;
  margin: 8px 0 0;
}
.discipline-row {
  align-items: flex-start;
}
.discipline-options {
  display: grid;
  gap: 3px;
}
.discipline-option {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--parchment-dim);
  font-size: 12.5px;
  cursor: pointer;
}
.hunch-badge {
  margin: 8px 0 0;
  padding: 3px 8px;
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  background: var(--surface-tab);
  color: var(--warm-muted);
  font-size: 12px;
}
.hunch-badge--ok {
  border-color: var(--brass-step);
  color: var(--parchment);
}
.spirit-info {
  margin: 6px 0 0;
  color: var(--warm-muted);
  font-size: 12px;
  line-height: 1.5;
}
.select-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.select-name {
  font-size: 12.5px;
  color: var(--parchment-dim);
}
.row-range {
  /* WP9/r10: level ranges are data, not decoration -- meta tier, brighter ink. */
  color: var(--parchment-dim);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.class-row[aria-checked='true'] .row-range {
  color: var(--brass-step);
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
