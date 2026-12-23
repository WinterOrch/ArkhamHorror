/* WP25-1 · Three.js scene engine (decision-gate spike).
 *
 * Imperative, framework-agnostic core so it is unit-testable and reusable by the
 * Vue wrapper. Only the rendering layer is Three.js; the engine (Haskell), Vue
 * UI and WS are unchanged (U1-REV).
 *
 * Anchors (work-order-25d §2 WP25-1):
 *  - DPR cap 2 (dsf3 -> 2).
 *  - unlit: MeshBasicMaterial only, zero ShadowMap / post-processing / runtime outline.
 *  - on-demand dual mode (DEVIATION-WP25-IDLE):
 *      idle    = self-continuing setTimeout chain ~50ms (20fps), NO requestAnimationFrame;
 *      interact = requestAnimationFrame 60fps burst;
 *      single pause path (hidden / modal / offscreen / reduced-motion).
 *  - compileAsync pre-compiles shaders before the first presented frame.
 *  - contextlost: preventDefault + poster + pause; restored re-uploads sources <=1s.
 *  - dispose: traverse geometry/material/texture + renderer.dispose; info back to baseline.
 *  - GPU ledger (DEVIATION-WP25-GPU): <=60MB hard cap with sub-accounts.
 */
import * as THREE from 'three'

export const MAX_DPR = 2
export const IDLE_INTERVAL_MS = 50 /* ~20fps, within [15,24] */
export const GPU_HARD_CAP_BYTES = 60 * 1024 * 1024
export const TEXTURE_SUB_CAP_BYTES = 36 * 1024 * 1024
export const RT_SUB_CAP = 2 /* WP25-8 A20 sub-account: render targets <=2 */

export type SceneMode = 'idle' | 'interact' | 'paused'

export interface FrameStats {
  count: number
  p50: number
  p95: number
  p99: number
  max: number
  fps: number
  jsMsAvg: number
  jsMsMax: number
}

export interface GpuInfo {
  textures: number
  geometries: number
  textureBytes: number
  framebufferBytes: number
  totalBytes: number
  withinCap: boolean
  /* WP25-8 sub-accounts (A20): render targets <=2; FB+depth band; renderer.info
   * cross-check parity (DISPOSE-PARITY). */
  renderTargets: number
  fbDepthBytes: number
  infoTextures: number
  infoGeometries: number
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
  return sorted[idx]
}

export class ThreeScene {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly canvas: HTMLCanvasElement

  private container: HTMLElement
  private mode: SceneMode = 'idle'
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private rafId: number | null = null
  private paused = false
  private disposed = false
  private rafCount = 0 /* increments ONLY inside a rAF callback (idle must stay 0) */
  private renderTimes: number[] = []
  private frameIntervals: number[] = []
  private jsTimes: number[] = []
  private lastRenderAt = 0
  private contextLostAt = 0
  private contextRestoredMs: number[] = []
  private contextLostCount = 0
  private unrecovered = false
  private textureRegistry = new Set<THREE.Texture>()
  private baselineInfo: { textures: number; geometries: number } | null = null
  private renderTargetCount = 0 /* WP25-8: tracked WebGLRenderTarget count (<=2) */
  private onPoster: (show: boolean) => void
  private onAfterRender: (() => void) | null
  private resizeObserver: ResizeObserver | null = null
  private lastW = 0
  private lastH = 0
  private postDisposeInfo: { textures: number; geometries: number } | null = null
  private visibilityHandler: () => void
  private reducedMotion: MediaQueryList
  private reducedHandler: () => void

  constructor(
    container: HTMLElement,
    opts: { onPoster?: (show: boolean) => void; onAfterRender?: () => void } = {},
  ) {
    this.container = container
    this.onPoster = opts.onPoster ?? (() => {})
    this.onAfterRender = opts.onAfterRender ?? null
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR))
    this.renderer.shadowMap.enabled = false /* unlit: zero ShadowMap */
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    /* render-recipes (threejs-skills): unlit pulp albedo renders with NO tone
     * mapping (exposure 1) so the baked ink/albedo colours are not filmic-shifted;
     * albedo maps carry SRGBColorSpace (kitLoader/roomShell) -> linear -> sRGB out. */
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.toneMappingExposure = 1
    this.canvas = this.renderer.domElement
    this.canvas.style.display = 'block'
    this.canvas.style.width = '100%'
    this.canvas.style.height = '100%'
    container.appendChild(this.canvas)

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100) /* low-FOV 22-28 */
    this.camera.position.set(0, 1.6, 7)
    this.camera.lookAt(0, 1.2, 0)

    this.resize()
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)

    /* contextlost / restored (DEVIATION-WP25 layer order: poster fallback). */
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false)
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false)

    /* single pause path: visibility + reduced-motion. */
    this.visibilityHandler = () => this.setPaused(document.hidden)
    document.addEventListener('visibilitychange', this.visibilityHandler)
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    this.reducedHandler = () => this.setPaused(this.reducedMotion.matches)
    this.reducedMotion.addEventListener('change', this.reducedHandler)

    this.baselineInfo = { textures: 0, geometries: 0 }
  }

  get currentMode(): SceneMode {
    return this.paused ? 'paused' : this.mode
  }
  get rafCallbackCount(): number {
    return this.rafCount
  }
  get contextLostEvents(): number {
    return this.contextLostCount
  }
  get contextUnrecovered(): boolean {
    return this.unrecovered
  }
  get restoreTimesMs(): number[] {
    return [...this.contextRestoredMs]
  }

  registerTexture(tex: THREE.Texture): void {
    this.textureRegistry.add(tex)
  }

  /* P2 DISPOSE-LEDGER: remove a texture from the GPU byte ledger so textureBytes
   * decrements synchronously when a kit is partially disposed (study kit hidden /
   * unrevealed). Without this the registry keeps counting disposed textures and
   * gpuInfo.textureBytes never falls after a partial dispose. */
  unregisterTexture(tex: THREE.Texture): void {
    this.textureRegistry.delete(tex)
  }

  /* WP25-8 A20 sub-account: track render targets (<=2). The 2D fog overlay is a
   * plain canvas (no WebGL RT), so the scene normally holds 0. */
  registerRenderTarget(): void {
    this.renderTargetCount += 1
  }
  releaseRenderTarget(): void {
    this.renderTargetCount = Math.max(0, this.renderTargetCount - 1)
  }

  async compile(): Promise<void> {
    /* compileAsync pre-compiles shaders so the first presented frame does not stall. */
    await this.renderer.compileAsync(this.scene, this.camera)
  }

  resize(): void {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    if (w === this.lastW && h === this.lastH) return /* no-op: avoid idle feedback */
    this.lastW = w
    this.lastH = h
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.invalidate()
  }

  /* ---- dual-mode on-demand scheduler ---- */
  private renderFrame(): void {
    if (this.disposed || this.paused) return
    const t0 = performance.now()
    this.renderer.render(this.scene, this.camera)
    const t1 = performance.now()
    this.jsTimes.push(t1 - t0)
    if (this.jsTimes.length > 600) this.jsTimes.shift()
    const now = performance.now()
    if (this.lastRenderAt > 0) {
      this.frameIntervals.push(now - this.lastRenderAt)
      if (this.frameIntervals.length > 600) this.frameIntervals.shift()
    }
    this.lastRenderAt = now
    this.renderTimes.push(now)
    if (this.renderTimes.length > 600) this.renderTimes.shift()
    this.onAfterRender?.()
  }

  private scheduleIdle(): void {
    if (this.disposed || this.paused || this.mode !== 'idle') return
    /* idempotent: exactly one self-continuing chain (resize/start must not spawn
     * a second concurrent chain, which would double the idle render rate). */
    if (this.idleTimer !== null) return
    /* self-continuing setTimeout chain -- deliberately NOT requestAnimationFrame.
     * Schedule the next tick BEFORE rendering so the cadence is fixed ~50ms
     * (20fps) independent of render cost: the timer waits concurrently with the
     * render, giving period = max(50ms, renderTime) rather than 50ms + render. */
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null
      this.scheduleIdle()
      this.renderFrame()
    }, IDLE_INTERVAL_MS)
  }

  private rafLoop = (): void => {
    if (this.disposed || this.paused || this.mode !== 'interact') return
    this.rafCount++ /* the ONLY place rafCount increments */
    this.renderFrame()
    this.rafId = requestAnimationFrame(this.rafLoop)
  }

  /** Begin an interaction burst (pan / raycast / camera follow): rAF 60fps. */
  startInteract(): void {
    if (this.disposed || this.paused) return
    if (this.mode === 'interact') return
    this.mode = 'interact'
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
    this.rafId = requestAnimationFrame(this.rafLoop)
  }

  /** End the interaction burst: return to the idle setTimeout chain (no rAF). */
  endInteract(): void {
    if (this.disposed) return
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.mode = 'idle'
    if (!this.paused) this.scheduleIdle()
  }

  /** Single pause path: hidden / modal / offscreen / reduced-motion. */
  setPaused(paused: boolean): void {
    if (this.disposed) return
    this.paused = paused
    if (paused) {
      if (this.idleTimer !== null) {
        clearTimeout(this.idleTimer)
        this.idleTimer = null
      }
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId)
        this.rafId = null
      }
    } else if (this.mode === 'interact') {
      this.rafId = requestAnimationFrame(this.rafLoop)
    } else {
      this.scheduleIdle()
    }
  }

  /** Request a single frame (data arrival / resize) without spinning a loop. */
  invalidate(): void {
    if (this.disposed || this.paused) return
    if (this.mode === 'idle' && this.idleTimer === null) this.scheduleIdle()
    else this.renderFrame()
  }

  start(): void {
    if (this.disposed) return
    this.mode = 'idle'
    this.scheduleIdle()
  }

  /* ---- context loss ---- */
  private handleContextLost = (e: Event): void => {
    e.preventDefault() /* else the browser hard-resets the context */
    this.contextLostCount++
    this.contextLostAt = performance.now()
    this.unrecovered = true
    this.setPaused(true)
    this.onPoster(true)
  }

  private handleContextRestored = (): void => {
    /* three restores internal state; app re-uploads texture sources. */
    for (const tex of this.textureRegistry) tex.needsUpdate = true
    this.unrecovered = false
    this.contextRestoredMs.push(performance.now() - this.contextLostAt)
    this.onPoster(false)
    this.setPaused(false)
    this.invalidate()
  }

  /** Test hook: simulate a context loss/restore round-trip via WEBGL_lose_context. */
  simulateContextLoss(restoreAfterMs = 200): void {
    const ext = this.renderer.getContext().getExtension('WEBGL_lose_context')
    if (!ext) return
    ext.loseContext()
    setTimeout(() => ext.restoreContext(), restoreAfterMs)
  }

  /* ---- metrics ---- */
  frameStats(): FrameStats {
    const intervals = [...this.frameIntervals].sort((a, b) => a - b)
    const js = [...this.jsTimes]
    const jsSorted = [...js].sort((a, b) => a - b)
    const recent = this.renderTimes.filter((t) => performance.now() - t <= 1000)
    return {
      count: this.renderTimes.length,
      p50: percentile(intervals, 50),
      p95: percentile(intervals, 95),
      p99: percentile(intervals, 99),
      max: intervals.length ? intervals[intervals.length - 1] : 0,
      fps: recent.length,
      jsMsAvg: js.length ? js.reduce((a, b) => a + b, 0) / js.length : 0,
      jsMsMax: jsSorted.length ? jsSorted[jsSorted.length - 1] : 0,
    }
  }

  resetMetrics(): void {
    this.renderTimes = []
    this.frameIntervals = []
    this.jsTimes = []
    this.lastRenderAt = 0
    this.rafCount = 0
  }

  gpuInfo(): GpuInfo {
    const info = this.renderer.info
    let textureBytes = 0
    for (const tex of this.textureRegistry) {
      const img = tex.image as { width?: number; height?: number } | null
      if (img?.width && img?.height) textureBytes += img.width * img.height * 4 * 1.333
    }
    const w = this.canvas.width
    const h = this.canvas.height
    /* WP25-8 GPU-FORMULA fix: canvas.width/height are ALREADY the DPR-scaled
     * drawing buffer, so colour(4)+depth(4)=8 bytes/pixel — NO extra dpr^2
     * (the prior formula double-counted DPR). FB+depth sub-account. */
    const framebufferBytes = w * h * 8
    const totalBytes = textureBytes + framebufferBytes
    return {
      textures: info.memory.textures,
      geometries: info.memory.geometries,
      textureBytes: Math.round(textureBytes),
      framebufferBytes: Math.round(framebufferBytes),
      totalBytes: Math.round(totalBytes),
      withinCap:
        totalBytes <= GPU_HARD_CAP_BYTES &&
        textureBytes <= TEXTURE_SUB_CAP_BYTES &&
        this.renderTargetCount <= RT_SUB_CAP,
      renderTargets: this.renderTargetCount,
      fbDepthBytes: Math.round(framebufferBytes),
      infoTextures: info.memory.textures,
      infoGeometries: info.memory.geometries,
    }
  }

  /* TEST-ONLY (F2 diagnosis): per-texture sub-ledger breakdown. */
  gpuTextureBreakdown(): { w: number; h: number; bytes: number; uuid: string }[] {
    const out: { w: number; h: number; bytes: number; uuid: string }[] = []
    for (const tex of this.textureRegistry) {
      const img = tex.image as { width?: number; height?: number } | null
      if (img?.width && img?.height)
        out.push({
          w: img.width,
          h: img.height,
          bytes: Math.round(img.width * img.height * 4 * 1.333),
          uuid: tex.uuid.slice(0, 8),
        })
    }
    return out.sort((a, b) => b.bytes - a.bytes)
  }

  /* ---- disposal ---- */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    if (this.idleTimer !== null) clearTimeout(this.idleTimer)
    if (this.rafId !== null) cancelAnimationFrame(this.rafId)
    this.resizeObserver?.disconnect()
    document.removeEventListener('visibilitychange', this.visibilityHandler)
    this.reducedMotion.removeEventListener('change', this.reducedHandler)
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored)
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (mesh.geometry) mesh.geometry.dispose()
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach(disposeMaterial)
      else if (mat) disposeMaterial(mat)
    })
    for (const tex of this.textureRegistry) tex.dispose()
    this.textureRegistry.clear()
    this.renderTargetCount = 0
    this.renderer.dispose()
    this.postDisposeInfo = {
      textures: this.renderer.info.memory.textures,
      geometries: this.renderer.info.memory.geometries,
    }
    this.renderer.forceContextLoss()
    this.canvas.remove()
  }

  get afterDisposeInfo(): { textures: number; geometries: number } | null {
    return this.postDisposeInfo
  }

  infoSnapshot(): { textures: number; geometries: number } {
    return {
      textures: this.renderer.info.memory.textures,
      geometries: this.renderer.info.memory.geometries,
    }
  }
  get baseline(): { textures: number; geometries: number } | null {
    return this.baselineInfo
  }
}

function disposeMaterial(mat: THREE.Material): void {
  const m = mat as THREE.MeshBasicMaterial
  m.map?.dispose()
  m.alphaMap?.dispose()
  mat.dispose()
}
