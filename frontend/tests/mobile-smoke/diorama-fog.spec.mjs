/* WP25-5 · 2D LOS fog over 3D + disclosure double-gate — decision-gate spec.
 *
 * Anchors (work-order-25d §2 WP25-5 + ACCEPTANCE-WP25-4 裁定), two gate forms:
 *   CPU angular-sweep LOS -> camera reproject; hard hole inset 1px;
 *   pointer-events:none (raycast penetration); follow=LOS / overview=per-room
 *   revealed; double gate drawn iff revealed AND LOS; pixel gate COMPOSITE
 *   (A11 bidirectional non-empty; per-frame readback FORBIDDEN in the module —
 *   this is a one-time gate readback); LOS<=0.5ms; reproject<=4ms; whitelist
 *   mismatched=0; GPU dispose {0,0}.
 */
import { test, expect } from '@playwright/test'

const GATE_FORMS = ['landscape-844x390', 'desktop-1440x900']
const GL_ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']

test.use({ launchOptions: { args: GL_ARGS } })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!GATE_FORMS.includes(testInfo.project.name), 'fog runs on the two gate forms')
  await page.goto('/tests/diorama-fog-harness.html')
  await page.waitForFunction(() => window.__dioramaFog?.ready() === true, null, { timeout: 30000 })
})

test('boot: fog overlay pointer-events:none, whitelist mismatched 0', async ({
  page,
}, testInfo) => {
  expect(await page.evaluate(() => window.__dioramaFog.pointerEventsNone())).toBe(true)
  expect(await page.evaluate(() => window.__dioramaFog.whitelistMismatched())).toBe(0)
  const gpu = await page.evaluate(() => window.__dioramaFog.gpuInfo())
  expect(gpu.withinCap).toBe(true)
  await page.screenshot({
    path: `/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp25-5-fog-${testInfo.project.name}.png`,
  })
})

test('A11 bidirectional: follow+revealed has fog AND hole (composite gate)', async ({ page }) => {
  await page.evaluate(() => window.__dioramaFog.sweep('follow', true))
  const g = await page.evaluate(() => window.__dioramaFog.fogPixelGate())
  expect(g.fogPixels, 'fog present').toBeGreaterThan(0)
  expect(g.holePixels, 'LOS hole present').toBeGreaterThan(0)
  expect(g.fogPixels + g.holePixels).toBe(g.total)
})

test('double gate: follow+unrevealed => NO hole (all fog, no identity leak)', async ({ page }) => {
  await page.evaluate(() => window.__dioramaFog.sweep('follow', false))
  const g = await page.evaluate(() => window.__dioramaFog.fogPixelGate())
  expect(g.holePixels, 'unrevealed has no hole').toBe(0)
  expect(g.fogPixels).toBe(g.total)
})

test('overview = per-room revealed (NOT LOS): revealed hole, unrevealed fog', async ({ page }) => {
  await page.evaluate(() => window.__dioramaFog.sweep('overview', true))
  const rev = await page.evaluate(() => window.__dioramaFog.fogPixelGate())
  expect(rev.holePixels, 'overview revealed room visible').toBeGreaterThan(0)
  await page.evaluate(() => window.__dioramaFog.sweep('overview', false))
  const unrev = await page.evaluate(() => window.__dioramaFog.fogPixelGate())
  expect(unrev.holePixels, 'overview unrevealed stays fog').toBe(0)
})

test('perf: LOS <= 0.5ms, reproject+HUD <= 4ms', async ({ page }) => {
  await page.evaluate(() => window.__dioramaFog.sweep('follow', true))
  const los = await page.evaluate(() => window.__dioramaFog.losMs())
  const rep = await page.evaluate(() => window.__dioramaFog.reprojectMs())
  expect(los, `LOS angular sweep ${los}ms <= 0.5`).toBeLessThanOrEqual(0.5)
  expect(rep, `reproject ${rep}ms <= 4`).toBeLessThanOrEqual(4)
})

test('WP25-8 OBSERVER-FOG: eye-height 1.5m grows the LOS hole vs floor level', async ({ page }) => {
  await page.evaluate(() => window.__dioramaFog.sweep('follow', true, 0))
  const floor = await page.evaluate(() => window.__dioramaFog.fogPixelGate())
  await page.evaluate(() => window.__dioramaFog.sweep('follow', true, 1.5))
  const eye = await page.evaluate(() => window.__dioramaFog.fogPixelGate())
  expect(
    eye.holePixels,
    `eye-height hole ${eye.holePixels} > floor ${floor.holePixels}`,
  ).toBeGreaterThan(floor.holePixels)
  // A11 bidirectional non-empty at eye height (fog AND hole both present)
  expect(eye.fogPixels).toBeGreaterThan(0)
  expect(eye.holePixels).toBeGreaterThan(0)
})

test('WP25-8 pixel gate composite: ambient-off (unlit) + A11 bidirectional partition', async ({
  page,
}) => {
  // ambient-off: unlit baked ink (MeshBasicMaterial), zero scene lights
  expect(await page.evaluate(() => window.__dioramaFog.lightCount())).toBe(0)
  // composite A11: follow+revealed -> fog AND hole both non-empty; every pixel
  // is either fog or hole (one-time gate readback, NOT per-frame).
  await page.evaluate(() => window.__dioramaFog.sweep('follow', true, 1.5))
  const g = await page.evaluate(() => window.__dioramaFog.fogPixelGate())
  expect(g.fogPixels).toBeGreaterThan(0)
  expect(g.holePixels).toBeGreaterThan(0)
  expect(g.fogPixels + g.holePixels).toBe(g.total)
})

test('dispose parity: GPU info {0,0}', async ({ page }) => {
  await page.evaluate(() => window.__dioramaFog.dispose())
  const info = await page.evaluate(() => window.__dioramaFog.postDisposeInfo())
  expect(info.textures).toBe(0)
  expect(info.geometries).toBe(0)
})
