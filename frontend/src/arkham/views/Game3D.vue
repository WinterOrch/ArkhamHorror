<script setup lang="ts">
/* WP25-1 — the 2.5D Three.js diorama view (decision-gate spike).
 *
 * Gated identically to the 2D diorama: route meta `diorama: true` AND the
 * localStorage opt-in, default OFF. With the flag off this view redirects to the
 * classic board and renders nothing, so the main bundle ships zero three bytes.
 *
 * Only the rendering layer is Three.js (U1-REV). The engine stays authoritative;
 * the WS / beat presenter integration lands in WP25-7. This spike mounts the
 * procedural room shell + alpha paper-doll + 2D LOS fog to prove the rendering
 * architecture (on-demand dual mode, dispose, contextlost, GPU ledger).
 */
import { computed, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { dioramaAllowed } from '@/arkham/dioramaGate'
import { installDioramaMessages } from '@/arkham/components/2d/dioramaMessages'
import { useDioramaGame } from '@/arkham/composables/useDioramaGame'
import BuildingDiorama from '@/arkham/components/3d/BuildingDiorama.vue'

const props = withDefaults(defineProps<{ gameId: string; spectate?: boolean }>(), {
  spectate: false,
})

installDioramaMessages()
const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const allowed = dioramaAllowed(route.meta as Record<string, unknown>)
if (!allowed) void router.replace(`/games/${props.gameId}`)

const spectate = computed(() => props.spectate)

/* WP25-2: the whole-building cross-section from the live wire (three-state
 * volumes). The beat presenter / WS choreography lands in WP25-7; here the
 * building reads the engine-authoritative locations directly. */
const { game, dispose } = useDioramaGame(props.gameId, props.spectate)
const locations = computed(() => game.value?.locations ?? {})
onBeforeUnmount(dispose)
</script>

<template>
  <div v-if="allowed" class="dk3-view" data-three-view>
    <header class="dk3-topbar">
      <router-link class="dk3-back" :to="`/games/${gameId}`" data-back-to-classic>
        {{ t('diorama.classicView') }}
      </router-link>
      <span v-if="spectate" class="dk3-spectate" data-spectate-badge>
        {{ t('diorama.spectating') }}
      </span>
    </header>
    <div class="dk3-stage-wrap">
      <BuildingDiorama :locations="locations" initial-mode="overview" />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.dk3-view {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  background: var(--surface-deep);
}
.dk3-topbar {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px;
  font-size: 14px;
}
.dk3-back {
  padding: 4px 10px;
  color: var(--paper-bright);
  background: var(--surface-panel);
  border: 1px solid var(--warm-dim);
  border-radius: 4px;
  text-decoration: none;
}
.dk3-spectate {
  padding: 2px 8px;
  font-size: 13px;
  color: var(--ink);
  background: var(--dk2-clue);
  border-radius: 4px;
}
.dk3-stage-wrap {
  flex: 1;
  min-height: 0;
}
</style>
