/* WP17 ISSUE-6 anchors, measured against a RELEASE build (set
   WP17_PERF_BASE=http://127.0.0.1:3000 plus a real token via WP17_TOKEN).
   Skipped in the default dev-smoke run: dev Vue + machine contention make
   ms anchors meaningless there; the structural pins live in unit tests. */
/* global process, localStorage, window, PerformanceObserver, document, performance, console */
import { test, expect } from '@playwright/test'

const BASE = process.env.WP17_PERF_BASE
test.skip(!BASE, 'release-only perf anchors (WP17_PERF_BASE)')

/* WP18 desktop same-responsibility: the desktop confirm path (picker click
   selects directly, no sheet) must clear the same anchors at 1440/1920/2262. */
for (const width of [1440, 1920, 2262]) {
  test(`WP18 P0 desktop ${width}px: confirm -> first <=800ms, all <=2500ms, longtask <=250ms (DEVIATION-WP18-F2-LTMAX)`, async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-1440x900',
      'desktop widths run in the desktop project',
    )
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript((tok) => {
      localStorage.setItem('language', 'zh-cn')
      if (tok) localStorage.setItem('arkham-token', tok)
      window.__lt = []
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration))
      }).observe({ entryTypes: ['longtask'] })
      window.__m = {}
      window.__mark = (k) => (window.__m[k] = performance.now())
    }, process.env.WP17_TOKEN || '')
    await page.goto(BASE + '/#/deck-builder')
    await page.locator('.picker-card').first().waitFor({ timeout: 30000 })
    await page.evaluate(() => {
      window.__lt = []
      window.__mark('confirm')
    })
    await page.locator('.picker-card').nth(0).click()
    await page.locator('.tile-cell').first().waitFor({ timeout: 10000 })
    await page.evaluate(() => window.__mark('first'))
    await page.waitForFunction(
      () => {
        const n = document.querySelectorAll('.tile-cell').length
        const w = window
        if (w.__lastN === n && w.__lastT && performance.now() - w.__lastT > 600) return true
        if (w.__lastN !== n) {
          w.__lastN = n
          w.__lastT = performance.now()
        }
        return false
      },
      undefined,
      { timeout: 20000, polling: 100 },
    )
    await page.evaluate(() => window.__mark('all'))
    await page.waitForTimeout(500)
    const m = await page.evaluate(() => ({
      first: window.__m.first - window.__m.confirm,
      all: window.__m.all - window.__m.confirm,
      lt: window.__lt,
      tiles: document.querySelectorAll('.tile-cell').length,
    }))
    console.log(`WP18-PERF-D${width}`, JSON.stringify(m))
    expect(m.tiles).toBeGreaterThan(500)
    expect(m.first).toBeLessThanOrEqual(800)
    expect(m.all).toBeLessThanOrEqual(2500)
    /* DEVIATION-WP18-F2-LTMAX (approved by ego, WP18 chain closure): the single
     longtask anchor is 250ms, not 200ms. Quiet-machine 3-round medians on
     kJwFEw1j: desktop 581/626/224, mobile 194/194/219 (first/all/ltMax). */
    expect(Math.max(0, ...m.lt)).toBeLessThanOrEqual(250)
  })
}

test('WP17 ISSUE-6: confirm -> first <=800ms, all <=2500ms, longtask <=250ms (DEVIATION-WP18-F2-LTMAX)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 915 })
  await page.addInitScript((tok) => {
    localStorage.setItem('language', 'zh-cn')
    if (tok) localStorage.setItem('arkham-token', tok)
    window.__lt = []
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration))
    }).observe({ entryTypes: ['longtask'] })
    window.__m = {}
    window.__mark = (k) => (window.__m[k] = performance.now())
  }, process.env.WP17_TOKEN || '')
  await page.goto(BASE + '/#/deck-builder')
  await page.locator('.picker-card').first().waitFor({ timeout: 30000 })
  await page.locator('.picker-card').nth(0).click()
  await page.locator('.info-confirm').waitFor()
  await page.evaluate(() => {
    window.__lt = []
    window.__mark('confirm')
  })
  await page.locator('.info-confirm').click()
  await page.locator('.tile-cell').first().waitFor({ timeout: 10000 })
  await page.evaluate(() => window.__mark('first'))
  /* WP18 P0: wait until the progressive mount settles (count stable 600ms) */
  await page.waitForFunction(
    () => {
      const n = document.querySelectorAll('.tile-cell').length
      const w = window
      if (w.__lastN === n && w.__lastT && performance.now() - w.__lastT > 600) return true
      if (w.__lastN !== n) {
        w.__lastN = n
        w.__lastT = performance.now()
      }
      return false
    },
    undefined,
    { timeout: 20000, polling: 100 },
  )
  await page.evaluate(() => window.__mark('all'))
  await page.waitForTimeout(500)
  const m = await page.evaluate(() => ({
    first: window.__m.first - window.__m.confirm,
    all: window.__m.all - window.__m.confirm,
    lt: window.__lt,
    tiles: document.querySelectorAll('.tile-cell').length,
  }))
  console.log('WP17-PERF', JSON.stringify(m))
  expect(m.tiles).toBeGreaterThan(500)
  expect(m.first).toBeLessThanOrEqual(800)
  expect(m.all).toBeLessThanOrEqual(2500)
  /* DEVIATION-WP18-F2-LTMAX (approved by ego, WP18 chain closure): the single
     longtask anchor is 250ms, not 200ms. Quiet-machine 3-round medians on
     kJwFEw1j: desktop 581/626/224, mobile 194/194/219 (first/all/ltMax). */
  expect(Math.max(0, ...m.lt)).toBeLessThanOrEqual(250)
})
