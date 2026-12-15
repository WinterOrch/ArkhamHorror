/* global getComputedStyle */
import { test, expect } from '@playwright/test'
import { installStubs } from './helpers.mjs'

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.skip(
    !['desktop-1440x900', 'phone-390x844'].includes(testInfo.project.name),
    'dossier probes run on desktop + one phone project',
  )
  await installStubs(page)
})

/* ── issue 7: dossier prose is sanitized rich text with token icons, on an
      opaque surface (no raw <b>/[reaction] markup, no see-through sheet) ── */
test('issue 7 desktop: dossier prose renders icons, no raw markup, opaque', async ({
  page,
}, testInfo) => {
  testInfo.skip(testInfo.project.name !== 'desktop-1440x900', 'desktop project only')
  await page.setViewportSize({ width: 1440, height: 900 })
  const prose = page.locator('.deck-info-wrap .deck-info-prose').first()
  await expect(prose).toBeVisible()
  const m = await prose.evaluate((el) => ({
    icons: el.querySelectorAll('.reaction-icon, .elder-sign').length,
    bold: el.querySelectorAll('b, strong').length,
    text: el.textContent,
    bg: getComputedStyle(el).backgroundColor,
  }))
  expect(m.icons).toBeGreaterThanOrEqual(2)
  expect(m.text).not.toContain('[reaction]')
  expect(m.text).not.toContain('[elder_sign]')
  expect(m.text).not.toContain('<b>')
  expect(m.bg).not.toBe('rgba(0, 0, 0, 0)')
  /* back side prose (deckbuilding options) also sanitized + icon-expanded */
  const back = page.locator('.deck-info-prose--back').first()
  const bm = await back.evaluate((el) => ({
    icons: el.querySelectorAll('[class$="-icon"], .elder-sign').length,
    text: el.textContent,
  }))
  expect(bm.text).not.toContain('<b>')
  expect(bm.text).not.toContain('[guardian]')
  expect(bm.icons).toBeGreaterThanOrEqual(1)
})

test('issue 7 mobile: sheet opaque surface + backdrop, prose icons not raw tags', async ({
  page,
}, testInfo) => {
  testInfo.skip(testInfo.project.name !== 'phone-390x844', 'mobile project only')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.summary-info').click()
  const sheet = page.locator('.info-sheet')
  await expect(sheet).toBeVisible()
  const m = await sheet.evaluate((el) => ({
    bg: getComputedStyle(el).backgroundColor,
    backdrop: getComputedStyle(el.parentElement).backgroundColor,
    icons: el.querySelectorAll('.reaction-icon, .elder-sign').length,
    text: el.querySelector('.deck-info-prose').textContent,
  }))
  expect(m.bg).toBe('rgb(28, 27, 26)')
  expect(m.backdrop).not.toBe('rgba(0, 0, 0, 0)')
  expect(m.icons).toBeGreaterThanOrEqual(2)
  expect(m.text).not.toContain('[reaction]')
  expect(m.text).not.toContain('<b>')
  await page.screenshot({ path: testInfo.outputPath('issue7-mobile-sheet.png') })
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
})

