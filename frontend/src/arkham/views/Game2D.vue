<script setup lang="ts">
/* WP19 S0 — placeholder shell for the 2D campaign view.
 *
 * S1 fills this in: the lazy route `/games/:gameId/2d`, the route-meta +
 * localStorage opt-in gate (default OFF), the shared websocket/state
 * subscription, and the Director queue feeding Diorama. Nothing here is routed
 * yet, so the existing `/games/:gameId` behaviour is untouched and the
 * production bundle is unchanged by S0.
 *
 * Red lines honoured by construction: Game.vue is not refactored, the shared
 * card components are not modified, and the engine is not touched.
 */
withDefaults(defineProps<{ gameId: string; spectate?: boolean }>(), { spectate: false })
</script>

<template>
  <div class="game2d-shell" data-game2d-shell>
    <!-- S0: intentionally empty. The stage component lives in components/2d and
         is exercised by the fixture harness until S1 wires the live view. -->
    <slot />
  </div>
</template>

<style scoped>
.game2d-shell {
  position: relative;
  width: 100%;
}
</style>
