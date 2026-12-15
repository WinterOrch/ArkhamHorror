/* global document, getComputedStyle, localStorage */
/* Shared boot for the issue-7/issue-8 smoke specs: same API stubs as the
 * deck-builder suite (bare vite dev, no Haskell backend), so the dossier and
 * sleeve probes run against the same localized dbCards join. */
import { expect } from '@playwright/test'

export const STUB_CARDS = [
  {
    art: '01016',
    cardType: 'AssetType',
    classSymbols: ['Guardian'],
    slots: ['HandSlot'],
    name: '.45 Automatic',
  },
  {
    art: '01017',
    cardType: 'AssetType',
    classSymbols: ['Guardian'],
    slots: [],
    name: 'Physical Training',
  },
  {
    art: '01018',
    cardType: 'AssetType',
    classSymbols: ['Guardian'],
    slots: ['AllySlot'],
    name: 'Beat Cop',
  },
  {
    art: '01020',
    cardType: 'AssetType',
    classSymbols: ['Guardian'],
    slots: ['HandSlot'],
    name: 'Machete',
  },
  { art: '01022', cardType: 'EventType', classSymbols: ['Guardian'], slots: [], name: 'Evidence!' },
  {
    art: '05314',
    cardType: 'EventType',
    classSymbols: ['Guardian'],
    slots: [],
    name: 'Soothing Melody',
  },
].map((c) => ({
  art: c.art,
  cardCode: `c${c.art}`,
  cardType: c.cardType,
  classSymbols: c.classSymbols,
  slots: c.slots,
  name: { title: c.name, subtitle: null },
  level: 0,
  stage: null,
  doubleSided: false,
  cardTraits: [],
  skills: [],
}))

/* long zh name (米兰·克里斯托弗博士) for the single-line ellipsis probe */
export const LONG_NAME_DEF = {
  art: '01033',
  cardCode: 'c01033',
  cardType: 'AssetType',
  classSymbols: ['Seeker'],
  slots: [],
  name: { title: 'Dr. Milan Christopher', subtitle: null },
  level: 0,
  stage: null,
  doubleSided: false,
  cardTraits: [],
  skills: [],
}

export async function installStubs(page, cards = STUB_CARDS) {
  await page.addInitScript(() => {
    localStorage.setItem('arkham-token', 'smoke-token')
    localStorage.setItem('language', 'en')
  })
  await page.route('**/api/v1/**/mine', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )
  await page.route('**/health', (route) => route.fulfill({ status: 200, body: 'ok' }))
  await page.route('**/api/v1/whoami', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        username: 'smoke',
        email: 'smoke@example.com',
        beta: false,
        admin: false,
      }),
    }),
  )
  await page.route('**/api/v1/site-settings', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ assetHost: '', inviteOnly: false, maintenance: false }),
    }),
  )
  await page.route('**/api/v1/arkham/cards**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cards) }),
  )
  await page.route('**/api/v1/arkham/investigators', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['01001']),
    }),
  )
  await page.route('**/api/v1/arkham/decks', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )
  await page.goto('/#/deck-builder?investigator=01001')
  await expect(page.locator('.card-grid .tile-cell').first()).toBeVisible()
}

/* one-line / band / clearance / hit-area probe over a tile's sleeve label */
export async function labelProbe(page, selector) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const lab = el.querySelector('.sleeve-lab')
      const t = lab.querySelector('.sleeve-lab-text')
      const tile = el.closest('.tile') ?? el
      const F = tile.querySelector('.tile-face').getBoundingClientRect()
      const L = lab.getBoundingClientRect()
      const inter = (a, c) =>
        a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom
      const cost = {
        left: F.left,
        right: F.left + F.width * 0.15,
        top: F.top,
        bottom: F.top + F.height * 0.12,
      }
      const skills = {
        left: F.left,
        right: F.left + F.width * 0.1,
        top: F.top + F.height * 0.15,
        bottom: F.top + F.height * 0.6,
      }
      const at = (r) => {
        const n = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return !!n && !!n.closest('.tile-badge, .tile-menu-wrap')
      }
      const badge = tile.querySelector('.tile-badge')?.getBoundingClientRect()
      const menu = tile.querySelector('.tile-menu-wrap')?.getBoundingClientRect()
      return {
        ws: getComputedStyle(t).whiteSpace,
        oneLine: t.scrollHeight <= t.clientHeight + 3,
        ellipsized: t.scrollWidth > t.clientWidth + 1,
        ratio: lab.offsetHeight / tile.getBoundingClientRect().height,
        title: lab.getAttribute('title'),
        romOutside: !t.querySelector('.sleeve-rom') && !!lab.querySelector('.sleeve-rom'),
        romText: lab.querySelector('.sleeve-rom')?.textContent,
        noSubFaction: !lab.querySelector('.picker-faction, .tile-sub, .faction-badge'),
        cost: inter(L, cost),
        skills: inter(L, skills),
        badgeHit: badge ? at(badge) : true,
        menuHit: menu ? at(menu) : true,
      }
    })
}
