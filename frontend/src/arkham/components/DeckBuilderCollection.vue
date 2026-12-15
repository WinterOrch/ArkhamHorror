<script lang="ts" setup>
/* The collection column (interaction-analysis §3.2, visual-analysis §4.3):
 * cycle / type / slot tabs, search + sort, the buildable pool toggle (synced
 * with the left panel's checkbox through the shared filters object), and the
 * tile grid. Filtering itself is pure (deckBuilderCatalog.filterCatalog); this
 * component only renders the result and forwards add/remove/details. */
import { computed, nextTick, onMounted, onUnmounted, ref, watch, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import cycles from '@/arkham/data/cycles.json'
import SegmentedToggle from '@/components/SegmentedToggle.vue'
import DeckBuilderCardTile from '@/arkham/components/DeckBuilderCardTile.vue'
import {
  CLASS_ORDER,
  COST_BUCKETS,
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
/* WP18 P0: one i18n context for the whole grid; tiles receive plain strings. */
const tileLabels = computed(() => ({
  addOne: (name: string) => t('deckBuilder.card.addOne', { name }),
  removeOne: (name: string) => t('deckBuilder.card.removeOne', { name }),
  addMax: t('deckBuilder.card.addMax'),
  removeAll: t('deckBuilder.card.removeAll'),
  more: t('deckBuilder.card.more'),
  retry: t('deckBuilder.card.retry'),
  loadFailed: t('deckBuilder.card.loadFailed'),
  previewHint: t('deckBuilder.card.previewHint'),
  viewDetails: t('deckBuilder.card.viewDetails'),
}))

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
    /* Issue-4: restore the facet selection in the SAME patch (two sequential
       emits would race the parent's props update). */
    try {
      const facets = JSON.parse(localStorage.getItem(FACET_STORE_KEY) ?? 'null') as {
        factions?: unknown
        slots?: unknown
        costs?: unknown
      } | null
      const strs = (v: unknown): string[] =>
        Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
      const fa = strs(facets?.factions)
      const sl = strs(facets?.slots)
      const co = strs(facets?.costs)
      if (fa.length) next.factions = fa
      if (sl.length) next.slots = sl
      if (co.length) next.costs = co
    } catch {
      /* unreadable facet storage: keep defaults */
    }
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
watch(
  () => [props.filters.factions, props.filters.slots, props.filters.costs],
  ([factions, slots, costs]) => {
    try {
      localStorage.setItem(FACET_STORE_KEY, JSON.stringify({ factions, slots, costs }))
    } catch {
      /* storage unavailable: facets still work for the session */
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
const mSearchInput = ref<HTMLInputElement | null>(null)
function toggleMobileSearch() {
  searchOpen.value = !searchOpen.value
  if (searchOpen.value) nextTick(() => mSearchInput.value?.focus())
}
defineExpose({
  focusSearch: () => (isMobile.value ? mSearchInput.value : searchInput.value)?.focus(),
})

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
    level: 'all',
    factions: [],
    slots: [],
    costs: [],
  })
}

/* ── Issue-4: faction / slot / cost facet filters ──────────────────────────
 * Multi-select facets AND-combined with every existing dimension. Desktop
 * shows them inline; mobile collapses them into a bottom sheet behind a
 * trigger with an active-count badge. Selected conditions render as a
 * removable chip row (reserved height => no CLS) with a clear-all. */
const FACET_STORE_KEY = 'deckbuilder-facets'
const sheetOpen = ref(false)
const triggerRef = ref<HTMLButtonElement | null>(null)
const sheetRef = ref<HTMLElement | null>(null)

/* Issue-4 supplement: below 800px the whole control stack teleports into the
 * bottom sheet and the page shows a single-row sticky toolbar instead. */
/* WP17 ISSUE-6: progressive mount. 857 tiles in one patch blocked the main
   thread for ~9s; the first chunk lands immediately (<=60 tiles) and the
   rest follows in rAF chunks so no single task exceeds ~200ms. */
/* WP18b F2: desktop confirm->first tile was 859ms (ego quiet machine); the
   first chunk's patch is the tail of that window. Halve the first chunk so the
   first bag lands sooner; later chunks keep the 8-tile cadence. */
const MOUNT_FIRST = 2
const MOUNT_CHUNK = 8
const MOUNT_BUDGET_MS = 80
const mountCount = ref(0)
let mountHandle = 0
function pumpMount() {
  cancelAnimationFrame(mountHandle)
  /* WP17 ISSUE-6: time-sliced mount. Increments coalesce into one Vue patch
     per task; the 120ms budget keeps every task under the 200ms longtask
     anchor regardless of per-tile cost, and the rAF chain yields between
     slices so first paint and input stay responsive. */
  const step = async () => {
    const t0 = performance.now()
    while (mountCount.value < props.cards.length) {
      const inc = mountCount.value === 0 ? MOUNT_FIRST : MOUNT_CHUNK
      mountCount.value = Math.min(mountCount.value + inc, props.cards.length)
      /* let Vue flush THIS chunk so its patch cost counts against the budget */
      await nextTick()
      if (performance.now() - t0 >= MOUNT_BUDGET_MS) break
    }
    if (mountCount.value < props.cards.length) mountHandle = requestAnimationFrame(step)
  }
  mountHandle = requestAnimationFrame(step)
}
/* WP18b: adding copies rebuilds the catalog (selection-dependent access
   flags), which yields a NEW cards array with the SAME art sequence. Resetting
   the mount on every such change remounted the whole grid mid-interaction
   (lost menus, wasted patches). Only a changed art sequence (investigator /
   filter / sort / search) restarts the progressive mount. */
let mountKey = ''
watch(
  () => props.cards,
  (v) => {
    const key = v.map((c) => c.art).join(',')
    if (key === mountKey) return
    mountKey = key
    /* WP18c F2: the first chunk patches in THIS flush (the apply task), so the
       first bag no longer waits a setTimeout hop + an rAF hop; the rest of the
       pool follows in budgeted rAF slices. The confirm dispatch itself still
       never mounts tiles. */
    mountCount.value = Math.min(MOUNT_FIRST, props.cards.length)
    pumpMount()
  },
  { immediate: true },
)
onBeforeUnmount(() => cancelAnimationFrame(mountHandle))
const isMobile = ref(false)
const searchOpen = ref(false)
const compressed = ref(false)
let mql: MediaQueryList | null = null
let lastY = 0
function onMedia() {
  isMobile.value = mql?.matches ?? false
  if (!isMobile.value) {
    sheetOpen.value = false
    compressed.value = false
  }
}
function onScroll() {
  if (!isMobile.value) return
  const y = window.scrollY
  /* down past the first screenful => icon state; scrolling up restores.
     Equal-position events (scroll rest / coalescing) must not flip state. */
  if (y > lastY) compressed.value = y > 80
  else if (y < lastY) compressed.value = false
  lastY = y
}
onMounted(() => {
  mql = window.matchMedia('(max-width: 800px)')
  onMedia()
  mql.addEventListener('change', onMedia)
  window.addEventListener('scroll', onScroll, { passive: true })
})
onUnmounted(() => {
  mql?.removeEventListener('change', onMedia)
  window.removeEventListener('scroll', onScroll)
})

const facetGroups = computed(() => [
  {
    kind: 'factions' as const,
    label: t('deckBuilder.filters.factionGroup'),
    options: CLASS_ORDER.map((f) => ({ value: f as string, label: t(`classNames.${f}`) })),
  },
  {
    kind: 'slots' as const,
    label: t('deckBuilder.filters.slotGroup'),
    options: [
      ...SLOT_ORDER.map((s) => ({ value: s as string, label: t(`slot.${s}`) })),
      { value: 'none', label: t('deckBuilder.filters.noSlot') },
    ],
  },
  {
    kind: 'costs' as const,
    label: t('deckBuilder.filters.costGroup'),
    options: COST_BUCKETS.map((b) => ({ value: b as string, label: b })),
  },
])

function toggleFacet(kind: 'factions' | 'slots' | 'costs', value: string) {
  const cur = props.filters[kind]
  const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]
  patch({ [kind]: next })
}

interface FacetChip {
  id: string
  label: string
  part: Partial<CatalogFilters>
}
const activeChips = computed<FacetChip[]>(() => {
  const f = props.filters
  const chips: FacetChip[] = []
  if (f.query) chips.push({ id: 'query', label: `“${f.query}”`, part: { query: '' } })
  if (f.cycle !== null) {
    const c = cycleList.find((x) => x.cycle === f.cycle)
    chips.push({
      id: 'cycle',
      label: c ? cycleLabel(c.code, c.name) : String(f.cycle),
      part: { cycle: null },
    })
  }
  if (f.type !== 'all')
    chips.push({
      id: 'type',
      label: typeOptions.value.find((o) => o.value === f.type)?.label ?? f.type,
      part: { type: 'all', slot: 'all' },
    })
  if (f.slot !== 'all')
    chips.push({
      id: 'slot',
      label: slotOptions.value.find((o) => o.value === f.slot)?.label ?? f.slot,
      part: { slot: 'all' },
    })
  if (f.classFilter !== 'all')
    chips.push({
      id: 'class',
      label: t(`classNames.${f.classFilter}`),
      part: { classFilter: 'all' },
    })
  if (f.level !== 'all')
    chips.push({
      id: 'level',
      label: `${t('deckBuilder.filters.level')} ${f.level}`,
      part: { level: 'all' },
    })
  for (const v of f.factions)
    chips.push({
      id: `faction-${v}`,
      label: t(`classNames.${v}`),
      part: { factions: f.factions.filter((x) => x !== v) },
    })
  for (const v of f.slots)
    chips.push({
      id: `slot-${v}`,
      label: v === 'none' ? t('deckBuilder.filters.noSlot') : t(`slot.${v}`),
      part: { slots: f.slots.filter((x) => x !== v) },
    })
  for (const v of f.costs)
    chips.push({
      id: `cost-${v}`,
      label: `${t('deckBuilder.filters.costGroup')} ${v}`,
      part: { costs: f.costs.filter((x) => x !== v) },
    })
  return chips
})
function removeChip(chip: FacetChip) {
  patch(chip.part)
}

function openSheet() {
  sheetOpen.value = true
  nextTick(() => {
    sheetRef.value?.querySelector<HTMLElement>('button')?.focus()
  })
}
function closeSheet() {
  sheetOpen.value = false
  triggerRef.value?.focus()
}
/* a11y: Esc closes and returns focus; Tab is trapped inside the dialog. */
function onSheetKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    closeSheet()
    return
  }
  if (e.key !== 'Tab') return
  const nodes = Array.from(
    sheetRef.value?.querySelectorAll<HTMLElement>(
      'button, [href], input, select, [tabindex]:not([tabindex="-1"])',
    ) ?? [],
  ).filter((n) => !n.hasAttribute('disabled'))
  if (nodes.length === 0) return
  const first = nodes[0]
  const last = nodes[nodes.length - 1]
  const active = document.activeElement as HTMLElement
  if (e.shiftKey && (active === first || !sheetRef.value?.contains(active))) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && (active === last || !sheetRef.value?.contains(active))) {
    e.preventDefault()
    first.focus()
  }
}
</script>

<template>
  <section class="collection brass-panel" :aria-label="t('deckBuilder.a11y.collectionRegion')">
    <header class="collection-head">
      <h2 class="brass-panel-title">{{ t('deckBuilder.tabs.collection') }}</h2>
      <span class="result-count" aria-live="polite">{{
        t('deckBuilder.filters.resultCount', { n: cards.length })
      }}</span>
    </header>

    <!-- Issue-4 supplement: on mobile the whole control stack lives in the
         bottom sheet; the page keeps a single-row sticky toolbar (<=56px). -->
    <div class="m-toolbar" :class="{ 'm-toolbar--compressed': compressed }">
      <button
        type="button"
        class="m-search-toggle"
        :aria-expanded="searchOpen"
        :aria-label="t('deckBuilder.filters.searchLabel')"
        @click="toggleMobileSearch"
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M10.5 10.5 L14 14" stroke="currentColor" stroke-width="1.6" />
        </svg>
      </button>
      <input
        v-if="searchOpen"
        ref="mSearchInput"
        type="search"
        class="search-input m-search-input"
        :value="filters.query"
        :placeholder="t('deckBuilder.filters.searchPlaceholder')"
        :aria-label="t('deckBuilder.filters.searchLabel')"
        @input="patch({ query: ($event.target as HTMLInputElement).value })"
      />
      <button
        ref="triggerRef"
        type="button"
        class="m-filter-btn"
        :aria-expanded="sheetOpen"
        aria-controls="facet-sheet"
        :aria-label="t('deckBuilder.filters.openFilters')"
        @click="openSheet"
      >
        <span class="m-filter-label">{{ t('deckBuilder.filters.facets') }}</span>
        <span v-if="activeChips.length > 0" class="facet-count" aria-hidden="true">{{
          activeChips.length
        }}</span>
      </button>
      <span class="result-count m-count" aria-live="polite">{{
        t('deckBuilder.filters.resultCount', { n: cards.length })
      }}</span>
    </div>

    <!-- Issue-4: active conditions as removable chips; rendered ONLY when
         non-empty so the default control area costs zero extra rows. -->
    <div
      v-if="activeChips.length > 0"
      class="facet-chips"
      role="group"
      :aria-label="t('deckBuilder.filters.activeFilters')"
    >
      <button
        v-for="chip in activeChips"
        :key="chip.id"
        type="button"
        class="facet-chip"
        :data-chip="chip.id"
        :aria-label="t('deckBuilder.filters.removeChip', { label: chip.label })"
        @click="removeChip(chip)"
      >
        <span class="facet-chip-label">{{ chip.label }}</span>
        <span aria-hidden="true">×</span>
      </button>
      <button type="button" class="facet-clear" @click="clearFilters">
        {{ t('deckBuilder.filters.clearAll') }}
      </button>
    </div>

    <!-- One control stack, two homes: inline on desktop, teleported into the
         sheet body on mobile (single DOM instance => no duplicate ids). -->
    <Teleport to="#facet-sheet-body" :disabled="!isMobile" defer>
      <div class="controls-host">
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

        <!-- WP15 / r13 §3 A: the sort is a first-class typed index line, not a
             hidden native select. Eight modes as a radiogroup, stamped direction,
             red-ink status chip, persistence marginal note. Issue-4 supplement:
             first block in the sheet so sorting sits at the sheet top. -->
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

        <div class="facet-inline">
          <div
            v-for="group in facetGroups"
            :key="group.kind"
            class="facet-group"
            role="group"
            :aria-label="group.label"
          >
            <span class="facet-group-label" aria-hidden="true">{{ group.label }}</span>
            <button
              v-for="option in group.options"
              :key="option.value"
              type="button"
              role="checkbox"
              class="facet-option"
              :data-facet="`${group.kind}-${option.value}`"
              :aria-checked="filters[group.kind].includes(option.value)"
              @click="toggleFacet(group.kind, option.value)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <div
          class="brass-tabs cycle-tabs"
          role="tablist"
          :aria-label="t('deckBuilder.a11y.cycleTabs')"
        >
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
      </div>
    </Teleport>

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
        v-for="card in cards.slice(0, mountCount)"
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
          :labels="tileLabels"
        />
      </div>
    </div>

    <!-- Issue-4: mobile bottom sheet. Fixed overlay so it never steals the
         list's visible height (issue-2); focus-trapped dialog, Esc/backdrop
         close, focus returns to the trigger. -->
    <!-- always in the DOM (the Teleport target must exist before the teleport
         patches); hidden on desktop and whenever the sheet is closed -->
    <div v-show="isMobile && sheetOpen" class="facet-backdrop" @click.self="closeSheet">
      <div
        ref="sheetRef"
        id="facet-sheet"
        class="facet-sheet"
        role="dialog"
        aria-modal="true"
        :aria-label="t('deckBuilder.filters.facets')"
        @keydown="onSheetKey"
      >
        <header class="facet-sheet-head">
          <h3 class="facet-sheet-title">{{ t('deckBuilder.filters.facets') }}</h3>
          <button
            type="button"
            class="facet-sheet-close"
            :aria-label="t('deckBuilder.filters.closeFilters')"
            @click="closeSheet"
          >
            ×
          </button>
        </header>
        <!-- the single control stack teleports here on mobile -->
        <div id="facet-sheet-body" class="facet-sheet-body"></div>
        <div class="facet-sheet-foot">
          <button type="button" class="brass-secondary" @click="clearFilters">
            {{ t('deckBuilder.filters.clearAll') }}
          </button>
          <button type="button" class="brass-primary" @click="closeSheet">
            {{ t('deckBuilder.filters.done', { n: cards.length }) }}
          </button>
        </div>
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
  grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr));
  gap: 12px;
  /* stable gutter: the scrollbar must not appear only once the catalog is
     tall, or the reserved face box shifts between loading and ready (WP7) */
  overflow-y: scroll;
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
  grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr));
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
/* ── Issue-4 facet filters ─────────────────────────────────────────────── */
.facet-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  /* ISSUE-4-DESKTOP-CRUSH: flex item of the .collection column; without
     flex:none the fixed-height column shrinks it to a sub-pixel sliver */
  flex: none;
  /* rendered only when non-empty (issue-4 supplement): zero default rows */
  margin: 0 0 8px;
}
.facet-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  font-size: 12.5px;
  color: var(--ink);
  background: var(--paper-bright);
  border: 1px solid var(--ink);
  border-radius: 2px;
  cursor: pointer;
}
.facet-chip:hover {
  background: var(--stamp-oxide);
  color: var(--paper);
}
.facet-clear {
  padding: 3px 8px;
  font-size: 12.5px;
  color: var(--stamp-oxide);
  background: none;
  border: 1px dashed var(--stamp-oxide);
  border-radius: 2px;
  cursor: pointer;
}
.facet-bar {
  margin: 0 0 8px;
}
/* ── Issue-4 supplement: mobile single-row sticky toolbar ─────────────── */
.m-toolbar {
  display: none;
}
.controls-host {
  display: contents;
}
.facet-sheet-body .controls-host {
  display: block;
}
.facet-sheet-body .facet-group,
.facet-sheet-body .search-row,
.facet-sheet-body .filter-row,
.facet-sheet-body .sort-index,
.facet-sheet-body .cycle-tabs,
.facet-sheet-body .type-tabs,
.facet-sheet-body .slot-tabs,
.facet-sheet-body .pool-select {
  margin-bottom: 12px;
}
.facet-sheet-body .facet-option {
  padding: 8px 12px;
  font-size: 13.5px;
}
.facet-sheet-body .sort-mode {
  min-height: 36px;
}
.facet-sheet-body .cycle-tabs,
.facet-sheet-body .slot-tabs {
  flex-wrap: nowrap;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
}
.facet-sheet-body .cycle-tabs .brass-tab,
.facet-sheet-body .slot-tabs .brass-tab {
  flex: 0 0 auto;
  scroll-snap-align: start;
}
@media (max-width: 800px) {
  .collection-head {
    display: none;
  }
  .m-toolbar {
    position: sticky;
    top: 0;
    z-index: 40;
    display: flex;
    align-items: center;
    gap: 8px;
    /* fixed outer height in BOTH states: a sticky bar whose height changed
       with scroll would shift the flow and oscillate the scroll anchor */
    height: 48px;
    max-height: 56px;
    padding: 6px 8px;
    background: var(--paper);
    border-bottom: 1px solid var(--paper-rule);
  }
  .m-toolbar--compressed {
    padding: 4px 8px;
  }
  .m-toolbar--compressed .m-filter-label {
    display: none;
  }
  .m-search-toggle {
    flex: 0 0 auto;
    width: 36px;
    height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--ink);
    background: var(--paper-bright);
    border: 1px solid var(--ink);
    border-radius: 2px;
    cursor: pointer;
  }
  .m-search-input {
    flex: 1 1 auto;
    min-width: 0;
  }
  .m-filter-btn {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 6px 12px;
    font-size: 13px;
    color: var(--ink);
    background: var(--paper-bright);
    border: 1px solid var(--ink);
    border-radius: 2px;
    cursor: pointer;
  }
  .m-count {
    flex: 0 0 auto;
    margin-left: auto;
    font-size: 12.5px;
    white-space: nowrap;
  }
  .m-toolbar--compressed .m-count {
    font-size: 12px;
  }
}
.facet-trigger {
  display: none;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  font-size: 13px;
  color: var(--ink);
  background: var(--paper-bright);
  border: 1px solid var(--ink);
  border-radius: 2px;
  cursor: pointer;
}
.facet-count {
  min-width: 18px;
  padding: 0 5px;
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  color: var(--paper);
  background: var(--stamp-oxide);
  border-radius: 9px;
}
.facet-inline {
  /* single-row scroll-snap chip bar: the desktop grid must keep enough
     height for a full tile row (WP13 edge-hover geometry) */
  display: flex;
  flex-wrap: nowrap;
  /* ISSUE-4-DESKTOP-CRUSH: never let the .collection flex column shrink the
     facet bar to a sub-pixel sliver (was 0.6875px, groups unclickable) */
  flex: none;
  gap: 10px 16px;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  margin: 0 0 8px;
}
.facet-inline .facet-group {
  flex: 0 0 auto;
  scroll-snap-align: start;
}
.facet-inline .facet-option {
  flex: 0 0 auto;
}
.facet-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.facet-sheet-body .facet-inline {
  flex-wrap: wrap;
  overflow-x: visible;
}
.facet-sheet-body .facet-group {
  flex: 1 1 100%;
}
.facet-group-label {
  margin-right: 2px;
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-2);
}
.facet-option {
  padding: 3px 9px;
  font-size: 12.5px;
  color: var(--ink);
  background: var(--paper);
  border: 1px solid var(--paper-rule);
  border-radius: 2px;
  cursor: pointer;
}
.facet-option:hover {
  border-color: var(--ink);
}
.facet-option[aria-checked='true'] {
  color: var(--paper);
  background: var(--stamp-oxide);
  border-color: var(--stamp-oxide);
}
.facet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  background: rgb(0 0 0 / 0.45);
}
.facet-sheet {
  width: 100%;
  max-height: 70dvh;
  overflow-y: auto;
  padding: 14px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  background: var(--paper);
  border-top: 2px solid var(--ink);
  box-shadow: 0 -6px 18px rgb(0 0 0 / 0.3);
}
.facet-sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.facet-sheet-title {
  margin: 0;
  font-size: 15px;
  color: var(--ink);
}
.facet-sheet-close {
  width: 32px;
  height: 32px;
  font-size: 18px;
  color: var(--ink);
  background: var(--paper-bright);
  border: 1px solid var(--ink);
  border-radius: 2px;
  cursor: pointer;
}
.facet-group--sheet {
  margin-bottom: 12px;
}
.facet-group--sheet .facet-group-label {
  flex-basis: 100%;
  margin-bottom: 4px;
}
.facet-group--sheet .facet-option {
  padding: 7px 12px;
  font-size: 13.5px;
}
.facet-sheet-foot {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  margin-top: 6px;
}
@media (min-width: 801px) {
  .facet-backdrop {
    display: none;
  }
}
</style>
