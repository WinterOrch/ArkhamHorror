<script lang="ts" setup>
/* The deckbuilder page (Phase 3, interaction-analysis §3 / visual-analysis §4).
 * Three columns at >=1024 (investigator / collection / deck); the deck becomes a
 * right drawer on tablet and a bottom sheet on mobile (<=800), where the
 * investigator collapses to a summary bar and a SegmentedToggle switches
 * collection/deck. The page owns data loading, the shared filter state, the
 * card-detail modal, the investigator picker, the library drawer and the
 * document-level CardOverlay; the panels own their own editing actions. */
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useCardStore } from '@/stores/cards'
import { useDbCardStore } from '@/stores/dbCards'
import { useDeckBuilderStore } from '@/stores/deckBuilder'
import DeckBuilderInfoPanel from '@/arkham/components/DeckBuilderInfoPanel.vue'
import DeckBuilderInfoSheet from '@/arkham/components/DeckBuilderInfoSheet.vue'
import { complianceBadge } from '@/arkham/deckBuilderInfo'
import { useUserStore } from '@/stores/user'
import { loadCampaignMessages } from '@/locales/campaigns'
import { fetchDeck } from '@/arkham/api'
import { normalizeCardCode } from '@/arkham/deckRestrictions'
import { maxCopies, type CardLookup } from '@/arkham/deckBuilderRules'
import { isTypingTarget, cardImg } from '@/arkham/helpers'
import { IsMobile } from '@/arkham/isMobile'
import { portraitImage } from '@/arkham/cardImages'
import { localizedInvestigatorName } from '@/arkham/investigatorName'
import {
  buildCatalog,
  filterCatalog,
  defaultCatalogFilters,
  type CatalogCard,
  type CatalogFilters,
} from '@/arkham/deckBuilderCatalog'
import type { CardDef } from '@/arkham/types/CardDef'
import DeckBuilderInvestigator from '@/arkham/components/DeckBuilderInvestigator.vue'
import DeckBuilderCollection from '@/arkham/components/DeckBuilderCollection.vue'
import DeckBuilderDeck from '@/arkham/components/DeckBuilderDeck.vue'
import DeckBuilderLibrary from '@/arkham/components/DeckBuilderLibrary.vue'
import InvestigatorPicker from '@/arkham/components/InvestigatorPicker.vue'
import { prewarmInvestigatorPicker } from '@/arkham/investigatorPickerCache'
import CardDetailsModal from '@/arkham/components/CardDetailsModal.vue'
import CardOverlay from '@/arkham/components/CardOverlay.vue'
import FactionBadge from '@/arkham/components/FactionBadge.vue'
import StatPip from '@/arkham/components/StatPip.vue'
import SegmentedToggle from '@/components/SegmentedToggle.vue'
import Prompt from '@/components/Prompt.vue'
import { useToast } from '@/toasts'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()

const cards = useCardStore()
const db = useDbCardStore()
const builder = useDeckBuilderStore()

/* WP15 / r14 §4.1: aging strength is a per-user preference (subtle .32 /
 * medium .6 default / heavy 1), stored beside the account like the language
 * and sort keys. The CSS clamp under prefers-contrast: more wins over it. */
const AGING_LEVELS = ['subtle', 'medium', 'heavy'] as const
type AgingLevel = (typeof AGING_LEVELS)[number]
const agingKey = () => `deckBuilder.aging.${useUserStore().currentUser?.username ?? 'anon'}`
const aging = ref<AgingLevel>('medium')
function setAging(level: AgingLevel) {
  aging.value = level
  try {
    localStorage.setItem(agingKey(), level)
  } catch {
    /* storage unavailable: the level still applies for the session */
  }
}
function hydrateAging() {
  try {
    const saved = localStorage.getItem(agingKey())
    if (saved === 'subtle' || saved === 'medium' || saved === 'heavy') aging.value = saved
  } catch {
    /* keep the medium default */
  }
}
const { isMobile } = IsMobile()

const ready = ref(false)
const cardsFailed = ref(false)
const filters = ref<CatalogFilters>(defaultCatalogFilters())

const pickerOpen = ref(false)
/* WP17 ISSUE-6: keep the picker mounted for one frame after confirm so its
   102-card unmount does not share the click task with the catalog build. */
const pickerMounted = ref(false)
function closePicker() {
  pickerOpen.value = false
  lingerPicker()
}

function lingerPicker() {
  requestAnimationFrame(() => setTimeout(() => (pickerMounted.value = false), 0))
}
const libraryOpen = ref(false)
const investigatorDrawerOpen = ref(false)
/* issue 6: mobile persistent compliance badge + expandable dossier sheet */
const infoSheetOpen = ref(false)
const infoBadge = computed(() =>
  complianceBadge(builder.counts, builder.targetSize, builder.legality, (k, p) => t(k, p)),
)
const deckDrawerOpen = ref(false)
const mobileView = ref<'collection' | 'deck'>('collection')
const selectedCard = ref<CardDef | null>(null)
const pendingDeckId = ref<string | null>(null)
/* Leaving the page or switching investigator discards a dirty build, so both
 * confirm first (interaction §3.1/§3.6, Prompt.vue). The leave guard cancels
 * the navigation and remembers the target; confirming replays it. `let` rather
 * than state: the replayed navigation must pass the guard exactly once. */
const pendingLeave = ref<string | null>(null)
const pendingSwitch = ref<string | null>(null)
let leaveConfirmed = false

onBeforeRouteLeave((to) => {
  if (builder.dirty && !leaveConfirmed) {
    pendingLeave.value = to.fullPath
    return false
  }
})

function confirmLeave() {
  const target = pendingLeave.value
  pendingLeave.value = null
  leaveConfirmed = true
  if (target) router.push(target)
}

const collectionRef = ref<InstanceType<typeof DeckBuilderCollection> | null>(null)

/* <=1023 the deck leaves the grid for an overlay (right drawer on tablet,
 * bottom sheet on mobile). One spelling for the breakpoint the CSS also uses. */
const narrowMq = window.matchMedia('(max-width: 1023px)')
const isNarrow = ref(narrowMq.matches)
function onNarrowChange(e: MediaQueryListEvent) {
  isNarrow.value = e.matches
}
narrowMq.addEventListener?.('change', onNarrowChange)

const lookup: CardLookup = (code) => db.getDbCard(normalizeCardCode(code))

const investigator = computed(() =>
  builder.investigatorCode ? db.getDbCard(builder.investigatorCode) : null,
)

const defByCode = computed(() => {
  const map = new Map<string, CardDef>()
  for (const def of cards.cards) map.set(normalizeCardCode(def.art), def)
  return map
})

const catalog = computed(() =>
  buildCatalog(cards.cards, investigator.value, lookup, builder.selections),
)
const filteredCards = computed(() =>
  filterCatalog(catalog.value, filters.value, investigator.value, builder.selections),
)
/* WP18 P0: the grid receives the pool one task later, so the confirm dispatch
   never pays for facet counts + tile mount in the same longtask. */
const gridCards = ref<CatalogCard[]>([])
let gridInvestigator: string | null = null
watch(
  filteredCards,
  (v) => {
    const code = builder.investigatorCode
    if (code === gridInvestigator) {
      /* filter/sort/search changes stay synchronous (WP9 persistence pins) */
      gridCards.value = v
      return
    }
    gridInvestigator = code
    /* WP18c F2: feed the grid inside the apply task's own flush (the watch is
       pre-flush, so this lands in the same task as applyInvestigator) instead
       of paying two extra task hops (setTimeout + rAF) before the first bag. */
    gridCards.value = v
  },
  { immediate: true },
)

const countByArt = computed(() => {
  const counts: Record<string, number> = {}
  for (const [code, count] of Object.entries(builder.slots)) {
    counts[normalizeCardCode(code)] = (counts[normalizeCardCode(code)] ?? 0) + count
  }
  return counts
})

const cardsLoading = computed(() => !cards.loaded && !cardsFailed.value)
const dbFailed = computed(() => db.failedLangs.has(localStorage.getItem('language') || 'en'))

const investigatorName = computed(() =>
  investigator.value
    ? localizedInvestigatorName(investigator.value.real_name ?? investigator.value.name)
    : '',
)

const target = computed(() => builder.targetSize)

/* The deck panel sits inline in the grid only on wide desktop; elsewhere it is
 * an overlay the floating counter button (or the mobile toggle) opens. */
const deckInline = computed(() => !isNarrow.value)
const deckOverlayOpen = computed(() =>
  isMobile.value ? mobileView.value === 'deck' : deckDrawerOpen.value,
)

const mobileOptions = computed(() => [
  { value: 'collection' as const, label: t('deckBuilder.tabs.collection') },
  { value: 'deck' as const, label: t('deckBuilder.tabs.deck'), count: builder.counts.total },
])

function openDetails(card: CatalogCard | CardDef) {
  selectedCard.value = 'def' in card ? card.def : card
}

/* WP10 item 4: the investigator's own engine def (read-only details, back-face
 * deckbuilding rules included). Bonded faces without an engine def fall back
 * to nothing rather than inventing a card. */
const investigatorDef = computed(() => {
  const code = investigator.value?.code.replace(/^c/, '')
  if (!code) return null
  return cards.cards.find((c) => c.art === code && c.cardType === 'InvestigatorType') ?? null
})
function openInvestigatorDetails() {
  if (investigatorDef.value) openDetails(investigatorDef.value)
}

const detailsIndex = computed(() =>
  selectedCard.value
    ? filteredCards.value.findIndex((c) => c.def.art === selectedCard.value!.art)
    : -1,
)
const hasPrev = computed(() => detailsIndex.value > 0)
const hasNext = computed(
  () => detailsIndex.value >= 0 && detailsIndex.value < filteredCards.value.length - 1,
)
function stepDetails(delta: number) {
  const next = filteredCards.value[detailsIndex.value + delta]
  if (next) selectedCard.value = next.def
}

function chooseInvestigator(code: string) {
  performance.mark('wp17:choose:start')
  pickerOpen.value = false
  lingerPicker()
  investigatorDrawerOpen.value = false
  if (builder.dirty && builder.investigatorCode && builder.investigatorCode !== code) {
    pendingSwitch.value = code
    return
  }
  /* WP18 P0: own task -- the click dispatch only closes the picker/sheet. */
  setTimeout(() => {
    applyInvestigator(code)
    performance.mark('wp17:choose:end')
    performance.measure('wp17:choose', 'wp17:choose:start', 'wp17:choose:end')
  }, 0)
}

function applyInvestigator(code: string) {
  builder.startBuild(code)
  filters.value = { ...defaultCatalogFilters(), buildableOnly: filters.value.buildableOnly }
}

/* F-WP8-NAV: a mounted hash change of ?investigator= used to be ignored (only
 * cold loads applied it). Route through the same dirty-confirm switch path as
 * the picker so an edited build is never silently discarded. */
watch(
  () => route.query.investigator,
  (next) => {
    if (typeof next !== 'string' || !next) return
    const code = normalizeCardCode(next)
    if (code === builder.investigatorCode) return
    chooseInvestigator(code)
  },
)

function confirmSwitch() {
  const code = pendingSwitch.value
  pendingSwitch.value = null
  if (code) applyInvestigator(code)
}

async function loadDeck(deckId: string) {
  try {
    const deck = await fetchDeck(deckId)
    builder.loadFromDeck(deck)
    libraryOpen.value = false
  } catch {
    toast.error(t('deckBuilder.deck.loadFailed'), { timeout: 8000 })
  }
}

function onLibraryLoad(deck: { id: string }) {
  // Replacing a dirty build is deliberate: confirm first (interaction §3.6).
  if (builder.dirty) {
    pendingDeckId.value = deck.id
    return
  }
  loadDeck(deck.id)
}

function confirmLoad() {
  const id = pendingDeckId.value
  pendingDeckId.value = null
  if (id) loadDeck(id)
}

function addMax(code: string) {
  const card = builder.lookupCard(code)
  if (card) builder.setCount(code, maxCopies(card))
}

/* R3 §7.2: one polite live region for the whole collection, fed by wrappers
 * around the store calls so announcements reflect the executed count. */
const collectionStatus = ref('')

function liveName(code: string): string {
  return builder.lookupCard(code)?.name ?? code
}

function onCollectionAdd(code: string) {
  const before = countByArt.value[code] ?? 0
  builder.addCard(code)
  const after = countByArt.value[code] ?? 0
  const card = builder.lookupCard(code)
  if (after > before) {
    collectionStatus.value = t('deckBuilder.a11y.addedLive', {
      name: liveName(code),
      n: after,
      m: card ? maxCopies(card) : 2,
    })
  } else {
    collectionStatus.value = t('deckBuilder.a11y.atLimitLive', { name: liveName(code) })
  }
}

function onCollectionRemove(code: string) {
  const before = countByArt.value[code] ?? 0
  builder.removeCard(code)
  const after = countByArt.value[code] ?? 0
  if (after < before) {
    collectionStatus.value = t('deckBuilder.a11y.removedLive', { name: liveName(code) })
  }
}

function onCollectionAtLimit(code: string) {
  collectionStatus.value = t('deckBuilder.a11y.atLimitLive', { name: liveName(code) })
}

function openDeckOverlay() {
  if (isMobile.value) mobileView.value = 'deck'
  else deckDrawerOpen.value = true
}

function closeDeckOverlay() {
  if (isMobile.value) mobileView.value = 'collection'
  else deckDrawerOpen.value = false
}

async function retryCards() {
  await cards.fetchCards()
  cardsFailed.value = !cards.loaded
}

/* S2 (R5): retry the localized card fetch for the active language. */
function retryDb() {
  void db.retryLanguage(localStorage.getItem('language') || 'en')
}

function closeTopOverlay(): boolean {
  if (selectedCard.value) {
    selectedCard.value = null
    return true
  }
  if (pickerOpen.value) {
    pickerOpen.value = false
    return true
  }
  if (libraryOpen.value) {
    libraryOpen.value = false
    return true
  }
  if (investigatorDrawerOpen.value) {
    investigatorDrawerOpen.value = false
    return true
  }
  if (isMobile.value && mobileView.value === 'deck') {
    mobileView.value = 'collection'
    return true
  }
  if (deckDrawerOpen.value) {
    deckDrawerOpen.value = false
    return true
  }
  return false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (closeTopOverlay()) event.preventDefault()
    return
  }
  if (isTypingTarget(event.target)) return
  if (event.key === '/') {
    event.preventDefault()
    if (isMobile.value) mobileView.value = 'collection'
    collectionRef.value?.focusSearch()
  }
}

/* WP17 ISSUE-6: scope class instead of html:has(.deckbuilder). :has() on the
   root invalidates document-wide style on EVERY DOM mutation (profiled:
   UpdateLayoutTree 11s across the chunked mount); a plain class keeps the
   same blast radius (builder + its teleports) with subtree-only recalc.
   DEVIATION-WP17-SCOPE supersedes WP13-SELECTOR. */
onMounted(() => document.documentElement.classList.add('dk-scope'))
onBeforeUnmount(() => document.documentElement.classList.remove('dk-scope'))
onMounted(async () => {
  hydrateAging()
  window.addEventListener('keydown', onKeydown)
  await loadCampaignMessages('deckBuilder')
  await cards.fetchCards()
  if (!cards.loaded) cardsFailed.value = true
  /* The localized data must be in before startBuild: the locked signatures
   * and random-weakness placeholders are read from deck_requirements at
   * build start (interaction §3.3), and a fire-and-forget init left the
   * first cold load with an empty locked group. initDbCards records failures
   * in failedLangs rather than rejecting, so awaiting it is safe. */
  await db.initDbCards()

  const deckId = typeof route.query.deck === 'string' ? route.query.deck : null
  const investigatorCode =
    typeof route.query.investigator === 'string' ? route.query.investigator : null
  if (deckId) {
    await loadDeck(deckId)
  } else if (investigatorCode) {
    builder.startBuild(investigatorCode)
  } else if (!builder.investigatorCode) {
    pickerMounted.value = true
    pickerOpen.value = true
  }
  ready.value = true
  /* WP11 (r9 §3.3 P1): warm the picker's code list + first-screen thumbs while
   * the user reads the page, so opening it finds everything already in cache. */
  const idle: (cb: () => void) => void =
    typeof window.requestIdleCallback === 'function'
      ? (cb) => window.requestIdleCallback(cb, { timeout: 2000 })
      : (cb) => window.setTimeout(cb, 200)
  idle(() => void prewarmInvestigatorPicker(12))
})

/* Hover/focus on the change button is explicit intent (r9 §3.3 P1): warm before
 * the click lands. Delegated so both desktop and mobile mounts share it. */
let prewarmed = false
function onPrewarmIntent(event: Event) {
  if (prewarmed) return
  const target = event.target as HTMLElement | null
  if (!target?.closest('.change-btn, .no-investigator .brass-primary')) return
  prewarmed = true
  void prewarmInvestigatorPicker(18)
}

function openPicker() {
  void prewarmInvestigatorPicker(18)
  pickerMounted.value = true
  pickerOpen.value = true
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  narrowMq.removeEventListener?.('change', onNarrowChange)
})

watch(
  () => builder.investigatorCode,
  (code) => {
    if (code) pickerOpen.value = false
  },
)
</script>

<template>
  <div
    class="deckbuilder"
    :class="{ 'deckbuilder--mobile': isMobile }"
    :data-aging="aging"
    @pointerover="onPrewarmIntent"
    @focusin="onPrewarmIntent"
  >
    <!-- WP15: the aging strength marginal row (per-user, r14 §4.1) -->
    <div class="aging-row" role="radiogroup" :aria-label="t('deckBuilder.aging.label')">
      <span class="aging-label" aria-hidden="true">{{ t('deckBuilder.aging.label') }} AGING</span>
      <button
        v-for="level in AGING_LEVELS"
        :key="level"
        type="button"
        role="radio"
        class="aging-option"
        :data-aging-level="level"
        :aria-checked="aging === level"
        @click="setAging(level)"
      >
        {{ t(`deckBuilder.aging.${level}`) }}
      </button>
    </div>
    <p v-if="dbFailed" class="db-notice" role="status">
      {{ t('deckBuilder.states.dbFailed') }}
      <button type="button" class="brass-secondary db-notice-retry" @click="retryDb">
        {{ t('deckBuilder.states.dbFailedRetry') }}
      </button>
    </p>

    <div v-if="cardsFailed" class="cards-failed brass-panel" role="alert">
      <p>{{ t('deckBuilder.states.cardsFailed') }}</p>
      <button type="button" class="brass-secondary" @click="retryCards">
        {{ t('deckBuilder.states.cardsRetry') }}
      </button>
    </div>

    <!-- Mobile investigator summary bar -->
    <header v-if="isMobile && investigator" class="summary-bar">
      <img
        class="summary-portrait"
        :src="portraitImage(investigator.code)"
        :alt="investigatorName"
        :data-image-id="`c${investigator.code.replace(/^c/, '')}`"
        role="button"
        tabindex="0"
        :aria-label="t('deckBuilder.investigator.openDetails')"
        @click="openInvestigatorDetails"
        @keydown.enter="openInvestigatorDetails"
      />
      <div class="summary-main">
        <span class="summary-name-row">
          <FactionBadge :faction="investigator.faction_code ?? 'neutral'" size="sm" decorative />
          <span class="summary-name">{{ investigatorName }}</span>
        </span>
        <span
          class="summary-compliance"
          :class="{ 'summary-compliance--bad': !infoBadge.ok }"
          aria-live="polite"
          :title="infoBadge.first ?? t('deckBuilder.info.allGood')"
        >
          {{ infoBadge.total }}/{{ infoBadge.target }}
          <template v-if="!infoBadge.ok">
            ·
            {{ infoBadge.first ?? t('deckBuilder.info.issues', { n: infoBadge.issues }) }}</template
          >
        </span>
      </div>
      <button
        type="button"
        class="brass-secondary summary-info"
        :aria-label="t('deckBuilder.info.expand')"
        :aria-expanded="infoSheetOpen"
        @click="infoSheetOpen = true"
      >
        ⓘ
      </button>
      <!-- WP18d F3: the header change button opens the picker in ONE click.
           The old two-step path (drawer -> its change button) raced the drawer
           entrance transition: an immediate second tap landed on the overlay
           and self-closed it, so the picker never appeared. The investigator
           settings drawer keeps its own affordance beside the dossier button. -->
      <button type="button" class="brass-secondary summary-change" @click="openPicker">
        {{ t('deckBuilder.investigator.change') }}
      </button>
      <button
        type="button"
        class="summary-settings"
        :aria-label="t('deckBuilder.investigator.title')"
        :title="t('deckBuilder.investigator.title')"
        @click="investigatorDrawerOpen = true"
      >
        ⚙
      </button>
      <!-- R2 §5: all six plates on one full-width row under the name row,
           indented past the portrait; six pips cannot fit beside the
           change button at 390px. -->
      <span class="summary-stats">
        <StatPip kind="willpower" :value="investigator.skill_willpower" compact />
        <StatPip kind="intellect" :value="investigator.skill_intellect" compact />
        <StatPip kind="combat" :value="investigator.skill_combat" compact />
        <StatPip kind="agility" :value="investigator.skill_agility" compact />
        <StatPip kind="health" :value="investigator.health" compact />
        <StatPip kind="sanity" :value="investigator.sanity" compact />
      </span>
    </header>

    <!-- issue 6: mobile dossier sheet (same body as the desktop panel) -->
    <DeckBuilderInfoSheet
      :open="isMobile && infoSheetOpen && !!investigator"
      :title="investigator?.name ?? t('deckBuilder.info.title')"
      @close="infoSheetOpen = false"
      :face="investigator ? cardImg(investigator.code) : null"
      :face-alt="investigator?.name"
    >
      <DeckBuilderInfoPanel :code="investigator?.code ?? null" compact-head />
    </DeckBuilderInfoSheet>

    <SegmentedToggle
      v-if="isMobile"
      class="mobile-toggle"
      :model-value="mobileView"
      :options="mobileOptions"
      :label="t('deckBuilder.title')"
      @update:model-value="mobileView = $event"
    />

    <p class="sr-only" role="status" aria-live="polite">{{ collectionStatus }}</p>

    <div class="columns" :class="{ 'columns--narrow': isNarrow && !isMobile }">
      <DeckBuilderInvestigator
        v-if="!isMobile"
        class="col-left"
        :investigator="investigator"
        :filters="filters"
        :selections="builder.selections"
        :deck-slots="builder.slots"
        @change-investigator="openPicker"
        @update:filters="filters = $event"
        @update:selections="builder.applySelections($event)"
        @details="openInvestigatorDetails"
      />

      <DeckBuilderCollection
        ref="collectionRef"
        class="col-middle"
        :cards="gridCards"
        :filters="filters"
        :loading="cardsLoading || !ready"
        :counts="countByArt"
        :unresolved="!!builder.investigatorCode && !investigator"
        @add="onCollectionAdd"
        @remove="onCollectionRemove"
        @add-max="addMax"
        @remove-all="(code) => builder.setCount(code, 0)"
        @details="openDetails"
        @at-limit="onCollectionAtLimit"
        @update:filters="filters = $event"
      />

      <DeckBuilderDeck
        v-if="deckInline"
        class="col-right"
        :investigator="investigator"
        :def-by-code="defByCode"
        :lookup="lookup"
        :target="target"
        @open-library="libraryOpen = true"
        @open-details="openDetails"
      />
    </div>

    <!-- Floating deck counter (tablet/mobile): opens the deck overlay -->
    <button
      v-if="isNarrow && investigator"
      type="button"
      class="deck-fab"
      :aria-label="t('deckBuilder.a11y.counterLive', { n: builder.counts.total, target })"
      @click="openDeckOverlay"
    >
      <span class="fab-count">{{ builder.counts.total }}/{{ target }}</span>
      <span class="fab-label">{{ t('deckBuilder.tabs.deck') }}</span>
    </button>

    <!-- Deck overlay: right drawer on tablet, bottom sheet on mobile -->
    <Teleport to="body">
      <div
        v-if="!deckInline && deckOverlayOpen"
        class="deck-overlay"
        :class="{ 'deck-overlay--sheet': isMobile }"
        @click.self="closeDeckOverlay"
      >
        <div class="deck-overlay-inner" :class="{ 'deck-overlay-inner--sheet': isMobile }">
          <DeckBuilderDeck
            :investigator="investigator"
            :target="target"
            :def-by-code="defByCode"
            :lookup="lookup"
            @open-library="libraryOpen = true"
            @open-details="openDetails"
          >
            <!-- F5 (R1): close lives in-flow in the panel head, never an
                 absolute corner sticker outside the content grid. -->
            <template #head-action>
              <button
                type="button"
                class="brass-close deck-overlay-close"
                :aria-label="t('deckBuilder.mobile.closeSheet')"
                @click="closeDeckOverlay"
              >
                ×
              </button>
            </template>
          </DeckBuilderDeck>
        </div>
      </div>
    </Teleport>

    <!-- Mobile investigator drawer -->
    <Teleport to="body">
      <div
        v-if="isMobile && investigatorDrawerOpen"
        class="inv-overlay"
        @click.self="investigatorDrawerOpen = false"
      >
        <div class="inv-overlay-inner">
          <div class="brass-panel-head inv-drawer-head">
            <h2 class="brass-panel-title">{{ t('deckBuilder.investigator.title') }}</h2>
            <button
              type="button"
              class="brass-close deck-overlay-close"
              :aria-label="t('deckBuilder.mobile.closeSheet')"
              @click="investigatorDrawerOpen = false"
            >
              ×
            </button>
          </div>
          <DeckBuilderInvestigator
            :investigator="investigator"
            :selections="builder.selections"
            :deck-slots="builder.slots"
            @update:selections="builder.applySelections($event)"
            @details="openInvestigatorDetails"
            :filters="filters"
            @change-investigator="openPicker"
            @update:filters="filters = $event"
          />
        </div>
      </div>
    </Teleport>

    <InvestigatorPicker
      v-if="pickerMounted"
      :hidden="!pickerOpen"
      @select="chooseInvestigator"
      @close="closePicker"
    />

    <DeckBuilderLibrary v-if="libraryOpen" @load="onLibraryLoad" @close="libraryOpen = false" />

    <CardDetailsModal
      v-if="selectedCard"
      :card="selectedCard"
      :has-prev="hasPrev"
      :has-next="hasNext"
      @close="selectedCard = null"
      @prev="stepDetails(-1)"
      @next="stepDetails(1)"
    />

    <Prompt
      v-if="pendingDeckId"
      :prompt="t('deckBuilder.deck.loadConfirm')"
      :yes="confirmLoad"
      :no="() => (pendingDeckId = null)"
    />

    <Prompt
      v-if="pendingLeave"
      :prompt="t('deckBuilder.deck.leaveConfirm')"
      :yes="confirmLeave"
      :no="() => (pendingLeave = null)"
    />

    <Prompt
      v-if="pendingSwitch"
      :prompt="t('deckBuilder.deck.switchConfirm')"
      :yes="confirmSwitch"
      :no="() => (pendingSwitch = null)"
    />

    <!-- WP6: the builder is the only surface opting into the interactive
         brass reading popup and the lift-hides touch model (r6 §3.5). -->
    <CardOverlay surface="builder" reading-panel="brass" interactive touch-release-hides />
  </div>
</template>

<style scoped>
.deckbuilder {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  min-height: calc(100vh - var(--nav-height));
  background: var(--surface-deep);
  box-sizing: border-box;
}

.db-notice-retry {
  margin-left: 8px;
  min-height: 0;
  padding: 2px 8px;
  font-size: 12px;
}
.db-notice {
  color: var(--brass-step);
  font-size: 12.5px;
  margin: 0;
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  padding: 6px 10px;
  background: var(--surface-panel);
}

.cards-failed {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--parchment-dim);
}

.columns {
  display: grid;
  grid-template-columns: clamp(240px, 18vw, 260px) minmax(0, 1fr) clamp(320px, 26vw, 380px);
  gap: 16px;
  flex: 1;
  min-height: 0;
  height: calc(100vh - var(--nav-height) - 28px);
}
.columns--narrow {
  grid-template-columns: 220px minmax(0, 1fr);
}

.col-left,
.col-middle,
.col-right {
  min-height: 0;
}

.summary-compliance {
  display: block;
  font-size: 12px;
  color: var(--warm-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.summary-compliance--bad {
  color: var(--stamp-oxide);
}
/* WP18c F1m: the mobile summary header is a DARK surface (rgb(28,27,26));
   raw oxide on it measures 2.11. Derive a light oxide for the frozen mobile
   breakpoint only -- the desktop paper variant keeps its 5.94. color-mix
   from frozen tokens, zero new hex. */
@media (max-width: 800px) {
  .summary-compliance--bad {
    color: color-mix(in srgb, var(--stamp-oxide) 40%, var(--paper-bright));
  }
}
.summary-info {
  padding: 4px 8px;
}
/* WP18d F3: drawer affordance, same plate language as the dossier button */
.summary-settings {
  padding: 4px 8px;
  color: var(--parchment);
  background: var(--surface-tab-on);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  font-size: 14px;
  line-height: 1;
}
.summary-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  background: var(--surface-panel);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  padding: 8px 10px;
}
.summary-portrait {
  width: 56px;
  height: 56px;
  object-fit: cover;
  object-position: top;
  border-radius: 2px;
  flex-shrink: 0;
}
.summary-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}
.summary-name {
  color: var(--parchment);
  font-family:
    'Arkham Serif SC', 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif;
  font-size: 16px;
  font-weight: 700;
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

.summary-name-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
/* The shield straddles the portrait/name seam instead of stealing name
   width (the name must stay on one line at 390px). */
.summary-name-row .faction-badge {
  position: absolute;
  left: -20px;
  top: 50%;
  transform: translateY(-50%);
}
.summary-stats {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  flex-basis: 100%;
  padding-left: 66px;
}
.summary-change {
  flex-shrink: 0;
}

.mobile-toggle {
  flex-shrink: 0;
}

.deck-fab {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: var(--z-index-49);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  background: var(--parchment-bright);
  color: var(--ink);
  border: 1px solid var(--brass-rule);
  border-radius: 999px;
  padding: 10px 18px;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
}
.fab-count {
  font-family:
    'Arkham Serif SC', 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif;
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.fab-label {
  font-size: 12px;
  letter-spacing: 0.06em;
}

.deck-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal-overlay);
  display: flex;
  justify-content: flex-end;
  background: color-mix(in srgb, var(--surface-deep) 70%, transparent);
}
.deck-overlay--sheet {
  align-items: flex-end;
  justify-content: center;
}
.deck-overlay-inner {
  position: relative;
  width: min(420px, 100%);
  height: 100%;
  overflow-y: auto;
  background: var(--surface-panel);
  border-left: 1px solid var(--brass-border);
  padding: 16px;
  box-sizing: border-box;
}
.deck-overlay-inner--sheet {
  width: 100%;
  height: auto;
  max-height: 78vh;
  border-left: none;
  border-top: 1px solid var(--brass-border);
  border-radius: 8px 8px 0 0;
}
/* F5 (R1): drawer head row; the close button itself is .brass-close in-flow. */
.inv-drawer-head {
  padding: 0 0 10px;
}

.inv-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal-overlay);
  display: flex;
  justify-content: flex-start;
  background: color-mix(in srgb, var(--surface-deep) 70%, transparent);
}
.inv-overlay-inner {
  position: relative;
  width: min(320px, 86%);
  height: 100%;
  overflow-y: auto;
  background: var(--surface-panel);
  border-right: 1px solid var(--brass-border);
  padding: 16px;
  box-sizing: border-box;
}

@media (max-width: 800px) {
  .deckbuilder {
    padding: 10px;
    height: auto;
  }
  .columns {
    display: flex;
    flex-direction: column;
    height: auto;
  }
  .col-middle {
    min-height: 60vh;
  }
}
</style>

<style>
/* WP13 (r12 adjudication): the hover popup teleports to <body>, outside #app's
   overflow:hidden, so an absolute popup near a grid edge grows the DOCUMENT
   and pops page scrollbars -- clientWidth 1440->1430 reflows the grid (the
   open/close "zoom" jump). A fixed box contributes no document overflow.
   The overlay is NOT a DOM descendant of .deckbuilder (Teleport), so the
   prescribed `.deckbuilder :deep(.card-overlay--brass)` cannot reach it;
   DEVIATION-WP13-SELECTOR keeps the same builder-only blast radius via
   html:has(). The desktop builder document never scrolls (#app is 100vh with
   overflow:hidden), so the existing inline document coordinates already equal
   viewport coordinates -- no JS coordinate change. Mobile keeps the absolute
   popup: its document DOES scroll, and touch release hides the popup. */
@media (min-width: 801px) {
  html.dk-scope .card-overlay--brass {
    position: fixed;
  }
}
/* Fallback gutter reservation, builder-only (never a global html rule): even
   if some future popup grows the document, the gutter is already reserved so
   clientWidth cannot jump between hover states. DEVIATION-WP13-GUTTER:
   `scrollbar-gutter: stable` alone breaks the r12 identity on overlay/thin
   scrollbar platforms (Chromium reports scrollWidth = clientWidth - gutter
   while clientWidth stays full); `overflow-y: scroll` reserves the gutter as
   a real scrollbar on classic-scrollbar platforms and is layout-neutral on
   overlay ones, so scrollWidth == clientWidth and clientWidth is constant
   across hover states in BOTH. The builder document never scrolls, so the
   forced scrollbar is inert. */
html.dk-scope {
  overflow-y: scroll;
}
</style>
