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

onBeforeUnmount(() => {
  ctx = null
})

defineExpose({ setSize, reproject, clear })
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
