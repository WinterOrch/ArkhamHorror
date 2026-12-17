<script setup lang="ts">
/* WP19 S1 — the 2D walk-through diorama view (loop a: investigate).
 *
 * Gated: route meta `diorama: true` AND the localStorage opt-in, default OFF.
 * With the flag off this view redirects to the classic board and renders
 * nothing, so `/games/:gameId` and the deckbuilder are unchanged.
 *
 * The engine stays authoritative: this view subscribes to the same room socket
 * as Game.vue (a second subscriber, not a refactor of it), renders what the
 * server publishes, and sends answers back over the same socket. Spectate is
 * read-only (C15).
 *
 * C14: the classic view's canvas effects (confetti / smoke / audio) are NOT
 * mounted here -- the diorama replaces them rather than stacking a second copy.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import type { CardDef } from '@/arkham/types/CardDef'
import type { Message } from '@/arkham/types/Message'
import { useCardStore } from '@/stores/cards'
import { isDevBuild } from '@/arkham/displayRules'
import { dioramaAllowed } from '@/arkham/dioramaGate'
import { useDioramaGame } from '@/arkham/composables/useDioramaGame'
import { useDioramaDirector } from '@/arkham/composables/useDioramaDirector'
import type { RoomDetail } from '@/arkham/components/2d/DirectorQueue'
import { installDioramaMessages } from '@/arkham/components/2d/dioramaMessages'
import { BOARD_SCALE } from '@/arkham/components/2d/dioramaManifest'
import { ROOM_BOARDS } from '@/arkham/components/2d/roomBoards'
import { boardScaleCheck } from '@/arkham/components/2d/scaleContract'
import Diorama from '@/arkham/components/2d/Diorama.vue'
import CardDetailsModal from '@/arkham/components/CardDetailsModal.vue'
import QuestionChoices from '@/arkham/components/QuestionChoices.vue'

const props = withDefaults(defineProps<{ gameId: string; spectate?: boolean }>(), {
  spectate: false,
})

installDioramaMessages()

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const cardStore = useCardStore()

/* The gate is checked before any subscription is opened. */
const allowed = dioramaAllowed(route.meta as Record<string, unknown>)
if (!allowed) {
  void router.replace(`/games/${props.gameId}`)
}

const live = useDioramaGame(props.gameId, props.spectate)
const viewerInvestigatorId = computed(() => {
  const g = live.game.value
  if (!g) return null
  const seat = Object.values(g.investigators ?? {}).find((i) => i.playerId === live.playerId.value)
  return seat?.id ?? Object.values(g.investigators ?? {})[0]?.id ?? null
})

const director = useDioramaDirector(live.game, viewerInvestigatorId, live.takeLogRows)

/* Dev-only calibration overlay (S1-B). Never in a production build. */
const rulerOn = ref(false)
const rulerAvailable = isDevBuild()

const detail = ref<{ detail: RoomDetail; roomId: string } | null>(null)

const GENERIC_BACK_ART = 'backs/back_encounter.jpg'

/* A9: an unrevealed room opens the SAME modal, but with a synthetic generic
 * card -- no name, no traits, no per-card art. The real CardDef is only ever
 * passed for a revealed room. CardDetailsModal's body is untouched. */
const detailCard = computed<CardDef | null>(() => {
  const d = detail.value
  if (!d) return null
  if (d.detail.face === 'back') {
    return {
      cardCode: '',
      doubleSided: false,
      classSymbols: [],
      cardType: '',
      art: GENERIC_BACK_ART,
      level: null,
      name: { title: t('diorama.unrevealed'), subtitle: null },
      cardTraits: [],
      skills: [],
      cost: null,
      otherSide: null,
      meta: {},
      errata: null,
    }
  }
  const code = d.detail.cardCode?.replace(/^c/, '')
  return cardStore.getCards.find((c) => c.cardCode.replace(/^c/, '') === code) ?? null
})

function onDetail(d: RoomDetail, roomId: string): void {
  detail.value = { detail: d, roomId }
}

const question = computed(() => {
  const g = live.game.value
  const pid = live.playerId.value
  if (!g || !pid || props.spectate) return null
  return g.question?.[pid] ?? null
})

const choices = computed<[Message, number][]>(() => {
  const q = question.value as { choices?: Message[] } | null
  if (!q?.choices) return []
  return q.choices.map((c, i) => [c, i])
})

const scaleReport = computed(() => {
  const g = live.game.value
  if (!g) return []
  return Object.values(g.locations ?? {})
    .map((loc) => {
      const bare = (loc.cardCode ?? '').replace(/^c/, '')
      const name = ROOM_BOARDS[bare]
      const record = name ? BOARD_SCALE[name] : null
      return record ? { room: loc.label, ...boardScaleCheck(record) } : null
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
})

onMounted(() => {
  void cardStore.fetchCards()
})

watch(
  () => live.closed.value,
  (closed) => {
    if (closed) void router.replace(`/games/${props.gameId}`)
  },
)
</script>

<template>
  <div v-if="allowed" class="dk2-view" data-diorama-view>
    <header class="dk2-topbar">
      <router-link class="dk2-back" :to="`/games/${gameId}`" data-back-to-classic>
        {{ t('diorama.classicView') }}
      </router-link>
      <span v-if="spectate" class="dk2-spectate" data-spectate-badge>
        {{ t('diorama.spectating') }}
      </span>
      <span v-if="live.watcherCount.value > 0" class="dk2-watchers">
        {{ live.watcherCount.value }}
      </span>
      <button
        v-if="rulerAvailable"
        type="button"
        class="dk2-ruler-toggle"
        data-ruler-toggle
        @click="rulerOn = !rulerOn"
      >
        {{ t('diorama.ruler') }}
      </button>
      <button
        v-if="!spectate"
        type="button"
        class="dk2-undo"
        data-undo-action
        @click="live.undoAction()"
      >
        {{ t('diorama.undo') }}
      </button>
    </header>

    <p v-if="live.error.value" class="dk2-error" data-diorama-error>{{ live.error.value }}</p>

    <Diorama
      v-if="live.game.value"
      :game="live.game.value"
      :viewer-investigator-id="viewerInvestigatorId"
      :focus-room-id="director.focusRoomId.value"
      :pan-x="director.panX.value"
      :pan-y="director.panY.value"
      :layout="director.layout.value"
      :resident-rooms="director.resident.value"
      :active-beat="director.activeBeat.value"
      :show-ruler="rulerOn"
      @detail="onDetail"
      @focus="director.setFocus"
    />
    <div v-else class="dk2-loading" data-diorama-loading>{{ t('diorama.loading') }}</div>

    <section
      v-if="live.game.value && question && choices.length"
      class="dk2-question"
      data-diorama-question
    >
      <QuestionChoices :game="live.game.value" :choices="choices" @choose="live.answer" />
    </section>

    <!-- S1-B: the measured scale gap is surfaced, not hidden. A board that
         cannot meet the ruler under any uniform scale awaits regeneration. -->
    <ul v-if="rulerOn && scaleReport.length" class="dk2-scale-report" data-scale-report>
      <li v-for="(r, i) in scaleReport" :key="i">
        {{ r.room }}: door {{ r.doorRatio.toFixed(2) }} / ceiling {{ r.ceilingRatio.toFixed(2) }}
        <span v-if="!r.doorOk || !r.ceilingOk">— {{ t('diorama.scalePending') }}</span>
      </li>
    </ul>

    <CardDetailsModal v-if="detail && detailCard" :card="detailCard" @close="detail = null" />
  </div>
</template>

<style lang="scss" scoped>
@use '../components/2d/dioramaStyles' as dk;

.dk2-view {
  @include dk.diorama-tokens;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  /* Same letterbox discipline as the harness: a dark token-derived page so the
   * stage is vertically centred with no white void below it. */
  min-height: 100dvh;
  background: color-mix(in srgb, var(--surface-deep) 88%, var(--surface-panel));
}
.dk2-view :deep([data-diorama-stage]) {
  margin: auto;
}

.dk2-topbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  font-size: 14px;
}

.dk2-back,
.dk2-undo,
.dk2-ruler-toggle {
  padding: 4px 10px;
  font-size: 14px;
  color: var(--paper-bright);
  background: var(--surface-panel);
  border: 1px solid var(--warm-dim);
  border-radius: 4px;
  text-decoration: none;
}

.dk2-spectate {
  padding: 2px 8px;
  font-size: 13px;
  color: var(--ink);
  background: var(--dk2-clue);
  border-radius: 4px;
}

.dk2-watchers {
  font-size: 13px;
  color: var(--warm-muted);
}

.dk2-error {
  color: var(--stamp-oxide);
  font-size: 14px;
}

.dk2-loading {
  padding: 24px;
  font-size: 14px;
  color: var(--warm-muted);
}

.dk2-question {
  padding: 8px;
  background: var(--surface-panel);
  border-radius: 6px;
}

.dk2-scale-report {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  color: var(--warm-muted);
}
</style>
