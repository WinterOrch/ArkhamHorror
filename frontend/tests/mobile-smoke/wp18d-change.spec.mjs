/* WP18d F3: mobile header change button opens the picker in ONE click; the
   investigator settings drawer keeps its own affordance; desktop unchanged. */
/* global document, localStorage, URL */
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const en = JSON.parse(fs.readFileSync(here + '../../public/cards/cards_en.json', 'utf8'))
const TYPE = {
  asset: 'AssetType',
  event: 'EventType',
  skill: 'SkillType',
  support: 'SupportType',
  investigator: 'InvestigatorType',
}
const cap = (x) => (x ? x[0].toUpperCase() + x.slice(1) : x)
const DEFS = en
  .filter((c) => !c.subtype_code && !['scenario', 'act', 'agenda'].includes(c.type_code))
  .map((c) => ({
    art: c.code,
    cardCode: 'c' + c.code,
    cardType: TYPE[c.type_code] || c.type_code,
    classSymbols: [cap(c.faction_code)],
    slots: c.slot ? [c.slot + 'Slot'] : [],
    name: { title: c.name, subtitle: null },
    level: c.xp ?? 0,
    stage: null,
    doubleSided: !!c.double_sided,
    cardTraits: [],
    skills: [],
  }))
const INV = en.filter((c) => c.type_code === 'investigator' && !c.subtype_code).map((c) => c.code)

async function stubs(page) {
  await page.addInitScript(() => {
    localStorage.setItem('language', 'zh-cn')
    localStorage.setItem('arkham-token', 'smoke-token')
    localStorage.setItem('arkhamUseVariants', '[]')
  })
  await page.route('**/api/v1/**/mine', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )
  await page.route('**/health', (r) => r.fulfill({ status: 200, body: 'ok' }))
  await page.route('**/api/v1/whoami', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"username":"probe","email":"p@x","beta":false,"admin":false}',
    }),
  )
  await page.route('**/api/v1/site-settings', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"assetHost":"","inviteOnly":false,"maintenance":false}',
    }),
  )
  await page.route('**/api/v1/arkham/cards**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DEFS) }),
  )
  await page.route('**/api/v1/arkham/investigators', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(INV) }),
  )
}

test('WP18d F3 mobile: header change button opens picker in one click (>50 cards)', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'phone-390x844',
    'mobile change path runs in the phone project',
  )
  test.setTimeout(120000)
  await page.setViewportSize({ width: 390, height: 915 })
  await stubs(page)
  await page.goto('/#/deck-builder?investigator=02001')
  await page.locator('.tile-cell').first().waitFor({ timeout: 60000 })
  await page.waitForTimeout(1200)
  await page.locator('.summary-change').click()
  await expect(page.locator('.picker-backdrop')).toBeVisible({ timeout: 15000 })
  await expect(page.locator('.picker-card').first()).toBeVisible({ timeout: 15000 })
  await page.waitForFunction(() => document.querySelectorAll('.picker-card').length > 50, null, {
    timeout: 20000,
  })
  /* choosing from the picker still applies and closes */
  await page.locator('.picker-card', { hasText: '艾格尼丝' }).first().click()
  await page.locator('.info-confirm').click()
  await expect(page.locator('.picker-backdrop')).toHaveCount(0, { timeout: 15000 })
  await expect(page.locator('.summary-name')).toContainText('艾格尼丝', { timeout: 15000 })
})

test('WP18d F3 mobile: settings affordance still opens the investigator drawer', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'drawer path runs in the phone project')
  test.setTimeout(120000)
  await page.setViewportSize({ width: 390, height: 915 })
  await stubs(page)
  await page.goto('/#/deck-builder?investigator=02001')
  await page.locator('.tile-cell').first().waitFor({ timeout: 60000 })
  await page.waitForTimeout(1200)
  await page.locator('.summary-settings').click()
  await expect(page.locator('.inv-overlay')).toBeVisible({ timeout: 10000 })
  await expect(page.locator('.inv-overlay .change-btn')).toBeVisible()
  await page.locator('.inv-overlay .change-btn').click()
  await expect(page.locator('.picker-backdrop')).toBeVisible({ timeout: 15000 })
})

test('WP18d F3 desktop: left panel change button still opens the picker', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-1440x900',
    'desktop change path runs in the desktop project',
  )
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await stubs(page)
  await page.goto('/#/deck-builder?investigator=02001')
  await page.locator('.tile-cell').first().waitFor({ timeout: 60000 })
  await page.waitForTimeout(1200)
  await page.locator('.col-left .change-btn').click()
  await expect(page.locator('.picker-backdrop')).toBeVisible({ timeout: 15000 })
  await page.waitForFunction(() => document.querySelectorAll('.picker-card').length > 50, null, {
    timeout: 20000,
  })
})
