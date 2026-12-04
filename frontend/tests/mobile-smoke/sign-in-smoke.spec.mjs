/* P4 mobile smoke: computed-style and layout assertions on the sign-in page.
 *
 * Sign-in is the one route that renders fully without a backend session --
 * its only server dependency is the /health probe, stubbed here so the form
 * (not the SERVICE UNAVAILABLE panel) is what gets measured. Everything
 * asserted is CSS the P0-P3 work owns: body 16px, the 72px phone card width,
 * the 14px phone button floor, and zero page-level horizontal scroll.
 *
 * Expected values per project come from the plan §5 matrix; >800px projects
 * assert the DESKTOP values, which is the zero-regression gate.
 */
import { test, expect } from '@playwright/test'

const EXPECTED = {
  'phone-360x640': { mobile: true, cardWidth: 72, tokenWidth: '26px', buttonFont: '14px' },
  'phone-390x844': { mobile: true, cardWidth: 72, tokenWidth: '26px', buttonFont: '14px' },
  'phone-414x896': { mobile: true, cardWidth: 72, tokenWidth: '26px', buttonFont: '14px' },
  // <=800 landscape: the mobile branch applies (no orientation condition on
  // the token/button media queries), and body stays 16px (the P0 fix).
  'landscape-667x375': { mobile: true, cardWidth: 72, tokenWidth: '26px', buttonFont: '14px' },
  // >800: desktop branch. --card-width is min(2.5vw + 20px, 60px):
  // 844 -> 41.1px, 1440 -> 56px.
  'landscape-844x390': { mobile: false, cardWidth: 41.1, tokenWidth: '25px', buttonFont: '12px' },
  'desktop-1440x900': { mobile: false, cardWidth: 56, tokenWidth: '25px', buttonFont: '12px' },
}

test.beforeEach(async ({ page }) => {
  // The health probe is SignIn.vue's only backend dependency; answering it
  // locally keeps this suite runnable against a bare `vite dev`.
  await page.route('**/health', (route) => route.fulfill({ status: 200, body: 'ok' }))
  await page.goto('/#/sign-in')
  await expect(page.locator('form button')).toBeVisible()
})

test('body computes to 16px at every viewport', async ({ page }) => {
  const fontSize = await page.evaluate(() => getComputedStyle(document.body).fontSize)
  expect(fontSize).toBe('16px')
})

test('no page-level horizontal scroll', async ({ page }) => {
  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    body: document.body.scrollWidth - document.body.clientWidth,
  }))
  expect(overflow.doc).toBeLessThanOrEqual(0)
  expect(overflow.body).toBeLessThanOrEqual(0)
})

test('--card-width resolves to the branch value', async ({ page }, testInfo) => {
  const expected = EXPECTED[testInfo.project.name]
  // An unregistered custom property keeps min()/calc() unevaluated in
  // getComputedStyle, so resolve it through a probe element's used width.
  const width = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;visibility:hidden;height:0;width:var(--card-width)'
    document.body.appendChild(probe)
    const px = parseFloat(getComputedStyle(probe).width)
    probe.remove()
    return px
  })
  expect(width).toBeCloseTo(expected.cardWidth, 1)
})

test('--card-token-width matches the branch', async ({ page }, testInfo) => {
  const expected = EXPECTED[testInfo.project.name]
  const tokenWidth = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--card-token-width').trim(),
  )
  expect(tokenWidth).toBe(expected.tokenWidth)
})

test('base button font-size and hit-area follow the branch', async ({ page }, testInfo) => {
  const expected = EXPECTED[testInfo.project.name]
  // The sign-in submit button carries no font-size of its own (SignIn.vue
  // scoped style), so it measures the base.css rule directly.
  const button = page.locator('form button')
  await expect(button).toHaveCSS('font-size', expected.buttonFont)
  const hitArea = await button.evaluate((el) => getComputedStyle(el, '::after').content)
  if (expected.mobile) {
    // P0 hit-area expansion: the ::after inset overlay exists only on phones.
    expect(hitArea).toBe('""')
    const box = await button.boundingBox()
    expect(box.height + 12).toBeGreaterThanOrEqual(44)
  } else {
    expect(hitArea).toBe('none')
  }
})