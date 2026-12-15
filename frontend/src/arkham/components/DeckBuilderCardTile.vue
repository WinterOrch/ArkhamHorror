<script lang="ts" setup>
/* One collection tile (R3, work-order WP3): the printed face IS the add
 * affordance -- single click / tap adds immediately (no 240ms hold, no
 * double-click path). Remove = right-click on the face (count>0) or a click
 * on the top-right count badge; the "…" menu (bottom-right overlay, always
 * visible on coarse pointers) keeps add-max / remove-all / details and is
 * the fallback for right-click at 0 copies or on disabled cards.
 *
 * Tap guard (R3 §3.1, mandatory): CardOverlay opens its long-press preview
 * at 200ms but does not swallow the lift click, so a touch click is only an
 * add when touchGestures.isTap(duration, distance) holds -- the same
 * contract MobileCardSheet uses. Mouse clicks always pass.
 *
 * The footer row is gone (R3 §6: -34px per tile); the badge carries the
 * count in four states (R3 §4.2) and the flip button moves to the top-left
 * inside this tile's scope only (:deep, CardImage body untouched). */
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { ArrowPathIcon } from '@heroicons/vue/20/solid'
import CardImage from '@/arkham/components/CardImage.vue'
import { cardBackImage } from '@/arkham/cardArt'
import { isTap } from '@/arkham/touchGestures'
import type { CatalogCard } from '@/arkham/deckBuilderCatalog'
import { sleeveParams, romanLevel } from '@/arkham/sleeve'
import { registerLab, unregisterLab, scheduleLabFlush, registerDecor, unregisterDecor, type LabEntry } from '@/arkham/sleeveLayout'

const props = defineProps<{
  card: CatalogCard
  count: number
  /* Why the card cannot be added, or null when it can. Drives the disabled
   * face treatment and the tooltip (interaction-analysis §3.2.5). */
  disabledReason: string | null
  /* WP18 P0: translated strings hoisted to the collection (one i18n context
     per grid, not one per tile) -- per-tile message compilation was a major
     share of the mount slice cost. */
  labels: {
    addOne: (name: string) => string
    removeOne: (name: string) => string
    addMax: string
    removeAll: string
    more: string
    retry: string
    loadFailed: string
    previewHint: string
    viewDetails: string
  }
}>()

const emit = defineEmits<{
  add: [code: string]
  remove: [code: string]
  addMax: [code: string]
  removeAll: [code: string]
  details: [card: CatalogCard]
  atLimit: [code: string]
}>()


const max = computed(() => props.card.maxCopies)
const maxed = computed(() => props.count >= max.value && max.value > 0)
const added = computed(() => props.count > 0)
const disabled = computed(() => props.disabledReason !== null)

const menuOpen = ref(false)
const root = ref<HTMLElement | null>(null)

/* WP7 (work-order): the tile owns its face lifecycle -- a card-back
 * placeholder reserves the face box until the scan is decoded, and a failed
 * face keeps the back plus a retry affordance. All of it is tile-level
 * (capture listeners + scoped :deep); the shared CardImage body is untouched.
 * CardImage still walks its own candidate chain on error; only an error whose
 * src stays put afterwards means the chain is exhausted. */
const faceState = ref<'loading' | 'ready' | 'error'>('loading')
const backUrl = computed(() => cardBackImage(props.card.def))

/* WP16: code-seeded sleeve parameters + pen-hand characters + roman level.
   Deterministic across refresh / hydration / re-render (no CLS). */
const sleeve = computed(() => sleeveParams(props.card.art, props.card.name))
const handChars = computed(() => [...props.card.name])
const handName = computed(() => props.card.name)
/* one shared media query, not one listener per tile */
const coarsePointer = ref(false)
let tileMql: MediaQueryList | null = null
function onTileMql() {
  coarsePointer.value = tileMql?.matches ?? false
}
const roman = computed(() => romanLevel(props.card.level ?? 0))

/* WP16 F2: when the pen clamp bites (>3 lines) show an ellipsis marker; the
   full name stays available via the label title. Measured, not seeded. */
const labEl = ref<HTMLElement | null>(null)
const sleeveEl = ref<HTMLElement | null>(null)
/* WP17 ISSUE-6: plain bag first, decorated bag in rAF batches afterwards */
const decorReady = ref(false)
const labClamped = ref(false)
/* WP17 ISSUE-6: measurement is batched read-then-write in sleeveLayout; the
   tile only registers its label. Width is pure CSS, so the only flag left is
   the desktop vertical pen clamp (WP16 F2 ellipsis marker). */
let labEntry: LabEntry | null = null
function syncLabClamp() {
  const lab = labEl.value
  const t = lab?.querySelector<HTMLElement>('.sleeve-lab-text')
  if (!lab || !t) return
  if (!labEntry) {
    labEntry = { lab, text: t, setClamped: (v) => (labClamped.value = v) }
    registerLab(labEntry)
  } else {
    scheduleLabFlush()
  }
}
/* CDN scans are uniform: portrait 423x600, landscape 600x423. Reserving the
 * matching box keeps the grid from jumping when the face lands (no CLS). */
const landscape = computed(() => /Investigator|Act|Agenda|Location/.test(props.card.def.cardType))
const faceAspect = computed(() => (landscape.value ? '600 / 423' : '423 / 600'))

function frontImg(): HTMLImageElement | null {
  return root.value?.querySelector('img.card-front') ?? null
}
function syncFace() {
  const img = frontImg()
  if (img && img.complete && img.naturalWidth > 0) faceState.value = 'ready'
}
function onFaceLoad(e: Event) {
  const el = e.target
  if (el instanceof HTMLImageElement && el.classList.contains('card-front')) {
    faceState.value = 'ready'
  }
}
function onFaceError(e: Event) {
  const el = e.target
  if (!(el instanceof HTMLImageElement) || !el.classList.contains('card-front')) return
  const at = el.src
  nextTick(() =>
    requestAnimationFrame(() => {
      if (el.src === at && !(el.complete && el.naturalWidth > 0)) faceState.value = 'error'
    }),
  )
}
/* Remount the shared CardImage (tile-level :key) so its candidate chain
   restarts from the first URL; patching img.src from here would be reverted
   by Vue on the next render. */
const faceKey = ref(0)
function retryFace() {
  faceState.value = 'loading'
  faceKey.value++
}
onMounted(() => {
  if (!tileMql) {
    tileMql = window.matchMedia('(max-width: 800px)')
    tileMql.addEventListener('change', onTileMql)
  }
  onTileMql()
  root.value?.addEventListener('load', onFaceLoad, true)
  root.value?.addEventListener('error', onFaceError, true)
  syncFace()
  nextTick(syncLabClamp)
  if (sleeveEl.value) registerDecor(sleeveEl.value, () => (decorReady.value = true))
})
onBeforeUnmount(() => {
  root.value?.removeEventListener('load', onFaceLoad, true)
  root.value?.removeEventListener('error', onFaceError, true)
  if (labEntry) unregisterLab(labEntry)
  if (sleeveEl.value) unregisterDecor(sleeveEl.value)
  labEntry = null
})
watch([() => props.card.name, () => props.card.level], () => nextTick(syncLabClamp))
watch(
  () => props.card.def.cardCode,
  () => {
    faceState.value = 'loading'
    nextTick(syncFace)
  },
)

/* Last pointer press on the face: the tap guard compares the lift click
 * against it (touch only; mouse clicks are never gated). */
const press = ref<{ type: string; t: number; x: number; y: number; dist: number } | null>(null)

function onPointerDown(e: PointerEvent) {
  press.value = { type: e.pointerType, t: e.timeStamp, x: e.clientX, y: e.clientY, dist: 0 }
}
function onPointerMove(e: PointerEvent) {
  const p = press.value
  if (!p || e.pointerType !== p.type) return
  if (e.pointerType === 'mouse' && e.buttons === 0) return
  p.dist = Math.max(p.dist, Math.hypot(e.clientX - p.x, e.clientY - p.y))
}
function onPointerCancel() {
  press.value = null
}

/* One-shot feedback classes, cleared on animationend. */
const bump = ref(false)
const shake = ref(false)
const flagPulse = ref(false)
watch(
  () => props.count,
  (n, o) => {
    if (n !== o) bump.value = true
  },
)

function onFaceClick(e: MouseEvent) {
  if (disabled.value) {
    flagPulse.value = true
    return
  }
  if (maxed.value) {
    shake.value = true
    emit('atLimit', props.card.art)
    return
  }
  const p = press.value
  if (p && p.type === 'touch' && !isTap(e.timeStamp - p.t, p.dist)) return // long-press preview owns this gesture
  emit('add', props.card.art)
}

function onFaceContext(e: MouseEvent) {
  e.preventDefault()
  if (!disabled.value && props.count > 0) emit('remove', props.card.art)
  else if (!menuOpen.value) toggleMenu()
}

function endBadgeAnim() {
  bump.value = false
  shake.value = false
}

function onBadgeClick() {
  if (props.count > 0) emit('remove', props.card.art)
  else emit('add', props.card.art)
}

const badgeLabel = computed(() =>
  props.count > 0
    ? `${props.labels.removeOne(props.card.name)} ${props.count}/${max.value}`
    : props.labels.addOne(props.card.name),
)

function closeMenu() {
  menuOpen.value = false
}

function menuAction(action: () => void) {
  closeMenu()
  action()
}

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside)
})

function onOutside(e: PointerEvent) {
  if (!(e.target as HTMLElement)?.closest?.('.tile-menu-wrap')) closeMenu()
}

const menuDown = ref(false)

function toggleMenu() {
  menuOpen.value = !menuOpen.value
  if (menuOpen.value) {
    document.addEventListener('pointerdown', onOutside)
    /* Upward is the default (the trigger sits at the face bottom), but a
     * short face (lazy/unloaded art) or a short scrollport can clip the menu
     * above the grid's top edge -- flip down when it does not fit. */
    menuDown.value = false
    nextTick(() => {
      const menu = root.value?.querySelector('.tile-menu')
      const grid = root.value?.closest('.card-grid')
      if (!menu || !grid) return
      const m = menu.getBoundingClientRect()
      const g = grid.getBoundingClientRect()
      if (m.top < g.top) menuDown.value = true
    })
  } else document.removeEventListener('pointerdown', onOutside)
}
</script>

<template>
  <div
    ref="root"
    class="tile"
    role="group"
    :aria-label="`${card.name} – ${card.level ?? 0}`"
    :class="{
      added,
      maxed,
      'tile--disabled': disabled,
      'tile--loading': faceState === 'loading',
      'tile--error': faceState === 'error',
    }"
    :title="disabledReason ?? undefined"
  >
    <!-- WP16 sleeve VC: the bag wraps the face; decorative layers are
         absolute + code-seeded so they never shift the reserved face box. -->
    <div ref="sleeveEl" class="sleeve" :class="{ 'sleeve--decor': decorReady }">
      <span v-if="decorReady" class="sleeve-flap" :class="sleeve.flap" aria-hidden="true"></span>
      <span v-if="decorReady" class="sleeve-wear" aria-hidden="true"></span>
      <div
        class="tile-face"
        :style="{ '--tile-back': `url('${backUrl}')`, '--tile-aspect': faceAspect }"
        @click="onFaceClick"
        @contextmenu="onFaceContext"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointercancel="onPointerCancel"
      >
        <CardImage
          :key="faceKey"
          :card="card.def"
          :data-image-id="card.def.cardCode"
          :alt="card.name"
        />
        <!-- WP6: the previewHint locale finally has a consumer -- a hover-only
           chip on the tile (fine pointers); touch reads the menu instead. -->
        <span class="tile-hint" aria-hidden="true">{{ labels.previewHint }}</span>
        <!-- WP7: a dead face keeps the card back and offers a retry; the click
           never reaches the add affordance. -->
        <button
          v-if="faceState === 'error'"
          type="button"
          class="tile-retry"
          :aria-label="labels.retry"
          :title="labels.loadFailed"
          @click.stop="retryFace"
          @pointerdown.stop
        >
          <ArrowPathIcon aria-hidden="true" />
          <span class="retry-text">{{ labels.retry }}</span>
        </button>
        <span
          v-if="disabled"
          class="tile-flag"
          :class="{ 'tile-flag--pulse': flagPulse }"
          @animationend="flagPulse = false"
          >{{ disabledReason }}</span
        >

        <!-- Count badge (R3 §4): top-right stadium, four states. Disabled cards
           render none (the flag already explains why). -->
        <button
          v-if="!disabled"
          type="button"
          class="tile-badge"
          :class="{
            'tile-badge--zero': count === 0,
            'tile-badge--full': maxed,
            'tile-badge--bump': bump,
            'tile-badge--shake': shake,
          }"
          :aria-label="badgeLabel"
          :title="badgeLabel"
          @click.stop="onBadgeClick"
          @animationend="endBadgeAnim"
        >
          <span class="badge-plus" aria-hidden="true">+</span>
          <span class="badge-count" aria-hidden="true">{{ count }}/{{ max }}</span>
        </button>

        <!-- "…" survives the footer as a face overlay; menu opens upward so it
           never spills past the scrolling grid's bottom edge. -->
        <span class="tile-menu-wrap">
          <button
            type="button"
            class="tile-icon"
            :aria-label="labels.more"
            :title="labels.more"
            :aria-expanded="menuOpen"
            aria-haspopup="menu"
            @click.stop="toggleMenu"
          >
            …
          </button>
          <div
            v-if="menuOpen"
            class="tile-menu"
            :class="{ 'tile-menu--down': menuDown }"
            role="menu"
            @click.stop
          >
            <!-- issue 6: the add-block reason leads the mobile menu (desktop
                 also carries it as the tile title/tooltip) -->
            <p v-if="disabledReason" class="tile-menu-reason">{{ disabledReason }}</p>
            <button
              type="button"
              role="menuitem"
              :disabled="disabled || maxed"
              @click="menuAction(() => emit('add', card.art))"
            >
              {{ labels.addOne(card.name) }}
            </button>
            <button
              type="button"
              role="menuitem"
              :disabled="disabled || maxed"
              @click="menuAction(() => emit('addMax', card.art))"
            >
              {{ labels.addMax }}
            </button>
            <button
              type="button"
              role="menuitem"
              :disabled="count === 0"
              @click="menuAction(() => emit('remove', card.art))"
            >
              {{ t('deckBuilder.card.removeOne', { name: card.name }) }}
            </button>
            <button
              type="button"
              role="menuitem"
              :disabled="count === 0"
              @click="menuAction(() => emit('removeAll', card.art))"
            >
              {{ labels.removeAll }}
            </button>
            <button type="button" role="menuitem" @click="menuAction(() => emit('details', card))">
              {{ labels.viewDetails }}
            </button>
          </div>
        </span>
      </div>
      <span
        v-if="decorReady"
        class="sleeve-tape"
        aria-hidden="true"
        :style="{ '--ta': sleeve.ta, '--tx': sleeve.tx, '--ty': sleeve.ty, '--tw': sleeve.tw }"
      ></span>
      <span
        v-if="decorReady && sleeve.tape2"
        class="sleeve-tape sleeve-tape--art"
        aria-hidden="true"
        :style="{
          '--ta': sleeve.tape2.ta,
          '--tx': sleeve.tape2.tx,
          '--ty': sleeve.tape2.ty,
          '--tw': sleeve.tape2.tw,
        }"
      ></span>
      <span
        ref="labEl"
        class="sleeve-lab"
        :class="{ 'sleeve-lab--clamped': labClamped }"
        aria-hidden="true"
        :title="`${card.name} – ${roman}`"
        :style="{
          '--lr': sleeve.lr,
          '--lo': sleeve.lo,
          '--ly': sleeve.ly,
          '--units': sleeve.units,
        }"
      >
        <span class="sleeve-lab-text">
          <!-- WP17 ISSUE-6: phones wrap the full name as plain text (no
               per-char jitter boxes => ~10 fewer nodes per tile); desktop
               keeps the seeded pen jitter. -->
          <template v-if="!coarsePointer">{{ handName }}</template>
          <i
            v-for="(ch, i) in handChars"
            v-else
            :key="i"
            :style="{ '--cr': sleeve.chars[i].cr, '--cy': sleeve.chars[i].cy }"
            >{{ ch }}</i
          >
          <span class="sleeve-sep">–</span>
          <b class="sleeve-rom" :class="{ xp: (card.level ?? 0) > 0 }">{{ roman }}</b>
        </span>
        <span v-if="labClamped" class="sleeve-ellipsis" aria-hidden="true">…</span>
      </span>
    </div>
  </div>
</template>

<style scoped>
.tile-menu-reason {
  margin: 0 0 4px;
  padding: 0 8px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--stamp-oxide);
}
.tile {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.tile-face {
  position: relative;
  cursor: pointer;
  border-radius: 10px;
  outline: 1px solid transparent;
  outline-offset: 2px;
  transition: outline-color 120ms ease-out;

  /* CardImage carries its own 10px margin; neutralize it so the grid gap rules.
     Top-level (below) with the .tile-face prefix: CardImage's own scoped rule
     has equal specificity and can inject later, so nesting alone loses. */
}

/* CardImage neutralization, top-level so the scoped :deep outranks the
   shared component's own equal-specificity rule regardless of inject order. */
.tile-face :deep(.card-container) {
  margin: 0;
  max-width: none;
  width: 100%;
  transition: transform 80ms ease-out;
}
.tile-face :deep(.card) {
  width: 100%;
  height: auto;
  display: block;
}

/* R3 §4.4: the shared flip button defaults to top-right, exactly the badge
   seat. Move it top-left INSIDE this tile only; CardImage body untouched.
   Top-level (not nested) so the scoped :deep transform is unambiguous. */
.tile-face :deep(.card-container .front button),
.tile-face :deep(.card-container .back button) {
  top: 5px;
  /* Issue-3: the level chip left the face for a tab above it, but the flip
     seat stays one chip-width right so it never lands on the printed
     resource-cost banner at the face's top-left (tile-scoped, CardImage
     body untouched). */
  left: 34px;
  right: auto;
}
/* WP7: tile-level face placeholder. Until the scan decodes (or once it has
   failed for good) the face shows the card back at the reserved scan aspect,
   so the grid never jumps and a broken icon never leaks. Shared CardImage is
   styled only through this tile's scoped :deep. */
.tile--loading .tile-face :deep(img.card-front),
.tile--error .tile-face :deep(img.card-front) {
  opacity: 0;
  width: 100%;
  height: auto;
  aspect-ratio: var(--tile-aspect);
  object-fit: cover;
  background: var(--tile-back) center / cover no-repeat;
}
.tile--loading .tile-face::after {
  content: '';
  position: absolute;
  left: 10%;
  right: 10%;
  bottom: 6px;
  height: 2px;
  background: var(--brass-rule);
  animation: tile-load 1.2s ease-in-out infinite;
}
@keyframes tile-load {
  0%,
  100% {
    opacity: 0.25;
  }
  50% {
    opacity: 0.9;
  }
}
/* Bottom-centre, never over the face centre: the face stays the add
   affordance even when its art is dead. */
.tile-retry {
  position: absolute;
  left: 50%;
  bottom: 6px;
  translate: -50% 0;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: var(--surface-panel);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--brass-rule);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
}
.tile-retry svg {
  width: 14px;
  height: 14px;
}
@media (prefers-reduced-motion: reduce) {
  .tile--loading .tile-face::after {
    animation: none;
  }
}

/* Press feedback (R3 §3.2.1). */
.tile-face:active :deep(.card-container) {
  transform: scale(0.97);
}

.tile:hover .tile-face,
.tile:focus-within .tile-face {
  outline-color: var(--brass-rule);
}

.tile--disabled .tile-face {
  opacity: 0.42;
  filter: grayscale(0.55);
  transition:
    opacity 120ms ease-out,
    filter 120ms ease-out;
}
.tile--disabled:hover .tile-face {
  opacity: 0.85;
  filter: grayscale(0);
}

.tile-flag {
  position: absolute;
  left: 4px;
  bottom: 4px;
  /* leave room for the bottom-right menu overlay */
  max-width: calc(100% - 40px);
  background: color-mix(in srgb, var(--surface-deep) 82%, transparent);
  color: var(--parchment-dim);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  font-size: 12px;
  line-height: 1.3;
  padding: 1px 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
}
.tile-flag--pulse {
  animation: flag-pulse 200ms ease-out;
}
@keyframes flag-pulse {
  0% {
    opacity: 1;
  }
  40% {
    opacity: 0.45;
  }
  100% {
    opacity: 1;
  }
}

/* Count badge: stadium, four states (R3 §4.2). */
.tile-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 2;
  height: 24px;
  min-width: 24px;
  padding: 0 7px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--surface-deep) 78%, transparent);
  color: var(--parchment);
  border: 1px solid var(--brass-border);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    background-color 160ms ease-out,
    color 160ms ease-out,
    border-color 120ms ease-out;
}
.tile-badge:hover {
  border-color: var(--brass-rule);
}
.badge-plus {
  display: none;
  font-size: 16px;
  font-weight: 700;
  line-height: 1;
}
/* 0 copies: hidden on fine pointers (hover/focus ghost teaches the seat),
 * a "+" affordance always visible on coarse pointers. */
.tile-badge--zero {
  visibility: hidden;
  background: transparent;
  color: var(--warm-muted);
  border-color: color-mix(in srgb, var(--brass-border) 60%, transparent);
}
.tile:hover .tile-badge--zero,
.tile:focus-within .tile-badge--zero {
  visibility: visible;
}
/* full: the app-wide "maxed count" spelling, same family as .brass-badge */
.tile-badge--full {
  background: var(--brass-badge);
  color: var(--ink);
  border-color: var(--brass-rule);
}
.tile-badge--bump {
  animation: badge-bump 180ms ease-out;
}
@keyframes badge-bump {
  0% {
    transform: scale(1);
  }
  45% {
    transform: scale(1.22);
  }
  100% {
    transform: scale(1);
  }
}
.tile-badge--shake {
  animation: badge-shake 220ms ease-out;
}
@keyframes badge-shake {
  0% {
    transform: translateX(0);
  }
  20% {
    transform: translateX(-2px);
  }
  40% {
    transform: translateX(2px);
  }
  60% {
    transform: translateX(-1px);
  }
  80% {
    transform: translateX(1px);
  }
  100% {
    transform: translateX(0);
  }
}

/* WP6: hover-only hint chip, bottom-left (flip owns top-left, menu bottom-right). */
.tile-hint {
  position: absolute;
  left: 6px;
  bottom: 6px;
  padding: 2px 6px;
  border-radius: 2px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--warm-muted);
  background: color-mix(in srgb, var(--surface-panel) 82%, transparent);
  opacity: 0;
  pointer-events: none;
  transition: opacity 120ms;
}
.tile:hover .tile-hint {
  opacity: 1;
}
@media (hover: none) {
  .tile-hint {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tile-hint {
    transition: none;
  }
}

/* "…" overlay, bottom-right; upward menu. */
.tile-menu-wrap {
  position: absolute;
  right: 6px;
  bottom: 6px;
  z-index: 3;
  display: inline-flex;
  visibility: hidden;
}
.tile:hover .tile-menu-wrap,
.tile:focus-within .tile-menu-wrap {
  visibility: visible;
}

.tile-icon {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--surface-deep) 78%, transparent);
  border: 1px solid var(--brass-border);
  border-radius: 2px;
  color: var(--warm-muted);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
  transition:
    color 120ms ease-out,
    background-color 120ms ease-out;
}
.tile-icon:hover:not(:disabled) {
  color: var(--parchment);
  background: var(--surface-tab-on);
}
.tile-icon:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.tile-menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 4px);
  z-index: var(--z-index-50);
  min-width: 160px;
  display: flex;
  flex-direction: column;
  background: var(--surface-panel);
  border: 1px solid var(--brass-border);
  border-radius: 4px;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55);
  padding: 4px;
}
.tile-menu--down {
  bottom: auto;
  top: calc(100% + 4px);
}
.tile-menu button {
  background: transparent;
  border: none;
  border-radius: 2px;
  color: var(--parchment-dim);
  font-size: 13px;
  text-align: left;
  padding: 6px 8px;
  cursor: pointer;
}
.tile-menu button:hover:not(:disabled) {
  background: var(--surface-tab-on);
  color: var(--parchment);
}
.tile-menu button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Coarse pointers have no hover: menu and 0-state badge stay visible. */
@media (pointer: coarse) {
  .tile-menu-wrap {
    visibility: visible;
  }
  .tile-badge--zero {
    visibility: visible;
    background: color-mix(in srgb, var(--surface-deep) 78%, transparent);
    color: var(--brass-step);
    border-color: var(--brass-border);
  }
  .tile-badge--zero .badge-plus {
    display: inline;
  }
  .tile-badge--zero .badge-count {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tile-face,
  .tile-icon,
  .tile-badge,
  .tile--disabled .tile-face,
  .tile-face :deep(.card-container) {
    transition-duration: 0.01s;
  }
  .tile-badge--bump,
  .tile-badge--shake,
  .tile-flag--pulse {
    animation: none;
  }
  .tile-face:active :deep(.card-container) {
    transform: none;
  }
}
</style>
