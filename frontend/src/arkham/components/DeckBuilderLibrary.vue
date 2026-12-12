<script lang="ts" setup>
/* The deck-library drawer (interaction-analysis §3.6): the Decks.vue list logic
 * (fetchDecks + class/search/sort filtering) rendered with the shared DeckRow
 * and DeckToolbar. Selecting a row loads it into the builder; delete asks first
 * (Prompt). A row still carrying a url offers sync; a detached deck has none
 * (D1), so the entry disappears on its own. */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import * as Arkham from '@/arkham/types/Deck'
import { fetchDecks, deleteDeck, syncDeck, deckErrorMessage } from '@/arkham/api'
import DeckRow from '@/arkham/components/DeckRow.vue'
import DeckToolbar from '@/arkham/components/DeckToolbar.vue'
import Prompt from '@/components/Prompt.vue'
import { useToast } from '@/toasts'
import type { InvestigatorClass } from '@/arkham/helpers'

const emit = defineEmits<{ load: [deck: Arkham.Deck]; close: [] }>()

const { t } = useI18n()
const toast = useToast()

const allDecks = ref<Arkham.Deck[]>([])
const loading = ref(true)
const searchText = ref('')
const sortBy = ref<Arkham.DeckSort>('name')
const filterClasses = ref<InvestigatorClass[]>([])
const deleteId = ref<string | null>(null)

onMounted(async () => {
  try {
    allDecks.value = await fetchDecks()
  } catch (e) {
    toast.error(deckErrorMessage(e) ?? t('deckBuilder.deck.loadFailed'), { timeout: 8000 })
  } finally {
    loading.value = false
  }
})

const decks = computed(() => {
  const result = allDecks.value.filter((deck) => {
    const matchesClass =
      filterClasses.value.length === 0 || filterClasses.value.some((k) => Arkham.deckClass(deck)[k])
    const matchesSearch =
      !searchText.value || deck.name.toLowerCase().includes(searchText.value.toLowerCase())
    return matchesClass && matchesSearch
  })
  return Arkham.sortDecks(result, sortBy.value)
})

async function sync(deck: Arkham.Deck) {
  try {
    const updated = await syncDeck(deck.id)
    allDecks.value = allDecks.value.map((d) => (d.id === updated.id ? updated : d))
    toast.success(t('deckSyncedSuccessfully'), { timeout: 3000 })
  } catch (e) {
    toast.error(deckErrorMessage(e) ?? t('deck.syncFailed'), { timeout: 8000 })
  }
}

async function confirmDelete() {
  const id = deleteId.value
  deleteId.value = null
  if (!id) return
  try {
    await deleteDeck(id)
    allDecks.value = allDecks.value.filter((d) => d.id !== id)
    toast.success(t('deckBuilder.deck.deleted'), { timeout: 3000 })
  } catch (e) {
    toast.error(deckErrorMessage(e) ?? t('deckBuilder.deck.loadFailed'), { timeout: 8000 })
  }
}

function onBackdrop(event: MouseEvent) {
  if (event.target === event.currentTarget) emit('close')
}
</script>

<template>
  <Teleport to="body">
    <div class="library-backdrop" @click="onBackdrop" @keydown.esc="emit('close')">
      <aside
        class="library brass-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('deckBuilder.deck.libraryTitle')"
      >
        <header class="library-head">
          <h2 class="brass-panel-title">{{ t('deckBuilder.deck.libraryTitle') }}</h2>
          <button
            type="button"
            class="library-close"
            :aria-label="t('deckBuilder.deck.closeLibrary')"
            @click="emit('close')"
          >
            ×
          </button>
        </header>

        <DeckToolbar
          v-model:search="searchText"
          v-model:filter-classes="filterClasses"
          v-model:sort-by="sortBy"
          compact
        />

        <p v-if="loading" class="library-status">{{ t('deckBuilder.states.loading') }}</p>
        <p v-else-if="decks.length === 0" class="library-status">{{ t('noDecksMatchFilters') }}</p>

        <div v-else class="library-list">
          <DeckRow
            v-for="deck in decks"
            :key="deck.id"
            :deck="deck"
            :select="() => emit('load', deck)"
            :sync="deck.url ? () => sync(deck) : undefined"
            :mark-delete="() => (deleteId = deck.id)"
          />
        </div>

        <Prompt
          v-if="deleteId"
          :prompt="t('areYouSureDeleteDeck')"
          :yes="confirmDelete"
          :no="() => (deleteId = null)"
        />
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
.library-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal-overlay);
  display: flex;
  justify-content: flex-end;
  background: color-mix(in srgb, var(--surface-deep) 70%, transparent);
}

.library {
  width: min(560px, 100%);
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-radius: 0;
  border-top: none;
  border-bottom: none;
  border-right: none;
  overflow-y: auto;
  box-shadow: -18px 0 50px rgba(0, 0, 0, 0.55);
  scrollbar-width: thin;
  scrollbar-color: var(--brass-scroll) transparent;
}

.library-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.library-head .brass-panel-title {
  flex: 1;
  margin: 0;
}
.library-close {
  width: 32px;
  height: 32px;
  background: transparent;
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--warm-muted);
  font-size: 20px;
  cursor: pointer;
}
.library-close:hover {
  color: var(--parchment);
}

.library-status {
  color: var(--warm-muted);
  font-size: 14px;
  text-align: center;
  padding: 24px;
}

.library-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
