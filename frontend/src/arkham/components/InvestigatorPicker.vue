<script lang="ts" setup>
/* Investigator selection grid (interaction-analysis §3.1 step ②, WP11).
 *
 * r9: the picker lists every printed version, and 25 groups share name AND
 * subname while parallel portraits are byte-identical to the original. So each
 * tile carries the version badge (investigatorVersion, one spelling), the
 * ever-present subname and faction shield, and a pack/code tooltip. Filters
 * (faction chips + cycle select) and search (name/subname/code/pack) compose
 * with AND. Unbuildable records (r11 S9 + the WP10 gap table) never appear.
 *
 * Portraits: committed same-origin 240w/480w avif thumbs (portraitThumb, the
 * manifest is the availability gate) with srcset negotiation; eager set is
 * computed from the viewport, not a hardcoded 12; skeleton grid keeps CLS at 0;
 * onerror walks thumb -> CDN portrait -> card face -> initial placeholder.
 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { cardImage, portraitImage, portraitThumb } from '@/arkham/cardImages'
import { useDbCardStore } from '@/stores/dbCards'
import { useCardStore } from '@/stores/cards'
import { useDeckBuilderStore } from '@/stores/deckBuilder'
import { buildCatalog, filterCatalog, defaultCatalogFilters } from '@/arkham/deckBuilderCatalog'
import { normalizeCardCode } from '@/arkham/deckRestrictions'
import { localizedInvestigatorName } from '@/arkham/investigatorName'
import {
  hasBadge,
  investigatorCycle,
  usesCardFaceArt,
  versionKind,
} from '@/arkham/investigatorVersion'
import { isBuildableInvestigator } from '@/arkham/deckDataSupplements'
import { cardImg } from '@/arkham/helpers'
import { investigatorCodes } from '@/arkham/investigatorPickerCache'
import FactionBadge from '@/arkham/components/FactionBadge.vue'
import DeckBuilderInfoPanel from '@/arkham/components/DeckBuilderInfoPanel.vue'
import DeckBuilderInfoSheet from '@/arkham/components/DeckBuilderInfoSheet.vue'
import cycles from '@/arkham/data/cycles.json'
import type { ArkhamDBCard } from '@/stores/dbCards'

const emit = defineEmits<{ select: [code: string]; close: [] }>()
/* WP17 ISSUE-6: the view keeps the picker mounted one frame past confirm;
   hidden collapses the backdrop without paying the unmount in the click task. */
const props = defineProps<{ hidden?: boolean }>()

const { t, te } = useI18n()
const db = useDbCardStore()

/* Session cache lives in investigatorPickerCache (one spelling, shared with
 * the builder's prewarm); a second open costs zero API round-trips. */
const codes = ref<string[]>([])
const loading = ref(true)
const failed = ref(false)
const query = ref('')
const faction = ref('all')
const cycle = ref<number | null>(null)
const gridEl = ref<HTMLElement | null>(null)
const searchEl = ref<HTMLInputElement | null>(null)
const eagerCount = ref(12)
const broken = ref<Record<string, number>>({})
/* Progressive mount (r9 §3.4: no long task >50ms on the first screen): painting
 * 105 tiles in one flush is a ~750ms main-thread block, and re-rendering the
 * whole grid per image load multiplied it. Tiles land in small rAF chunks; the
 * first screen is up within a few frames and the rest follows while idle. */
const renderedCount = ref(0)
/* issue 6: desktop hover/select side preview; mobile tap opens the dossier
   sheet with a confirm step instead of selecting immediately */
const previewCode = ref<string | null>(null)
/* WP18 P0: warm the catalog memo while the dossier sheet is open so the
   confirm click never rebuilds the 622-entry pool inside its own task. */
const warmCards = useCardStore()
const warmBuilder = useDeckBuilderStore()
watch(previewCode, (code) => {
  if (!code) return
  /* WP18 P0: own task -- the tap/hover dispatch never pays for the warm. */
  setTimeout(() => warmPool(code), 0)
})
function warmPool(code: string) {
  const inv = db.getDbCard(normalizeCardCode(code))
  const warm = buildCatalog(
    warmCards.cards,
    inv,
    (c) => db.getDbCard(normalizeCardCode(c)),
    warmBuilder.selections,
  )
  filterCatalog(warm, defaultCatalogFilters(), inv, warmBuilder.selections)
  /* WP18 P0: pre-compile the summary/deck message formats while the sheet is
     open so the confirm task never pays first-use i18n compilation. */
  for (const k of [
    'deckBuilder.summary.count',
    'deckBuilder.summary.need',
    'deckBuilder.summary.legal',
    'deckBuilder.summary.illegal',
    'deckBuilder.info.ability',
    'deckBuilder.info.rules',
    'deckBuilder.info.compliance',
    'deckBuilder.info.ok',
    'deckBuilder.info.allGood',
    'deckBuilder.deck.title',
    'deckBuilder.deck.empty',
  ]) {
    try {
      t(k, { n: 0 })
    } catch {
      /* key absent in this locale: nothing to warm */
    }
  }
}
const previewOpen = ref(false)
const isMobilePicker = ref(false)
let pickerMql: MediaQueryList | null = null
function onPickerMql() {
  isMobilePicker.value = pickerMql?.matches ?? false
}
function onTileHover(card: ArkhamDBCard) {
  if (!isMobilePicker.value) previewCode.value = card.code
}
function onTileClick(card: ArkhamDBCard) {
  if (isMobilePicker.value) {
    previewCode.value = card.code
    previewOpen.value = true
  } else {
    emit('select', card.code)
  }
}
function confirmPreview() {
  if (previewCode.value) emit('select', previewCode.value)
  previewOpen.value = false
}
const previewName = computed(() => {
  const c = previewCode.value ? db.getDbCard(previewCode.value) : null
  return localizedInvestigatorName(c?.name ?? c?.real_name ?? '')
})
onUnmounted(() => pickerMql?.removeEventListener('change', onPickerMql))
let chunkHandle = 0
function scheduleChunks(total: number) {
  cancelAnimationFrame(chunkHandle)
  renderedCount.value = Math.min(4, total)
  const step = () => {
    if (renderedCount.value >= total) return
    /* Small chunks until the first screen is up (long-task budget), then
     * bigger idle chunks so the full grid lands quickly. */
    const size = renderedCount.value < eagerCount.value ? 4 : 16
    renderedCount.value = Math.min(total, renderedCount.value + size)
    chunkHandle = requestAnimationFrame(step)
  }
  chunkHandle = requestAnimationFrame(step)
}
onUnmounted(() => cancelAnimationFrame(chunkHandle))

async function load() {
  loading.value = true
  failed.value = false
  try {
    codes.value = await investigatorCodes()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

/* WP18 P0: idle-prewarm the first pools so hover/click hit warm memos. */
async function idlePrewarm() {
  const codes = (await investigatorCodes()).slice(0, 6)
  let i = 0
  const step = () => {
    if (i >= codes.length) return
    warmPool(codes[i++])
    if (typeof requestIdleCallback !== 'undefined') requestIdleCallback(step, { timeout: 500 })
    else setTimeout(step, 0)
  }
  if (typeof requestIdleCallback !== 'undefined') requestIdleCallback(step, { timeout: 500 })
  else setTimeout(step, 0)
}
onMounted(async () => {
  void idlePrewarm()
  pickerMql = window.matchMedia('(max-width: 800px)')
  onPickerMql()
  pickerMql.addEventListener('change', onPickerMql)
  await load()
  await nextTick()
  measureEager()
  searchEl.value?.focus()
})

/* eager set = columns x rows visible in the scroll area (r9 §3.3 P0-A).
 * Coalesced into one rAF and free of forced per-tile layout: row height is
 * derived from the column width (3:4 art + two text rows), not measured. */
let measureHandle = 0
function measureEager() {
  cancelAnimationFrame(measureHandle)
  measureHandle = requestAnimationFrame(() => {
    const grid = gridEl.value
    if (!grid) return
    const cs = getComputedStyle(grid)
    const cols = cs.gridTemplateColumns.split(' ').filter(Boolean).length || 6
    const gap = 12
    const tileW = (grid.clientWidth - gap * (cols - 1) - 8) / cols
    const rowH = (tileW * 4) / 3 + 52
    const rows = Math.max(1, Math.ceil(grid.clientHeight / rowH))
    const next = Math.min(codes.value.length, cols * rows)
    if (next !== eagerCount.value) eagerCount.value = next
  })
}
onUnmounted(() => cancelAnimationFrame(measureHandle))

let resizeObserver: ResizeObserver | null = null
watch(gridEl, (el) => {
  resizeObserver?.disconnect()
  resizeObserver = null
  if (el && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => measureEager())
    resizeObserver.observe(el)
    measureEager()
  }
})
onUnmounted(() => resizeObserver?.disconnect())

const FACTIONS = ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral'] as const

const investigators = computed(() =>
  codes.value
    .map((code) => db.getDbCard(code))
    .filter(
      (card): card is ArkhamDBCard =>
        !!card && card.type_code === 'investigator' && isBuildableInvestigator(card.code),
    ),
)

const cycleOptions = computed(() => {
  const present = new Set<number>()
  for (const card of investigators.value) {
    const c = investigatorCycle(card)
    if (c !== null) present.add(c)
  }
  return [...present]
    .sort((a, b) => a - b)
    .map((n) => {
      const row = cycles.find((c) => c.cycle === n)
      const key = row ? `cardSetNames.cycles.${row.code}` : ''
      const label = row && key && te(key) ? t(key) : (row?.name ?? String(n))
      return { value: n, label }
    })
})

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return investigators.value.filter((card) => {
    if (faction.value !== 'all' && card.faction_code !== faction.value) return false
    if (cycle.value !== null && investigatorCycle(card) !== cycle.value) return false
    if (!q) return true
    const name = localizedInvestigatorName(card.real_name ?? card.name).toLowerCase()
    const subname = (card.subname ?? '').toLowerCase()
    const pack = (card.pack_name ?? '').toLowerCase()
    return (
      name.includes(q) ||
      (card.real_name ?? '').toLowerCase().includes(q) ||
      (card.name ?? '').toLowerCase().includes(q) ||
      card.code.includes(q) ||
      subname.includes(q) ||
      pack.includes(q)
    )
  })
})

const filtersActive = computed(
  () => query.value.trim() !== '' || faction.value !== 'all' || cycle.value !== null,
)

function clearFilters() {
  query.value = ''
  faction.value = 'all'
  cycle.value = null
}

function kindOf(card: ArkhamDBCard) {
  return versionKind(card)
}

function tooltip(card: ArkhamDBCard): string {
  const kind = kindOf(card)
  const pack = card.pack_name ?? card.pack_code ?? ''
  const note = kind === 'printed' ? '' : ` · ${t(`deckBuilder.investigator.versionNote.${kind}`)}`
  return `${pack} · ${card.code}${note}`
}

/* Image source chain: committed thumb -> CDN portrait (or the version's own
 * card face for parallel/alt art) -> card face -> initial placeholder. */
function imgFor(card: ArkhamDBCard): { src: string; srcSet?: string; sizes?: string } {
  const step = broken.value[card.code] ?? 0
  const faceArt = usesCardFaceArt(kindOf(card))
  const thumb = portraitThumb(card.code)
  if (step === 0 && thumb) return thumb
  if (faceArt) {
    /* parallel/alt portraits are byte-identical to the original: never fall
     * back to them, the version's own card face carries the distinct art. */
    if (step <= 1) return { src: cardImage(card.code) }
    return { src: '' }
  }
  if (step === 1) return { src: portraitImage(card.code) }
  if (step === 2) return { src: cardImage(card.code) }
  return { src: '' }
}

function onImgError(card: ArkhamDBCard) {
  broken.value = { ...broken.value, [card.code]: (broken.value[card.code] ?? 0) + 1 }
}

function onSearchKey(event: KeyboardEvent) {
  if (event.key !== 'ArrowDown') return
  const first = gridEl.value?.querySelector<HTMLElement>('.picker-card')
  if (first) {
    event.preventDefault()
    first.focus()
  }
}

/* Roving grid navigation + dialog focus trap (r9 §4 keyboard row). */
function onGridKey(event: KeyboardEvent) {
  const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End']
  if (!keys.includes(event.key)) return
  const tiles = Array.from(gridEl.value?.querySelectorAll<HTMLElement>('.picker-card') ?? [])
  const idx = tiles.indexOf(document.activeElement as HTMLElement)
  if (idx < 0) return
  event.preventDefault()
  const cs = getComputedStyle(gridEl.value as HTMLElement)
  const cols = cs.gridTemplateColumns.split(' ').filter(Boolean).length || 6
  let next = idx
  if (event.key === 'ArrowRight') next = idx + 1
  if (event.key === 'ArrowLeft') next = idx - 1
  if (event.key === 'ArrowDown') next = idx + cols
  if (event.key === 'ArrowUp') next = idx - cols
  if (event.key === 'Home') next = 0
  if (event.key === 'End') next = tiles.length - 1
  tiles[Math.max(0, Math.min(tiles.length - 1, next))]?.focus()
}

function onTrap(event: KeyboardEvent) {
  if (event.key !== 'Tab') return
  const root = (event.currentTarget as HTMLElement).querySelector('.picker')
  const focusables = Array.from(
    root?.querySelectorAll<HTMLElement>('input, select, button, [tabindex="0"]') ?? [],
  ).filter((el) => !el.hasAttribute('disabled'))
  if (focusables.length === 0) return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function onBackdrop(event: MouseEvent) {
  if (event.target === event.currentTarget) emit('close')
}

watch(
  filtered,
  (list) => {
    scheduleChunks(list.length)
    void nextTick(measureEager)
  },
  { immediate: true },
)
</script>

<template>
  <Teleport to="body">
    <div
      v-show="!props.hidden"
      class="picker-backdrop"
      @click="onBackdrop"
      @keydown.esc="emit('close')"
      @keydown="onTrap"
    >
      <div
        class="picker brass-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('deckBuilder.investigator.pickTitle')"
      >
        <header class="picker-head brass-panel-head">
          <h2 class="brass-panel-title">{{ t('deckBuilder.investigator.pickTitle') }}</h2>
          <button
            type="button"
            class="brass-close picker-close"
            :aria-label="t('deckBuilder.mobile.closeSheet')"
            @click="emit('close')"
          >
            ×
          </button>
        </header>

        <input
          ref="searchEl"
          v-model="query"
          type="search"
          class="picker-search"
          :placeholder="t('deckBuilder.investigator.searchPlaceholder')"
          :aria-label="t('deckBuilder.investigator.searchPlaceholder')"
          @keydown="onSearchKey"
        />

        <div class="picker-filters">
          <div
            class="faction-chips"
            role="radiogroup"
            :aria-label="t('deckBuilder.investigator.filterFaction')"
          >
            <button
              type="button"
              class="faction-chip"
              role="radio"
              :aria-checked="faction === 'all'"
              @click="faction = 'all'"
            >
              {{ t('deckBuilder.investigator.allFactions') }}
            </button>
            <button
              v-for="f in FACTIONS"
              :key="f"
              type="button"
              class="faction-chip"
              role="radio"
              :aria-checked="faction === f"
              @click="faction = f"
            >
              <FactionBadge :faction="f" size="chip" decorative />
              <span>{{ t(`classNames.${f}`) }}</span>
            </button>
          </div>
          <div class="picker-selects">
            <label class="picker-select-label">
              <span>{{ t('deckBuilder.investigator.filterCycle') }}</span>
              <select v-model.number="cycle" class="brass-select cycle-select">
                <option :value="null">{{ t('deckBuilder.investigator.allCycles') }}</option>
                <option v-for="opt in cycleOptions" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
            </label>
            <span class="picker-count" aria-live="polite">
              {{ t('deckBuilder.investigator.resultCount', { n: filtered.length }) }}
            </span>
            <button
              v-if="filtersActive"
              type="button"
              class="brass-secondary picker-clear"
              @click="clearFilters"
            >
              {{ t('deckBuilder.investigator.clearFilters') }}
            </button>
          </div>
        </div>

        <div v-if="loading" class="picker-grid skeleton-grid" aria-hidden="true">
          <div v-for="i in 12" :key="i" class="picker-skeleton"></div>
        </div>
        <div v-else-if="failed" class="picker-status">
          <p>{{ t('deckBuilder.investigator.loadFailed') }}</p>
          <button type="button" class="brass-secondary" @click="load">
            {{ t('deckBuilder.investigator.retry') }}
          </button>
        </div>
        <p v-else-if="filtered.length === 0" class="picker-status">
          {{ t('deckBuilder.investigator.empty') }}
        </p>

        <div v-else class="picker-body">
          <aside v-if="previewCode && !isMobilePicker" class="picker-preview">
            <DeckBuilderInfoPanel :code="previewCode" />
          </aside>
          <div ref="gridEl" class="picker-grid" @keydown="onGridKey">
            <button
              v-for="(card, i) in filtered.slice(0, renderedCount)"
              :key="card.code"
              type="button"
              class="picker-card"
              :data-code="card.code"
              :title="tooltip(card)"
              :aria-label="`${localizedInvestigatorName(card.real_name ?? card.name)}${
                hasBadge(kindOf(card))
                  ? ' · ' + t(`deckBuilder.investigator.version.${kindOf(card)}`)
                  : ''
              }`"
              @click="onTileClick(card)"
              @mouseenter="onTileHover(card)"
              @focus="onTileHover(card)"
            >
              <span class="picker-art">
                <span
                  v-if="hasBadge(kindOf(card))"
                  class="picker-version"
                  :class="`picker-version--${kindOf(card)}`"
                >
                  {{ t(`deckBuilder.investigator.version.${kindOf(card)}`) }}
                </span>
                <img
                  v-if="imgFor(card).src"
                  class="picker-portrait"
                  :src="imgFor(card).src"
                  :srcset="imgFor(card).srcSet"
                  :sizes="imgFor(card).sizes"
                  :alt="localizedInvestigatorName(card.real_name ?? card.name)"
                  :loading="i < eagerCount ? 'eager' : 'lazy'"
                  :fetchpriority="i < 6 ? 'high' : undefined"
                  decoding="async"
                  @error="onImgError(card)"
                />
                <span v-else class="picker-initial" aria-hidden="true">
                  {{ localizedInvestigatorName(card.real_name ?? card.name).slice(0, 1) }}
                </span>
                <span class="picker-faction">
                  <FactionBadge :faction="card.faction_code" size="sm" decorative />
                </span>
              </span>
              <span class="picker-name">{{
                localizedInvestigatorName(card.real_name ?? card.name)
              }}</span>
              <span class="picker-subname" :title="card.subname ?? ''">{{ card.subname }}</span>
            </button>
          </div>
        </div>
      </div>
      <DeckBuilderInfoSheet
        :open="isMobilePicker && previewOpen"
        :title="previewName"
        :face="previewCode ? cardImg(previewCode) : null"
        :face-alt="previewName"
        :confirm-label="t('deckBuilder.info.confirm')"
        @close="previewOpen = false"
        @confirm="confirmPreview"
      >
        <DeckBuilderInfoPanel :code="previewCode" compact-head />
      </DeckBuilderInfoSheet>
    </div>
  </Teleport>
</template>

<style scoped>
.picker-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--surface-deep) 78%, transparent);
  padding: 16px;
}

.picker {
  width: min(920px, 100%);
  /* Fixed dialog height: the backdrop centers the dialog, so a shorter
   * loading state would move the grid when the tiles land (CLS). */
  height: 86vh;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55);
}

.picker-search {
  height: var(--control-h);
  background: var(--surface-field);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--parchment);
  font-size: 14px;
  padding: 0 10px;
}
.picker-search::placeholder {
  color: var(--warm-dim);
}

.picker-filters {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.faction-chips {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: thin;
  padding-bottom: 2px;
}
.faction-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  height: 26px;
  padding: 0 9px;
  background: var(--surface-tab);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--parchment-dim);
  font-size: 12px;
  cursor: pointer;
}
.faction-chip[aria-checked='true'] {
  background: var(--surface-tab-on);
  border-color: var(--brass-step);
  color: var(--parchment);
}
.picker-selects {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.picker-select-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--warm-muted);
  font-size: 12px;
}
.picker-count {
  color: var(--warm-muted);
  font-size: 12px;
}
.picker-clear {
  height: 26px;
  padding: 0 10px;
  font-size: 12px;
}

.picker-status {
  color: var(--warm-muted);
  font-size: 14px;
  text-align: center;
  padding: 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.picker-body {
  display: flex;
  gap: 12px;
  min-height: 0;
  flex: 1;
}
.picker-preview {
  width: 250px;
  flex: none;
  overflow-y: auto;
  border-left: 1px solid var(--brass-border);
  padding-left: 12px;
}
.picker:has(.picker-preview) {
  width: min(1080px, 94vw);
}
@media (max-width: 800px) {
  .picker-preview {
    display: none;
  }
}
.picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  /* Row tracks must size to content, not share the dialog's leftover free
   * space: with `auto` rows the maximize-tracks step spreads the definite
   * grid height over every row, collapsing 51 rows to their min-content
   * floor (~32px) and shrinking the flex-column tiles to slivers on phones. */
  grid-auto-rows: max-content;
  gap: 12px;
  flex: 1;
  min-height: 0;
  align-content: start;
  overflow-y: auto;
  padding: 4px;
  scrollbar-width: thin;
  scrollbar-color: var(--brass-scroll) transparent;
}

/* Skeleton mirrors the grid exactly (same columns/aspect) so loading->grid
 * cannot shift layout: CLS 0 (r9 §3.4). */
.picker-skeleton {
  aspect-ratio: 3 / 4;
  border-radius: 2px;
  background: color-mix(in srgb, var(--surface-tab) 70%, var(--surface-deep));
  animation: picker-pulse 1.2s ease-in-out infinite;
}
@keyframes picker-pulse {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 0.9;
  }
}

.picker-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 6px;
  cursor: pointer;
  content-visibility: auto;
  contain-intrinsic-size: 137px 200px;
  transition:
    border-color 120ms ease-out,
    background-color 120ms ease-out;
}
.picker-card:hover,
.picker-card:focus-visible {
  border-color: var(--brass-rule);
  background: var(--surface-tab-on);
}
.picker-art {
  position: relative;
  display: block;
  aspect-ratio: 3 / 4;
  border-radius: 2px;
  overflow: hidden;
  background: var(--surface-tab);
}
.picker-portrait {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: top;
}
.picker-initial {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--warm-muted);
  font-family: var(--font-display);
  font-size: 34px;
}
.picker-version {
  position: absolute;
  top: 4px;
  left: 4px;
  z-index: 1;
  padding: 1px 5px;
  border: 1px solid var(--brass-step);
  border-radius: 2px;
  background: color-mix(in srgb, var(--surface-deep) 82%, transparent);
  color: var(--brass-step);
  font-size: 12px;
  line-height: 1.4;
  letter-spacing: 0.04em;
}
.picker-faction {
  position: absolute;
  right: 4px;
  bottom: 4px;
  z-index: 1;
}
.picker-name {
  color: var(--parchment-dim);
  font-size: 12.5px;
  line-height: 1.3;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.picker-card:hover .picker-name {
  color: var(--parchment);
}
.picker-subname {
  color: var(--warm-dim);
  font-size: 12px;
  line-height: 1.3;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 800px) {
  .picker-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .picker-selects {
    flex-direction: column;
    align-items: stretch;
  }
  .picker-select-label {
    justify-content: space-between;
  }
  .cycle-select {
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .picker-card {
    transition-duration: 0.01s;
  }
  .picker-skeleton {
    animation: none;
  }
}
</style>
