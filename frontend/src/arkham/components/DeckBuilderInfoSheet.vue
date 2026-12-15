<script setup lang="ts">
/* Issue 6: mobile bottom sheet shell for investigator info (picker preview +
 * header expand). Fixed overlay => opening/closing cannot shift the page
 * (CLS 0). Focus trap + Esc + focus restore, same contract as the facet
 * sheet from issue 4. */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  open: boolean
  title: string
  confirmLabel?: string | null
  /* WP18 P2: the avatar lives in the sheet header, baseline-aligned with the
     name (56-64px), never duplicated in the body. */
  face?: string | null
  faceAlt?: string
}>()
const emit = defineEmits<{ close: []; confirm: [] }>()
const { t } = useI18n()
const sheetEl = ref<HTMLElement | null>(null)
let lastFocus: HTMLElement | null = null

watch(
  () => props.open,
  async (open) => {
    if (open) {
      lastFocus = document.activeElement as HTMLElement | null
      await nextTick()
      sheetEl.value?.focus({ preventScroll: true })
    } else {
      /* WP17 ISSUE-6: restoring focus synchronously during the confirm patch
         forced a full-page layout (profiled 2.9s in focus()). Defer to the
         next frame and never scroll: the grid is still mounting. */
      const target = lastFocus
      lastFocus = null
      setTimeout(() => {
        if (target?.isConnected) target.focus({ preventScroll: true })
      })
    }
  },
)
onBeforeUnmount(() => {
  if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true })
})

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    emit('close')
    return
  }
  if (e.key !== 'Tab' || !sheetEl.value) return
  const items = Array.from(
    sheetEl.value.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => !el.hasAttribute('disabled'))
  if (!items.length) return
  const first = items[0]
  const last = items[items.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}
</script>

<template>
  <div v-if="open" class="info-backdrop" @click.self="emit('close')">
    <div
      ref="sheetEl"
      class="info-sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      tabindex="-1"
      @keydown="onKey"
    >
      <header class="info-sheet-head">
        <img
          v-if="face"
          class="info-sheet-face"
          :src="face"
          :alt="faceAlt ?? title"
          loading="lazy"
        />
        <h3 class="info-sheet-title">{{ title }}</h3>
        <button
          type="button"
          class="brass-close"
          :aria-label="t('deckBuilder.mobile.closeSheet')"
          @click="emit('close')"
        >
          ×
        </button>
      </header>
      <div class="info-sheet-body">
        <slot />
      </div>
      <div v-if="confirmLabel" class="info-sheet-foot">
        <button type="button" class="brass-primary info-confirm" @click="emit('confirm')">
          {{ confirmLabel }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.info-backdrop {
  position: fixed;
  inset: 0;
  z-index: calc(var(--z-modal-overlay) + 10);
  background: rgb(0 0 0 / 0.62);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.info-sheet {
  width: 100%;
  max-width: 560px;
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  background: var(--surface-panel);
  /* WP17 ISSUE-5: dark surface => light paper ink for the dossier body */
  --info-ink: var(--paper-bright);
  --info-muted: color-mix(in srgb, var(--paper-bright) 78%, var(--surface-panel));
  --info-bad: color-mix(in srgb, var(--stamp-oxide) 30%, var(--paper-bright));
  --info-surface: var(--surface-panel);
  border-top: 2px solid var(--brass-border);
  border-radius: 10px 10px 0 0;
  outline: none;
}
.info-sheet-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--brass-border);
}
/* WP18 P2: 60px portrait, paper edge, same baseline row as the title */
.info-sheet-face {
  width: 60px;
  height: 85px;
  object-fit: cover;
  border-radius: 3px;
  border: 1px solid var(--brass-border);
  flex: none;
}
.info-sheet-title {
  flex: 1;
  min-width: 0;
}
.info-sheet-title {
  margin: 0;
  font-size: 14px;
  /* WP17 ISSUE-5: dark surface => light paper text (>=4.5) */
  color: var(--paper-bright);
}
.info-sheet-head :deep(.brass-close) {
  color: var(--paper-bright);
}
.info-sheet-body {
  overflow-y: auto;
  padding: 12px;
}
.info-sheet-foot {
  padding: 10px 12px calc(10px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--brass-border);
}
.info-confirm {
  width: 100%;
}
</style>
