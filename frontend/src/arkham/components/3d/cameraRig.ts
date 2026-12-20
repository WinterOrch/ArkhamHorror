/* WP25-2 — single low-FOV camera, dual mode (work-order-25d §2 WP25-2).
 *
 *   focus    : low-FOV 22-28deg, XY-truck pan within the house bounds (a single
 *              room fills the frame; the scene is the card table).
 *   overview : dolly-out + fov-widen side cross-section of the whole house
 *              (This War of Mine read). Overview carries ZERO decoded image
 *              bytes -- every room is a procedural volume / poster.
 *
 * Transition 240-300ms (gsap), no scroll-jacking: the rig only moves the camera;
 * it never attaches wheel/touch listeners that preventDefault. Drag panning is
 * driven by the Vue layer through truck() with passive listeners.
 */
import * as THREE from 'three'
import gsap from 'gsap'
import type { ThreeScene } from './threeScene'
import { HOUSE_ROOMS, ROOM_BY_KEY, type RoomKey } from './houseLayout'

export type CameraMode = 'focus' | 'overview'

export const FOCUS_FOV = 24 /* within 22-28 */
export const OVERVIEW_FOV = 50
export const TRANSITION_S = 0.27 /* 270ms, within 240-300 */

const HOUSE_MIN_X = Math.min(...HOUSE_ROOMS.map((r) => r.cx - r.w / 2))
const HOUSE_MAX_X = Math.max(...HOUSE_ROOMS.map((r) => r.cx + r.w / 2))
const HOUSE_MIN_Y = Math.min(...HOUSE_ROOMS.map((r) => r.floorY))
const HOUSE_MAX_Y = Math.max(...HOUSE_ROOMS.map((r) => r.floorY + r.h))
const HOUSE_CX = (HOUSE_MIN_X + HOUSE_MAX_X) / 2
const HOUSE_CY = (HOUSE_MIN_Y + HOUSE_MAX_Y) / 2

export class CameraRig {
  mode: CameraMode = 'overview'
  focusRoom: RoomKey = 'study'
  lastTransitionMs = 0
  private tween: gsap.core.Tween | null = null
  private fovTween: gsap.core.Tween | null = null
  private reduced: MediaQueryList

  constructor(
    private camera: THREE.PerspectiveCamera,
    private engine: ThreeScene,
  ) {
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    this.applyOverview()
  }

  private lookTarget(x: number, y: number) {
    this.camera.lookAt(x, y, 0)
  }

  private applyOverview() {
    this.camera.fov = OVERVIEW_FOV
    this.camera.position.set(HOUSE_CX, HOUSE_CY, 24)
    this.camera.updateProjectionMatrix()
    this.lookTarget(HOUSE_CX, HOUSE_CY)
  }

  private applyFocus(room: RoomKey) {
    const r = ROOM_BY_KEY[room] ?? HOUSE_ROOMS[0]
    this.camera.fov = FOCUS_FOV
    this.camera.position.set(r.cx, r.floorY + 1.5, 7)
    this.camera.updateProjectionMatrix()
    this.lookTarget(r.cx, r.floorY + 1.2)
  }

  /** Switch mode (and focus room). Resolves when the transition completes. */
  setMode(mode: CameraMode, room?: RoomKey, animate = true): Promise<void> {
    if (room) this.focusRoom = room
    const target =
      mode === 'overview'
        ? { x: HOUSE_CX, y: HOUSE_CY, z: 24, fov: OVERVIEW_FOV, lx: HOUSE_CX, ly: HOUSE_CY }
        : (() => {
            const r = ROOM_BY_KEY[this.focusRoom] ?? HOUSE_ROOMS[0]
            return {
              x: r.cx,
              y: r.floorY + 1.5,
              z: 7,
              fov: FOCUS_FOV,
              lx: r.cx,
              ly: r.floorY + 1.2,
            }
          })()
    this.mode = mode
    this.tween?.kill()
    this.fovTween?.kill()

    const duration = animate && !this.reduced.matches ? TRANSITION_S : 0
    const t0 = performance.now()
    this.engine.startInteract() /* rAF burst during the camera move */

    return new Promise((resolve) => {
      const finish = () => {
        this.lastTransitionMs = performance.now() - t0
        this.engine.endInteract()
        resolve()
      }
      if (duration === 0) {
        this.camera.position.set(target.x, target.y, target.z)
        this.camera.fov = target.fov
        this.camera.updateProjectionMatrix()
        this.lookTarget(target.lx, target.ly)
        this.engine.invalidate()
        finish()
        return
      }
      const look = { x: this.camera.position.x, y: this.camera.position.y }
      this.tween = gsap.to(this.camera.position, {
        x: target.x,
        y: target.y,
        z: target.z,
        duration,
        ease: 'power2.inOut',
        onUpdate: () => {
          /* keep the look target interpolated so the cross-section stays framed */
          this.lookTarget(target.lx, target.ly)
          this.engine.invalidate()
        },
        onComplete: finish,
      })
      this.fovTween = gsap.to(this.camera, {
        fov: target.fov,
        duration,
        ease: 'power2.inOut',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      })
      void look
    })
  }

  /** XY-truck pan in focus mode, clamped to the house bounds (no scroll-jack). */
  truck(dx: number, dy: number) {
    if (this.mode !== 'focus') return
    const nx = THREE.MathUtils.clamp(this.camera.position.x + dx, HOUSE_MIN_X, HOUSE_MAX_X)
    const ny = THREE.MathUtils.clamp(this.camera.position.y + dy, HOUSE_MIN_Y + 1, HOUSE_MAX_Y)
    this.camera.position.x = nx
    this.camera.position.y = ny
    this.lookTarget(nx, ny - 0.3)
    this.engine.invalidate()
  }

  /** WP25-7: pinch zoom in focus mode — fov scales within the low-FOV band
   * [22,28] (zoom in narrows fov). Passive gesture; no scroll-jack. */
  pinchZoom(scale: number) {
    if (this.mode !== 'focus') return
    this.camera.fov = THREE.MathUtils.clamp(FOCUS_FOV / scale, 22, 28)
    this.camera.updateProjectionMatrix()
    this.engine.invalidate()
  }

  dispose() {
    this.tween?.kill()
    this.fovTween?.kill()
  }
}
