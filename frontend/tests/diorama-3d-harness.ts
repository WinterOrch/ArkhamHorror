/* WP25-1 — dev/test-only harness for the Three.js spike.
 *
 * Mounts ThreeDiorama (procedural room shell + alpha paper-doll + 2D LOS fog) and
 * exposes window.__diorama3d for the Playwright decision-gate spec: on-demand
 * dual-mode fps / rAF anchors, DPR cap, dispose GPU baseline, contextlost
 * recovery, pixel gate. Not part of the production build (vite build's only
 * input is index.html).
 */
import '@/styles/tokens.css'
import { createApp, h, ref, type Ref } from 'vue'
import ThreeDiorama from '@/arkham/components/3d/ThreeDiorama.vue'

const dioramaRef: Ref<InstanceType<typeof ThreeDiorama> | null> = ref(null)
const interactOn = ref(false)

const Controls = {
  setup() {
    const toggleInteract = () => {
      const d = dioramaRef.value
      if (!d) return
      interactOn.value = !interactOn.value
      if (interactOn.value) d.startInteract()
      else d.endInteract()
    }
    const pause = () => dioramaRef.value?.setPaused(true)
    const resume = () => dioramaRef.value?.setPaused(false)
    const contextLoss = () => dioramaRef.value?.simulateContextLoss(200)
    const reset = () => dioramaRef.value?.resetMetrics()
    const dispose = () => dioramaRef.value?.dispose()
    return () =>
      h('div', { id: 'harness' }, [
        h('div', { class: 'harness-controls' }, [
          h(
            'button',
            { class: 'harness-btn', id: 'h3-interact', onClick: toggleInteract },
            'interact burst',
          ),
          h('button', { class: 'harness-btn', id: 'h3-pause', onClick: pause }, 'pause'),
          h('button', { class: 'harness-btn', id: 'h3-resume', onClick: resume }, 'resume'),
          h(
            'button',
            { class: 'harness-btn', id: 'h3-contextloss', onClick: contextLoss },
            'context loss',
          ),
          h('button', { class: 'harness-btn', id: 'h3-reset', onClick: reset }, 'reset metrics'),
          h('button', { class: 'harness-btn', id: 'h3-dispose', onClick: dispose }, 'dispose'),
          h(
            'span',
            { class: 'harness-label', id: 'h3-mode' },
            () => dioramaRef.value?.mode() ?? '…',
          ),
        ]),
        h('div', { id: 'stage-wrap' }, [h(ThreeDiorama, { ref: dioramaRef })]),
      ])
  },
}

const app = createApp(Controls)
app.mount('#app')

/* The control surface the spec drives. */
;(window as unknown as Record<string, unknown>).__diorama3d = {
  ready: () => dioramaRef.value?.ready() ?? false,
  error: () => dioramaRef.value?.error() ?? null,
  mode: () => dioramaRef.value?.mode() ?? 'paused',
  rafCount: () => dioramaRef.value?.rafCount() ?? 0,
  frameStats: () => dioramaRef.value?.frameStats() ?? null,
  gpuInfo: () => dioramaRef.value?.gpuInfo() ?? null,
  infoSnapshot: () => dioramaRef.value?.infoSnapshot() ?? null,
  resetMetrics: () => dioramaRef.value?.resetMetrics(),
  startInteract: () => dioramaRef.value?.startInteract(),
  endInteract: () => dioramaRef.value?.endInteract(),
  setPaused: (p: boolean) => dioramaRef.value?.setPaused(p),
  simulateContextLoss: (ms?: number) => dioramaRef.value?.simulateContextLoss(ms),
  contextLostEvents: () => dioramaRef.value?.contextLostEvents() ?? 0,
  contextUnrecovered: () => dioramaRef.value?.contextUnrecovered() ?? false,
  restoreTimes: () => dioramaRef.value?.restoreTimes() ?? [],
  posterOn: () => dioramaRef.value?.posterOn() ?? false,
  dpr: () => dioramaRef.value?.dpr() ?? 0,
  planeHeightM: () => dioramaRef.value?.planeHeightM() ?? 0,
  loadKit: (url: string) => dioramaRef.value?.loadKit(url),
  kitChildCount: () => dioramaRef.value?.kitChildCount() ?? 0,
  resizeFog: () => dioramaRef.value?.resizeFog(),
  dispose: () => dioramaRef.value?.dispose(),
  postDisposeInfo: () => dioramaRef.value?.postDisposeInfo() ?? null,
}
