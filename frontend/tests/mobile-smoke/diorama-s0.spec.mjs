/* WP19 S0 — browser-side diorama gates.
 *
 * Runs against the dev/test harness (tests/diorama-harness.html), which mounts
 * the real components with the real decoded wire fixtures. S0 registers no
 * route, so nothing here touches the shipped app.
 *
 * Covers what node SSR cannot: the FOG PIXEL GATE (a hidden token must read back
 * as 100% fog colour from a real rasterised screenshot -- C6/C12: screenshot
 * assertion, never per-frame getImageData), the idle 0-rAF anchor, the DPR cap,
 * and the disclosure DOM in a live browser.
 *
 * Viewports: mobile is the primary acceptance form (390x844); desktop 1440x900
 * is verified alongside it per the work order's dual-form rule.
 */
import { test, expect } from '@playwright/test'

const HARNESS = '/tests/diorama-harness.html'
const PROJECTS = new Set(['phone-390x844', 'desktop-1440x900'])

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!PROJECTS.has(testInfo.project.name), 'diorama S0 gates run on 390x844 + 1440x900')
  /* Count rAF from before any app code runs, so the idle anchor is honest. */
  await page.addInitScript(() => {
    window.__rafCount = 0
    const original = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (cb) => {
      window.__rafCount += 1
      return original(cb)
    }
  })
  await page.goto(HARNESS)
  await page.waitForFunction(() => window.__diorama?.ready() === true, null, { timeout: 30000 })
  const err = await page.evaluate(() => window.__diorama.error())
  expect(err, `harness boot error: ${err}`).toBeNull()
})

test('A1/A9: an unrevealed room is a generic back plate, and its detail is back-only', async ({ page }) => {
  await page.evaluate(() => window.__diorama.setGame(0))
  await page.waitForTimeout(300)
  const room = page.locator('[data-room-id]').first()
  await expect(room).toHaveAttribute('data-revealed', 'false')
  await expect(room.locator('[data-back-plate="generic"]')).toHaveCount(1)
  await expect(room.locator('[data-clue-pips]')).toHaveCount(0)
  await expect(room.locator('[data-room-name]')).toHaveCount(0)
  await expect(room.locator('img')).toHaveCount(0)

  const roomId = await room.getAttribute('data-room-id')
  await page.evaluate((id) => window.__diorama.clickRoom(id), roomId)
  await page.waitForTimeout(150)
  const detail = await page.evaluate(() => window.__diorama.detail())
  expect(detail.detail.face).toBe('back')
  expect(detail.detail.name).toBeNull()
  expect(detail.detail.clueCount).toBeNull()
  expect(detail.detail.traits).toEqual([])

  /* The revealed control: the same room does show its face once revealed. */
  await page.evaluate(() => window.__diorama.setGame(1))
  await page.waitForTimeout(300)
  await expect(page.locator('[data-room-id]').first()).toHaveAttribute('data-revealed', 'true')
  await expect(page.locator('[data-clue-pips]').first()).toHaveAttribute('data-count', '2')
})

test('A3: fog opacity tracks revealed and nothing else', async ({ page }) => {
  await page.evaluate(() => window.__diorama.setGame(0))
  await page.waitForTimeout(250)
  await expect(page.locator('svg[data-fog]').first()).toHaveAttribute('data-fog-opacity', '1')
  await page.evaluate(() => window.__diorama.setGame(1))
  await page.waitForTimeout(250)
  await expect(page.locator('svg[data-fog]').first()).toHaveAttribute('data-fog-opacity', '0')
})

test('pixel gate: a hidden token under fog reads back as 100% fog colour', async ({ page }) => {
  await page.evaluate(() => window.__diorama.setUnrevealedWithEnemy())
  await page.waitForTimeout(400)

  const rects = await page.evaluate(() => window.__diorama.tokenRects())
  expect(rects.length, 'the enemy token must actually be drawn').toBeGreaterThan(0)
  const fogColor = await page.evaluate(() => window.__diorama.fogColor())
  expect(fogColor).toMatch(/rgb/)

  const stage = page.locator('[data-diorama-stage]')
  const shot = await stage.screenshot()
  const hidden = await page.evaluate(
    async ({ png, rects, fogColor }) => {
      const img = new Image()
      img.src = `data:image/png;base64,${png}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const stageBox = document.querySelector('[data-diorama-stage]').getBoundingClientRect()
      const scale = img.width / stageBox.width
      const [r, g, b] = fogColor.match(/\d+/g).map(Number)
      let total = 0
      let mismatched = 0
      for (const rect of rects) {
        const x = Math.max(0, Math.round((rect.x - stageBox.left) * scale))
        const y = Math.max(0, Math.round((rect.y - stageBox.top) * scale))
        const w = Math.min(img.width - x, Math.round(rect.width * scale))
        const h = Math.min(img.height - y, Math.round(rect.height * scale))
        if (w <= 0 || h <= 0) continue
        const data = ctx.getImageData(x, y, w, h).data
        for (let i = 0; i < data.length; i += 4) {
          total += 1
          if (data[i] !== r || data[i + 1] !== g || data[i + 2] !== b) mismatched += 1
        }
      }
      return { total, mismatched }
    },
    { png: shot.toString('base64'), rects, fogColor },
  )
  expect(hidden.total, 'sampled pixels over the hidden token').toBeGreaterThan(0)
  expect(hidden.mismatched, 'every pixel over a hidden token must be exactly the fog colour').toBe(0)

  /* Control: with the room revealed the same token is NOT fog coloured, so the
   * gate above cannot pass vacuously. */
  await page.evaluate(() => {
    const rects = window.__diorama.tokenRects()
    window.__controlRects = rects
  })
  await page.evaluate(() => window.__diorama.setGame(1))
  await page.waitForTimeout(400)
  const revealedShot = await stage.screenshot()
  const control = await page.evaluate(
    async ({ png, fogColor }) => {
      const img = new Image()
      img.src = `data:image/png;base64,${png}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const stageBox = document.querySelector('[data-diorama-stage]').getBoundingClientRect()
      const scale = img.width / stageBox.width
      const [r, g, b] = fogColor.match(/\d+/g).map(Number)
      const rects = window.__controlRects ?? []
      let total = 0
      let fogPixels = 0
      for (const rect of rects) {
        const x = Math.max(0, Math.round((rect.x - stageBox.left) * scale))
        const y = Math.max(0, Math.round((rect.y - stageBox.top) * scale))
        const w = Math.min(img.width - x, Math.round(rect.width * scale))
        const h = Math.min(img.height - y, Math.round(rect.height * scale))
        if (w <= 0 || h <= 0) continue
        const data = ctx.getImageData(x, y, w, h).data
        for (let i = 0; i < data.length; i += 4) {
          total += 1
          if (data[i] === r && data[i + 1] === g && data[i + 2] === b) fogPixels += 1
        }
      }
      return { total, fogPixels }
    },
    { png: revealedShot.toString('base64'), fogColor },
  )
  expect(control.total).toBeGreaterThan(0)
  expect(control.fogPixels, 'a revealed token must not be fog coloured').toBeLessThan(control.total)
})

test('idle anchor: a settled stage schedules 0 rAF', async ({ page }) => {
  await page.evaluate(() => window.__diorama.setGame(1))
  await page.waitForTimeout(800)
  const before = await page.evaluate(() => window.__rafCount)
  await page.waitForTimeout(3000)
  const after = await page.evaluate(() => window.__rafCount)
  expect(after - before, 'no frames may be scheduled while idle').toBe(0)

  /* And an invalidation does produce a frame, so the loop is not simply dead. */
  await page.evaluate(() => window.__diorama.invalidate())
  await page.waitForTimeout(400)
  const afterInvalidate = await page.evaluate(() => window.__rafCount)
  expect(afterInvalidate).toBeGreaterThan(after)
})

test('C12: the canvas backing store is capped at DPR 2', async ({ browser, viewport }) => {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 3, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  try {
    await page.goto(HARNESS)
    await page.waitForFunction(() => window.__diorama?.ready() === true, null, { timeout: 30000 })
    await page.evaluate(() => window.__diorama.setGame(1))
    await page.waitForTimeout(500)
    const size = await page.evaluate(() => window.__diorama.canvasSize())
    expect(size.cssWidth).toBeGreaterThan(0)
    expect(size.width, 'backing width must not exceed 2x CSS width').toBeLessThanOrEqual(size.cssWidth * 2)
    expect(size.height).toBeLessThanOrEqual(size.cssHeight * 2 + 2)
    const dpr = await page.evaluate(() => window.devicePixelRatio)
    expect(dpr).toBe(3)
  } finally {
    await context.close()
  }
})

test('C12/U5: the scene budget stays inside the 32MB cap', async ({ page }) => {
  const budget = await page.evaluate(() => window.__diorama.budget())
  expect(budget.withinCap).toBe(true)
  expect(budget.totalBytes).toBeLessThanOrEqual(32 * 1024 * 1024)
  expect(budget.neighbourLayers).toBe(0)
  const resident = await page.locator('[data-room-id]').count()
  expect(resident).toBeLessThanOrEqual(2)
})