/* WP25-4 · 3D alpha paper-doll rig (Roland v6) — decision-gate spec.
 *
 * Anchors (work-order-25d §2 WP25-4), headless swiftshader, two gate forms:
 *   A13-3D height 1.70m +-2% (world bbox re-measure); A24-3D feet==floorY +-2px;
 *   A22-3D phase + origin feet + sway>=1px; rig motion declaration (torso
 *   breath-only / armR locked / armL+head sway +/-2.5deg); A18-3D corners alpha0
 *   (asset QA, unit); engaged ring; facedown generic back; enemy placeholder
 *   hunched render height; texture upload visible; GPU + dispose parity {0,0}.
 *
 * Roland v6 sign-off SO-2026-12-21-C (F2 680px->1.70m, F1 pivot [508,1511]).
 * ghoul v6r2 awaits t1b VERDICT + convergence; enemy placeholder runs rig/gates.
 */
import { test, expect } from '@playwright/test'

const GATE_FORMS = ['landscape-844x390', 'desktop-1440x900']
const GL_ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']

test.use({ launchOptions: { args: GL_ARGS } })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!GATE_FORMS.includes(testInfo.project.name), 'rig runs on the two gate forms')
  await page.goto('/tests/diorama-rig-harness.html')
  await page.waitForFunction(() => window.__dioramaRig?.ready() === true, null, { timeout: 30000 })
})

test('boot: v6 doll uploads visible, height 1.70, GPU within cap', async ({ page }, testInfo) => {
  expect(await page.evaluate(() => window.__dioramaRig.error())).toBeNull()
  expect(await page.evaluate(() => window.__dioramaRig.heightM())).toBeCloseTo(1.7, 5)
  const info = await page.evaluate(() => window.__dioramaRig.infoSnapshot())
  expect(info.textures, 'v6 layer textures uploaded (visible)').toBeGreaterThan(0)
  const gpu = await page.evaluate(() => window.__dioramaRig.gpuInfo())
  expect(gpu.withinCap, `GPU ${gpu.totalBytes} <= 60MB`).toBe(true)
  await page.screenshot({
    path: `/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp25-4-rig-${testInfo.project.name}.png`,
  })
})

test('A13-3D: world bbox height 1.70m +-2%', async ({ page }) => {
  await page.evaluate(() => window.__dioramaRig.update(0)) /* neutral phase */
  const h = await page.evaluate(() => window.__dioramaRig.measureWorldHeightM())
  expect(Math.abs(h - 1.7) / 1.7, `world height ${h} within 2% of 1.70`).toBeLessThanOrEqual(0.02)
})

test('A24-3D: feet == floorY +-2px (0.005m @400px/m)', async ({ page }) => {
  await page.evaluate(() => window.__dioramaRig.update(0))
  const feet = await page.evaluate(() => window.__dioramaRig.measureFeetWorldY())
  expect(Math.abs(feet), `feet world y ${feet} ~= 0 (+-2px)`).toBeLessThanOrEqual(0.005)
  expect(await page.evaluate(() => window.__dioramaRig.feetY())).toBe(0)
})

test('A22-3D + rig motion: armL/head sway, armR locked, torso breath-only', async ({ page }) => {
  await page.evaluate(() => window.__dioramaRig.update(0.5))
  const m = await page.evaluate(() => ({
    sway: window.__dioramaRig.swayDeg(),
    armL: window.__dioramaRig.pivotRotationZ('armL'),
    head: window.__dioramaRig.pivotRotationZ('head'),
    armR: window.__dioramaRig.pivotRotationZ('armR'),
    torsoScaleY: window.__dioramaRig.torsoScaleY(),
    legs: window.__dioramaRig.pivotRotationZ('legs'),
  }))
  expect(Math.abs(m.sway), 'sway phase nonzero').toBeGreaterThan(0)
  expect(Math.abs(m.sway)).toBeLessThanOrEqual(2.5)
  expect(m.armL, 'armL sways').not.toBe(0)
  expect(m.head, 'head sways').not.toBe(0)
  expect(m.armR, 'armR LOCKED').toBe(0)
  expect(m.legs, 'legs static').toBe(0)
  expect(m.torsoScaleY, 'torso breath-only (scale.y != 1)').not.toBe(1)
})

test('engaged ring + facedown generic back states', async ({ page }) => {
  expect(await page.evaluate(() => window.__dioramaRig.isEngaged())).toBe(false)
  await page.evaluate(() => window.__dioramaRig.setEngaged(true))
  expect(await page.evaluate(() => window.__dioramaRig.isEngaged())).toBe(true)
  await page.evaluate(() => window.__dioramaRig.setFacedown(true))
  expect(await page.evaluate(() => window.__dioramaRig.isFacedown())).toBe(true)
  await page.evaluate(() => window.__dioramaRig.setFacedown(false))
  expect(await page.evaluate(() => window.__dioramaRig.isFacedown())).toBe(false)
})

test('ghoul v6r6 rig: render height 1.8825m (anatomical 1.90), feet on floor, motion declaration', async ({
  page,
}) => {
  const h = await page.evaluate(() => window.__dioramaRig.enemyRenderHeightM())
  expect(h).toBeCloseTo(1.8825, 4) /* bbox 753px / 400, declared hunched render */
  const feet = await page.evaluate(() => window.__dioramaRig.enemyFeetY())
  expect(Math.abs(feet)).toBeLessThanOrEqual(0.005) /* A24-3D feet == floorY */
  await page.evaluate(() => window.__dioramaRig.update(0.3))
  const m = await page.evaluate(() => ({
    sway: window.__dioramaRig.enemySwayDeg(),
    armL: window.__dioramaRig.enemyPivotRotationZ('armL'),
    head: window.__dioramaRig.enemyPivotRotationZ('head'),
    armR: window.__dioramaRig.enemyPivotRotationZ('armR'),
    legs: window.__dioramaRig.enemyPivotRotationZ('legs'),
    torsoScaleY: window.__dioramaRig.enemyTorsoScaleY(),
  }))
  expect(Math.abs(m.sway)).toBeGreaterThan(0)
  expect(Math.abs(m.sway)).toBeLessThanOrEqual(2.5)
  expect(m.armL).not.toBe(0) /* armL sway */
  expect(m.head).not.toBe(0) /* head sway */
  expect(m.armR).toBe(0) /* armR LOCKED (antler staff planted) */
  expect(m.legs).toBe(0) /* legs static */
  expect(m.torsoScaleY).not.toBe(1) /* torso breath-only scale.y */
  await page.evaluate(() => window.__dioramaRig.enemySetEngaged(true))
  expect(await page.evaluate(() => window.__dioramaRig.enemyIsEngaged())).toBe(true)
})

test('WP25-8 GPU-FORMULA: framebufferBytes == canvas.width*canvas.height*8 (no dpr^2) + sub-accounts + info parity', async ({
  page,
}) => {
  const r = await page.evaluate(() => ({
    gpu: window.__dioramaRig.gpuInfo(),
    dims: window.__dioramaRig.canvasDims(),
  }))
  // MUST-fix: canvas dims are already DPR-scaled -> colour(4)+depth(4)=8, NO dpr^2
  expect(r.gpu.framebufferBytes).toBe(r.dims.w * r.dims.h * 8)
  expect(r.gpu.fbDepthBytes).toBe(r.gpu.framebufferBytes)
  // A20 sub-accounts: textures <=36MB, render targets <=2, total <=60MB hard cap
  expect(r.gpu.textureBytes).toBeLessThanOrEqual(36 * 1024 * 1024)
  expect(r.gpu.renderTargets).toBeLessThanOrEqual(2)
  expect(r.gpu.totalBytes).toBeLessThanOrEqual(60 * 1024 * 1024)
  expect(r.gpu.withinCap).toBe(true)
  // DISPOSE-PARITY cross-check: gpuInfo matches renderer.info exactly
  expect(r.gpu.infoTextures).toBe(r.gpu.textures)
  expect(r.gpu.infoGeometries).toBe(r.gpu.geometries)
})

test('dispose parity: GPU info back to baseline {0,0}', async ({ page }) => {
  await page.evaluate(() => window.__dioramaRig.dispose())
  const info = await page.evaluate(() => window.__dioramaRig.postDisposeInfo())
  expect(info.textures).toBe(0)
  expect(info.geometries).toBe(0)
})
