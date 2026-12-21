<script setup lang="ts">
/* WP25-1 · 2D line-of-sight fog overlay reprojected over the 3D scene.
 *
 * TWoM-style 2D visibility fog (U1-REV): a DOM canvas ABOVE the WebGL canvas,
 * pointer-events:none, layer order WebGL -> fog overlay -> cut-in -> HUD -> drawer
 * (DEVIATION-WP25-LAYER-ORDER). World points are reprojected through the live
 * camera (Vector3.project) to screen space; the fog fills the stage with a hard
 * visibility hole around the viewer. Hard edges keep the pixel gate assertable
 * (hidden readback in {fog colour, black volume}, never identity).
 *
 * The full angular-sweep LOS + disclosure double-gate lands in WP25-5; this spike
 * proves the reprojection mechanism and the hard-edge pixel discipline.
 */
import { onBeforeUnmount, ref } from 'vue'
import * as THREE from 'three'
import { visibilityPolygon, insetPolygon, type Rect } from '@/arkham/components/2d/fogSweep'
import {
  holeForMode,
  FOG_HOLE_INSET_PX,
  eyeHeightGain,
  expandVisibilityByEyeHeight,
  convexHull,
  type FogMode,
} from './losContract'
import { HOUSE_ROOMS, ROOM_H, ROOM_D } from './houseLayout'

const canvasRef = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null
let cssW = 0
let cssH = 0
let dpr = 1

function setSize(w: number, h: number, ratio: number): void {
  cssW = w
  cssH = h
  dpr = ratio
  const c = canvasRef.value
  if (!c) return
  c.width = Math.round(w * ratio)
  c.height = Math.round(h * ratio)
  c.style.width = `${w}px`
  c.style.height = `${h}px`
  ctx = c.getContext('2d')
}

function toScreen(v: THREE.Vector3, camera: THREE.Camera): { x: number; y: number } {
  const p = v.clone().project(camera)
  return { x: ((p.x + 1) / 2) * cssW, y: ((1 - p.y) / 2) * cssH }
}

export interface FogReprojectArgs {
  camera: THREE.Camera
  /** world-space boundary polygon of the visible region (room floor corners). */
  boundary: THREE.Vector3[]
  /** viewer world position (visibility hole centre). */
  center: THREE.Vector3
  /** visibility radius in metres. */
  radiusM: number
  fogColor: string
}

function reproject(args: FogReprojectArgs): void {
  if (!ctx) return
  const { camera, boundary, center, radiusM, fogColor } = args
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, cssW, cssH)
  /* fog fills the whole stage. */
  ctx.fillStyle = fogColor
  ctx.fillRect(0, 0, cssW, cssH)
  /* cut a hard visibility hole: project the centre + a radius sample point. */
  const c = toScreen(center, camera)
  const edge = toScreen(center.clone().add(new THREE.Vector3(radiusM, 0, 0)), camera)
  const r = Math.max(8, Math.hypot(edge.x - c.x, edge.y - c.y))
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  /* boundary-aware hole: clip to the reprojected room polygon so fog never
   * leaks outside the shell. */
  if (boundary.length >= 3) {
    const pts = boundary.map((v) => toScreen(v, camera))
    ctx.moveTo(pts[0].x, pts[0].y)
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y)
    ctx.closePath()
    ctx.clip()
  }
  ctx.beginPath()
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalCompositeOperation = 'source-over'
}

function clear(): void {
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cssW, cssH)
}

/* ---- WP25-5: full angular-sweep LOS + disclosure double-gate ---- */
let lastLosMs = 0
let lastReprojectMs = 0

export interface FogSweepArgs {
  camera: THREE.Camera
  /** viewer world position (on the floor plane). */
  observer: THREE.Vector3
  /** room floor bounds in world XZ (metres). */
  bounds: { x: number; z: number; width: number; depth: number }
  /** occluder rects in world XZ (furniture masks; empty for the spike). */
  occluders?: { x: number; z: number; width: number; depth: number }[]
  floorY: number
  mode: FogMode
  revealed: boolean
  fogColor: string
}

/* CPU angular-sweep visibility polygon (world XZ) -> camera reproject -> hard
 * even-odd fog hole inset 1px. Double gate: hole iff revealed AND LOS (follow);
 * overview = per-room revealed (full room hole, NOT LOS). NO per-frame readback
 * (the pixel gate is a composite screenshot assertion). */
function reprojectSweep(args: FogSweepArgs): void {
  if (!ctx) return
  const { camera, observer, bounds, occluders = [], floorY, mode, revealed, fogColor } = args
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, cssW, cssH)
  ctx.fillStyle = fogColor
  ctx.fillRect(0, 0, cssW, cssH)

  const boundsRect: Rect = { x: bounds.x, y: bounds.z, width: bounds.width, height: bounds.depth }
  let holeScreen: { x: number; y: number }[] | null = null

  const t0 = performance.now()
  if (mode === 'follow') {
    const occ: Rect[] = occluders.map((o) => ({ x: o.x, y: o.z, width: o.width, height: o.depth }))
    const poly = visibilityPolygon({ x: observer.x, y: observer.z }, boundsRect, occ)
    lastLosMs = performance.now() - t0
    if (holeForMode('follow', revealed, true)) {
      /* WP25-8: eye-height expands the visible floor region (observer.y). */
      const expanded = expandVisibilityByEyeHeight(
        poly,
        { x: observer.x, y: observer.z },
        eyeHeightGain(observer.y),
        boundsRect,
      )
      /* DEFECT-WP25-CAMERA-FRAMING: extrude the visible floor region to the full
       * room height (floorY..floorY+ROOM_H) so the hole spans walls+ceiling, not
       * just the floor strip. Convex hull of bottom+top screen projections. */
      const bottom = expanded.map((p) => toScreen(new THREE.Vector3(p.x, floorY, p.y), camera))
      const top = expanded.map((p) =>
        toScreen(new THREE.Vector3(p.x, floorY + ROOM_H, p.y), camera),
      )
      holeScreen = convexHull([...bottom, ...top])
    }
  } else {
    lastLosMs = 0 /* overview: no LOS sweep, per-room revealed state */
    if (holeForMode('overview', revealed, false)) {
      /* DEFECT-WP25-CAMERA-FRAMING: overview shows the WHOLE house cross-section
       * (five rooms, three states + edges). The hole is the whole-house box
       * silhouette (convex hull of the 8 projected corners); fog only obscures
       * the background outside the house. Generic black/sealed volumes carry no
       * identity, so disclosure is preserved (A1). */
      const hx0 = Math.min(...HOUSE_ROOMS.map((r) => r.cx - r.w / 2))
      const hx1 = Math.max(...HOUSE_ROOMS.map((r) => r.cx + r.w / 2))
      const hy0 = Math.min(...HOUSE_ROOMS.map((r) => r.floorY))
      const hy1 = Math.max(...HOUSE_ROOMS.map((r) => r.floorY + r.h))
      const corners: { x: number; y: number }[] = []
      for (const x of [hx0, hx1])
        for (const y of [hy0, hy1])
          for (const z of [0, -ROOM_D / 2])
            corners.push(toScreen(new THREE.Vector3(x, y, z), camera))
      holeScreen = convexHull(corners)
    }
  }

  const t1 = performance.now()
  if (holeScreen && holeScreen.length >= 3) {
    const inset = insetPolygon(holeScreen, FOG_HOLE_INSET_PX)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.moveTo(inset[0].x, inset[0].y)
    for (const p of inset.slice(1)) ctx.lineTo(p.x, p.y)
    ctx.closePath()
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
  }
  lastReprojectMs = performance.now() - t1
}

onBeforeUnmount(() => {
  ctx = null
})

defineExpose({
  setSize,
  reproject,
  reprojectSweep,
  clear,
  losMs: () => lastLosMs,
  reprojectMs: () => lastReprojectMs,
})
</script>

<template>
  <canvas ref="canvasRef" class="dk3-fog" data-fog-overlay aria-hidden="true" />
</template>

<style scoped>
.dk3-fog {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3; /* above WebGL (z0), below cut-in/HUD/drawer */
}
</style>
