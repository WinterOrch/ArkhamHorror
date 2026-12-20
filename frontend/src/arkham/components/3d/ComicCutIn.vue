<script setup lang="ts">
/* WP25-6 — comic cut-in panel (DOM, NOT WebGL).
 *
 * A skewed black-frame / white-edge comic panel that fires on a result beat or
 * the local player's own card play. SEQ-GATED: it auto-collapses once the engine
 * sequence advances past the cut-in's sequence (activeCutIn / autoCollapsed).
 * Layer order: above the fog overlay, below the HUD/drawer (DEVIATION-LAYER-ORDER).
 */
import { computed } from 'vue'
import { activeCutIn, type CutIn } from './cutInContract'

const props = defineProps<{
  cutIns: CutIn[]
  currentSeq: number
  label?: string
}>()

const active = computed(() => activeCutIn(props.cutIns, props.currentSeq))
</script>

<template>
  <Transition name="dk6-cutin">
    <div v-if="active" class="dk6-cutin" data-comic-cutin :data-cutin-seq="active.seq">
      <div class="dk6-cutin-frame">
        <span class="dk6-cutin-label">{{ label ?? '' }}</span>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.dk6-cutin {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 4; /* above fog (z3), below HUD/drawer */
}
.dk6-cutin-frame {
  /* skewed comic panel: black frame, white edge — runtime color-mix, no new hex. */
  transform: skewX(-8deg);
  padding: 18px 42px;
  background: color-mix(in srgb, var(--ink) 92%, transparent);
  border: 3px solid var(--paper-bright);
  box-shadow: 0 0 0 6px color-mix(in srgb, var(--ink) 80%, transparent);
}
.dk6-cutin-label {
  display: block;
  transform: skewX(8deg);
  font-size: 22px;
  letter-spacing: 0.08em;
  color: var(--paper-bright);
  text-transform: uppercase;
}
.dk6-cutin-enter-active,
.dk6-cutin-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.dk6-cutin-enter-from,
.dk6-cutin-leave-to {
  opacity: 0;
  transform: scale(0.92);
}
</style>
