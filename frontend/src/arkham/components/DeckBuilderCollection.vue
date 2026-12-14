<script lang="ts" setup>
/* The collection column (interaction-analysis §3.2, visual-analysis §4.3):
 * cycle / type / slot tabs, search + sort, the buildable pool toggle (synced
 * with the left panel's checkbox through the shared filters object), and the
 * tile grid. Filtering itself is pure (deckBuilderCatalog.filterCatalog); this
 * component only renders the result and forwards add/remove/details. */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import cycles from '@/arkham/data/cycles.json'
import SegmentedToggle from '@/components/SegmentedToggle.vue'
import DeckBuilderCardTile from '@/arkham/components/DeckBuilderCardTile.vue'
import {
  SLOT_ORDER,
  type CatalogCard,
  type CatalogFilters,
  type CatalogSort,
  type SortDir,
} from '@/arkham/deckBuilderCatalog'

const props = defineProps<{
  cards: CatalogCard[]
  filters: CatalogFilters
  loading: boolean
  /* In-deck counts keyed by bare art code. */
  counts: Record<string, number>
  /* WP8-C: an investigator code that the card data cannot resolve. The pool is
   * fail-closed empty; this drives the explicit empty state instead of the
   * generic "no matches" one. */
  unresolved?: boolean
}>()

const emit = defineEmits<{
  add: [code: string]
  remove: [code: string]
  addMax: [code: string]
  removeAll: [code: string]
  details: [card: CatalogCard]
  atLimit: [code: string]
  'update:filters': [filters: CatalogFilters]
}>()

const { t, te } = useI18n()

const cycleList = cycles as { name: string; cycle: number; code: string }[]
const cycleLabel = (code: string, name: string) =>
  te(`cardSetNames.cycles.${code}`) ? t(`cardSetNames.cycles.${code}`) : name

function patch(part: Partial<CatalogFilters>) {
  emit('update:filters', { ...props.filters, ...part })
}

const typeOptions = computed(() => [
  { value: 'all', label: t('deckBuilder.filters.allTypes') },
  { value: 'asset', label: t('deckBuilder.filters.type.asset') },
  { value: 'event', label: t('deckBuilder.filters.type.event') },
  { value: 'skill', label: t('deckBuilder.filters.type.skill') },
])

const slotOptions = computed(() => [
  { value: 'all', label: t('deckBuilder.filters.allSlots') },
  ...SLOT_ORDER.map((slot) => ({ value: slot, label: t(`slot.${slot}`) })),
  { value: 'none', label: t('deckBuilder.filters.noSlot') },
])

/* computed, not a setup-time const: the deckBuilder scope merges lazily in
 * the page's onMounted, so labels resolved once at setup would freeze the
 * raw keys (the template's t() calls re-resolve after the merge). */
const sortOptions = computed<{ value: CatalogSort; label: string }[]>(() => [
  { value: 'code', label: t('deckBuilder.filters.sort.code') },
  { value: 'name', label: t('deckBuilder.filters.sort.name') },
  { value: 'level', label: t('deckBuilder.filters.sort.level') },
  { value: 'cost', label: t('deckBuilder.filters.sort.cost') },
  { value: 'class', label: t('deckBuilder.filters.sort.class') },
  { value: 'type', label: t('deckBuilder.filters.sort.type') },
  { value: 'xp', label: t('deckBuilder.filters.sort.xp') },
  { value: 'slot', label: t('deckBuilder.filters.sort.slot') },
])

/* WP9 sort redesign: 4 comparators x asc/desc = 8 modes, a visible label and
 * a status chip (the old select hid its label sr-only), persisted per browser. */
const SORT_STORE_KEY = 'deckbuilder-sort'
const levelOptions = computed(() => [
  { value: 'all', label: t('deckBuilder.filters.levelAll') },
  ...[0, 1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) })),
])
const sortChip = computed(
  () =>
    `${sortOptions.value.find((o) => o.value === props.filters.sort)?.label ?? ''} ${
      props.filters.sortDir === 'asc' ? '↑' : '↓'
    }`,
)
function toggleDir() {
  patch({ sortDir: (props.filters.sortDir === 'asc' ? 'desc' : 'asc') as SortDir })
}
/* WP15 typed index (r13 §5.1 a11y): roving tabindex + arrow/Home/End over the
 * eight modes; the checked mode is the tab stop. */
function onSortKey(e: KeyboardEvent, index: number) {
  const n = sortOptions.value.length
  let next = -1
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % n
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + n) % n
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  else return
  e.preventDefault()
  patch({ sort: sortOptions.value[next].value })
  const modes = (e.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>(
    '.sort-mode',
  )
  modes?.[next]?.focus()
}
onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(SORT_STORE_KEY) ?? 'null') as {
      sort?: CatalogSort
      sortDir?: SortDir
    } | null
    /* One patch: two sequential emits would race the parent's props update and
     * the second would carry the stale first field back (sort reset to code). */
    const next: Partial<CatalogFilters> = {}
    if (saved?.sort && saved.sort !== props.filters.sort) next.sort = saved.sort
    if (saved?.sortDir && saved.sortDir !== props.filters.sortDir) next.sortDir = saved.sortDir
    if (Object.keys(next).length > 0) patch(next)
  } catch {
    /* unreadable storage: keep defaults */
  }
})
watch(
  () => [props.filters.sort, props.filters.sortDir],
  ([sort, sortDir]) => {
    try {
      localStorage.setItem(SORT_STORE_KEY, JSON.stringify({ sort, sortDir }))
    } catch {
      /* storage unavailable: sorting still works for the session */
    }
  },
)

function setType(type: string) {
  // Slot subtabs only mean anything for assets; reset when leaving them.
  patch({
    type: type as CatalogFilters['type'],
    slot: type === 'asset' ? props.filters.slot : 'all',
  })
}

const searchInput = ref<HTMLInputElement | null>(null)
defineExpose({ focusSearch: () => searchInput.value?.focus() })

/* Why a card cannot be manually added (null when it can). At-limit is handled
 * by the tile's own maxed state, not here, so a maxed tile is not greyed out. */
function illegalReason(card: CatalogCard): string | null {
  if (card.bonded) return t('deckBuilder.card.bonded')
  if (card.signature) return t('deckBuilder.card.signature')
  if (card.deckOnly) return t('deckBuilder.card.deckOnly')
  if (!card.accessible) return t('deckBuilder.card.offClass')
  if (!card.buildable) return t('deckBuilder.card.notBuildable')
  return null
}

const grid = ref<HTMLElement | null>(null)

function onCellKey(event: KeyboardEvent, card: CatalogCard) {
  /* R3 §7.1: inner controls (badge / menu) own their Enter/Space/arrows;
   * without this guard a badge Enter would bubble into an add. */
  if ((event.target as HTMLElement).closest('button')) return
  const key = event.key
  if (key === 'Enter' || key === '+') {
    event.preventDefault()
    if (illegalReason(card)) return
    const n = props.counts[card.art] ?? 0
    if (card.maxCopies > 0 && n >= card.maxCopies) emit('atLimit', card.art)
    else emit('add', card.art)
  } else if (key === '-' || key === 'Delete' || key === 'Backspace') {
    event.preventDefault()
    emit('remove', card.art)
  } else if (
    key === 'ArrowRight' ||
    key === 'ArrowLeft' ||
    key === 'ArrowDown' ||
    key === 'ArrowUp'
  ) {
    event.preventDefault()
    const cells = Array.from(grid.value?.querySelectorAll<HTMLElement>('.tile-cell') ?? [])
    const index = cells.indexOf(event.currentTarget as HTMLElement)
    if (index === -1) return
    const columns = getComputedStyle(grid.value!).gridTemplateColumns.split(' ').length
    const delta =
      key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : key === 'ArrowDown' ? columns : -columns
    cells[Math.max(0, Math.min(cells.length - 1, index + delta))]?.focus()
  }
}

function clearFilters() {
  emit('update:filters', {
    ...props.filters,
    query: '',
    cycle: null,
    type: 'all',
    slot: 'all',
    classFilter: 'all',
  })
}
</script>

<template>
  <section class="collection brass-panel" :aria-label="t('deckBuilder.a11y.collectionRegion')">
    <header class="collection-head">
      <h2 class="brass-panel-title">{{ t('deckBuilder.tabs.collection') }}</h2>
      <span class="result-count" aria-live="polite">{{
        t('deckBuilder.filters.resultCount', { n: cards.length })
      }}</span>
      <label class="pool-select">
        <span class="sr-only">{{ t('deckBuilder.filters.poolLabel') }}</span>
        <select
          class="brass-select"
          :value="filters.buildableOnly ? 'buildable' : 'all'"
          :aria-label="t('deckBuilder.filters.poolLabel')"
          @change="
            patch({ buildableOnly: ($event.target as HTMLSelectElement).value === 'buildable' })
          "
        >
          <option value="buildable">{{ t('deckBuilder.filters.buildableOnly') }}</option>
          <option value="all">{{ t('deckBuilder.filters.poolAll') }}</option>
        </select>
      </label>
    </header>

    <div class="search-row">
      <input
        ref="searchInput"
        type="search"
        class="search-input"
        :value="filters.query"
        :placeholder="t('deckBuilder.filters.searchPlaceholder')"
        :aria-label="t('deckBuilder.filters.searchLabel')"
        @input="patch({ query: ($event.target as HTMLInputElement).value })"
      />
      <button
        v-if="filters.query"
        type="button"
        class="clear-search"
        :aria-label="t('deckBuilder.filters.clearSearch')"
        :title="t('deckBuilder.filters.clearSearch')"
        @click="patch({ query: '' })"
      >
        ×
      </button>
    </div>

    <div class="filter-row">
      <label class="level-label">
        <span class="control-name">{{ t('deckBuilder.filters.level') }}</span>
        <select
          class="brass-select level-select"
          :value="String(filters.level)"
          @change="
            patch({
              level:
                ($event.target as HTMLSelectElement).value === 'all'
                  ? 'all'
                  : parseInt(($event.target as HTMLSelectElement).value, 10),
            })
          "
        >
          <option v-for="option in levelOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </label>
    </div>

    <!-- WP15 / r13 §3 A: the sort is a first-class typed index line, not a
         hidden native select. Eight modes as a radiogroup, stamped direction,
         red-ink status chip, persistence marginal note. -->
    <div class="sort-index" role="radiogroup" :aria-label="t('deckBuilder.filters.sortLabel')">
      <span class="sort-index-label" aria-hidden="true">
        {{ t('deckBuilder.filters.sortLabel') }} SORT/INDEX
      </span>
      <button
        v-for="(option, i) in sortOptions"
        :key="option.value"
        type="button"
        role="radio"
        class="sort-mode"
        :data-sort="option.value"
        :aria-checked="filters.sort === option.value"
        :tabindex="filters.sort === option.value ? 0 : -1"
        @click="patch({ sort: option.value })"
        @keydown="onSortKey($event, i)"
      >
        {{ option.label }}
      </button>
      <button
        type="button"
        class="sort-dir"
        :aria-label="t('deckBuilder.filters.sortDirToggle')"
        :title="t('deckBuilder.filters.sortDirToggle')"
        :aria-pressed="filters.sortDir === 'desc'"
        @click="toggleDir"
      >
        {{ filters.sortDir === 'asc' ? '↑' : '↓' }}
      </button>
      <span class="sort-chip" role="status" aria-live="polite">{{ sortChip }}</span>
      <span class="sort-persist">{{ t('deckBuilder.filters.sortPersist') }}</span>
    </div>

    <div class="brass-tabs cycle-tabs" role="tablist" :aria-label="t('deckBuilder.a11y.cycleTabs')">
      <button
        type="button"
        role="tab"
        class="brass-tab"
        :aria-selected="filters.cycle === null"
        @click="patch({ cycle: null })"
      >
        {{ t('deckBuilder.filters.allCycles') }}
      </button>
      <button
        v-for="cycle in cycleList"
        :key="cycle.code"
        type="button"
        role="tab"
        class="brass-tab"
        :aria-selected="filters.cycle === cycle.cycle"
        @click="patch({ cycle: cycle.cycle })"
      >
        {{ cycleLabel(cycle.code, cycle.name) }}
      </button>
    </div>

    <SegmentedToggle
      class="type-tabs"
      :model-value="filters.type"
      :options="typeOptions"
      :label="t('deckBuilder.a11y.typeTabs')"
      @update:model-value="setType"
    />

    <div
      v-if="filters.type === 'asset'"
      class="brass-tabs slot-tabs"
      role="tablist"
      :aria-label="t('deckBuilder.a11y.slotTabs')"
    >
      <button
        v-for="option in slotOptions"
        :key="option.value"
        type="button"
        role="tab"
        class="brass-tab"
        :aria-selected="filters.slot === option.value"
        @click="patch({ slot: option.value })"
      >
        {{ option.label }}
      </button>
    </div>

    <div v-if="loading" class="skeleton-grid" aria-hidden="true">
      <div v-for="n in 12" :key="n" class="skeleton-tile"></div>
    </div>

    <div v-else-if="unresolved" class="empty-state">
      <p class="empty-title">{{ t('deckBuilder.collection.unresolvedTitle') }}</p>
      <p class="empty-body">{{ t('deckBuilder.collection.unresolvedBody') }}</p>
    </div>

    <div v-else-if="cards.length === 0" class="empty-state">
      <p class="empty-title">{{ t('deckBuilder.filters.emptyTitle') }}</p>
      <p class="empty-body">{{ t('deckBuilder.filters.emptyBody') }}</p>
      <button type="button" class="brass-secondary" @click="clearFilters">
        {{ t('deckBuilder.filters.clearFilters') }}
      </button>
    </div>

    <div v-else ref="grid" class="card-grid">
      <div
        v-for="card in cards"
        :key="card.art"
        class="tile-cell"
        tabindex="0"
        role="group"
        :aria-label="
          t('deckBuilder.a11y.tileLabel', {
            name: card.name,
            n: counts[card.art] ?? 0,
            m: card.maxCopies,
          })
        "
        :aria-disabled="illegalReason(card) !== null || undefined"
        @keydown="onCellKey($event, card)"
      >
        <DeckBuilderCardTile
          :card="card"
          :count="counts[card.art] ?? 0"
          :disabled-reason="illegalReason(card)"
          @add="emit('add', $event)"
          @remove="emit('remove', $event)"
          @add-max="emit('addMax', $event)"
          @remove-all="emit('removeAll', $event)"
          @details="emit('details', $event)"
          @at-limit="emit('atLimit', $event)"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.collection {
  display: flex;
  flex-direction: column;
  min-height: 0;
  gap: 10px;
}

.collection-head {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.collection-head .brass-panel-title {
  flex: 1;
  margin: 0;
}
.result-count {
  color: var(--warm-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.search-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  row-gap: 6px;
}
/* WP9: the sort/level controls live on their own row so the search row's
 * height never depends on label widths (a late locale merge must not shift the
 * grid origin by a position-only delta the overlay's RO cannot see). */
.filter-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  row-gap: 6px;
  margin-top: 6px;
  min-height: var(--control-h);
}
.search-input {
  flex: 1;
  min-width: 0;
  height: var(--control-h);
  background: var(--surface-field);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--parchment);
  font-size: 14px;
  padding: 0 10px;
}
.search-input::placeholder {
  color: var(--warm-dim);
}
.clear-search {
  width: var(--control-h);
  height: var(--control-h);
  background: transparent;
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--warm-muted);
  font-size: 18px;
  cursor: pointer;
}
.clear-search:hover {
  color: var(--parchment);
}

.cycle-tabs,
.slot-tabs {
  overflow-x: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--brass-scroll) transparent;
  flex-shrink: 0;
}
.cycle-tabs::-webkit-scrollbar,
.slot-tabs::-webkit-scrollbar {
  height: 8px;
}
.cycle-tabs::-webkit-scrollbar-thumb,
.slot-tabs::-webkit-scrollbar-thumb {
  background: var(--brass-scroll);
  border-radius: 4px;
}
.brass-tab {
  white-space: nowrap;
  flex-shrink: 0;
}

.type-tabs {
  flex-shrink: 0;
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(150px, 100%), 1fr));
  gap: 12px;
  overflow-y: auto;
  padding: 4px;
  min-height: 0;
  scrollbar-width: thin;
  scrollbar-color: var(--brass-scroll) transparent;
}
.card-grid::-webkit-scrollbar {
  width: 8px;
}
.card-grid::-webkit-scrollbar-thumb {
  background: var(--brass-scroll);
  border-radius: 4px;
}

.tile-cell {
  min-width: 0;
  border-radius: 10px;
}
.tile-cell:focus-visible {
  outline: 2px solid var(--select);
  outline-offset: 2px;
}

.skeleton-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(150px, 100%), 1fr));
  gap: 12px;
  padding: 4px;
}
.skeleton-tile {
  aspect-ratio: var(--card-aspect);
  border-radius: 10px;
  background: color-mix(in srgb, var(--surface-tab-on) 60%, var(--surface-panel));
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 40px 16px;
  text-align: center;
}
.empty-title {
  color: var(--parchment);
  font-size: 16px;
  margin: 0;
}
.empty-body {
  color: var(--warm-muted);
  font-size: 13px;
  margin: 0;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 800px) {
  .card-grid,
  .skeleton-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
