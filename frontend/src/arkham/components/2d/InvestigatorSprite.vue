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
    /* Luminance mask: the cutout's alpha as a second AVIF (AVIF-only). */
    portraitMask?: string | null
    /* S1-B: rendered BOX height in design px, derived from the cutout's alpha
     * bbox so the FIGURE is exactly the contract height (340 = 1.70m). Never a
     * fixed width -- that would scale the transparent margin too. */
    /* S1-B/A13: the cutout's alpha bbox + native asset size + the contract
     * height. The rendered element is cropped to the bbox so its height is
     * EXACTLY targetPx (340 = 1.70m), not the asset box incl. transparent
     * margin. Normalization uses the MASK alpha bbox, never a fixed width. */
    bbox?: [number, number, number, number] | null
    assetWidth?: number
    assetHeight?: number
    targetPx?: number
    /* Phase of the procedural walk cycle, 0..1. Supplied by the renderer, not
     * by a random source, so beats stay deterministic (A7). */
    cycle?: number
  }>(),
  {
    x: 0,
    y: 0,
    scale: 1,
    pose: 'idle',
    portrait: null,
    portraitMask: null,
    bbox: null,
    assetWidth: 570,
    assetHeight: 736,
    targetPx: 340,
    cycle: 0,
  },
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

/* Uniform scale that makes the FIGURE (alpha bbox) exactly targetPx tall. */
const spriteScale = computed(() => {
  if (!props.bbox) return props.targetPx / props.assetHeight
  const bboxH = props.bbox[3] - props.bbox[1]
  return bboxH > 0 ? props.targetPx / bboxH : props.targetPx / props.assetHeight
})
const boxWidth = computed(() => {
  if (!props.bbox) return props.assetWidth * spriteScale.value
  return (props.bbox[2] - props.bbox[0]) * spriteScale.value
})
const rootStyle = computed(() => ({
  transform: `translate3d(${props.x}px, ${props.y}px, 0) scale(${props.scale})`,
  width: `${boxWidth.value}px`,
  height: `${props.targetPx}px`,
}))
/* The full asset is drawn inside an overflow-hidden bbox crop, offset so the
 * alpha bbox fills the element. Mask stays aligned because it covers the img's
 * own (full-asset) box. */
const cutoutLayout = computed(() => {
  const k = spriteScale.value
  const minX = props.bbox ? props.bbox[0] : 0
  const minY = props.bbox ? props.bbox[1] : 0
  const feetX = props.bbox ? ((props.bbox[0] + props.bbox[2]) / 2) * k : (props.assetWidth * k) / 2
  const feetY = props.bbox ? props.bbox[3] * k : props.assetHeight * k
  return {
    width: `${props.assetWidth * k}px`,
    height: `${props.assetHeight * k}px`,
    left: `${-minX * k}px`,
    top: `${-minY * k}px`,
    transformOrigin: `${feetX}px ${feetY}px`,
  }
})

/* D1: with the cutout loaded the procedural placeholder background must not
   paint behind it -- a black rectangle behind the figure is exactly the bug. */
const cutoutStyle = computed(() => {
  if (!props.portraitMask) return {}
  const url = `url("${props.portraitMask}")`
  return {
    maskImage: url,
    webkitMaskImage: url,
    maskSize: 'contain',
    webkitMaskSize: 'contain',
    maskRepeat: 'no-repeat',
    webkitMaskRepeat: 'no-repeat',
    maskMode: 'luminance',
    webkitMaskSourceType: 'luminance',
  } as Record<string, string>
})
</script>

<template>
  <div
    class="dk2-sprite"
    data-investigator-sprite
    :data-investigator-id="investigator.id"
    :data-pose="pose"
    :data-viewer="investigator.isViewer ? 'true' : 'false'"
    :class="{ 'dk2-sprite--art': !!portrait }"
    :style="rootStyle"
  >
    <img
      v-if="portrait"
      class="dk2-cutout"
      :class="`dk2-cutout--${pose}`"
      :src="portrait"
      :style="{ ...cutoutStyle, ...cutoutLayout }"
      alt=""
      draggable="false"
    />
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
  overflow: hidden;
  transform-origin: 50% 100%;
  pointer-events: none;
  /* Movement is a compositor transform, never a per-frame JS write. */
  transition: transform 420ms cubic-bezier(0.32, 0.72, 0.28, 1);
}

/* The supplied cutout is 570x736; match its aspect so `contain` does not
   letterbox the figure inside the procedural box. */
/* Size comes from the S1-B ruler (inline), not from a fixed CSS box. */

.dk2-cutout {
  position: absolute;
  object-fit: fill;
  /* D1: never a placeholder fill behind real art. */
  background: transparent;
  transform-origin: 50% 100%;
  transition: transform 240ms ease-out;
}
/* Paper-doll posing on the single cutout: a lean, not a flipbook. Semantic
   part masks are S4; the seam (parts + transforms) is already in place. */
.dk2-cutout--investigate {
  transform: rotate(7deg) translateY(2px);
}
.dk2-cutout--fight {
  transform: rotate(-6deg) translateY(-2px);
}
.dk2-cutout--evade {
  transform: rotate(-11deg) translateX(-3px);
}
.dk2-cutout--walk {
  transform: rotate(2deg);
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
@media (prefers-reduced-motion: reduce) {
  .dk2-sprite,
  .dk2-cutout {
    transition: none;
  }
}
</style>
