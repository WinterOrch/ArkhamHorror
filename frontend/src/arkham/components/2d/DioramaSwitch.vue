<script setup lang="ts">
/* WP19 S1 — the incremental "switch to 2D" entry.
 *
 * Renders NOTHING unless the route is the classic game board AND the opt-in is
 * on, so with the flag off the existing view is byte-for-byte unchanged (no
 * extra node, no extra request). Game.vue itself is frozen by the work order,
 * which is why the entry lives here rather than inside it.
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { isDioramaOptedIn, dioramaCapability } from '@/arkham/dioramaGate'
import { installDioramaMessages } from '@/arkham/components/2d/dioramaMessages'

installDioramaMessages()

const route = useRoute()
const { t } = useI18n()

const visible = computed(
  () => route.name === 'Game' && isDioramaOptedIn() && dioramaCapability().ok,
)
const target = computed(() => `/games/${String(route.params.gameId ?? '')}/2d`)
</script>

<template>
  <router-link v-if="visible" class="dk2-switch" :to="target" data-diorama-switch>
    {{ t('diorama.switchTo2D') }}
  </router-link>
</template>

<style scoped>
.dk2-switch {
  display: inline-block;
  margin: 4px 8px;
  padding: 3px 10px;
  font-size: 13px;
  color: var(--paper-bright);
  background: var(--surface-panel);
  border: 1px solid var(--warm-dim);
  border-radius: 4px;
  text-decoration: none;
}
</style>
