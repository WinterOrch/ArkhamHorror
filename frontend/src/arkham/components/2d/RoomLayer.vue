<script setup lang="ts">
/* WP19 S0/S1 — one room board.
 *
 * Six parallax layers (far / mid / near / foreground occluder / door_mask /
 * light cone) at the 1400x800 design size. S1 puts the supplied composite AVIF
 * plate in the mid layer (the work order: the art is a single cross-section;
 * six-way separation is S4). The other layers stay token-derived CSS.
 *
 * A1/A6: an unrevealed room renders the GENERIC flat back plate and public
 * geometry only. No name, no per-card art, no clue count, no shroud, no
 * silhouette -- a silhouette placeholder would leak the card's identity. The
 * board image is bound inside the revealed branch, so an unrevealed room cannot
 * even request the asset.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { fogOpacity, type PublicRoomView } from './DirectorQueue'
import ObjectAssembly from './ObjectAssembly.vue'
import type { ObjectLayer } from './objectLayers'

const props = withDefaults(
  defineProps<{
    room: PublicRoomView
    panX?: number
    panY?: number
    /* S4 six-layer model: a resident neighbour is a flat poster with zero
     * decoded image bytes. S1's composite model leaves this false for both
     * resident rooms (one plate each, 8.96MB total -- see sceneBudget.ts). */
    poster?: boolean
    /* Revealed-face composite plate. Null for a room with no S1 art, which
     * degrades to the CSS placeholder, never to a broken image. */
    boardUrl?: string | null
    /* Luminance mask for the cutout plate (AVIF-only alpha, see roomBoards). */
    boardMaskUrl?: string | null
    /* D4: the stage scales the whole 1400x800 design space, which would render
     * a 14px label at ~4px on a phone. HUD elements counter-scale by 1/stage
     * scale so they stay screen-sized, readable and fully inside the stage. */
    /* The 240ms back->face exchange (work order RevealFlip). */
    flipping?: boolean
    /* DoorGlow beat: the affordance pulses while a reveal is being offered. */
    glowing?: boolean
    /* Object-layer assembly (S4-early spike): when present, the room composites
     * an empty shell L0 + independently-scaled object cutouts L1..L4 instead of
     * a baked composite plate. Only inserted for a revealed room (A1). */
    objectLayers?: ObjectLayer[]
    bgUrl?: string | null
    bgMaskUrl?: string | null
  }>(),
  {
    panX: 0,
    panY: 0,
    poster: false,
    boardUrl: null,
    boardMaskUrl: null,
    flipping: false,
    glowing: false,
    objectLayers: () => [],
    bgUrl: null,
    bgMaskUrl: null,
  },
)

const { t } = useI18n()

const revealed = computed(() => props.room.revealed)
const full = computed(() => !props.poster)
const objectMode = computed(() => props.objectLayers.length > 0)
const fog = computed(() => fogOpacity(props.room))

/* Public geometry: one door affordance per published connection. Nothing here
 * reads revealedConnectedMatchers (A10). */
const doors = computed(() =>
  props.room.connections.map((id, index) => ({
    id,
    left: `${12 + index * 18}%`,
  })),
)

const layerStyle = computed(() => ({
  '--dk2-pan-x': `${props.panX}px`,
  '--dk2-pan-y': `${props.panY}px`,
}))

const artStyle = computed(() => {
  if (!props.boardUrl) return {}
  const style: Record<string, string> = { backgroundImage: `url("${props.boardUrl}")` }
  if (props.boardMaskUrl) {
    style.maskImage = `url("${props.boardMaskUrl}")`
    style.webkitMaskImage = `url("${props.boardMaskUrl}")`
  }
  return style
})
</script>

<template>
  <div
    class="dk2-room"
    :class="{
      'dk2-room--back': !revealed,
      'dk2-room--flip': flipping,
      'dk2-room--art': !!boardUrl,
    }"
    :data-room-id="room.id"
    :data-revealed="revealed ? 'true' : 'false'"
    :data-poster="poster ? 'true' : 'false'"
    :data-room-fog="fog"
    :data-board="objectMode ? 'objects' : boardUrl ? 'avif' : 'css'"
    :style="layerStyle"
  >
    <template v-if="revealed">
      <!-- Object-layer assembly (spike): L0 shell + L1..L4 objects, by-construction
           scaled. Replaces the baked composite when object layers are ready. -->
      <ObjectAssembly
        v-if="objectMode && full"
        :bg-url="bgUrl"
        :bg-mask-url="bgMaskUrl"
        :layers="objectLayers"
        :width="1400"
        :height="800"
        :pan-x="panX"
      />
      <template v-if="!objectMode">
        <div class="dk2-layer dk2-layer--far" data-layer="far" />
        <template v-if="full">
          <div class="dk2-layer dk2-layer--mid" data-layer="mid">
            <div v-if="boardUrl" class="dk2-art" data-room-art :style="artStyle" />
          </div>
          <div class="dk2-layer dk2-layer--near" data-layer="near" />
          <div class="dk2-layer dk2-layer--occluder" data-layer="occluder" />
        </template>
      </template>
      <template v-if="!objectMode">
        <div
          class="dk2-layer dk2-layer--doors"
          :class="{ 'dk2-layer--glow': glowing }"
          data-layer="door-mask"
        >
          <span
            v-for="door in doors"
            :key="door.id"
            class="dk2-door"
            :style="{ left: door.left }"
          />
        </div>
        <div v-if="full" class="dk2-layer dk2-layer--light" data-layer="light-cone" />
      </template>
    </template>
    <template v-else>
      <!-- A1: one flat generic plate, identical for every unrevealed room. -->
      <div class="dk2-back" data-back-plate="generic" />
      <div
        class="dk2-layer dk2-layer--doors"
        :class="{ 'dk2-layer--glow': glowing }"
        data-layer="door-mask"
      >
        <span
          v-for="door in doors"
          :key="door.id"
          class="dk2-door dk2-door--shut"
          :style="{ left: door.left }"
        />
      </div>
      <div class="dk2-back-label" data-back-label>{{ t('diorama.unrevealed') }}</div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
@use './dioramaStyles' as dk;

.dk2-room {
  @include dk.diorama-tokens;
  position: absolute;
  inset: 0;
  overflow: hidden;
  /* The 1400x800 design space; the stage scales it. */
  container-type: size;
}

.dk2-layer {
  @include dk.dk2-layer(1);
}

.dk2-layer--far {
  @include dk.dk2-layer(0.2);
  background: var(--dk2-board-far);
}
.dk2-layer--mid {
  @include dk.dk2-layer(0.45);
  background-color: var(--dk2-board-mid);
}
/* S1 composite plate. The mask is the cutout's alpha (luminance), so the room
   floats on the stage backdrop instead of shipping a black or white box. */
.dk2-art {
  position: absolute;
  inset: 0;
  background-size: contain;
  background-position: center bottom;
  background-repeat: no-repeat;
  mask-size: contain;
  mask-position: center bottom;
  mask-repeat: no-repeat;
  mask-mode: luminance;
  -webkit-mask-size: contain;
  -webkit-mask-position: center bottom;
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-source-type: luminance;
}
.dk2-layer--near {
  @include dk.dk2-layer(0.7);
  background: var(--dk2-board-near);
  clip-path: polygon(0 74%, 100% 68%, 100% 100%, 0 100%);
}
.dk2-layer--occluder {
  @include dk.dk2-layer(1);
  background: var(--dk2-occluder);
  clip-path: polygon(0 92%, 100% 88%, 100% 100%, 0 100%);
}
.dk2-layer--doors {
  @include dk.dk2-layer(0.85);
}
.dk2-layer--light {
  @include dk.dk2-layer(0.9);
  /* D2: a LOCAL cone at the window, weak and additive -- not a full-room
     diagonal shaft. Cosmetic tint only, never a disclosure gate. */
  background: var(--dk2-light);
  opacity: 0.11;
  mix-blend-mode: screen;
  clip-path: polygon(74% 12%, 84% 12%, 92% 62%, 66% 62%);
}

/* S1 composite plate: the placeholder geometry layers stay in the DOM (the
   six-layer contract and S4's separation target) but stop painting over the
   art. Only the far backdrop and the cosmetic light cone still tint. */
.dk2-room--art .dk2-layer--near,
.dk2-room--art .dk2-layer--occluder {
  background: transparent;
  clip-path: none;
}
.dk2-room--art .dk2-layer--light {
  opacity: 0.11;
}

/* DoorGlow: a pulse on the affordance, never on the room's identity. */
.dk2-layer--glow .dk2-door {
  animation: dk2-door-glow 300ms ease-out 2;
}
@keyframes dk2-door-glow {
  0% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--dk2-clue) 70%, transparent);
  }
  100% {
    box-shadow: 0 0 0 10px color-mix(in srgb, var(--dk2-clue) 0%, transparent);
  }
}

/* RevealFlip: 240ms back->face exchange. The back plate is already gone by the
   time this runs (the revealed branch mounted), so the flip is a settle, not a
   cross-fade that could show both faces at once. */
.dk2-room--flip {
  animation: dk2-reveal-flip 240ms ease-out 1;
}
@keyframes dk2-reveal-flip {
  0% {
    transform: perspective(900px) rotateY(-72deg);
    opacity: 0.35;
  }
  100% {
    transform: perspective(900px) rotateY(0deg);
    opacity: 1;
  }
}

.dk2-door {
  position: absolute;
  bottom: 18%;
  width: 7%;
  height: 34%;
  background: var(--dk2-door);
}
.dk2-door--shut {
  /* Light-on-dark: the shut door is public geometry and must be readable on
     the generic plate (contrast anchor >= 4.5). */
  background: color-mix(in srgb, var(--parchment-dim) 62%, var(--surface-panel));
}

/* D4: screen-space HUD chips. Counter-scaled by 1/stage scale, anchored inside
   the stage, light-on-dark so contrast stays >= 4.5 over any board. */

.dk2-back {
  position: absolute;
  inset: 0;
  background: var(--dk2-back);
}
.dk2-back-label {
  position: absolute;
  bottom: 8%;
  left: 4%;
  color: color-mix(in srgb, var(--parchment-dim) 88%, var(--surface-panel));
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

@media (prefers-reduced-motion: reduce) {
  .dk2-room--flip,
  .dk2-layer--glow .dk2-door {
    animation: none;
  }
}
</style>
