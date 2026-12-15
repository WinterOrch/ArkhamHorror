/* WP17 acceptance: ISSUE-7 mobile full-name labels at 360/390/412/480 and
   the desktop name-roman pen sign; ISSUE-5 dark/light dossier contrast >=4.5. */
/* global getComputedStyle, localStorage, URL */
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
test.setTimeout(90000)

const here = fileURLToPath(new URL('.', import.meta.url))
const en = JSON.parse(fs.readFileSync(here + '../../public/cards/cards_en.json', 'utf8'))
const zh = JSON.parse(fs.readFileSync(here + '../../public/cards/cards_zh-cn.json', 'utf8'))
const zn = new Map(zh.map((c) => [c.code, c.name]))
const cap = (x) => (x ? x[0].toUpperCase() + x.slice(1) : x)
const TYPE = {
  asset: 'AssetType',
  event: 'EventType',
  skill: 'SkillType',
  support: 'SupportType',
  investigator: 'InvestigatorType',
}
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
      body: '{"assetHost":"https://assets.arkhamhorror.app","inviteOnly":false,"maintenance":false}',
    }),
  )
  await page.route('**/api/v1/arkham/cards**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DEFS) }),
  )
  await page.route('**/api/v1/arkham/investigators', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '["01001"]' }),
  )
}

const LABEL_PROBE = `(el) => {
  const lab = el.querySelector('.sleeve-lab')
  const t = lab.querySelector('.sleeve-lab-text')
  const rom = lab.querySelector('.sleeve-rom')
  const badge = el.querySelector('.tile-badge')
  const L = lab.getBoundingClientRect()
  const B = badge ? badge.getBoundingClientRect() : null
  const F = el.querySelector('.tile-face').getBoundingClientRect()
  const inter = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom
  const cost = { left: F.left, right: F.left + F.width * 0.15, top: F.top, bottom: F.top + F.height * 0.12 }
  return {
    text: t.innerText.replace(/\\s+/g, ''),
    fits: t.scrollWidth <= t.clientWidth + 1,
    ellipsisChar: t.innerText.includes('…'),
    to: getComputedStyle(t).textOverflow,
    romHidden: !rom || getComputedStyle(rom).display === 'none',
    fs: parseFloat(getComputedStyle(lab).fontSize),
    labW: Math.round(L.width),
    cellW: Math.round(el.getBoundingClientRect().width),
    badgeOverlap: B ? inter(L, B) : false,
    costClear: !inter(L, cost),
    aria: el.getAttribute('aria-label'),
  }
}`

const CONTRAST_PROBE = `(rootSel) => {
  const lum = (c) => {
    let m = c.match(/[\\d.]+/g).map(Number)
    if (c.startsWith('color(srgb')) m = m.map((v) => v * 255)
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2])
  }
  const bgOf = (el) => { let n = el; while (n && n !== document.documentElement) { const b = getComputedStyle(n).backgroundColor; if (b && b !== 'transparent' && !b.startsWith('rgba(0, 0, 0, 0)')) return b; n = n.parentElement } return 'rgb(255,255,255)' }
  const out = []
  const root = document.querySelector(rootSel)
  const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType === 3 && c.textContent.trim()) { const cs = getComputedStyle(n); if (cs.visibility === 'hidden' || n.closest('[aria-hidden="true"]')) continue; const L1 = lum(cs.color), L2 = lum(bgOf(n)); out.push(+(((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)).toFixed(2))) } else if (c.nodeType === 1) walk(c) } }
  if (root) walk(root)
  return out
}`

test('WP17 ISSUE-7: full name, no truncation, roman in aria only at 360/390/412/480', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'mobile widths run in the phone project')
  await stubs(page)
  await page.goto('/#/deck-builder?investigator=01001')
  await page.locator('.tile-cell').first().waitFor()
  await page.waitForTimeout(1500)
  for (const width of [360, 390, 412, 480]) {
    await page.setViewportSize({ width, height: 915 })
    await page.waitForTimeout(700)
    if (!(await page.locator('.m-search-input').isVisible())) {
      await page.locator('.m-search-toggle').click()
    }
    await page.locator('.m-search-input').fill('01033')
    await page.locator('.tile-cell').first().waitFor()
    await page.waitForTimeout(1200)
    const r = await page.locator('.tile').first().evaluate(eval(LABEL_PROBE))
    expect(r.text, `width ${width}`).toBe('米兰·克里斯托弗博士')
    expect(r.fits, `width ${width}`).toBe(true)
    expect(r.ellipsisChar, `width ${width}`).toBe(false)
    expect(r.to, `width ${width}`).not.toBe('ellipsis')
    expect(r.romHidden, `width ${width}`).toBe(true)
    expect(r.fs, `width ${width}`).toBeGreaterThanOrEqual(14)
    expect(r.fs, `width ${width}`).toBeLessThanOrEqual(15)
    expect(r.cellW - r.labW, `width ${width}`).toBeLessThanOrEqual(9)
    expect(r.badgeOverlap, `width ${width}`).toBe(false)
    expect(r.costClear, `width ${width}`).toBe(true)
    expect(r.aria, `width ${width}`).toBe('米兰·克里斯托弗博士 – 0')
    await page.locator('.m-search-input').fill('')
    await page.waitForTimeout(600)
    await page.locator('.summary-info').click()
    await page.locator('.info-sheet').waitFor()
    await page.waitForTimeout(400)
    const ratios = await page.evaluate(eval(CONTRAST_PROBE), '.info-sheet')
    expect(ratios.length).toBeGreaterThan(3)
    expect(Math.min(...ratios), `width ${width}`).toBeGreaterThanOrEqual(4.5)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }
})

test('WP17 desktop: name-roman pen sign stays, dossier ink clears 4.5 on paper', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-1440x900',
    'desktop pen sign runs in the desktop project',
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await stubs(page)
  await page.goto('/#/deck-builder?investigator=01001')
  await page.locator('.tile-cell').first().waitFor()
  await page.waitForTimeout(1800)
  const r = await page
    .locator('.tile')
    .first()
    .evaluate((el) => {
      const lab = el.querySelector('.sleeve-lab')
      const t = lab.querySelector('.sleeve-lab-text')
      return {
        fs: parseFloat(getComputedStyle(lab).fontSize),
        rom: lab.querySelector('.sleeve-rom')?.textContent,
        text: t.innerText,
        sh: t.scrollHeight,
        ch: t.clientHeight,
      }
    })
  expect(r.fs).toBeLessThanOrEqual(17)
  expect(r.rom).toBeTruthy()
  expect(r.text).toContain('–')
  /* vertical clamp may hide a third line; the marker carries the ellipsis */
  expect(r.sh).toBeLessThanOrEqual(r.ch + 26)
  const ratios = await page.evaluate(eval(CONTRAST_PROBE), '.deck-info-wrap')
  expect(ratios.length).toBeGreaterThan(3)
  expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5)
})
