/* WP25-3 · glTF era-prop kit pipeline — decision-gate spec.
 *
 * Anchors (work-order-25d §2 WP25-3), headless swiftshader, two gate forms:
 *   metric by construction (glTF Y-up world bbox re-measure +-2%); A1 revealed
 *   gate (unrevealed room props=0); shared geometry + InstancedMesh; stagger
 *   <=50ms; kit glb <=150KB; unlit (MeshBasicMaterial); secondary cutout alphaMap
 *   plane (alphaTest, transparent:false); GPU within cap + dispose parity {0,0}.
 *
 * Placeholder kit until t18 assets pass t1c scene v5 + supervision sign-off.
 */
import { test, expect } from '@playwright/test'

const GATE_FORMS = ['landscape-844x390', 'desktop-1440x900']
const GL_ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']

test.use({ launchOptions: { args: GL_ARGS } })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!GATE_FORMS.includes(testInfo.project.name), 'kit runs on the two gate forms')
  await page.goto('/tests/diorama-kit-harness.html')
  await page.waitForFunction(() => window.__dioramaKit?.ready() === true, null, { timeout: 30000 })
})

test('boot: kit loads unlit, glb <=150KB, GPU within cap', async ({ page }, testInfo) => {
  expect(await page.evaluate(() => window.__dioramaKit.error())).toBeNull()
  expect(await page.evaluate(() => window.__dioramaKit.propCount())).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.__dioramaKit.unlit())).toBe(true)
  const glb = await page.evaluate(() => window.__dioramaKit.glbBytes())
  expect(glb, `glb ${glb}B <= 150KB`).toBeLessThanOrEqual(150 * 1024)
  const gpu = await page.evaluate(() => window.__dioramaKit.gpuInfo())
  expect(gpu.withinCap, `GPU ${gpu.totalBytes} <= 60MB`).toBe(true)
  await page.screenshot({
    path: `/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp25-3-kit-${testInfo.project.name}.png`,
  })
})

test('A25 metric by construction: Y-up world bbox re-measure +-2%', async ({ page }) => {
  for (const [prop, target] of [
    ['desk', 0.75],
    ['bookcase', 2.0],
    ['fireplace', 1.2],
    ['chair', 0.9],
  ]) {
    const h = await page.evaluate((p) => window.__dioramaKit.measureHeightM(p), prop)
    expect(
      Math.abs(h - target) / target,
      `${prop} ${h}m within 2% of ${target}`,
    ).toBeLessThanOrEqual(0.02)
    expect(await page.evaluate((p) => window.__dioramaKit.metricOk(p), prop)).toBe(true)
  }
})

test('A1 revealed gate: unrevealed room receives ZERO props', async ({ page }) => {
  expect(await page.evaluate(() => window.__dioramaKit.unrevealedPropCount())).toBe(0)
  expect(await page.evaluate(() => window.__dioramaKit.propCount())).toBeGreaterThan(0)
})

test('atlas + instancing: shared geometry InstancedMesh, instances > props', async ({ page }) => {
  expect(await page.evaluate(() => window.__dioramaKit.hasInstancedMesh())).toBe(true)
  const props = await page.evaluate(() => window.__dioramaKit.propCount())
  const inst = await page.evaluate(() => window.__dioramaKit.instanceCount())
  expect(inst, `instances ${inst} > props ${props} (chair x2)`).toBeGreaterThan(props)
})

test('stagger <= 50ms between inserts', async ({ page }) => {
  const gap = await page.evaluate(() => window.__dioramaKit.staggerMaxGapMs())
  expect(gap, `stagger gap ${gap}ms <= 50`).toBeLessThanOrEqual(50)
})

test('secondary cutout: alphaMap plane, alphaTest, no transparent sort', async ({ page }) => {
  const s = await page.evaluate(() => window.__dioramaKit.addSecondary())
  expect(s.alphaTest).toBe(0.5)
  expect(s.transparent).toBe(false)
  expect(s.hasAlphaMap).toBe(true)
})

test('R-B secondary: aspect-correct silhouette geometry + UV, depthWrite, A4 no green bleed', async ({
  page,
}) => {
  const s = await page.evaluate(() => window.__dioramaKit.addSecondary())
  expect(s.depthWrite, 'depthWrite:true declared contract').toBe(true)
  expect(s.uvCorrect, 'aspect-correct UV (no anisotropic stretch)').toBe(true)
  expect(Math.abs(s.aspect - s.silhouetteAspect)).toBeLessThan(1e-6)
  expect(s.silhouetteProjectionOk, '+-2% silhouette projection').toBe(true)
  expect(s.greenBleed, 'A4 edge-extend: no mip green bleed').toBe(false)
})

test('dispose parity: GPU info back to baseline {0,0}', async ({ page }) => {
  await page.evaluate(() => window.__dioramaKit.addSecondary())
  await page.evaluate(() => window.__dioramaKit.dispose())
  const info = await page.evaluate(() => window.__dioramaKit.postDisposeInfo())
  expect(info.textures).toBe(0)
  expect(info.geometries).toBe(0)
})
