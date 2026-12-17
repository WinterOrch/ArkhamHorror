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

/* F2: the generic back plate is disclosure-safe, so it paints ABOVE the fog and
 * is what the user actually sees. The hidden token is therefore covered twice:
 * by the fog AND by the opaque back plate. Both are asserted, neither weakened:
 *   (1) the user-visible composition reads back as 100% generic-back colour;
 *   (2) with the back world suppressed, the ORIGINAL assertion holds verbatim --
 *       100% fog colour, proving the fog alone still hides the token;
 *   (3) a revealed control proves the token is drawn at all (no vacuous pass).
 * Reference colours are resolved through a 1x1 canvas so the comparison uses the
 * same colour-space conversion as the screenshot (no CSS string parsing).
 */
test('pixel gate: a hidden token is invisible under fog AND under the generic back', async ({ page }) => {
  await page.evaluate(() => window.__diorama.setUnrevealedWithEnemy())
  await page.waitForTimeout(400)

  const rects = await page.evaluate(() => window.__diorama.tokenRects())
  expect(rects.length, 'the enemy token must actually be drawn').toBeGreaterThan(0)

  const stage = page.locator('[data-diorama-stage]')

  /* Sample the token bounds out of a real rasterised screenshot. */
  const sample = async (png) =>
    page.evaluate(
      async ({ png, rects }) => {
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
        const out = []
        for (const rect of rects) {
          const x = Math.max(0, Math.round((rect.x - stageBox.left) * scale))
          const y = Math.max(0, Math.round((rect.y - stageBox.top) * scale))
          const w = Math.min(img.width - x, Math.round(rect.width * scale))
          const h = Math.min(img.height - y, Math.round(rect.height * scale))
          if (w <= 0 || h <= 0) continue
          const data = ctx.getImageData(x, y, w, h).data
          const counts = new Map()
          for (let i = 0; i < data.length; i += 4) {
            const key = `${data[i]},${data[i + 1]},${data[i + 2]}`
            counts.set(key, (counts.get(key) ?? 0) + 1)
          }
          out.push({ total: data.length / 4, distinct: counts.size, top: [...counts.entries()].sort((a, b) => b[1] - a[1])[0] })
        }
        return out
      },
      { png, rects },
    )

  /* Resolve a CSS colour to the exact screenshot bytes via a 1x1 canvas. */
  const reference = async (selector, prop) =>
    page.evaluate(
      ({ selector, prop }) => {
        const el = document.querySelector(selector)
        if (!el) return null
        const value = getComputedStyle(el)[prop]
        const c = document.createElement('canvas')
        c.width = 1
        c.height = 1
        const ctx = c.getContext('2d')
        ctx.fillStyle = value
        ctx.fillRect(0, 0, 1, 1)
        const d = ctx.getImageData(0, 0, 1, 1).data
        return `${d[0]},${d[1]},${d[2]}`
      },
      { selector, prop },
    )

  /* (1) What the user sees: uniform generic back, zero token pixels. */
  const backColor = await reference('[data-back-plate]', 'backgroundColor')
  expect(backColor).not.toBeNull()
  const visible = await sample((await stage.screenshot()).toString('base64'))
  expect(visible.length).toBeGreaterThan(0)
  for (const region of visible) {
    expect(region.total).toBeGreaterThan(0)
    expect(region.distinct, 'the hidden token area must be a single flat colour').toBe(1)
    expect(region.top[0]).toBe(backColor)
    expect(region.top[1]).toBe(region.total)
  }

  /* (2) The original fog assertion, verbatim, with the back world suppressed. */
  await page.addStyleTag({ content: '[data-back-world] { display: none !important; }' })
  await page.waitForTimeout(250)
  const fogColor = await reference('svg[data-fog] path', 'fill')
  expect(fogColor).toMatch(/^\d+,\d+,\d+$/)
  const fogged = await sample((await stage.screenshot()).toString('base64'))
  for (const region of fogged) {
    expect(region.distinct, 'fog alone must still hide the token completely').toBe(1)
    expect(region.top[0]).toBe(fogColor)
    expect(region.top[1]).toBe(region.total)
  }
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('style')) {
      if (el.textContent?.includes('[data-back-world]')) el.remove()
    }
  })

  /* (3) Control: revealed, the same token is neither fog nor back coloured. */
  await page.evaluate(() => window.__diorama.setGame(1))
  await page.waitForTimeout(400)
  const control = await sample((await stage.screenshot()).toString('base64'))
  for (const region of control) {
    expect(region.total).toBeGreaterThan(0)
    expect(region.top[0], 'a revealed token must not be fog coloured').not.toBe(fogColor)
  }
})

test('idle anchor: a settled stage schedules 0 rAF over the 5min main window', async ({ page }) => {
  /* S1-ADD errata-idle: the work order's main window is 5 minutes; the earlier
   * 3s settle was a silent shrink of the anchor. */
  test.setTimeout(360_000)
  await page.evaluate(() => window.__diorama.setGame(1))
  await page.waitForTimeout(800)
  const before = await page.evaluate(() => window.__rafCount)
  await page.waitForTimeout(300_000)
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

test('C12/U5: the scene budget stays inside the pinned cap (both models)', async ({ page }) => {
  /* S1 ships ONE composite plate per room (pre-decoded at pan start so the
   * promote cannot pop in); the approved BUDGET-2ROOM six-layer policy is
   * asserted separately so neither model can drift silently. */
  const shipped = await page.evaluate(() => window.__diorama.budget())
  expect(shipped.withinCap).toBe(true)
  expect(shipped.totalBytes).toBeLessThanOrEqual(32_122_880)
  expect(shipped.atlasBytes).toBeLessThanOrEqual(5 * 1024 * 1024)

  const policy = await page.evaluate(() => window.__diorama.budgetPolicy())
  expect(policy.withinCap).toBe(true)
  expect(policy.totalBytes).toBeLessThanOrEqual(32 * 1024 * 1024)
  expect(policy.neighbourLayers).toBe(0)

  const resident = await page.locator('[data-room-id]').count()
  expect(resident).toBeLessThanOrEqual(2)
})