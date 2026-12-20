/* WP25-1 · Three.js skeleton spike — decision-gate spec.
 *
 * Asserts the environment-INDEPENDENT structural anchors headless (swiftshader):
 *   idle rAF=0 + render in [15,24]fps + JS/frame<=2ms (setTimeout chain, no rAF);
 *   interact uses rAF (rafCount>0); DPR cap 2 (dsf3->2); dispose GPU info back to
 *   baseline; contextlost poster + restore <=1s with 0 unrecovered; GPU<=60MB;
 *   2D fog pixel gate (hidden in {fog, black volume}, bidirectional non-empty).
 *
 * The absolute interact fps thresholds (p95>=58 / p99>=50 / no frame >33ms under
 * CPU 4x throttle) are REAL-GPU anchors verified by ego on real hardware; software
 * swiftshader cannot reach 60fps, so this spec records the measured interact fps
 * and asserts the structural mode switch, not the absolute threshold.
 *
 * Runs on the two decision-gate forms: landscape-844x390 + desktop-1440x900.
 */
import { test, expect } from '@playwright/test'

const GATE_FORMS = ['landscape-844x390', 'desktop-1440x900']
const GL_ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']

test.use({ launchOptions: { args: GL_ARGS } })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!GATE_FORMS.includes(testInfo.project.name), '3D spike runs on the two gate forms')
  await page.goto('/tests/diorama-3d-harness.html')
  await page.waitForFunction(() => window.__diorama3d?.ready() === true, null, { timeout: 30000 })
})

test('boot: procedural shell + alpha paper-doll render, GPU within cap', async ({
  page,
}, testInfo) => {
  expect(await page.evaluate(() => window.__diorama3d.error())).toBeNull()
  expect(await page.evaluate(() => window.__diorama3d.planeHeightM())).toBeCloseTo(1.7, 5)
  expect(await page.evaluate(() => window.__diorama3d.mode())).toBe('idle')
  const gpu = await page.evaluate(() => window.__diorama3d.gpuInfo())
  expect(gpu.textures, 'map + alphaMap uploaded').toBeGreaterThanOrEqual(2)
  expect(gpu.withinCap, `GPU ${gpu.totalBytes} <= 60MB`).toBe(true)
  expect(gpu.totalBytes).toBeLessThanOrEqual(60 * 1024 * 1024)
  expect(gpu.textureBytes).toBeLessThanOrEqual(36 * 1024 * 1024)
  await page.screenshot({
    path: `/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp25-1-boot-${testInfo.project.name}.png`,
  })
})

test('idle anchor: zero rAF, render in [15,24]fps, JS/frame <= 2ms', async ({ page }) => {
  await page.waitForTimeout(600)
  await page.evaluate(() => window.__diorama3d.resetMetrics())
  await page.waitForTimeout(4000)
  const m = await page.evaluate(() => ({
    mode: window.__diorama3d.mode(),
    raf: window.__diorama3d.rafCount(),
    s: window.__diorama3d.frameStats(),
  }))
  expect(m.mode).toBe('idle')
  expect(m.raf, 'idle must use NO requestAnimationFrame').toBe(0)
  /* Render rate via the median period (robust to software-render count jitter):
   * [15,24]fps == period [41.7,66.7]ms. The nominal setTimeout cadence is 50ms. */
  expect(
    m.s.p50,
    `idle median period ${m.s.p50}ms in [42,67] (=[15,24]fps)`,
  ).toBeGreaterThanOrEqual(42)
  expect(m.s.p50).toBeLessThanOrEqual(67)
  expect(m.s.jsMsAvg, `JS/frame ${m.s.jsMsAvg}ms <= 2`).toBeLessThanOrEqual(2)
  test.info().annotations.push({ type: 'idle-fps', description: String(m.s.fps) })
})

test('interact anchor: rAF burst engages, then returns to idle (no rAF)', async ({ page }) => {
  await page.evaluate(() => {
    window.__diorama3d.resetMetrics()
    window.__diorama3d.startInteract()
  })
  await page.waitForTimeout(1200)
  const during = await page.evaluate(() => ({
    mode: window.__diorama3d.mode(),
    raf: window.__diorama3d.rafCount(),
    fps: window.__diorama3d.frameStats().fps,
  }))
  expect(during.mode).toBe('interact')
  expect(during.raf, 'interact must use requestAnimationFrame').toBeGreaterThan(0)
  await page.evaluate(() => window.__diorama3d.endInteract())
  await page.evaluate(() => window.__diorama3d.resetMetrics())
  await page.waitForTimeout(1500)
  const after = await page.evaluate(() => ({
    mode: window.__diorama3d.mode(),
    raf: window.__diorama3d.rafCount(),
  }))
  expect(after.mode).toBe('idle')
  expect(after.raf, 'back to idle: rAF must stop').toBe(0)
  // measured interact fps is recorded for ego real-machine verification (swiftshader
  // software rendering cannot reach the p95>=58 real-GPU threshold).
  test
    .info()
    .annotations.push({ type: 'interact-fps-swiftshader', description: String(during.fps) })
})

test('pause path: hidden/modal/offscreen stops both loops', async ({ page }) => {
  await page.evaluate(() => window.__diorama3d.setPaused(true))
  await page.evaluate(() => window.__diorama3d.resetMetrics())
  await page.waitForTimeout(1000)
  const paused = await page.evaluate(() => ({
    mode: window.__diorama3d.mode(),
    count: window.__diorama3d.frameStats().count,
    raf: window.__diorama3d.rafCount(),
  }))
  expect(paused.mode).toBe('paused')
  expect(paused.count, 'paused renders nothing').toBe(0)
  expect(paused.raf).toBe(0)
  await page.evaluate(() => window.__diorama3d.setPaused(false))
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => window.__diorama3d.mode())).toBe('idle')
})

test('contextlost: poster + pause, restored <= 1s with 0 unrecovered', async ({ page }) => {
  await page.evaluate(() => window.__diorama3d.simulateContextLoss(200))
  await page.waitForTimeout(120)
  expect(await page.evaluate(() => window.__diorama3d.posterOn()), 'poster shown on loss').toBe(
    true,
  )
  expect(await page.evaluate(() => window.__diorama3d.contextUnrecovered())).toBe(true)
  await page.waitForFunction(() => window.__diorama3d.contextUnrecovered() === false, null, {
    timeout: 3000,
  })
  expect(await page.evaluate(() => window.__diorama3d.posterOn()), 'poster hidden on restore').toBe(
    false,
  )
  expect(await page.evaluate(() => window.__diorama3d.contextLostEvents())).toBeGreaterThanOrEqual(
    1,
  )
  const times = await page.evaluate(() => window.__diorama3d.restoreTimes())
  expect(times.length).toBeGreaterThanOrEqual(1)
  for (const t of times) expect(t, `restore ${t}ms <= 1s`).toBeLessThanOrEqual(1000)
})

test('dispose: GPU info returns to baseline (textures/geometries 0)', async ({ page }) => {
  const before = await page.evaluate(() => window.__diorama3d.infoSnapshot())
  expect(before.textures).toBeGreaterThan(0)
  expect(before.geometries).toBeGreaterThan(0)
  await page.evaluate(() => window.__diorama3d.dispose())
  await page.waitForTimeout(200)
  const after = await page.evaluate(() => window.__diorama3d.postDisposeInfo())
  expect(after, 'post-dispose info captured').toBeTruthy()
  expect(after.textures, 'textures back to 0').toBe(0)
  expect(after.geometries, 'geometries back to 0').toBe(0)
})

test('fog pixel gate: hidden in {fog, black volume}, bidirectional non-empty (A11)', async ({
  page,
}) => {
  await page.waitForTimeout(800)
  const px = await page.evaluate(() => {
    const c = document.querySelector('[data-fog-overlay]')
    const ctx = c.getContext('2d')
    const w = c.width
    const h = c.height
    const at = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data)
    return { corner: at(4, 4), center: at(Math.floor(w / 2), Math.floor(h / 2)), w, h }
  })
  // outside the visibility hole: fog present (alpha > 0), dark fog colour, NOT identity
  expect(px.corner[3], 'fog corner alpha > 0 (fog present)').toBeGreaterThan(0)
  const sum = px.corner[0] + px.corner[1] + px.corner[2]
  expect(sum, 'fog corner is dark fog/black volume, not tan room identity').toBeLessThan(120)
  // inside the hole: cut transparent (alpha 0) -> the revealed scene shows through
  expect(px.center[3], 'visibility hole alpha 0 (revealed)').toBe(0)
})

test('GLTFLoader: kit loads into the scene and disposes', async ({ page }) => {
  const res = await page.evaluate(() =>
    window.__diorama3d.loadKit('/tests/fixtures/diorama/triangle.gltf'),
  )
  expect(res, 'kit loaded').toBeTruthy()
  expect(await page.evaluate(() => window.__diorama3d.kitChildCount())).toBeGreaterThanOrEqual(1)
  const gpu = await page.evaluate(() => window.__diorama3d.gpuInfo())
  expect(gpu.geometries, 'kit geometry registered').toBeGreaterThan(5)
  await page.evaluate(() => window.__diorama3d.dispose())
  await page.waitForTimeout(200)
  const after = await page.evaluate(() => window.__diorama3d.postDisposeInfo())
  expect(after.geometries, 'kit geometry disposed to 0').toBe(0)
})

test.describe('DPR cap (deviceScaleFactor 3)', () => {
  test.use({ deviceScaleFactor: 3 })
  test('dsf3 -> renderer pixel ratio capped at 2', async ({ page }) => {
    expect(await page.evaluate(() => window.__diorama3d.dpr())).toBe(2)
  })
})
