<script setup lang="ts">
/* Issue 6: the shared investigator info body -- card face, ability prose,
 * full rule clauses and the live compliance checklist. Rendered inside the
 * desktop right panel, the picker side preview and the mobile bottom sheet;
 * one component so the three surfaces can never drift apart.
 *
 * WP18 P1: the body is two designed paper panes (Ability / Deck Requirements)
 * with serif titles and an oxide hairline; mobile stacks, wide containers
 * (>=620px, e.g. the picker preview) go two-column.
 * WP18 P2: `compactHead` suppresses the face+name head when the hosting sheet
 * already carries the avatar in its own header (no duplicate portrait).
 * WP18 P3: clause labels are monolingual -- faction/slot/trait codes resolve
 * through classNames.* / slot.* / traits.* (the collection's single sources),
 * required/alternate names use the localized db record, identical alternates
 * are dropped, and untranslated zh names raise a needs-review marker. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDeckBuilderStore } from '@/stores/deckBuilder'
import { useDbCardStore } from '@/stores/dbCards'
import { cardImg } from '@/arkham/helpers'
import { abilityTexts, ruleClauses, complianceBadge } from '@/arkham/deckBuilderInfo'
import { cardTextHtml } from '@/arkham/cardPreview'

const props = defineProps<{ code: string | null; compactHead?: boolean }>()
const { t, te, locale } = useI18n()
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
/* WP18 P3: localized name first (matches the collection label), English only
   as a marked fallback; englishOf lets the view-model detect the fallback. */
const nameOf = (c: string) => {
  const rec = db.getDbCard(c)
  return rec?.name ?? rec?.real_name ?? c
}
const englishOf = (c: string) => db.getDbCard(c)?.real_name ?? null
const labelOf = (kind: 'class' | 'slot' | 'trait', code: string) => {
  const cap = code ? code[0].toUpperCase() + code.slice(1) : code
  const key =
    kind === 'class' ? `classNames.${code}` : kind === 'slot' ? `slot.${code}` : `trait.${cap}`
  return te(key) ? t(key) : null
}
const clauses = computed(() =>
  ruleClauses(
    card.value,
    store.selections,
    store.targetSize,
    nameOf,
    labelOf,
    locale.value,
    englishOf,
  ),
)
const badge = computed(() =>
  complianceBadge(store.counts, store.targetSize, store.legality, (k, p) => t(k, p)),
)
const errors = computed(() => store.legality.errors)
</script>

<template>
  <div class="deck-info">
    <header v-if="!compactHead" class="deck-info-head">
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
    <p
      v-else
      class="deck-info-badge deck-info-badge--solo"
      :class="{ 'deck-info-badge--bad': !badge.ok }"
    >
      {{ badge.total }}/{{ badge.target }}
      <template v-if="!badge.ok">
        · {{ badge.first ?? t('deckBuilder.info.issues', { n: badge.issues }) }}</template
      >
      <template v-else> · {{ t('deckBuilder.info.ok') }}</template>
    </p>

    <div class="deck-info-panes">
      <!-- WP18 P1 pane 1: ability prose -->
      <section class="deck-pane">
        <h4 class="deck-pane-title">{{ t('deckBuilder.info.ability') }}</h4>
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

      <!-- WP18 P1 pane 2: deck requirements + compliance -->
      <section class="deck-pane">
        <h4 class="deck-pane-title">{{ t('deckBuilder.info.requirements') }}</h4>
        <ul class="deck-info-list">
          <li v-for="c in clauses" :key="c.id" :class="{ 'deck-info-li--review': c.review }">
            {{ t(c.key, c.params) }}
            <template v-if="c.params.alternates && (c.params.alternates as string[]).length">
              ({{ (c.params.alternates as string[]).join(' / ') }})
            </template>
            <span
              v-if="c.review"
              class="deck-info-review-tag"
              :title="t('deckBuilder.info.needsReview')"
            >
              {{ t('deckBuilder.info.reviewTag') }}
            </span>
          </li>
        </ul>
        <h5 class="deck-pane-sub">{{ t('deckBuilder.info.compliance') }}</h5>
        <ul v-if="errors.length" class="deck-info-list deck-info-list--bad">
          <li v-for="(e, i) in errors" :key="i" class="deck-info-violation">
            {{ t(e.messageKey, e.params) }}
          </li>
        </ul>
        <p v-else class="deck-info-ok">{{ t('deckBuilder.info.allGood') }}</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.deck-info {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  container-type: inline-size;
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
.deck-info-badge--solo {
  margin: 0;
}
.deck-info-badge--bad {
  color: var(--info-bad, var(--stamp-oxide));
}
/* WP18 P1: each pane is an opaque paper card in the WP15/WP17 dossier
   language -- light paper + dark ink on every surface (>=4.5), serif title,
   oxide hairline. Mobile stacks; containers >=620px go two-column. */
.deck-info-panes {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
  min-width: 0;
}
@container (min-width: 620px) {
  .deck-info-panes {
    grid-template-columns: 1fr 1fr;
    align-items: start;
  }
}
.deck-pane {
  background: var(--paper-2);
  color: var(--ink);
  border: 1px solid var(--brass-border);
  border-radius: 4px;
  padding: 10px 12px 12px;
  min-width: 0;
}
.deck-pane-title {
  margin: 0 0 8px;
  padding-bottom: 6px;
  font-family:
    'Arkham Serif SC', 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'SimSun', serif;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--ink);
  border-bottom: 1px solid color-mix(in srgb, var(--stamp-oxide) 55%, var(--paper-2));
}
.deck-pane-sub {
  margin: 10px 0 4px;
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: color-mix(in srgb, var(--ink) 74%, var(--paper-2));
}
.deck-info-prose {
  margin: 0 0 6px;
  font-size: 12.5px;
  line-height: 1.5;
  white-space: pre-line;
  color: var(--ink);
  background: var(--paper);
  padding: 6px 8px;
  border-radius: 3px;
}
.deck-info-review {
  margin: 0 0 4px;
  font-size: 12px;
  color: var(--stamp-oxide);
}
.deck-info-list {
  margin: 0;
  padding-left: 16px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ink);
}
.deck-info-list--bad {
  color: var(--stamp-oxide);
}
.deck-info-review-tag {
  margin-left: 6px;
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--stamp-oxide);
  border: 1px solid color-mix(in srgb, var(--stamp-oxide) 55%, var(--paper-2));
  border-radius: 3px;
  padding: 0 4px;
  white-space: nowrap;
}
.deck-info-ok {
  margin: 0;
  font-size: 12.5px;
  color: var(--ink);
}
</style>
