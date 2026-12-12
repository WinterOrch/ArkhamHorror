<script lang="ts" setup>
/* Investigator selection grid (interaction-analysis §3.1 step ②). The server
 * answers the codes; names and portraits come from the localized card data.
 * MVP lists each printed investigator; parallel/alternate-front selection is
 * P1 (the chosen code is written straight into the build). */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchInvestigators } from '@/arkham/api'
import { portraitImage } from '@/arkham/cardImages'
import { useDbCardStore } from '@/stores/dbCards'
import { localizedInvestigatorName } from '@/arkham/investigatorName'

const emit = defineEmits<{ select: [code: string]; close: [] }>()

const { t } = useI18n()
const db = useDbCardStore()

const codes = ref<string[]>([])
const loading = ref(true)
const failed = ref(false)
const query = ref('')

async function load() {
  loading.value = true
  failed.value = false
  try {
    codes.value = await fetchInvestigators()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

onMounted(load)

const investigators = computed(() =>
  codes.value
    .map((code) => db.getDbCard(code))
    .filter(
      (card): card is NonNullable<typeof card> => !!card && card.type_code === 'investigator',
    ),
)

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return investigators.value
  return investigators.value.filter((card) => {
    const name = localizedInvestigatorName(card.real_name ?? card.name).toLowerCase()
    return (
      name.includes(q) || (card.real_name ?? '').toLowerCase().includes(q) || card.code.includes(q)
    )
  })
})

function onBackdrop(event: MouseEvent) {
  if (event.target === event.currentTarget) emit('close')
}
</script>

<template>
  <Teleport to="body">
    <div class="picker-backdrop" @click="onBackdrop" @keydown.esc="emit('close')">
      <div
        class="picker brass-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('deckBuilder.investigator.pickTitle')"
      >
        <header class="picker-head">
          <h2 class="brass-panel-title">{{ t('deckBuilder.investigator.pickTitle') }}</h2>
          <button
            type="button"
            class="picker-close"
            :aria-label="t('deckBuilder.mobile.closeSheet')"
            @click="emit('close')"
          >
            ×
          </button>
        </header>

        <input
          v-model="query"
          type="search"
          class="picker-search"
          :placeholder="t('deckBuilder.investigator.searchPlaceholder')"
          :aria-label="t('deckBuilder.investigator.searchPlaceholder')"
        />

        <p v-if="loading" class="picker-status">{{ t('deckBuilder.investigator.loading') }}</p>
        <div v-else-if="failed" class="picker-status">
          <p>{{ t('deckBuilder.investigator.loadFailed') }}</p>
          <button type="button" class="brass-secondary" @click="load">
            {{ t('deckBuilder.investigator.retry') }}
          </button>
        </div>
        <p v-else-if="filtered.length === 0" class="picker-status">
          {{ t('deckBuilder.investigator.empty') }}
        </p>

        <div v-else class="picker-grid">
          <button
            v-for="card in filtered"
            :key="card.code"
            type="button"
            class="picker-card"
            @click="emit('select', card.code)"
          >
            <img
              class="picker-portrait"
              :src="portraitImage(card.code)"
              :alt="card.name"
              loading="lazy"
            />
            <span class="picker-name">{{
              localizedInvestigatorName(card.real_name ?? card.name)
            }}</span>
          </button>
        </div>
      </div>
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
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55);
}

.picker-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.picker-head .brass-panel-title {
  flex: 1;
  margin: 0;
}
.picker-close {
  width: 32px;
  height: 32px;
  background: transparent;
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--warm-muted);
  font-size: 20px;
  cursor: pointer;
}
.picker-close:hover {
  color: var(--parchment);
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

.picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 12px;
  overflow-y: auto;
  padding: 4px;
  scrollbar-width: thin;
  scrollbar-color: var(--brass-scroll) transparent;
}

.picker-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 6px;
  cursor: pointer;
  transition:
    border-color 120ms ease-out,
    background-color 120ms ease-out;
}
.picker-card:hover,
.picker-card:focus-visible {
  border-color: var(--brass-rule);
  background: var(--surface-tab-on);
}
.picker-portrait {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  object-position: top;
  border-radius: 2px;
}
.picker-name {
  color: var(--parchment-dim);
  font-size: 12.5px;
  line-height: 1.3;
  text-align: center;
}
.picker-card:hover .picker-name {
  color: var(--parchment);
}

@media (prefers-reduced-motion: reduce) {
  .picker-card {
    transition-duration: 0.01s;
  }
}
</style>
