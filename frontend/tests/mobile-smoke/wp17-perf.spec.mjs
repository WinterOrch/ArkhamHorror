/* WP17 ISSUE-6 anchors, measured against a RELEASE build (set
   WP17_PERF_BASE=http://127.0.0.1:3000 plus a real token via WP17_TOKEN).
   Skipped in the default dev-smoke run: dev Vue + machine contention make
   ms anchors meaningless there; the structural pins live in unit tests. */
/* global process, localStorage, window, PerformanceObserver, document, performance, console */
import { test, expect } from '@playwright/test'

const BASE = process.env.WP17_PERF_BASE
test.skip(!BASE, 'release-only perf anchors (WP17_PERF_BASE)')

test('WP17 ISSUE-6: confirm -> first <=800ms, all <=2500ms, longtask <=200ms', async ({ page }) => {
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
  await page.locator('.picker-card').nth(1).click()
  await page.locator('.info-confirm').waitFor()
  await page.evaluate(() => {
    window.__lt = []
    window.__mark('confirm')
  })
  await page.locator('.info-confirm').click()
  await page.locator('.tile-cell').first().waitFor({ timeout: 10000 })
  await page.evaluate(() => window.__mark('first'))
  const total = await page.locator('.tile-cell').count()
  await page.waitForFunction((n) => document.querySelectorAll('.tile-cell').length >= n, total, {
    timeout: 15000,
  })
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
  expect(Math.max(0, ...m.lt)).toBeLessThanOrEqual(200)
})
