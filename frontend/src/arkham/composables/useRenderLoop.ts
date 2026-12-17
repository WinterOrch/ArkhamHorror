/* WP19 S0 — the diorama render loop.
 *
 * B2's idle contract is "0 rAF": the loop must not spin while nothing is
 * changing. So this is an invalidate-driven loop, not a free-running one --
 * `useRafFn` starts paused, `invalidate()` resumes it, and the callback pauses
 * again as soon as a frame has been drawn with no further invalidation.
 *
 * Constraints from the work order (§2 C12, §7.7):
 *  - canvas backing store is capped at DPR 2 (a 390x844@3 full-screen canvas is
 *    11.8MB of RGBA on its own, which would eat the 32MB scene budget);
 *  - no scroll-jacking: panning is a compositor transform, never a scroll hook;
 *  - frames stop when the document is hidden or the stage leaves the viewport;
 *  - reduced motion gets a static poster instead of animation.
 *
 * The loop reads a NON-reactive snapshot supplied by the caller. Per-frame
 * reactivity is deliberately not part of this contract.
 */
import { computed, ref, watchEffect, type Ref } from 'vue'
import {
  useDocumentVisibility,
  useIntersectionObserver,
  usePreferredReducedMotion,
  useRafFn,
} from '@vueuse/core'

export const MAX_DPR = 2

export interface RenderFrame {
  dt: number
  now: number
}

export interface RenderLoopOptions {
  draw: (frame: RenderFrame) => void
  /* The canvas whose backing store is sized with the DPR cap. Optional: the
   * loop also drives DOM-only stages. */
  canvas?: Ref<HTMLCanvasElement | null>
  /* The stage element watched for viewport intersection. */
  stage?: Ref<HTMLElement | null>
  maxDpr?: number
}

export interface RenderLoop {
  invalidate: () => void
  pause: () => void
  resume: () => void
  isActive: Ref<boolean>
  dpr: Ref<number>
  /* CSS pixels -> backing pixels, capped. Returns the backing size so the
   * caller can account for decoded memory. */
  resize: (cssWidth: number, cssHeight: number) => { width: number; height: number; dpr: number }
  dispose: () => void
}

export function useRenderLoop(options: RenderLoopOptions): RenderLoop {
  const dirty = ref(false)
  const disposed = ref(false)
  const maxDpr = options.maxDpr ?? MAX_DPR
  const dpr = ref(1)

  const visibility = useDocumentVisibility()
  const reducedMotion = usePreferredReducedMotion()
  const inViewport = ref(true)

  const allowed = computed(
    () =>
      !disposed.value &&
      visibility.value === 'visible' &&
      inViewport.value &&
      reducedMotion.value !== 'reduce',
  )

  const { pause, resume, isActive } = useRafFn(
    ({ delta, timestamp }) => {
      if (!dirty.value || !allowed.value) {
        pause()
        return
      }
      dirty.value = false
      options.draw({ dt: delta, now: timestamp })
      /* One frame per invalidation. If the draw invalidated again (a running
       * animation) the next frame is already queued; otherwise stop, which is
       * what makes idle cost zero. */
      if (!dirty.value) pause()
    },
    { immediate: false },
  )

  if (options.stage) {
    useIntersectionObserver(options.stage, ([entry]) => {
      inViewport.value = entry?.isIntersecting ?? true
      if (!inViewport.value) pause()
      else if (dirty.value && allowed.value) resume()
    })
  }

  const invalidate = (): void => {
    dirty.value = true
    if (allowed.value && !isActive.value) resume()
  }

  const stop = (): void => {
    dirty.value = false
    pause()
  }

  const resize = (
    cssWidth: number,
    cssHeight: number,
  ): { width: number; height: number; dpr: number } => {
    const ratio = Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, maxDpr)
    dpr.value = ratio
    const width = Math.max(1, Math.round(cssWidth * ratio))
    const height = Math.max(1, Math.round(cssHeight * ratio))
    const canvas = options.canvas?.value
    if (canvas && (canvas.width !== width || canvas.height !== height)) {
      canvas.width = width
      canvas.height = height
    }
    return { width, height, dpr: ratio }
  }

  /* A hidden tab or a reduced-motion preference must not keep frames queued.
   * watchEffect needs an effect scope; outside one (a bare node import) the
   * loop still works, it just loses this particular guard. */
  let unwatch: (() => void) | null = null
  try {
    unwatch = watchEffect(() => {
      if (!allowed.value) stop()
      else if (dirty.value) resume()
    })
  } catch {
    unwatch = null
  }

  const dispose = (): void => {
    disposed.value = true
    unwatch?.()
    unwatch = null
    stop()
  }

  return {
    invalidate,
    pause: stop,
    resume: () => {
      if (allowed.value) resume()
    },
    isActive,
    dpr,
    resize,
    dispose,
  }
}
