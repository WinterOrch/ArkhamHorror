<script lang="ts" setup>
/* Recommended decks (decision D3): the static curated catalog answers instantly;
 * loading an entry fetches its list through the server and hands it up to be
 * loaded as a draft. The sourceUrl is shown as attribution (community
 * convention, D3) and becomes the draft's url, so the first save detaches it
 * (D1). */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  recommendedDecksFor,
  loadRecommendedDeck,
  type RecommendedDeckEntry,
} from '@/arkham/recommendedDecks'
import type { ArkhamDbDecklist } from '@/arkham/types/Deck'
import { deckErrorMessage } from '@/arkham/api'
import { useToast } from '@/toasts'

const props = defineProps<{ investigatorCode: string | null }>()
const emit = defineEmits<{ load: [list: ArkhamDbDecklist, name: string, url: string] }>()

const { t, locale } = useI18n()
const toast = useToast()

/* WP4-S5: zh locales show the curated alias; every other locale (and the
 * fetch/attribution path) keeps the canonical arkhamdb title. */
const displayName = (entry: RecommendedDeckEntry) =>
  locale.value.startsWith('zh') && entry.nameZh ? entry.nameZh : entry.name

const entries = computed(() =>
  props.investigatorCode ? recommendedDecksFor(props.investigatorCode) : [],
)

const loadingUrl = ref<string | null>(null)

async function load(entry: RecommendedDeckEntry) {
  loadingUrl.value = entry.sourceUrl
  try {
    const list = await loadRecommendedDeck(entry)
    emit('load', list, displayName(entry), entry.sourceUrl)
  } catch (e) {
    toast.error(deckErrorMessage(e) ?? t('deckBuilder.deck.recommendedFailed'), { timeout: 8000 })
  } finally {
    loadingUrl.value = null
  }
}

const seedDate = (iso: string) => {
  const d = new Date(iso)
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString()
}
</script>

<template>
  <div class="recommended">
    <p v-if="entries.length === 0" class="recommended-empty">
      {{ t('deckBuilder.deck.recommendedEmpty') }}
    </p>
    <ul v-else class="recommended-list">
      <li v-for="entry in entries" :key="entry.sourceUrl" class="recommended-item">
        <div class="recommended-main">
          <span class="recommended-name">{{ displayName(entry) }}</span>
          <a
            class="recommended-source"
            :href="entry.sourceUrl"
            target="_blank"
            rel="noreferrer noopener"
            >{{ t('deckBuilder.deck.recommendedSource') }}: {{ entry.sourceUrl }}</a
          >
          <span class="recommended-seed">{{
            t('deckBuilder.deck.seedDate', { date: seedDate(entry.seededAt) })
          }}</span>
        </div>
        <button
          type="button"
          class="brass-secondary"
          :disabled="loadingUrl !== null"
          @click="load(entry)"
        >
          {{
            loadingUrl === entry.sourceUrl
              ? t('deckBuilder.deck.recommendedLoading')
              : t('deckBuilder.deck.recommendedLoad')
          }}
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.recommended {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.recommended-empty {
  color: var(--warm-muted);
  font-size: 13.5px;
  text-align: center;
  padding: 24px 8px;
}
.recommended-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--brass-scroll) transparent;
}
.recommended-item {
  display: flex;
  align-items: center;
  gap: 12px;
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  padding: 10px;
  background: var(--surface-panel);
}
.recommended-main {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}
.recommended-name {
  color: var(--parchment);
  font-size: 14px;
  font-weight: 600;
}
.recommended-source {
  color: var(--brass-link);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-decoration: none;
}
.recommended-source:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.recommended-seed {
  /* Meta text reads --warm-muted (design-language §3.3); --warm-dim is
     decorative/disabled only (§6.2). */
  color: var(--warm-muted);
  font-size: 12px;
}
</style>
