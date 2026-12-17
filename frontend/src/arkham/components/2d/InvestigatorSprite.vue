<script setup lang="ts">
/* WP19 S0 — procedural paper-doll placeholder.
 *
 * U3: the production character is a single clear-line portrait cut into a
 * silhouette and posed procedurally. This placeholder exercises exactly that
 * interface -- parts + transforms, no flipbook, no Spine -- with geometric
 * pieces, so swapping in the user's portrait later is an asset change, not a
 * rewrite. `portrait` is the seam: when supplied it replaces the body parts
 * with the cutout, and the same pose transforms apply.
 *
 * Only public counters are rendered (publicInvestigatorView). Another seat's
 * hand is never touched here (A10).
 */
import { computed } from 'vue'
import type { PublicInvestigatorView } from './DirectorQueue'

export type SpritePose = 'idle' | 'walk' | 'investigate' | 'fight' | 'evade'

const props = withDefaults(
  defineProps<{
    investigator: PublicInvestigatorView
    x?: number
    y?: number
    scale?: number
    pose?: SpritePose
    /* S4 seam: the user-supplied cutout. Absent in the prototype. */
    portrait?: string | null
    /* Phase of the procedural walk cycle, 0..1. Supplied by the renderer, not
     * by a random source, so beats stay deterministic (A7). */
    cycle?: number
  }>(),
  { x: 0, y: 0, scale: 1, pose: 'idle', portrait: null, cycle: 0 },
)

const swing = computed(() => Math.sin(props.cycle * Math.PI * 2))

const limbAngles = computed(() => {
  switch (props.pose) {
    case 'walk':
      return {
        armFront: 24 * swing.value,
        armBack: -24 * swing.value,
        legFront: -18 * swing.value,
        legBack: 18 * swing.value,
        torso: 2,
      }
    case 'investigate':
      return { armFront: -58, armBack: 12, legFront: -4, legBack: 6, torso: 10 }
    case 'fight':
      return { armFront: -84, armBack: 28, legFront: -14, legBack: 18, torso: -4 }
    case 'evade':
      return { armFront: 46, armBack: -40, legFront: 26, legBack: -22, torso: -12 }
    default:
      return { armFront: 6, armBack: -6, legFront: 0, legBack: 0, torso: 0 }
  }
})

const rootStyle = computed(() => ({
  transform: `translate3d(${props.x}px, ${props.y}px, 0) scale(${props.scale})`,
}))
</script>

<template>
  <div
    class="dk2-sprite"
    data-investigator-sprite
    :data-investigator-id="investigator.id"
    :data-pose="pose"
    :data-viewer="investigator.isViewer ? 'true' : 'false'"
    :style="rootStyle"
  >
    <img v-if="portrait" class="dk2-cutout" :src="portrait" alt="" />
    <template v-else>
      <div class="dk2-part dk2-head" data-part="head" />
      <div
        class="dk2-part dk2-torso"
        data-part="torso"
        :style="{ transform: `rotate(${limbAngles.torso}deg)` }"
      />
      <div
        class="dk2-part dk2-arm dk2-arm--back"
        data-part="arm-back"
        :style="{ transform: `rotate(${limbAngles.armBack}deg)` }"
      />
      <div
        class="dk2-part dk2-leg dk2-leg--back"
        data-part="leg-back"
        :style="{ transform: `rotate(${limbAngles.legBack}deg)` }"
      />
      <div
        class="dk2-part dk2-leg dk2-leg--front"
        data-part="leg-front"
        :style="{ transform: `rotate(${limbAngles.legFront}deg)` }"
      />
      <div
        class="dk2-part dk2-arm dk2-arm--front"
        data-part="arm-front"
        :style="{ transform: `rotate(${limbAngles.armFront}deg)` }"
      />
    </template>
    <div class="dk2-counters" data-counters>
      <span v-if="investigator.clues > 0" class="dk2-counter" data-counter="clue">{{
        investigator.clues
      }}</span>
      <span v-if="investigator.damage > 0" class="dk2-counter" data-counter="damage">{{
        investigator.damage
      }}</span>
      <span v-if="investigator.horror > 0" class="dk2-counter" data-counter="horror">{{
        investigator.horror
      }}</span>
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use './dioramaStyles' as dk;

.dk2-sprite {
  @include dk.diorama-tokens;
  position: absolute;
  left: 0;
  top: 0;
  width: 48px;
  height: 96px;
  transform-origin: 50% 100%;
  pointer-events: none;
}

.dk2-cutout {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.dk2-part {
  position: absolute;
  background: var(--dk2-sprite);
  border: 2px solid var(--dk2-sprite-line);
  transform-origin: 50% 0;
}

.dk2-head {
  left: 14px;
  top: 0;
  width: 20px;
  height: 20px;
  border-radius: 50%;
}
.dk2-torso {
  left: 16px;
  top: 20px;
  width: 16px;
  height: 34px;
}
.dk2-arm {
  left: 20px;
  top: 24px;
  width: 6px;
  height: 30px;
}
.dk2-arm--back {
  opacity: 0.72;
}
.dk2-leg {
  left: 19px;
  top: 52px;
  width: 7px;
  height: 38px;
}
.dk2-leg--back {
  opacity: 0.72;
}

.dk2-counters {
  position: absolute;
  top: -20px;
  left: 0;
  display: flex;
  gap: 3px;
}
/* 12px floor: the mobile font gate counts anything smaller as a violation. */
.dk2-counter {
  min-width: 16px;
  padding: 0 3px;
  font-size: 12px;
  line-height: 16px;
  text-align: center;
  color: var(--dk2-ink);
  background: var(--dk2-clue);
  border-radius: 8px;
}
</style>
