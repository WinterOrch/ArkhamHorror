<script lang="ts" setup>
/* One collection tile (visual-analysis §4.5): the printed face (CardImage, so
 * hover/long-press preview and flip come from the shared CardOverlay contract)
 * plus a footer row outside the face -- "已加入 n/m" left, "…" and "+" right.
 * Single click/tap opens the details modal; double-click adds; the footer "+"
 * adds and the "…" menu carries the rest. A click is held briefly so a
 * double-click can cancel it and add instead of opening the modal. */
import { ref, computed, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import CardImage from '@/arkham/components/CardImage.vue'
import type { CatalogCard } from '@/arkham/deckBuilderCatalog'

const props = defineProps<{
  card: CatalogCard
  count: number
  /* Why the card cannot be added, or null when it can. Drives the disabled
   * face treatment and the tooltip (interaction-analysis §3.2.5). */
  disabledReason: string | null
}>()

const emit = defineEmits<{
  add: [code: string]
  remove: [code: string]
  addMax: [code: string]
  removeAll: [code: string]
  details: [card: CatalogCard]
}>()

const { t } = useI18n()

const max = computed(() => props.card.maxCopies)
const maxed = computed(() => props.count >= max.value && max.value > 0)
const added = computed(() => props.count > 0)
const disabled = computed(() => props.disabledReason !== null)

const menuOpen = ref(false)
let clickTimer: number | null = null

function onFaceClick() {
  if (clickTimer !== null) return // a double-click is in flight
  clickTimer = window.setTimeout(() => {
    clickTimer = null
    emit('details', props.card)
  }, 240)
}

function onFaceDblClick() {
  if (clickTimer !== null) {
    window.clearTimeout(clickTimer)
    clickTimer = null
  }
  if (!disabled.value) emit('add', props.card.art)
}

function closeMenu() {
  menuOpen.value = false
}

function menuAction(action: () => void) {
  closeMenu()
  action()
}

onBeforeUnmount(() => {
  if (clickTimer !== null) window.clearTimeout(clickTimer)
  document.removeEventListener('pointerdown', onOutside)
})

function onOutside(e: PointerEvent) {
  if (!(e.target as HTMLElement)?.closest?.('.tile-menu-wrap')) closeMenu()
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value
  if (menuOpen.value) document.addEventListener('pointerdown', onOutside)
  else document.removeEventListener('pointerdown', onOutside)
}

const addedLabel = computed(() => t('deckBuilder.card.added', { n: props.count, m: max.value }))
</script>

<template>
  <div
    class="tile"
    :class="{ added, maxed, 'tile--disabled': disabled }"
    :title="disabledReason ?? undefined"
    role="group"
    :aria-label="card.name"
  >
    <div class="tile-face" @click="onFaceClick" @dblclick="onFaceDblClick">
      <CardImage :card="card.def" :data-image-id="card.def.cardCode" :alt="card.name" />
      <span v-if="disabled" class="tile-flag">{{ disabledReason }}</span>
    </div>

    <div class="tile-footer">
      <span class="tile-count" :class="{ 'tile-count--on': added, 'brass-badge': maxed }">{{
        addedLabel
      }}</span>
      <span class="tile-buttons">
        <span class="tile-menu-wrap">
          <button
            type="button"
            class="tile-icon"
            :aria-label="t('deckBuilder.card.more')"
            :title="t('deckBuilder.card.more')"
            :aria-expanded="menuOpen"
            aria-haspopup="menu"
            @click.stop="toggleMenu"
          >
            …
          </button>
          <div v-if="menuOpen" class="tile-menu" role="menu" @click.stop>
            <button
              type="button"
              role="menuitem"
              :disabled="disabled || maxed"
              @click="menuAction(() => emit('add', card.art))"
            >
              {{ t('deckBuilder.card.addOne', { name: card.name }) }}
            </button>
            <button
              type="button"
              role="menuitem"
              :disabled="disabled || maxed"
              @click="menuAction(() => emit('addMax', card.art))"
            >
              {{ t('deckBuilder.card.addMax') }}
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
              {{ t('deckBuilder.card.removeAll') }}
            </button>
            <button type="button" role="menuitem" @click="menuAction(() => emit('details', card))">
              {{ t('deckBuilder.card.viewDetails') }}
            </button>
          </div>
        </span>
        <button
          type="button"
          class="tile-icon tile-add"
          :disabled="disabled || maxed"
          :aria-label="t('deckBuilder.card.addOne', { name: card.name })"
          :title="
            disabledReason ??
            (maxed
              ? t('deckBuilder.card.atLimit')
              : t('deckBuilder.card.addOne', { name: card.name }))
          "
          @click.stop="emit('add', card.art)"
        >
          +
        </button>
      </span>
    </div>
  </div>
</template>

<style scoped>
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

  /* CardImage carries its own 10px margin; neutralize it so the grid gap rules. */
  :deep(.card-container) {
    margin: 0;
    max-width: none;
    width: 100%;
  }
  :deep(.card) {
    width: 100%;
    height: auto;
    display: block;
  }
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
  max-width: calc(100% - 8px);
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

.tile-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  height: 26px;
  margin-top: 8px;
}

.tile-count {
  font-size: 12px;
  color: var(--warm-muted);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tile-count--on {
  color: var(--parchment);
}
.tile-count.brass-badge {
  color: var(--ink);
}

.tile-buttons {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.tile-icon {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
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
.tile-add {
  font-size: 18px;
  font-weight: 700;
}

.tile-menu-wrap {
  position: relative;
  display: inline-flex;
}

.tile-menu {
  position: absolute;
  right: 0;
  top: calc(100% + 4px);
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

@media (prefers-reduced-motion: reduce) {
  .tile-face,
  .tile-icon,
  .tile--disabled .tile-face {
    transition-duration: 0.01s;
  }
}
</style>
