<script lang="ts" setup>
import DeckBuilderInfoPanel from '@/arkham/components/DeckBuilderInfoPanel.vue'
/* The deck column (interaction-analysis §3.5/§3.6, visual-analysis §4.3/§4.7):
 * the big n/target counter, the two-layer legality bar, the grouped main deck
 * (type then slot), the locked signature/weakness group, the D6 bonded info
 * rows, and the save / start / clear / library / recommended actions.
 *
 * Handoff (decision D9, supersedes interaction-analysis §3.9 for MVP): start is
 * gated on legality (D2 -- an illegal deck cannot start, but still saves as a
 * draft), then saves and routes to NewCampaign (step ①) where the saved deck is
 * selectable in the existing in-game ChooseDeck. The literal newGame([deckId],…)
 * and the game-ctx inject path are P1: no MVP entry carries a campaign/scenario
 * source, and provide/inject does not survive the route into the builder. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useDeckBuilderStore } from '@/stores/deckBuilder'
import { cardImg } from '@/arkham/helpers'
import { normalizeCardCode } from '@/arkham/deckRestrictions'
import { deleteDeck, deckErrorMessage } from '@/arkham/api'
import { groupDeckSlots, type DeckRowEntry } from '@/arkham/deckBuilderCatalog'
import { romanLevel } from '@/arkham/sleeve'
import type { CardDef } from '@/arkham/types/CardDef'
import type { ArkhamDBCard } from '@/stores/dbCards'
import type { ArkhamDbDecklist } from '@/arkham/types/Deck'
import type { CardLookup } from '@/arkham/deckBuilderRules'
import DeckBuilderRecommended from '@/arkham/components/DeckBuilderRecommended.vue'
import Prompt from '@/components/Prompt.vue'
import { useToast } from '@/toasts'
import { localizedInvestigatorName } from '@/arkham/investigatorName'

const props = defineProps<{
  investigator: ArkhamDBCard | null
  defByCode: Map<string, CardDef>
  lookup: CardLookup
  target?: number
}>()

const emit = defineEmits<{
  'open-library': []
  'open-details': [card: CardDef]
}>()

const { t } = useI18n()
const toast = useToast()
const router = useRouter()
const store = useDeckBuilderStore()

const view = ref<'deck' | 'recommended'>('deck')
const showErrors = ref(false)
const lockedOpen = ref(true)
const saving = ref(false)
const starting = ref(false)
const errors = ref<string[]>([])
const requestFailed = ref(false)
const clearPrompt = ref(false)
const deletePrompt = ref(false)

/* WP9: the instantiated target (selects) comes from the view/store, not the
 * raw deck_requirements -- Mandy 30/40/50, parallel Wendy +5. */
const target = computed(() => props.target ?? props.investigator?.deck_requirements?.size ?? 30)
const counts = computed(() => store.counts)
const legality = computed(() => store.legality)
const grouping = computed(() =>
  groupDeckSlots(store.slots, props.investigator, props.lookup, props.defByCode, store.selections),
)
const errorTexts = computed(() => legality.value.errors.map((e) => t(e.messageKey, e.params)))
const firstReason = computed(() => errorTexts.value[0] ?? '')

const investigatorName = computed(() =>
  props.investigator
    ? localizedInvestigatorName(props.investigator.real_name ?? props.investigator.name)
    : '',
)
const defaultName = computed(() =>
  t('deckBuilder.deck.defaultName', { name: investigatorName.value }),
)

const nameModel = computed({
  get: () => store.deckName,
  set: (value: string) => {
    store.deckName = value
    store.dirty = true
  },
})

function rowThumb(row: DeckRowEntry): string {
  return cardImg(row.def?.art ?? row.code)
}

/* WP16: roman level after the deck-row name (same language as the tile label) */
function rowRoman(row: DeckRowEntry): string {
  return romanLevel(row.def?.level ?? 0)
}

function removeRow(row: DeckRowEntry) {
  if (row.locked) return
  store.removeCard(row.code)
}

function openRowDetails(row: DeckRowEntry) {
  const def = row.def ?? props.defByCode.get(normalizeCardCode(row.code))
  if (def) emit('open-details', def)
}

/* NewDeck.vue's error pattern: a response carrying deck errors maps the
 * unimplemented codes to card names; no response at all is a network failure,
 * not a verdict on the deck. */
function validationErrors(err: unknown): string[] {
  const response = err as { response?: { data?: unknown } }
  if (!response.response) {
    requestFailed.value = true
    return []
  }
  const payload = response.response?.data
  if (!Array.isArray(payload)) {
    if (payload && typeof payload === 'object' && 'message' in payload) {
      return [String((payload as { message: unknown }).message)]
    }
    return [t('deckUi.unableToValidate')]
  }
  return payload.map((e) => {
    const code =
      typeof e === 'object' && e !== null && 'contents' in e
        ? String((e as { contents: unknown }).contents)
        : String(e)
    const bare = normalizeCardCode(code)
    const dbCard = props.lookup(bare)
    if (dbCard) return dbCard.xp ? `${dbCard.name} (${dbCard.xp})` : dbCard.name
    const def = props.defByCode.get(bare)
    if (def) return def.name.title
    return `Unknown card: ${code}`
  })
}

async function save(): Promise<boolean> {
  if (!store.investigatorCode) return false
  saving.value = true
  errors.value = []
  requestFailed.value = false
  try {
    if (!store.deckName.trim()) store.deckName = defaultName.value
    await store.save()
    toast.success(t('deckBuilder.deck.saved'), { timeout: 3000 })
    return true
  } catch (e) {
    errors.value = validationErrors(e)
    if (!requestFailed.value && errors.value.length === 0) {
      errors.value = [deckErrorMessage(e) ?? t('deckBuilder.deck.saveFailed')]
    }
    return false
  } finally {
    saving.value = false
  }
}

async function start() {
  if (!legality.value.ok) {
    toast.error(firstReason.value || t('deckBuilder.deck.startBlocked'), { timeout: 6000 })
    return
  }
  starting.value = true
  try {
    const ok = await save()
    if (ok) router.push('/campaigns/new')
  } finally {
    starting.value = false
  }
}

function confirmClear() {
  clearPrompt.value = false
  store.clearMainDeck()
}

async function confirmDelete() {
  deletePrompt.value = false
  const id = store.deckId
  if (!id) return
  try {
    await deleteDeck(id)
    store.deckId = null
    store.deckName = ''
    store.deckUrl = null
    store.detachedFromSource = false
    store.dirty = true
    toast.success(t('deckBuilder.deck.deleted'), { timeout: 3000 })
  } catch (e) {
    toast.error(deckErrorMessage(e) ?? t('deckBuilder.deck.loadFailed'), { timeout: 8000 })
  }
}

function loadRecommended(list: ArkhamDbDecklist, name: string, url: string) {
  store.loadDecklist(list, { name, url })
  view.value = 'deck'
  toast.success(t('deckBuilder.deck.loaded'), { timeout: 3000 })
}

const sectionTitle = (type: string, slot: string | null): string => {
  const typeName =
    type === 'other' ? t('deckBuilder.filters.allTypes') : t(`deckBuilder.filters.type.${type}`)
  if (slot && slot !== 'none') return `${typeName} · ${t(`slot.${slot}`)}`
  if (slot === 'none') return `${typeName} · ${t('deckBuilder.filters.noSlot')}`
  return typeName
}
</script>

<template>
  <section class="deck brass-panel" :aria-label="t('deckBuilder.a11y.deckRegion')">
    <header class="deck-head brass-panel-head">
      <h2 class="brass-panel-title">{{ t('deckBuilder.deck.title') }}</h2>
      <div
        class="counter"
        aria-live="polite"
        :aria-label="t('deckBuilder.a11y.counterLive', { n: counts.total, target })"
      >
        <span class="counter-current">{{ counts.total }}</span>
        <span class="counter-sep">/</span>
        <span class="counter-target">{{ target }}</span>
      </div>
      <slot name="head-action" />
    </header>

    <input
      v-model="nameModel"
      type="text"
      class="deck-name"
      :placeholder="defaultName"
      :aria-label="t('deckBuilder.deck.namePlaceholder')"
    />

    <div class="deck-meta">
      <span v-if="store.dirty" class="dirty-badge">{{ t('deckBuilder.deck.dirty') }}</span>
      <span
        v-if="store.detachedFromSource"
        class="detached-badge"
        :title="t('deckBuilder.deck.detachedHint')"
        >{{ t('deckBuilder.deck.detached') }}</span
      >
      <span class="xp">{{ t('deckBuilder.deck.xp', { n: counts.xp }) }}</span>
    </div>

    <!-- issue 6: persistent desktop dossier (ability + rules + live compliance);
         hidden on mobile, where the same body lives in the bottom sheet -->
    <div v-if="store.investigatorCode" class="deck-info-wrap">
      <DeckBuilderInfoPanel :code="store.investigatorCode" />
    </div>

    <div class="brass-tabs deck-tabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="brass-tab"
        :aria-selected="view === 'deck'"
        @click="view = 'deck'"
      >
        {{ t('deckBuilder.tabs.deck') }}
      </button>
      <button
        type="button"
        role="tab"
        class="brass-tab"
        :aria-selected="view === 'recommended'"
        @click="view = 'recommended'"
      >
        {{ t('deckBuilder.tabs.recommended') }}
      </button>
    </div>

    <template v-if="view === 'deck'">
      <div class="action-row">
        <button type="button" class="brass-secondary" @click="emit('open-library')">
          {{ t('deckBuilder.deck.library') }} ›
        </button>
        <button
          type="button"
          class="brass-secondary"
          :disabled="counts.total === 0"
          @click="clearPrompt = true"
        >
          {{ t('deckBuilder.deck.clear') }}
        </button>
        <button
          v-if="store.deckId"
          type="button"
          class="brass-secondary danger"
          @click="deletePrompt = true"
        >
          {{ t('deckBuilder.deck.delete') }}
        </button>
      </div>

      <div
        class="legality"
        :class="legality.ok ? 'legality--ok' : 'legality--bad'"
        role="status"
        aria-live="polite"
      >
        <span class="legality-glyph" aria-hidden="true">{{ legality.ok ? '✓' : '✗' }}</span>
        <span class="legality-label">{{
          legality.ok ? t('deckBuilder.deck.legal') : t('deckBuilder.deck.illegal')
        }}</span>
        <button
          v-if="!legality.ok && errorTexts.length > 1"
          type="button"
          class="legality-toggle"
          :aria-expanded="showErrors"
          @click="showErrors = !showErrors"
        >
          {{
            showErrors
              ? t('deckBuilder.deck.hideErrors')
              : t('deckBuilder.deck.moreErrors', { n: errorTexts.length - 1 })
          }}
        </button>
      </div>
      <p v-if="!legality.ok" class="legality-first">{{ firstReason }}</p>
      <ul v-if="!legality.ok && showErrors" class="legality-list">
        <li v-for="(text, i) in errorTexts" :key="i">{{ text }}</li>
      </ul>

      <div v-if="errors.length || requestFailed" class="save-errors" role="alert">
        <p v-if="requestFailed">{{ t('newDeck.requestFailed') }}</p>
        <ul v-else>
          <li v-for="(text, i) in errors" :key="i">{{ text }}</li>
        </ul>
      </div>

      <div class="deck-body">
        <p v-if="grouping.sections.length === 0 && grouping.locked.length === 0" class="deck-empty">
          {{ t('deckBuilder.deck.empty') }}
        </p>

        <section v-for="section in grouping.sections" :key="section.key" class="deck-group">
          <h3 class="group-title">
            {{ sectionTitle(section.type, section.slot) }}
            <span class="brass-badge">{{ section.count }}</span>
          </h3>
          <div
            v-for="row in section.rows"
            :key="row.code"
            class="deck-row"
            @dblclick="removeRow(row)"
          >
            <span class="sleeve-mini">
              <img
                class="row-thumb"
                :src="rowThumb(row)"
                :alt="row.name"
                :data-image-id="row.def?.cardCode"
                loading="lazy"
                @click="openRowDetails(row)"
              />
            </span>
            <span class="row-name" @click="openRowDetails(row)">{{ row.name }}</span>
            <b class="sleeve-rom" :class="{ xp: (row.def?.level ?? 0) > 0 }" aria-hidden="true">{{
              rowRoman(row)
            }}</b>
            <span class="row-count">×{{ row.count }}</span>
            <button
              type="button"
              class="row-remove"
              :aria-label="t('deckBuilder.card.removeOne', { name: row.name })"
              :title="t('deckBuilder.card.removeOne', { name: row.name })"
              @click="removeRow(row)"
            >
              −
            </button>
          </div>
        </section>

        <section v-if="grouping.bonded.length" class="deck-group bonded-group">
          <h3 class="group-title">{{ t('deckBuilder.deck.bondedGroup') }}</h3>
          <p class="bonded-hint">
            {{
              t('deckBuilder.deck.bondedHint', {
                source: grouping.bonded.map((b) => b.sourceName).join(', '),
              })
            }}
          </p>
          <div v-for="info in grouping.bonded" :key="info.code" class="deck-row bonded-row">
            <span class="sleeve-mini">
              <img
                class="row-thumb"
                :src="cardImg(info.code)"
                :alt="info.name"
                :data-image-id="`c${info.code}`"
                loading="lazy"
              />
            </span>
            <span class="row-name">{{ info.name }}</span>
            <b class="sleeve-rom" aria-hidden="true">N</b>
            <span class="row-count">×{{ info.count }}</span>
          </div>
        </section>

        <section v-if="grouping.locked.length" class="deck-group locked-group">
          <button
            type="button"
            class="group-toggle"
            :aria-expanded="lockedOpen"
            @click="lockedOpen = !lockedOpen"
          >
            <span class="group-title"
              >{{ t('deckBuilder.deck.lockedGroup') }}
              <span class="brass-badge">{{ grouping.locked.length }}</span></span
            >
            <span class="toggle-glyph" aria-hidden="true">{{ lockedOpen ? '▾' : '▸' }}</span>
          </button>
          <p class="locked-hint">{{ t('deckBuilder.deck.lockedHint') }}</p>
          <template v-if="lockedOpen">
            <div v-for="row in grouping.locked" :key="row.code" class="deck-row locked-row">
              <span class="sleeve-mini">
                <img
                  class="row-thumb"
                  :src="rowThumb(row)"
                  :alt="row.name"
                  :data-image-id="row.def?.cardCode"
                  loading="lazy"
                  @click="openRowDetails(row)"
                />
              </span>
              <span class="row-name" @click="openRowDetails(row)">{{ row.name }}</span>
              <b class="sleeve-rom" :class="{ xp: (row.def?.level ?? 0) > 0 }" aria-hidden="true">{{
                rowRoman(row)
              }}</b>
              <span
                v-if="row.need"
                class="brass-badge sig-need"
                :title="t('deckBuilder.deck.needCount', { n: row.need })"
              >
                {{ t('deckBuilder.deck.needCount', { n: row.need }) }}
              </span>
              <span class="row-count">×{{ row.count }}</span>
              <span class="row-lock" aria-hidden="true">🔒</span>
            </div>
          </template>
        </section>
      </div>
    </template>

    <DeckBuilderRecommended
      v-else
      :investigator-code="store.investigatorCode"
      @load="loadRecommended"
    />

    <footer class="deck-footer">
      <button
        type="button"
        class="brass-secondary save-btn"
        :disabled="saving || !store.investigatorCode"
        @click="save"
      >
        {{ saving ? t('deckBuilder.deck.saving') : t('deckBuilder.deck.save') }}
      </button>
      <button
        type="button"
        class="brass-primary start-btn"
        :disabled="!legality.ok || starting || !store.investigatorCode"
        :title="legality.ok ? undefined : t('deckBuilder.deck.startBlocked')"
        @click="start"
      >
        {{ starting ? t('deckBuilder.deck.starting') : t('deckBuilder.deck.start') }}
      </button>
    </footer>

    <Prompt
      v-if="clearPrompt"
      :prompt="t('deckBuilder.deck.clearPrompt')"
      :yes="confirmClear"
      :no="() => (clearPrompt = false)"
    />
    <Prompt
      v-if="deletePrompt"
      :prompt="t('deckBuilder.deck.deletePrompt', { name: store.deckName || defaultName })"
      :yes="confirmDelete"
      :no="() => (deletePrompt = false)"
    />
  </section>
</template>

<style scoped>
.deck-info-wrap {
  max-height: 38%;
  overflow-y: auto;
  padding: 10px 12px;
  border-bottom: 1px solid var(--brass-border);
}
@media (max-width: 800px) {
  .deck-info-wrap {
    display: none;
  }
}
.deck {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}

.counter {
  font-family:
    'Arkham Serif SC', 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--gold-count);
  font-variant-numeric: tabular-nums;
}
.counter-sep {
  margin: 0 3px;
  color: var(--warm-muted);
}

.deck-name {
  height: var(--control-h);
  background: var(--surface-field);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--parchment);
  font-size: 14px;
  padding: 0 10px;
}
.deck-name::placeholder {
  color: var(--warm-dim);
}

.deck-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dirty-badge {
  color: var(--brass-step);
  font-size: 12px;
  border: 1px solid var(--brass-border);
  border-radius: 999px;
  padding: 1px 8px;
}
.detached-badge {
  color: var(--ink);
  background: var(--brass-badge);
  font-size: 12px;
  font-weight: 700;
  border-radius: 999px;
  padding: 1px 8px;
}
.xp {
  color: var(--warm-muted);
  font-size: 12.5px;
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.deck-tabs {
  flex-shrink: 0;
}

.action-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.brass-secondary.danger {
  color: var(--parchment);
  border-color: var(--delete);
}

.legality {
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: 2px;
  padding: 7px 10px;
  font-size: 13.5px;
  border: 1px solid var(--brass-border);
}
.legality--ok {
  background: color-mix(in srgb, var(--outcome-won-dark) 55%, var(--surface-panel));
  color: var(--parchment);
}
.legality--bad {
  background: color-mix(in srgb, var(--outcome-lost-dark) 55%, var(--surface-panel));
  color: var(--parchment);
}
.legality-glyph {
  font-weight: 700;
}
.legality--ok .legality-glyph {
  color: var(--outcome-won);
}
.legality--bad .legality-glyph {
  color: var(--outcome-lost);
}
.legality-label {
  font-weight: 600;
}
.legality-toggle {
  margin-left: auto;
  background: transparent;
  border: none;
  color: var(--brass-link);
  font-size: 12.5px;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.legality-first {
  color: var(--parchment-dim);
  font-size: 13px;
  margin: 0;
}
.legality-list {
  margin: 0;
  padding-left: 18px;
  color: var(--parchment-dim);
  font-size: 12.5px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.save-errors {
  border: 1px solid var(--delete);
  border-radius: 2px;
  padding: 8px 10px;
  color: var(--parchment-dim);
  font-size: 12.5px;
}
.save-errors ul {
  margin: 0;
  padding-left: 18px;
}

.deck-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
  min-height: 0;
  flex: 1;
  scrollbar-width: thin;
  scrollbar-color: var(--brass-scroll) transparent;
}
.deck-body::-webkit-scrollbar {
  width: 8px;
}
.deck-body::-webkit-scrollbar-thumb {
  background: var(--brass-scroll);
  border-radius: 4px;
}

.deck-empty {
  color: var(--warm-muted);
  font-size: 13px;
  text-align: center;
  padding: 24px 8px;
}

.deck-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--brass-rule);
  font-family:
    'Arkham Serif SC', 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif;
  font-size: 15px;
  font-weight: 700;
  margin: 0 0 4px;
}

.deck-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 4px;
  border-bottom: 1px solid var(--hairline);
  border-radius: 2px;
  transition: background-color 120ms ease-out;
}
.deck-row:hover {
  background: color-mix(in srgb, var(--surface-tab-on) 60%, transparent);
}
.row-thumb {
  width: 36px;
  height: 51px;
  object-fit: cover;
  border-radius: 3px;
  cursor: pointer;
  flex-shrink: 0;
}
.row-name {
  flex: 1;
  min-width: 0;
  color: var(--parchment-dim);
  font-size: 13.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.row-name:hover {
  color: var(--parchment);
}
.row-count {
  color: var(--warm-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.row-remove {
  width: 22px;
  height: 22px;
  background: transparent;
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--warm-dim);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
}
.row-remove:hover {
  color: var(--parchment);
  background: var(--surface-tab-on);
}
.row-lock {
  font-size: 12px;
  opacity: 0.7;
}

.bonded-hint,
.locked-hint {
  /* Hint text reads --warm-muted; --warm-dim is decorative/disabled only
     (design-language §3.3/§6.2, 3.33:1 fails body text). */
  color: var(--warm-muted);
  font-size: 12px;
  margin: 0 0 4px;
}
.bonded-row,
.locked-row {
  opacity: 0.85;
}

.group-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  width: 100%;
}
.toggle-glyph {
  color: var(--warm-muted);
  font-size: 13px;
}

.deck-footer {
  /* F1 (R1): base.css styles the bare <footer> as the site footer (fixed,
     100% wide, 0.5em). Reset every hijacked property so this panel footer
     stays in the panel flow; base.css itself is untouched (F7 follow-up). */
  position: static;
  width: auto;
  margin: 0;
  font-size: inherit;
  text-align: start;
  z-index: auto;
  display: flex;
  gap: 10px;
  align-items: center;
  border-top: 1px solid color-mix(in srgb, var(--brass-rule) 40%, transparent);
  padding-top: 10px;
}
.save-btn {
  flex-shrink: 0;
}
.start-btn {
  flex: 1;
}

@media (prefers-reduced-motion: reduce) {
  .deck-row {
    transition-duration: 0.01s;
  }
}
</style>
