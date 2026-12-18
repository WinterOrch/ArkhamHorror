<script setup lang="ts">
/* WP19 · object-layer assembly renderer (S4-early spike).
 *
 * Composites an empty background shell (L0) with independently-scaled object
 * cutouts (L1..L4) and an occluder front (L5). Each object is normalized by its
 * alpha bbox to targetPx = physicalM * 200 * k_band, so its rendered height holds
 * the contract BY CONSTRUCTION (A25). Objects are inserted only for a revealed
 * room (A1); the parent never mounts this for an unrevealed/set-aside room.
 *
 * The sprite depth slot (behind / walkBand) is handled by the parent's z-order;
 * this component owns the board layers only (C12 <= 6).
 */
import { computed } from 'vue'
import type { ObjectLayer } from './objectLayers'
import { objectLayersDecodedBytes, withinBoardLayerCap } from './objectLayers'

const props = withDefaults(
  defineProps<{
    bgUrl?: string | null
    bgMaskUrl?: string | null
    layers?: ObjectLayer[]
    width: number
    height: number
    panX?: number
  }>(),
  { bgUrl: null, bgMaskUrl: null, layers: () => [], panX: 0 },
)

/* L0 + objects + occluder must stay within the six-board-layer cap. */
const layerCount = computed(() => 1 + props.layers.length)
const withinCap = computed(() => withinBoardLayerCap(layerCount.value))
const decodedBytes = computed(() => objectLayersDecodedBytes(props.layers))

/* Each object cutout: box height = targetPx (the figure/object height), width
 * carries the asset aspect; the full asset is drawn inside an overflow-hidden
 * crop offset to its alpha bbox, exactly like the investigator sprite. For the
 * spike the cutouts are pre-trimmed to their bbox, so the box is targetPx tall. */
function layerStyle(l: ObjectLayer) {
  return {
    left: `${l.x - props.panX * (l.parallax - 0.85)}px`,
    top: `${l.baseY - l.targetPx}px`,
    height: `${l.targetPx}px`,
    width: `${l.targetPx * l.aspect}px`,
    zIndex: l.z,
  }
}

/* AVIF-only alpha via the luminance mask (ALPHA-MASK errata). */
function cutoutStyle(l: ObjectLayer) {
  const url = l.maskSrc ? `url("${l.maskSrc}")` : undefined
  return {
    maskImage: url,
    webkitMaskImage: url,
    maskMode: 'luminance' as const,
    webkitMaskSourceType: 'luminance' as const,
  }
}

const bgStyle = computed(() => ({
  backgroundImage: props.bgUrl ? `url("${props.bgUrl}")` : undefined,
  maskImage: props.bgMaskUrl ? `url("${props.bgMaskUrl}")` : undefined,
  webkitMaskImage: props.bgMaskUrl ? `url("${props.bgMaskUrl}")` : undefined,
  maskMode: 'luminance' as const,
  webkitMaskSourceType: 'luminance' as const,
}))

defineExpose({ layerCount, withinCap, decodedBytes })
</script>

<template>
  <div
    class="dk2-assembly"
    data-object-assembly
    :data-layer-count="layerCount"
    :data-within-cap="withinCap ? 'true' : 'false'"
    :data-decoded-bytes="decodedBytes"
  >
    <!-- L0: empty background shell (walls/floor/ceiling/door/window). -->
    <div class="dk2-assembly-bg" data-layer="L0" :style="bgStyle" />
    <!-- L1..L4 objects + L5 occluder, each by-construction scaled. -->
    <div
      v-for="l in layers"
      :key="l.name"
      class="dk2-assembly-obj"
      :data-object="l.name"
      :data-band="l.band"
      :data-target-px="l.targetPx"
      :style="layerStyle(l)"
    >
      <img
        class="dk2-assembly-cutout"
        :src="l.src"
        :style="cutoutStyle(l)"
        alt=""
        draggable="false"
      />
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use './dioramaStyles' as dk;

.dk2-assembly {
  @include dk.diorama-tokens;
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.dk2-assembly-bg {
  position: absolute;
  inset: 0;
  background-size: 100% 100%;
  background-repeat: no-repeat;
  mask-size: 100% 100%;
  mask-repeat: no-repeat;
  z-index: 0;
}
.dk2-assembly-obj {
  position: absolute;
  overflow: hidden;
}
.dk2-assembly-cutout {
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: transparent;
  mask-size: contain;
  mask-repeat: no-repeat;
}
</style>
