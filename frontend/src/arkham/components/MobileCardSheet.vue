<script lang="ts" setup>
/* Mobile tap reading path (plan §3.3 / §4 P1): a quick tap on a board location,
 * an enemy or an asset opens this bottom sheet with the magnified face, the
 * full card text and the actions that card offers in place. The long-press
 * magnifier (CardOverlay.vue) stays as it was; a lift at/after LONG_PRESS_MS is
 * left to it and its click is swallowed so no card action misfires.
 *
 * Touch-only by construction: every entry point checks pointerType === 'touch',
 * so a mouse (any window width) never opens the sheet and desktop interaction
 * is unchanged. Image lookup and card text come from cardPreview.ts, action
 * matching from cardActions.ts -- both shared with the in-place components. */
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import type { Game } from '@/arkham/types/Game'
import type { AbilityMessage } from '@/arkham/types/Message'
import type { CardDef } from '@/arkham/types/CardDef'
import { formatContent, imgsrc, isLocalized, withoutLanguageRoot } from '@/arkham/helpers'
import { originalArt } from '@/arkham/artVariants'
import { useUnwatermarked } from '@/arkham/unwatermark'
import { fetchCard } from '@/arkham/api'
import { useDbCardStore, type ArkhamDBCard } from '@/stores/dbCards'
import { cardPreviewImage, dbCardPreview, emptyDbCardPreview, type DbCardPreview } from '@/arkham/cardPreview'
import {
  isAssetAbility,
  isAssetCardAction,
  isEnemyAbilityForId,
  isEnemyCardActionForId,
  isLocationAbility,
  isLocationCardAction,
} from '@/arkham/cardActions'
import { useGameChoices } from '@/arkham/composables/useGameChoices'
import { wireModifierRows, type ModifierRow, type StatReading, type WireModifier } from '@/arkham/modifierDisplay'
import { LONG_PRESS_MS, TAP_MAX_DISTANCE_PX, isTap } from '@/arkham/touchGestures'
import AbilityButton from '@/arkham/components/AbilityButton.vue'
import ModifierPanel from '@/arkham/components/ModifierPanel.vue'

const props = defineProps<{ game: Game; playerId: string }>()
const emit = defineEmits<{ choose: [index: number] }>()

const store = useDbCardStore()
const choices = useGameChoices(() => props.game, () => props.playerId)

/* =============================================================================
 * Tap capture
 * ========================================================================== */

type SheetCard = {
  kind: 'location' | 'enemy' | 'asset'
  id: string
  label: string | null
  cardCode: string | null
  placementTag: string | null
  image: string | null
  fight: string | null
  health: string | null
  evade: string | null
  victory: string | null
  keywords: string | null
  damage: number | null
  horror: number | null
  errata: string | null
  modifiers: string | null
  stats: string | null
}

const sheetCard = ref<SheetCard | null>(null)

/* The pointer gesture behind the next click. A click is only a tap when its
 * finger went down recently, alone, and barely moved; anything else belongs to
 * pan/drag (Scenario.vue) or the long-press preview (CardOverlay.vue). */
let tapRecord: {
  pointerId: number
  pointerCount: number
  startX: number
  startY: number
  startTime: number
  distance: number
  duration: number | null
} | null = null
let activeTouches = 0
/* The pointer kind behind the next click: a stale touch record must not turn a
 * later mouse click (hybrid devices) into a sheet-opening tap. */
let lastPointerType = ''

const onDocumentPointerDown = (e: PointerEvent) => {
  if (e.pointerType !== 'touch') return
  activeTouches += 1
  tapRecord = {
    pointerId: e.pointerId,
    pointerCount: activeTouches,
    startX: e.clientX,
    startY: e.clientY,
    startTime: e.timeStamp,
    distance: 0,
    duration: null,
  }
}

const onDocumentPointerMove = (e: PointerEvent) => {
  if (!tapRecord || e.pointerId !== tapRecord.pointerId) return
  tapRecord.distance = Math.max(
    tapRecord.distance,
    Math.hypot(e.clientX - tapRecord.startX, e.clientY - tapRecord.startY),
  )
}

const onDocumentPointerUp = (e: PointerEvent) => {
  lastPointerType = e.pointerType
  if (e.pointerType !== 'touch') return
  activeTouches = Math.max(0, activeTouches - 1)
  if (tapRecord && e.pointerId === tapRecord.pointerId) {
    tapRecord.duration = e.timeStamp - tapRecord.startTime
  }
}

const onDocumentPointerCancel = (e: PointerEvent) => {
  if (e.pointerType !== 'touch') return
  activeTouches = Math.max(0, activeTouches - 1)
  if (tapRecord && e.pointerId === tapRecord.pointerId) tapRecord = null
}

const numericDataset = (value: string | null | undefined): number | null => {
  if (value == null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function sheetCardFromTarget(target: HTMLElement): SheetCard | null {
  const face = target.closest('img.card, .card-frame-inner, .card-wrapper') as HTMLElement | null
  if (!face) return null

  // Innermost owner wins: an enemy at a location, an asset in a play area.
  const enemyWrap = face.closest('.enemy--outer')
  const assetWrap = face.closest('.asset--outer')
  const locationWrap = face.closest('.location-cell[data-location-id]') as HTMLElement | null

  let kind: SheetCard['kind']
  let owner: Element | null
  if (enemyWrap) { kind = 'enemy'; owner = enemyWrap }
  else if (assetWrap) { kind = 'asset'; owner = assetWrap }
  else if (locationWrap) { kind = 'location'; owner = locationWrap }
  else return null

  const idEl = (owner.querySelector('[data-id]') ?? owner.querySelector('[data-location-id]')) as HTMLElement | null
  const id = kind === 'location' ? locationWrap?.dataset.locationId : idEl?.dataset.id
  if (!id) return null

  const entity = kind === 'location' ? props.game.locations[id]
    : kind === 'enemy' ? props.game.enemies[id]
    : props.game.assets[id]
  if (!entity) return null

  const img = (face.matches('img.card') ? face : face.querySelector('img.card') ?? face) as HTMLElement
  const ds = img.dataset
  return {
    kind,
    id,
    label: kind === 'location' ? props.game.locations[id]?.label ?? null : null,
    cardCode: entity.cardCode ?? ds.cardCode ?? null,
    placementTag: kind === 'asset' ? props.game.assets[id]?.placement.tag ?? null : null,
    image: cardPreviewImage(img),
    fight: ds.fight ?? null,
    health: ds.health ?? null,
    evade: ds.evade ?? null,
    victory: ds.victory ?? null,
    keywords: ds.keywords ?? null,
    damage: numericDataset(ds.damage),
    horror: numericDataset(ds.horror),
    errata: ds.errata ?? null,
    modifiers: ds.modifiers ?? null,
    stats: ds.stats ?? null,
  }
}

const SHEET_TAP_BLOCKER = [
  '.mobile-card-sheet',
  'button',
  'a',
  'input',
  'select',
  'textarea',
  '[role="button"]',
  '.v-popper__popper',
  '.abilities',
  // Location drag mode owns its cards; a tap there is a drag handle, not a read.
  '.location-cards-container--unlocked',
  '[data-card-overlay-above]',
  '.choice-modal-wrapper',
  '.intro-text',
  '.no-card-overlay',
].join(', ')

const onDocumentClick = (e: MouseEvent) => {
  if (e.defaultPrevented || e.button !== 0 || sheetCard.value) return
  if (lastPointerType !== 'touch') return
  const record = tapRecord
  if (!record || record.pointerCount !== 1 || record.duration === null) return
  const target = e.target as HTMLElement | null
  if (!target || target.closest(SHEET_TAP_BLOCKER)) return
  const card = sheetCardFromTarget(target)
  if (!card) return

  if (record.duration >= LONG_PRESS_MS && record.distance <= TAP_MAX_DISTANCE_PX) {
    // Long-press release: the magnifier owns this gesture. Swallow the click so
    // the card's in-place action does not also fire under the preview.
    e.preventDefault()
    e.stopPropagation()
    return
  }
  if (!isTap(record.duration, record.distance)) return

  e.preventDefault()
  e.stopPropagation()
  document.dispatchEvent(new Event('arkham:clear-card-overlay'))
  sheetCard.value = card
}

/* =============================================================================
 * Magnified face
 * ========================================================================== */

const imageFailed = ref(false)
watch(() => sheetCard.value?.image, () => { imageFailed.value = false })

/* A localized face the host does not have falls back to the English one, the
 * same redirect CardOverlay's loader performs. */
const faceSrc = computed<string | null>(() => {
  const src = sheetCard.value?.image ?? null
  if (!src) return null
  return imageFailed.value ? withoutLanguageRoot(src) : src
})
const faceImage = useUnwatermarked(faceSrc)

/* =============================================================================
 * Card text (shared ArkhamDB fallback, same flow as CardOverlay)
 * ========================================================================== */

const dbFields = ref<DbCardPreview>(emptyDbCardPreview())

async function resolveHiddenFace(src: string, code: string, front: ArkhamDBCard, tabooSuffix: string | undefined) {
  let faceDef: CardDef | null
  try {
    faceDef = await fetchCard(code)
  } catch {
    faceDef = null
  }
  if (sheetCard.value?.image !== src) return
  if (!faceDef) {
    dbFields.value = dbCardPreview(front, false, tabooSuffix)
    return
  }
  const face = store.getDbCardByRealName(faceDef.name.title)
  if (face) dbFields.value = dbCardPreview(face, false, tabooSuffix)
}

watchEffect(() => {
  dbFields.value = emptyDbCardPreview()
  const src = sheetCard.value?.image
  if (!src || isLocalized(src)) return
  const m = src.match(/(\d+b?)(_.*)?\.avif$/)
  if (!m) return
  const code = originalArt(m[1])
  const tabooSuffix = m[2]
  const language = localStorage.getItem('language') || 'en'
  if (imgsrc(`cards/${m[0]}`).includes(language)) return

  const dbCard = store.getDbCard(code)
  if (!dbCard) return
  const needBack = dbCard.code !== code
  if (needBack && !dbCard.double_sided) return void resolveHiddenFace(src, code, dbCard, tabooSuffix)
  dbFields.value = dbCardPreview(dbCard, needBack, tabooSuffix)
})

const entityName = computed<string>(() => {
  if (dbFields.value.name) return dbFields.value.name
  const code = sheetCard.value?.cardCode?.replace(/^c/, '')
  const name = code ? store.getDbCard(code)?.name : null
  return name ?? ''
})

const jsonRows = <T>(raw: string | null | undefined): T[] => {
  try { return JSON.parse(raw ?? '[]') as T[] } catch { return [] }
}
const modifierRows = computed<ModifierRow[]>(() => wireModifierRows(jsonRows<WireModifier>(sheetCard.value?.modifiers)))
const modifierStats = computed<StatReading[]>(() => jsonRows<StatReading>(sheetCard.value?.stats))

/* =============================================================================
 * Actions: exactly what the card offers in place
 * ========================================================================== */

const abilities = computed<AbilityMessage[]>(() => {
  const card = sheetCard.value
  if (!card) return []
  return choices.value.reduce<AbilityMessage[]>((acc, v, i) => {
    const matches = card.kind === 'location' ? isLocationAbility(v, card.id)
      : card.kind === 'enemy' ? isEnemyAbilityForId(v, card.id)
      : isAssetAbility(v, card.id, card.placementTag ?? '')
    // The predicates narrow per call site; a ternary over them loses the
    // narrowing, so spell out what the in-place components' reduces infer.
    return matches ? [...acc, { contents: v as AbilityMessage['contents'], displayAsAction: false, index: i }] : acc
  }, [])
})

const cardActionIndex = computed<number>(() => {
  const card = sheetCard.value
  if (!card) return -1
  return choices.value.findIndex((c) =>
    card.kind === 'location' ? isLocationCardAction(c, card.id, card.label ?? '', abilities.value.length)
    : card.kind === 'enemy' ? isEnemyCardActionForId(c, card.id)
    : isAssetCardAction(c, card.id, props.game.assets[card.id]?.cardId ?? ''),
  )
})

function chooseFromSheet(index: number) {
  close()
  emit('choose', index)
}

/* =============================================================================
 * Sheet chrome: swipe-down / scrim / close button
 * ========================================================================== */

const SWIPE_CLOSE_PX = 80
const panelBody = ref<HTMLElement | null>(null)
const sheetDragY = ref(0)
let sheetSwipe: { pointerId: number; startY: number; fromBody: boolean } | null = null

function close() {
  sheetCard.value = null
  sheetSwipe = null
  sheetDragY.value = 0
}

const onSheetPointerDown = (e: PointerEvent) => {
  if (e.pointerType !== 'touch') return
  const fromBody = !(e.target as HTMLElement).closest('.mobile-card-sheet__header')
  // A body swipe only closes from the top of the scroll; mid-content drags scroll.
  if (fromBody && (panelBody.value?.scrollTop ?? 0) > 0) return
  sheetSwipe = { pointerId: e.pointerId, startY: e.clientY, fromBody }
}

const onSheetPointerMove = (e: PointerEvent) => {
  if (!sheetSwipe || e.pointerId !== sheetSwipe.pointerId) return
  if (sheetSwipe.fromBody && (panelBody.value?.scrollTop ?? 0) > 0) {
    sheetSwipe = null
    sheetDragY.value = 0
    return
  }
  sheetDragY.value = Math.max(0, e.clientY - sheetSwipe.startY)
}

const onSheetPointerUp = (e: PointerEvent) => {
  if (!sheetSwipe || e.pointerId !== sheetSwipe.pointerId) return
  const shouldClose = sheetDragY.value > SWIPE_CLOSE_PX
  sheetSwipe = null
  sheetDragY.value = 0
  if (shouldClose) close()
}

const onSheetPointerCancel = () => {
  sheetSwipe = null
  sheetDragY.value = 0
}

const onKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && sheetCard.value) close()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown, { passive: true })
  document.addEventListener('pointermove', onDocumentPointerMove, { passive: true })
  document.addEventListener('pointerup', onDocumentPointerUp, { passive: true })
  document.addEventListener('pointercancel', onDocumentPointerCancel, { passive: true })
  document.addEventListener('click', onDocumentClick, true)
  window.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('pointermove', onDocumentPointerMove)
  document.removeEventListener('pointerup', onDocumentPointerUp)
  document.removeEventListener('pointercancel', onDocumentPointerCancel)
  document.removeEventListener('click', onDocumentClick, true)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="mobile-card-sheet">
      <div v-if="sheetCard" class="mobile-card-sheet" role="dialog" aria-modal="true" :aria-label="entityName || undefined">
        <div class="mobile-card-sheet__scrim" @click="close"></div>
        <div
          class="mobile-card-sheet__panel"
          :style="sheetDragY > 0 ? { transform: `translateY(${sheetDragY}px)`, transition: 'none' } : undefined"
          @pointerdown="onSheetPointerDown"
          @pointermove="onSheetPointerMove"
          @pointerup="onSheetPointerUp"
          @pointercancel="onSheetPointerCancel"
        >
          <div class="mobile-card-sheet__header">
            <span class="mobile-card-sheet__handle" aria-hidden="true"></span>
            <button class="mobile-card-sheet__close" @click="close">{{ $t('cardDetails.close') }}</button>
          </div>
          <div ref="panelBody" class="mobile-card-sheet__body">
            <div class="mobile-card-sheet__face">
              <img
                v-if="faceImage"
                :src="faceImage"
                class="mobile-card-sheet__image"
                :alt="entityName"
                draggable="false"
                @error="imageFailed = true"
              />
              <span v-if="sheetCard.fight" class="mobile-card-sheet__badge mobile-card-sheet__badge--fight">{{ sheetCard.fight }}</span>
              <span v-if="sheetCard.health" class="mobile-card-sheet__badge mobile-card-sheet__badge--health">{{ sheetCard.health }}</span>
              <span v-if="sheetCard.evade" class="mobile-card-sheet__badge mobile-card-sheet__badge--evade">{{ sheetCard.evade }}</span>
            </div>

            <div
              v-if="sheetCard.damage || sheetCard.horror || sheetCard.victory || sheetCard.keywords"
              class="mobile-card-sheet__chips"
            >
              <span v-if="sheetCard.damage" class="mobile-card-sheet__chip">{{ $t('choice.damage') }} {{ sheetCard.damage }}</span>
              <span v-if="sheetCard.horror" class="mobile-card-sheet__chip">{{ $t('choice.horror') }} {{ sheetCard.horror }}</span>
              <span v-if="sheetCard.victory" class="mobile-card-sheet__chip">{{ $t('gameUi.victory', { victory: sheetCard.victory }) }}</span>
              <span v-if="sheetCard.keywords" class="mobile-card-sheet__chip">{{ sheetCard.keywords }}</span>
            </div>

            <section
              v-if="dbFields.name || dbFields.text || dbFields.traits || dbFields.customizationText"
              class="mobile-card-sheet__text"
              :class="`faction-${dbFields.factionCode || 'neutral'}`"
            >
              <header class="mobile-card-sheet__text-header">
                <p v-if="dbFields.name"><b>{{ dbFields.name }}</b></p>
              </header>
              <div class="mobile-card-sheet__text-body">
                <p v-if="dbFields.typeName">{{ dbFields.typeName }}</p>
                <p v-if="dbFields.traits" class="mobile-card-sheet__traits">{{ dbFields.traits }}</p>
                <div v-if="dbFields.text" class="mobile-card-sheet__rules" v-html="dbFields.text"></div>
                <div v-if="dbFields.flavor" class="mobile-card-sheet__flavor" v-html="dbFields.flavor"></div>
                <div v-if="dbFields.customizationText" class="mobile-card-sheet__rules" v-html="dbFields.customizationText"></div>
              </div>
            </section>

            <ModifierPanel
              v-if="modifierRows.length > 0"
              class="mobile-card-sheet__modifiers"
              :rows="modifierRows"
              :stats="modifierStats"
            />

            <p v-if="sheetCard.errata" class="mobile-card-sheet__errata" v-html="`Errata: ${formatContent(sheetCard.errata)}`"></p>

            <section v-if="cardActionIndex !== -1 || abilities.length > 0" class="mobile-card-sheet__actions">
              <h3>{{ $t('choice.actions') }}</h3>
              <button
                v-if="cardActionIndex !== -1"
                class="mobile-card-sheet__card-action"
                @click="chooseFromSheet(cardActionIndex)"
              >
                {{ entityName || $t('gameUi.unknownCard') }}
              </button>
              <AbilityButton
                v-for="{ index, contents } in abilities"
                :key="index"
                :ability="contents"
                :game="game"
                :show-move="abilities.length > 1"
                @click="chooseFromSheet(index)"
              />
            </section>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mobile-card-sheet {
  position: fixed;
  inset: 0;
  z-index: var(--z-mobile-card-sheet);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.mobile-card-sheet__scrim {
  position: absolute;
  inset: 0;
  background: rgba(5, 6, 9, 0.6);
  touch-action: none;
  overscroll-behavior: contain;
}

.mobile-card-sheet__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  max-height: 85vh;
  max-height: 85dvh;
  border-radius: 16px 16px 0 0;
  background: #14151a;
  color: #f2f2f2;
  box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.6);
  transition: transform 0.2s ease;
}

/* The header is the swipe-down handle: no native scroll may claim it. */
.mobile-card-sheet__header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 12px 4px;
  touch-action: none;
  flex-shrink: 0;
}

.mobile-card-sheet__handle {
  width: 44px;
  height: 5px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.35);
}

.mobile-card-sheet__close {
  position: absolute;
  right: 8px;
  top: 4px;
  min-height: 44px;
  min-width: 44px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  color: #f2f2f2;
  font-size: 14px;
}

.mobile-card-sheet__body {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px 16px calc(16px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 14px;
  line-height: 1.5;
}

.mobile-card-sheet__face {
  position: relative;
  align-self: center;
  width: min(300px, calc(100vw - 32px));
}

.mobile-card-sheet__image {
  display: block;
  width: 100%;
  border-radius: 12px;
  box-shadow: 1px 1px 6px rgba(0, 0, 0, 0.75);
}

/* Printed-stat positions, same percentages as CardOverlay's badges. */
.mobile-card-sheet__badge {
  position: absolute;
  font-family: "Teutonic";
  font-weight: bold;
  font-size: 22px;
  color: white;
  text-shadow:
    1px 1px 0 #000,
    -1px 1px 0 #000,
    -1px -1px 0 #000,
    1px -1px 0 #000;
}

.mobile-card-sheet__badge--fight { top: 11%; left: 30%; }
.mobile-card-sheet__badge--health { top: 10%; left: 50%; transform: translateX(-50%); font-size: 26px; }
.mobile-card-sheet__badge--evade { top: 11%; left: 68%; }

.mobile-card-sheet__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mobile-card-sheet__chip {
  padding: 4px 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.1);
  font-size: 14px;
}

.mobile-card-sheet__text {
  border-radius: 12px;
  overflow: hidden;
  --panel-color: #808080;
}

.mobile-card-sheet__text.faction-guardian { --panel-color: #1c6e9f; }
.mobile-card-sheet__text.faction-seeker { --panel-color: #ba6d2a; }
.mobile-card-sheet__text.faction-rogue { --panel-color: #1e6b24; }
.mobile-card-sheet__text.faction-mystic { --panel-color: #554c9e; }
.mobile-card-sheet__text.faction-survivor { --panel-color: #bd2330; }
.mobile-card-sheet__text.faction-mythos { --panel-color: #dbdbdb; }

.mobile-card-sheet__text-header {
  background: var(--panel-color);
  color: #fff;
  padding: 8px 15px;
  font-size: 16px;
}

.mobile-card-sheet__text.faction-mythos .mobile-card-sheet__text-header {
  color: #0a0a0a;
}

.mobile-card-sheet__text-header p,
.mobile-card-sheet__text-body p {
  margin: 0;
}

.mobile-card-sheet__text-body {
  background: rgba(212, 212, 212, 0.96);
  color: #141414;
  padding: 12px 15px;
  font-size: 14px;
  white-space: pre-wrap;
  word-wrap: break-word;
}

.mobile-card-sheet__text-body > *:not(:first-child) {
  margin-top: 8px;
}

.mobile-card-sheet__traits {
  font-style: italic;
}

.mobile-card-sheet__rules {
  border-left: 2px solid var(--panel-color);
  padding-left: 8px;
}

.mobile-card-sheet__flavor {
  font-style: italic;
  font-size: 14px;
}

.mobile-card-sheet__text-body :deep(span[class$="-icon"]),
.mobile-card-sheet__text-body :deep(span[class*=" -icon"]) {
  font-size: 1.25em;
}

.mobile-card-sheet__modifiers {
  border-radius: 12px;
}

.mobile-card-sheet__errata {
  margin: 0;
  padding: 10px 12px;
  border-radius: 8px;
  background: #111827;
  color: #fff7d6;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
}

.mobile-card-sheet__actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mobile-card-sheet__actions h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.75);
}

.mobile-card-sheet__card-action {
  min-height: 44px;
  padding: 10px 14px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
  font-size: 14px;
  text-align: left;
}

.mobile-card-sheet__actions :deep(.button) {
  min-height: 44px;
  font-size: 14px;
}

/* Enter/leave: the panel rides up from the bottom; reduced motion skips it. */
.mobile-card-sheet-enter-active,
.mobile-card-sheet-leave-active {
  transition: opacity 0.2s ease;
}

.mobile-card-sheet-enter-active .mobile-card-sheet__panel,
.mobile-card-sheet-leave-active .mobile-card-sheet__panel {
  transition: transform 0.2s ease;
}

.mobile-card-sheet-enter-from,
.mobile-card-sheet-leave-to {
  opacity: 0;
}

.mobile-card-sheet-enter-from .mobile-card-sheet__panel,
.mobile-card-sheet-leave-to .mobile-card-sheet__panel {
  transform: translateY(100%);
}

@media (prefers-reduced-motion: reduce) {
  .mobile-card-sheet__panel,
  .mobile-card-sheet-enter-active,
  .mobile-card-sheet-leave-active,
  .mobile-card-sheet-enter-active .mobile-card-sheet__panel,
  .mobile-card-sheet-leave-active .mobile-card-sheet__panel {
    transition: none;
  }
}
</style>