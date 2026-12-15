/* Issue 8: the collection sleeve label is ONE pen line (name ellipsis, roman
 * beside it), backing height inside 12-15% of the card height on both form
 * factors; subtitle/faction never enter the backing. */
import { test, expect } from '@playwright/test'
import { installStubs, labelProbe, STUB_CARDS, LONG_NAME_DEF } from './helpers.mjs'

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.skip(
    !['desktop-1440x900', 'phone-390x844'].includes(testInfo.project.name),
    'sleeve probes run on desktop + one phone project',
  )
  await installStubs(page, [...STUB_CARDS, LONG_NAME_DEF])
})

/* ── issue 8: ONE pen line on the collection label, height 12-15% of the
      card, name ellipsis with full name in title, roman never ellipsized ── */
test('issue 8 desktop: single-line label, 12-15% band, long name ellipsis + title', async ({
  page,
}, testInfo) => {
  testInfo.skip(testInfo.project.name !== 'desktop-1440x900', 'desktop project only')
  await page.setViewportSize({ width: 1440, height: 900 })
  const first = await labelProbe(page, '.tile')
  expect(first.ws).toBe('nowrap')
  expect(first.oneLine).toBe(true)
  expect(first.ratio).toBeGreaterThanOrEqual(0.12)
  expect(first.ratio).toBeLessThanOrEqual(0.15)
  expect(first.romOutside).toBe(true)
  expect(first.romText).toBe('N')
  expect(first.noSubFaction).toBe(true)
  expect(first.cost).toBe(false)
  expect(first.skills).toBe(false)
  /* long name: ellipsized visually, full name + roman in the title */
  await page.locator('.search-input').first().fill('01033')
  await page.locator('.tile-cell').first().waitFor()
  const long = await labelProbe(page, '.tile')
  expect(long.oneLine).toBe(true)
  expect(long.ellipsized).toBe(true)
  expect(long.title).toMatch(/Milan|米兰/)
  expect(long.title).toMatch(/– N$/)
  expect(long.ratio).toBeGreaterThanOrEqual(0.12)
  expect(long.ratio).toBeLessThanOrEqual(0.15)
  expect(long.cost).toBe(false)
  await page.screenshot({ path: testInfo.outputPath('issue8-desktop-long.png') })
})

test('issue 8 mobile: single-line label at 390 and 360, band + hit areas hold', async ({
  page,
}, testInfo) => {
  testInfo.skip(testInfo.project.name !== 'phone-390x844', 'mobile project only')
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 })
    await page.waitForTimeout(400)
    const first = await labelProbe(page, '.tile')
    expect(first.ws).toBe('nowrap')
    expect(first.oneLine).toBe(true)
    expect(first.ratio).toBeGreaterThanOrEqual(0.12)
    expect(first.ratio).toBeLessThanOrEqual(0.15)
    expect(first.romOutside).toBe(true)
    expect(first.noSubFaction).toBe(true)
    expect(first.cost).toBe(false)
    expect(first.skills).toBe(false)
    expect(first.badgeHit).toBe(true)
    expect(first.menuHit).toBe(true)
    if (
      !(await page
        .locator('.m-search-input')
        .isVisible()
        .catch(() => false))
    )
      await page.locator('.m-search-toggle').click()
    await page.locator('.m-search-input').fill('01033')
    await page.locator('.tile-cell').first().waitFor()
    const long = await labelProbe(page, '.tile')
    expect(long.oneLine).toBe(true)
    expect(long.ellipsized).toBe(true)
    expect(long.title).toMatch(/Milan|米兰/)
    expect(long.ratio).toBeGreaterThanOrEqual(0.12)
    expect(long.ratio).toBeLessThanOrEqual(0.15)
    expect(long.cost).toBe(false)
    expect(long.badgeHit).toBe(true)
    expect(long.menuHit).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`issue8-mobile-${width}-long.png`) })
    await page.locator('.m-search-input').fill('')
    await page.waitForTimeout(300)
  }
})
