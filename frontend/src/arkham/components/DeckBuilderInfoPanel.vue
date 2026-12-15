<script setup lang="ts">
/* Issue 6: the shared investigator info body -- card face, ability prose,
 * full rule clauses and the live compliance checklist. Rendered inside the
 * desktop right panel, the picker side preview and the mobile bottom sheet;
 * one component so the three surfaces can never drift apart. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDeckBuilderStore } from '@/stores/deckBuilder'
import { useDbCardStore } from '@/stores/dbCards'
import { cardImg } from '@/arkham/helpers'
import { abilityTexts, ruleClauses, complianceBadge } from '@/arkham/deckBuilderInfo'
import { cardTextHtml } from '@/arkham/cardPreview'

const props = defineProps<{ code: string | null }>()
const { t, locale } = useI18n()
const store = useDeckBuilderStore()
const db = useDbCardStore()

const card = computed(() => (props.code ? db.getDbCard(props.code) : null))
const ability = computed(() => abilityTexts(card.value, locale.value))
/* issue 7: db prose is rich text -- sanitize + expand [tokens] to icons */
const abilityHtml = computed(() => ({
  front: cardTextHtml(ability.value.front),
  back: cardTextHtml(ability.value.back),
}))
const name = computed(() => card.value?.name ?? card.value?.real_name ?? '')
const clauses = computed(() =>
  ruleClauses(card.value, store.selections, store.targetSize, (c) => {
    const rec = db.getDbCard(c)
    return rec?.real_name ?? rec?.name ?? c
  }),
)
const badge = computed(() =>
  complianceBadge(store.counts, store.targetSize, store.legality, (k, p) => t(k, p)),
)
const errors = computed(() => store.legality.errors)
</script>

<template>
  <div class="deck-info">
    <header class="deck-info-head">
      <img v-if="code" class="deck-info-face" :src="cardImg(code)" :alt="name" loading="lazy" />
      <div>
        <h3 class="deck-info-name">{{ name }}</h3>
        <p class="deck-info-badge" :class="{ 'deck-info-badge--bad': !badge.ok }">
          {{ badge.total }}/{{ badge.target }}
          <template v-if="!badge.ok">
            · {{ badge.first ?? t('deckBuilder.info.issues', { n: badge.issues }) }}</template
          >
          <template v-else> · {{ t('deckBuilder.info.ok') }}</template>
        </p>
      </div>
    </header>

    <section class="deck-info-sec">
      <h4>{{ t('deckBuilder.info.ability') }}</h4>
      <p v-if="ability.needsReview" class="deck-info-review">
        {{ t('deckBuilder.info.needsReview') }}
      </p>
      <div
        v-if="abilityHtml.front"
        class="deck-info-prose brass-text"
        v-html="abilityHtml.front"
      ></div>
      <div v-if="abilityHtml.back" class="deck-info-prose deck-info-prose--back brass-text">
        <strong>{{ t('deckBuilder.info.abilityBack') }}</strong>
        <span v-html="abilityHtml.back"></span>
      </div>
      <p v-if="!ability.front && !ability.back" class="deck-info-prose">—</p>
    </section>

    <section class="deck-info-sec">
      <h4>{{ t('deckBuilder.info.rules') }}</h4>
      <ul class="deck-info-list">
        <li v-for="c in clauses" :key="c.id">
          {{ t(c.key, c.params) }}
          <template v-if="c.params.alternates && (c.params.alternates as string[]).length">
            ({{ (c.params.alternates as string[]).join(' / ') }})
          </template>
        </li>
      </ul>
    </section>

    <section class="deck-info-sec">
      <h4>{{ t('deckBuilder.info.compliance') }}</h4>
      <ul v-if="errors.length" class="deck-info-list deck-info-list--bad">
        <li v-for="(e, i) in errors" :key="i" class="deck-info-violation">
          {{ t(e.messageKey, e.params) }}
        </li>
      </ul>
      <p v-else class="deck-info-ok">{{ t('deckBuilder.info.allGood') }}</p>
    </section>
  </div>
</template>

<style scoped>
.deck-info {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  /* WP17 ISSUE-5: surface-aware ink via inherited vars with light-paper
     fallbacks (the desktop dossier panel is WP15 light paper => dark ink;
     the mobile sheet sets the vars for its dark surface => light ink). */
}
.deck-info-head {
  display: flex;
  gap: 10px;
  align-items: center;
}
.deck-info-face {
  width: 44px;
  height: 62px;
  object-fit: cover;
  border-radius: 3px;
  border: 1px solid var(--brass-border);
}
.deck-info-name {
  margin: 0;
  font-size: 14px;
  color: var(--info-ink, var(--ink));
}
.deck-info-badge {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--info-muted, color-mix(in srgb, var(--ink) 62%, var(--paper-2)));
}
.deck-info-badge--bad {
  color: var(--info-bad, var(--stamp-oxide));
}
.deck-info-sec h4 {
  margin: 0 0 4px;
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--info-muted, color-mix(in srgb, var(--ink) 62%, var(--paper-2)));
}
.deck-info-prose {
  margin: 0 0 6px;
  font-size: 12.5px;
  line-height: 1.5;
  white-space: pre-line;
  color: var(--info-ink, var(--ink));
  /* issue 7: opaque dossier surface -- the sheet/panel must never show the
     page through the prose block */
  background: var(--info-surface, var(--paper-2));
  padding: 6px 8px;
  border-radius: 3px;
}
.deck-info-review {
  margin: 0 0 4px;
  font-size: 12px;
  color: var(--info-bad, var(--stamp-oxide));
}
.deck-info-list {
  margin: 0;
  padding-left: 16px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--info-ink, var(--ink));
}
.deck-info-list--bad {
  color: var(--info-bad, var(--stamp-oxide));
}
.deck-info-ok {
  margin: 0;
  font-size: 12.5px;
  color: var(--info-ink, var(--ink));
}
</style>
