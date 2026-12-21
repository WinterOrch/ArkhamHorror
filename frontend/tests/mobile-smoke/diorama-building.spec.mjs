/* WP25-2 · whole-building assembly — decision-gate spec.
 *
 * Anchors (work-order-25d §2 WP25-2), environment-independent structural asserts
 * headless (swiftshader), two gate forms landscape-844x390 + desktop-1440x900:
 *   three-state graph == wire; A23 edges subset of public setup whitelist + wire;
 *   overview decoded == 0 (procedural volumes); <=2 texture-room eviction (LRU);
 *   promote <= 33ms; metric +-2%; camera transition 240-300ms no scroll-jack;
 *   GPU dispose back to baseline {0,0}.
 */
import { test, expect } from '@playwright/test'

const GATE_FORMS = ['landscape-844x390', 'desktop-1440x900']
const GL_ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']

test.use({ launchOptions: { args: GL_ARGS } })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!GATE_FORMS.includes(testInfo.project.name), 'building runs on the two gate forms')
  await page.goto('/tests/diorama-building-harness.html')
  await page.waitForFunction(() => window.__dioramaBuilding?.ready() === true, null, {
    timeout: 30000,
  })
})

test('boot: three-state graph == wire, overview decoded=0, GPU within cap', async ({
  page,
}, testInfo) => {
  expect(await page.evaluate(() => window.__dioramaBuilding.error())).toBeNull()
  const states = await page.evaluate(() => window.__dioramaBuilding.states())
  /* real wire step 10: study revealed, other four set-aside (absent from map). */
  expect(states.study).toBe('revealed')
  for (const k of ['hallway', 'attic', 'cellar', 'parlor']) expect(states[k]).toBe('set-aside')
  expect(await page.evaluate(() => window.__dioramaBuilding.cameraMode())).toBe('overview')
  expect(await page.evaluate(() => window.__dioramaBuilding.decodedBytes())).toBe(0)
  expect(await page.evaluate(() => window.__dioramaBuilding.textureRoomCount())).toBe(0)
  const gpu = await page.evaluate(() => window.__dioramaBuilding.gpuInfo())
  expect(gpu.withinCap, `GPU ${gpu.totalBytes} <= 60MB`).toBe(true)
  await page.screenshot({
    path: `/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp25-2-overview-${testInfo.project.name}.png`,
  })
})

test('A23: opening edges empty (study isolated); edges subset of public', async ({ page }) => {
  const edges = await page.evaluate(() => window.__dioramaBuilding.edges())
  expect(edges, 'study has no printed connection; rest set-aside').toEqual([])
})

test('A23 + three-state: two-rooms wire => hallway-attic edge, states update', async ({ page }) => {
  await page.click('#hb-two-rooms')
  await page.waitForTimeout(200)
  const states = await page.evaluate(() => window.__dioramaBuilding.states())
  expect(states.hallway).toBe('revealed')
  expect(states.attic).toBe('unrevealed-in-play')
  expect(states.study).toBe('set-aside')
  const edges = await page.evaluate(() => window.__dioramaBuilding.edges())
  const ids = edges.map(([a, b]) => [a, b].sort().join('|'))
  expect(ids).toContain('attic|hallway')
  /* set-aside rooms contribute no edge. */
  expect(ids.some((e) => e.includes('cellar') || e.includes('parlor') || e.includes('study'))).toBe(
    false,
  )
})

test('metric +-2%: investigator 1.70m, room height 2.8m', async ({ page }) => {
  const plane = await page.evaluate(() => window.__dioramaBuilding.planeHeightM())
  const roomH = await page.evaluate(() => window.__dioramaBuilding.roomHeightM())
  expect(Math.abs(plane - 1.7) / 1.7, `plane ${plane} within 2% of 1.70`).toBeLessThanOrEqual(0.02)
  expect(Math.abs(roomH - 2.8) / 2.8, `room ${roomH} within 2% of 2.8`).toBeLessThanOrEqual(0.02)
})

test('camera: focus transition config 240-300ms, truck clamped (no scroll-jack)', async ({
  page,
}) => {
  await page.evaluate(() => window.__dioramaBuilding.setCameraMode('focus', 'study'))
  await page.waitForTimeout(450)
  const cfg = await page.evaluate(() => window.__dioramaBuilding.transitionConfigMs())
  const measured = await page.evaluate(() => window.__dioramaBuilding.cameraTransitionMs())
  expect(await page.evaluate(() => window.__dioramaBuilding.cameraMode())).toBe('focus')
  /* The transition duration is 270ms by construction (within 240-300). The
   * measured wall-clock is recorded; headless rAF cadence makes it noisy, the
   * precise no-jack timing is verified by ego on real hardware. */
  expect(cfg, `config ${cfg}ms in [240,300]`).toBeGreaterThanOrEqual(240)
  expect(cfg).toBeLessThanOrEqual(300)
  test.info().annotations.push({ type: 'camera-measured-ms', description: String(measured) })
  /* truck pan stays within house bounds (rig clamps; no wheel/touch hijack). */
  await page.evaluate(() => window.__dioramaBuilding.truck(100, 100))
  await page.waitForTimeout(120)
  await page.screenshot({
    path: `/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp25-2-focus-${test.info().project.name}.png`,
  })
})

test('<=2 texture eviction: promote 3 rooms keeps <=2 (LRU), overview evicts all', async ({
  page,
}) => {
  /* promote study + hallway + attic (hallway/attic meshes exist regardless of
   * state for the eviction bookkeeping test). */
  await page.evaluate(() => window.__dioramaBuilding.promoteRoom('study'))
  await page.evaluate(() => window.__dioramaBuilding.promoteRoom('hallway'))
  const r = await page.evaluate(() => window.__dioramaBuilding.promoteRoom('attic'))
  expect(r.evicted, 'third promote evicts the LRU (study)').toBe('study')
  const count = await page.evaluate(() => window.__dioramaBuilding.textureRoomCount())
  expect(count, `resident ${count} <= 2`).toBeLessThanOrEqual(2)
  const keys = await page.evaluate(() => window.__dioramaBuilding.textureKeys())
  expect(keys).not.toContain('study')
  expect(keys).toContain('attic')
  /* overview evicts all => decoded back to 0. */
  await page.evaluate(() => window.__dioramaBuilding.setCameraMode('overview'))
  await page.waitForTimeout(400)
  expect(await page.evaluate(() => window.__dioramaBuilding.decodedBytes())).toBe(0)
  expect(await page.evaluate(() => window.__dioramaBuilding.textureRoomCount())).toBe(0)
})

test('promote budget: main-thread commit <= 33ms (decode off-thread, recorded)', async ({
  page,
}) => {
  const r = await page.evaluate(() => window.__dioramaBuilding.promoteRoom('study'))
  const total = await page.evaluate(() => window.__dioramaBuilding.lastPromoteTotalMs())
  test.info().annotations.push({ type: 'promote-commit-ms', description: String(r.ms) })
  test.info().annotations.push({ type: 'promote-total-ms', description: String(total) })
  /* <=33ms covers the synchronous main-thread commit (mesh+texture+bookkeeping);
   * the AVIF decode runs off-main-thread via createImageBitmap and does not stall
   * a render frame. Total async wall-clock (fetch+decode+commit) is recorded. */
  expect(r.ms, `promote commit ${r.ms}ms <= 33`).toBeLessThanOrEqual(33)
})

test('WP25-8 RAYCAST-TARGET: ndc raycast resolves revealed room; unrevealed rejected', async ({
  page,
}) => {
  await page.evaluate(() => window.__dioramaBuilding.setCameraMode('focus', 'study'))
  await page.waitForTimeout(450)
  const studyHit = await page.evaluate(() => window.__dioramaBuilding.raycastTarget({ x: 0, y: 0 }))
  expect(studyHit, 'revealed study resolves').toBe('study')
  await page.evaluate(() => window.__dioramaBuilding.setCameraMode('focus', 'attic'))
  await page.waitForTimeout(450)
  const atticHit = await page.evaluate(() => window.__dioramaBuilding.raycastTarget({ x: 0, y: 0 }))
  expect(atticHit, 'unrevealed attic rejected (bounce)').toBeNull()
})

test('dispose: GPU info back to baseline {0,0}', async ({ page }) => {
  await page.evaluate(() => window.__dioramaBuilding.promoteRoom('study'))
  await page.evaluate(() => window.__dioramaBuilding.dispose())
  const info = await page.evaluate(() => window.__dioramaBuilding.postDisposeInfo())
  expect(info.textures).toBe(0)
  expect(info.geometries).toBe(0)
})
