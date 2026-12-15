/* WP18 P1/P2/P3 acceptance: designed panes, header avatar, monolingual rule
   i18n -- six investigators, zh + en, mobile AND desktop (same render path). */
/* global localStorage, URL */
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const en = JSON.parse(fs.readFileSync(here + '../../public/cards/cards_en.json', 'utf8'))
const zh = JSON.parse(fs.readFileSync(here + '../../public/cards/cards_zh-cn.json', 'utf8'))
const zn = new Map(zh.map((c) => [c.code, c.name]))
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
    name: { title: zn.get(c.code) || c.name, subtitle: null },
    level: c.xp ?? 0,
    stage: null,
    doubleSided: !!c.double_sided,
    cardTraits: [],
    skills: [],
  }))
const CODES = ['01004', '02001', '03003', '05002', '08010', '90049']
const RAW_FACTIONS = /\b(guardian|seeker|rogue|mystic|survivor|neutral)\b/
const DUP_PAREN = /\(([^)]+) \/ \1\)/

async function stubs(page, locale) {
  await page.addInitScript((l) => {
    localStorage.setItem('language', l)
    localStorage.setItem('arkham-token', 'smoke-token')
    localStorage.setItem('arkhamUseVariants', '[]')
  }, locale)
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
      body: '{"assetHost":"https://assets.arkhamhorror.app","inviteOnly":false,"maintenance":false}',
    }),
  )
  await page.route('**/api/v1/arkham/cards**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DEFS) }),
  )
  await page.route('**/api/v1/arkham/investigators', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(CODES) }),
  )
}

const PROBE = `(sel) => {
  const el = document.querySelector(sel)
  if (!el) return null
  const panes = [...el.querySelectorAll('.deck-pane-title')].map((x) => x.textContent.trim())
  const clauses = [...el.querySelectorAll('.deck-info-list li')].map((x) => x.textContent.replace(/\\s+/g, ' ').trim())
  const face = el.querySelector('.info-sheet-face')
  const lum = (c) => {
    let m = c.match(/[\\d.]+/g).map(Number)
    if (c.startsWith('color(srgb')) m = m.map((v) => v * 255)
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2])
  }
  const bgOf = (n) => { while (n && n !== document.documentElement) { const b = getComputedStyle(n).backgroundColor; if (b && b !== 'transparent' && !b.startsWith('rgba(0, 0, 0, 0)')) return b; n = n.parentElement } return 'rgb(255,255,255)' }
  const ratios = []
  const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType === 3 && c.textContent.trim()) { const cs = getComputedStyle(n); if (cs.visibility === 'hidden' || n.closest('[aria-hidden="true"]')) continue; const L1 = lum(cs.color), L2 = lum(bgOf(n)); ratios.push(+(((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)).toFixed(2))) } else if (c.nodeType === 1) walk(c) } }
  walk(el)
  return {
    panes,
    clauses,
    sheetFace: face ? Math.round(face.getBoundingClientRect().width) : null,
    bodyFace: !!el.querySelector('.deck-info-face'),
    headFace: !!el.querySelector('.deck-info-head .deck-info-face'),
    minContrast: ratios.length ? Math.min(...ratios) : null,
    reviewTags: el.querySelectorAll('.deck-info-review-tag').length,
  }
}`

for (const locale of ['zh-cn', 'en']) {
  test(`WP18 ${locale} mobile: panes + header avatar + monolingual rules (6 investigators)`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone-390x844', 'mobile matrix runs in the phone project')
    test.setTimeout(180000)
    await page.setViewportSize({ width: 390, height: 915 })
    await stubs(page, locale)
    for (const code of CODES) {
      await page.goto(`/#/deck-builder?investigator=${code}`)
      await page.locator('.tile-cell').first().waitFor({ timeout: 60000 })
      await page.waitForTimeout(700)
      await page.locator('.summary-info').click()
      await page.locator('.info-sheet').waitFor()
      await page.waitForTimeout(350)
      const r = await page.evaluate(eval(PROBE), '.info-sheet')
      expect(r, code).toBeTruthy()
      expect(r.panes, code).toEqual(
        locale === 'zh-cn' ? ['能力', '组牌要求'] : ['Ability', 'Deck Requirements'],
      )
      expect(r.sheetFace, code).toBeGreaterThanOrEqual(56)
      expect(r.sheetFace, code).toBeLessThanOrEqual(64)
      expect(r.bodyFace, code).toBe(false)
      expect(r.minContrast, code).toBeGreaterThanOrEqual(4.5)
      const joined = r.clauses.join(' | ')
      expect(joined, code).not.toMatch(DUP_PAREN)
      if (locale === 'zh-cn') {
        expect(joined, code).not.toMatch(RAW_FACTIONS)
        /* only the three printed-English limit errors are queued gaps */
        const gapCodes = ['02001', '08010', '90049']
        expect(r.reviewTags, code).toBe(gapCodes.includes(code) ? 1 : 0)
      } else {
        expect(joined, code).not.toMatch(/[一-鿿]/)
        expect(r.reviewTags, code).toBe(0)
      }
      await page.keyboard.press('Escape')
      await page.waitForTimeout(250)
    }
  })

  test(`WP18 ${locale} desktop: panes + head avatar + monolingual rules (6 investigators)`, async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-1440x900',
      'desktop matrix runs in the desktop project',
    )
    test.setTimeout(180000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await stubs(page, locale)
    for (const code of CODES) {
      await page.goto(`/#/deck-builder?investigator=${code}`)
      await page.locator('.tile-cell').first().waitFor({ timeout: 60000 })
      await page.waitForTimeout(700)
      const r = await page.evaluate(eval(PROBE), '.deck-info-wrap')
      expect(r, code).toBeTruthy()
      expect(r.panes, code).toEqual(
        locale === 'zh-cn' ? ['能力', '组牌要求'] : ['Ability', 'Deck Requirements'],
      )
      expect(r.headFace, code).toBe(true)
      expect(r.minContrast, code).toBeGreaterThanOrEqual(4.5)
      const joined = r.clauses.join(' | ')
      expect(joined, code).not.toMatch(DUP_PAREN)
      if (locale === 'zh-cn') expect(joined, code).not.toMatch(RAW_FACTIONS)
      else expect(joined, code).not.toMatch(/[一-鿿]/)
    }
  })
}

test('WP18 P3: required-card name equals the collection label (zh)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'label equality runs in the phone project')
  test.setTimeout(120000)
  await page.setViewportSize({ width: 390, height: 915 })
  await stubs(page, 'zh-cn')
  await page.goto('/#/deck-builder?investigator=01004')
  await page.locator('.tile-cell').first().waitFor({ timeout: 60000 })
  await page.waitForTimeout(700)
  await page.locator('.summary-info').click()
  await page.locator('.info-sheet').waitFor()
  await page.waitForTimeout(300)
  const reqName = await page
    .locator('.info-sheet .deck-info-list li')
    .filter({ hasText: '必带' })
    .first()
    .innerText()
  const name = reqName
    .replace(/必带：/, '')
    .replace(/ ×\d+.*/, '')
    .trim()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  /* signature cards sit outside the default buildable-only pool */
  await page.locator('.pool-select select').selectOption('all', { force: true })
  await page.waitForTimeout(500)
  await page.locator('.m-search-toggle').click()
  await page.locator('.m-search-input').fill('01012')
  await page.locator('.tile-cell').first().waitFor()
  await page.waitForTimeout(900)
  const label = await page.locator('.tile .sleeve-lab-text').first().innerText()
  expect(label.replace(/\s+/g, '')).toBe(name.replace(/\s+/g, ''))
})
