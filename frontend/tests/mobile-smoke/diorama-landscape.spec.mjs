/* WP25-6 · landscape PWA shell + hand fan + raycast play + cut-in + gestures.
 *
 * Anchors (ACCEPTANCE-WP25-5 裁定 + work-order §2 WP25-6), two gate forms:
 *   portrait DOES NOT mount (rotate prompt + back link, no 3D); landscape mounts
 *   scene-as-table; hand fan wraps CardImage (zero-diff); fast highlight ONLY
 *   engine Playable whitelist; drag -> play emit (raycast NDC); cut-in seq-gated
 *   auto-collapse; 44px touch target; PWA manifest-only NO service worker.
 *   Pure-logic anchors (raycast/fast whitelist, adjudication, gestures, A17) are
 *   in tests/wp25Landscape.test.mjs (node --test).
 */
import { test, expect } from '@playwright/test'

const GATE_FORMS = ['landscape-844x390', 'desktop-1440x900']
const GL_ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']

test.use({ launchOptions: { args: GL_ARGS } })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!GATE_FORMS.includes(testInfo.project.name), 'landscape runs on the two gate forms')
  await page.goto('/tests/diorama-landscape-harness.html')
  await page.waitForFunction(() => window.__dioramaLandscape?.ready() === true, null, {
    timeout: 30000,
  })
})

test('landscape mounts scene-as-table + hand fan; fast highlight ONLY Playable', async ({
  page,
}, testInfo) => {
  expect(await page.evaluate(() => window.__dioramaLandscape.orientation())).toBe('landscape')
  expect(await page.evaluate(() => window.__dioramaLandscape.sceneStagePresent())).toBe(true)
  expect(await page.evaluate(() => window.__dioramaLandscape.handCardCount())).toBe(3)
  /* fast highlight gated to the engine Playable whitelist (only c01002). */
  const playable = await page.evaluate(() => window.__dioramaLandscape.handPlayableCodes())
  expect(playable).toEqual(['c01002'])
  /* 44px minimum touch target. */
  expect(
    await page.evaluate(() => window.__dioramaLandscape.touchTargetMin()),
  ).toBeGreaterThanOrEqual(44)
  await page.screenshot({
    path: `/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp25-6-shell-${testInfo.project.name}.png`,
  })
})

test('portrait DOES NOT mount: rotate prompt + back link, no scene', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => window.__dioramaLandscape.orientation() === 'portrait', null, {
    timeout: 5000,
  })
  expect(await page.evaluate(() => window.__dioramaLandscape.rotatePromptPresent())).toBe(true)
  expect(await page.evaluate(() => window.__dioramaLandscape.sceneStagePresent())).toBe(false)
  expect(await page.evaluate(() => window.__dioramaLandscape.mountScene())).toBe(false)
  await expect(page.locator('[data-back-to-classic]')).toBeVisible()
})

test('cut-in seq-gated auto-collapse', async ({ page }) => {
  /* at seq 4: seq-3 collapsed, seq-5 active. */
  expect(await page.evaluate(() => window.__dioramaLandscape.cutInActiveSeq())).toBe('5')
  /* advance past seq 5 -> auto-collapse (no active cut-in). */
  await page.evaluate(() => window.__dioramaLandscape.setSeq(6))
  await page.waitForFunction(() => window.__dioramaLandscape.cutInActiveSeq() === null, null, {
    timeout: 5000,
  })
})

test('drag release emits play with raycast NDC', async ({ page }) => {
  const rect = await page.evaluate(() => window.__dioramaLandscape.handCardRects()[1])
  const cx = rect.x + rect.w / 2
  const cy = rect.y + rect.h / 2
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.mouse.move(cx, cy - 150, { steps: 4 })
  await page.mouse.up()
  const plays = await page.evaluate(() => window.__dioramaLandscape.plays())
  expect(plays.length).toBeGreaterThanOrEqual(1)
  expect(plays[plays.length - 1].cardCode).toBe('c01002')
  expect(typeof plays[plays.length - 1].ndc.x).toBe('number')
})

test('DEFECT-WP25-6-DRAG: mouse release OUTSIDE card commits; ndc ~= drop +-0.05', async ({
  page,
}) => {
  const rect = await page.evaluate(() => window.__dioramaLandscape.stageRect())
  const card = await page.evaluate(() => window.__dioramaLandscape.handCardRects()[1])
  const startX = card.x + card.w / 2
  const startY = card.y + card.h / 2
  const dropX = rect.left + rect.width * 0.5
  const dropY = rect.top + rect.height * 0.25
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(dropX, dropY, { steps: 6 })
  await page.mouse.up()
  const plays = await page.evaluate(() => window.__dioramaLandscape.plays())
  expect(plays.length).toBeGreaterThanOrEqual(1)
  const last = plays[plays.length - 1]
  expect(last.cardCode).toBe('c01002')
  const expX = ((dropX - rect.left) / rect.width) * 2 - 1
  const expY = -((dropY - rect.top) / rect.height) * 2 + 1
  expect(Math.abs(last.ndc.x - expX), `ndc.x ${last.ndc.x} ~= ${expX}`).toBeLessThanOrEqual(0.05)
  expect(Math.abs(last.ndc.y - expY), `ndc.y ${last.ndc.y} ~= ${expY}`).toBeLessThanOrEqual(0.05)
})

test('DEFECT-WP25-6-DRAG: CDP trusted touch sequence commits play', async ({ page }) => {
  const card = await page.evaluate(() => window.__dioramaLandscape.handCardRects()[2])
  const rect = await page.evaluate(() => window.__dioramaLandscape.stageRect())
  const sx = card.x + card.w / 2
  const sy = card.y + card.h / 2
  const dx = rect.left + rect.width * 0.6
  const dy = rect.top + rect.height * 0.3
  const client = await page.context().newCDPSession(page)
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: sx, y: sy }],
  })
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: dx, y: dy }],
  })
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await client.detach()
  const plays = await page.evaluate(() => window.__dioramaLandscape.plays())
  expect(plays.length).toBeGreaterThanOrEqual(1)
  expect(plays[plays.length - 1].cardCode).toBe('c01003')
})

test('DEFECT-WP25-6-DRAG: accepted / rejected-bounce real adjudication', async ({ page }) => {
  expect(await page.evaluate(() => window.__dioramaLandscape.adjudicate('c01002'))).toBe('accepted')
  expect(await page.evaluate(() => window.__dioramaLandscape.adjudicate('c01001'))).toBe(
    'rejected-bounce',
  )
  expect(await page.evaluate(() => window.__dioramaLandscape.adjudicate('c01003'))).toBe(
    'rejected-bounce',
  )
})

test('WP25-7 scene mode: Investigation when no spawned enemy at focus', async ({ page }) => {
  /* harness has no live enemies -> Investigation (Combat iff spawned@focus is
   * unit-tested in beatMapping3d.test.mjs). */
  expect(await page.evaluate(() => window.__dioramaLandscape.sceneMode())).toBe('Investigation')
})

test('WP25-8 GAMEFIX: shell ndc->target->answer (study resolved+idx / unrevealed bounce / spawned enemy)', async ({
  page,
}) => {
  /* desktop-1440x900 + real study kit is heavy under swiftshader (FPS-ENV); the
   * focus-settle retries need headroom beyond the default 30s. */
  test.setTimeout(90000)
  /* Focus + settle: under swiftshader the heavier real study kit's first GPU
   * upload can stall the first camera-focus tween; re-focus until the centre
   * ray actually hits the target room (anchors unchanged). */
  const focusSettle = async (room) => {
    for (let i = 0; i < 4; i++) {
      await page.evaluate((r) => window.__dioramaLandscape.focusRoom(r), room)
      await page.waitForTimeout(500)
      const hit = await page.evaluate(
        (r) => window.__dioramaLandscape.raycastHits({ x: 0, y: 0 }).includes(r),
        room,
      )
      if (hit) return
    }
    throw new Error(`camera did not settle on ${room}`)
  }
  await page.evaluate(() => window.__dioramaLandscape.setFixture())
  await page.waitForTimeout(300)
  // drop study (revealed) -> resolved='study' + engine answer idx>=0
  await focusSettle('study')
  await page.evaluate(() => window.__dioramaLandscape.playAt('c01002', { x: 0, y: 0 }))
  expect(await page.evaluate(() => window.__dioramaLandscape.resolvedTarget())).toBe('study')
  expect(await page.evaluate(() => window.__dioramaLandscape.lastAnswerChoice())).toBe(0)
  // drop parlor (unrevealed, NO enemy) -> null + bounce, NO answer
  await page.evaluate(() => window.__dioramaLandscape.setFixture()) // reset answer record
  await focusSettle('parlor')
  await page.evaluate(() => window.__dioramaLandscape.playAt('c01002', { x: 0, y: 0 }))
  expect(await page.evaluate(() => window.__dioramaLandscape.resolvedTarget())).toBeNull()
  expect(await page.evaluate(() => window.__dioramaLandscape.bouncingCard())).toBe('c01002')
  expect(await page.evaluate(() => window.__dioramaLandscape.lastAnswerChoice())).toBeNull()
  // drop attic (unrevealed BUT spawned-enemy room) -> enemy target + answer idx>=0
  await page.evaluate(() => window.__dioramaLandscape.setFixture())
  await focusSettle('attic')
  await page.evaluate(() => window.__dioramaLandscape.playAt('c01002', { x: 0, y: 0 }))
  expect(await page.evaluate(() => window.__dioramaLandscape.resolvedTarget())).toBe('attic')
  expect(await page.evaluate(() => window.__dioramaLandscape.lastAnswerChoice())).toBe(2)
})

test('PWA manifest-only, NO service worker', async ({ page }) => {
  const manifest = await page.evaluate(async () => {
    const r = await fetch('/manifest.webmanifest')
    return r.json()
  })
  expect(manifest.orientation).toBe('landscape')
  expect(manifest.display).toBe('standalone')
  const swCount = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 0
    const regs = await navigator.serviceWorker.getRegistrations()
    return regs.length
  })
  expect(swCount, 'no service worker registered (manifest-only)').toBe(0)
})
