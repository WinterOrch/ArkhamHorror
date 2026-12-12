/* Phase 4 deckbuilder smoke: the MVP flow against a bare `vite dev`, with the
 * backend API stubbed by page.route (the Haskell backend is never started).
 * The card catalog stub carries five real core-set codes so the localized
 * dbCards data (public/cards/cards_en.json, served by vite) joins onto it;
 * Roland 01001's signatures/weakness come from that real data.
 *
 * The three-column flow is asserted on desktop-1440x900 only (>=1024 is the
 * inline three-panel branch); the bottom-sheet flow on phone-390x844. Other
 * projects skip -- the layout branches they exercise are covered by the
 * sign-in suite's matrix and the font gate.
 */
import { test, expect } from '@playwright/test'

const STUB_CARDS = [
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

/* The POST /arkham/decks body captured by the save test. */
let createdDeckBody = null

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(
    !['desktop-1440x900', 'phone-390x844'].includes(testInfo.project.name),
    'deckbuilder flow runs on the desktop and one phone project',
  )
  createdDeckBody = null
  await page.addInitScript(() => {
    localStorage.setItem('arkham-token', 'smoke-token')
    localStorage.setItem('language', 'en')
  })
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
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(STUB_CARDS),
    }),
  )
  await page.route('**/api/v1/arkham/investigators', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['01001']),
    }),
  )
  await page.route('**/api/v1/arkham/decks', (route) => {
    const request = route.request()
    if (request.method() === 'POST') {
      /* newDeck posts {deckId, deckName, deckUrl, deckList, deckOverlay}. */
      createdDeckBody = request.postDataJSON()
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'deck-smoke-1',
          name: createdDeckBody.deckName,
          url: null,
          /* Echo only the decoder-required fields: the client list carries
           * taboo_id:null, which the server omits rather than echoing. */
          list: {
            investigator_code: createdDeckBody.deckList.investigator_code,
            slots: createdDeckBody.deckList.slots,
          },
        }),
      })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  })
  await page.goto('/#/deck-builder?investigator=01001')
  await expect(page.locator('.card-grid .tile-cell').first()).toBeVisible()
})

test('three panels render with the investigator and a 0/30 counter', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  await expect(page.locator('.col-left')).toBeVisible()
  await expect(page.locator('.col-middle')).toBeVisible()
  await expect(page.locator('.col-right')).toBeVisible()
  await expect(page.locator('.inv-name')).toHaveText('Roland Banks')
  await expect(page.locator('.counter-current')).toHaveText('0')
  await expect(page.locator('.counter-target')).toHaveText('30')
  /* Lazy-scope labels resolve after the merge (not raw keys at setup). */
  await expect(page.locator('.sort-select option').first()).toHaveText('Code')
  /* Signatures + random basic weakness auto-add into the locked group (3 rows). */
  await expect(page.locator('.locked-group .locked-row')).toHaveCount(3)
})

test('add and remove update the counter, tile footer and deck row', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  const firstTile = page.locator('.tile-cell').first()
  await firstTile.locator('.tile-add').click()
  await expect(page.locator('.counter-current')).toHaveText('1')
  await expect(firstTile.locator('.tile-count')).toHaveText('Added 1/2')
  const row = page.locator('.deck-body .deck-group:not(.locked-group) .deck-row').first()
  await expect(row.locator('.row-count')).toHaveText('×1')
  await row.locator('.row-remove').click()
  await expect(page.locator('.counter-current')).toHaveText('0')
  await expect(firstTile.locator('.tile-count')).toHaveText('Added 0/2')
})

test('save POSTs the deck; an illegal deck cannot start (D2)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  await page.locator('.tile-cell').first().locator('.tile-add').click()
  await expect(page.locator('.counter-current')).toHaveText('1')
  /* 1/30 is illegal: start disabled, save still allowed (draft). */
  await expect(page.locator('.start-btn')).toBeDisabled()
  await expect(page.locator('.save-btn')).toBeEnabled()
  await page.locator('.save-btn').click()
  await expect(page.locator('.toast--success')).toBeVisible()
  expect(createdDeckBody).not.toBeNull()
  expect(createdDeckBody.deckList.investigator_code).toBe('01001')
  expect(createdDeckBody.deckList.slots['01016']).toBe(1)
  expect(createdDeckBody.deckUrl).toBeNull()
  /* Saved: the deck now has an id, so the delete action appears. */
  await expect(page.locator('.action-row .danger')).toBeVisible()
})

test('a dirty build confirms before leaving the page', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  await page.locator('.tile-cell').first().locator('.tile-add').click()
  await page.locator('#nav a[href="#/decks"]').first().click()
  const dialog = page.locator('dialog')
  await expect(dialog.locator('.prompt-text')).toContainText('Unsaved changes will be lost')
  await dialog.locator('.btn--cancel').click()
  await expect(page.locator('.counter-current')).toHaveText('1')
  /* Saving clears dirty, so the same navigation now passes straight through. */
  await page.locator('.save-btn').click()
  await expect(page.locator('.toast--success')).toBeVisible()
  await page.locator('#nav a[href="#/decks"]').first().click()
  await expect(page.locator('#decks')).toBeVisible()
})

test('mobile: summary bar, floating counter and deck bottom sheet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'bottom-sheet branch is <=800')
  await expect(page.locator('.summary-bar')).toBeVisible()
  await expect(page.locator('.col-right')).toHaveCount(0)
  await expect(page.locator('.deck-fab .fab-count')).toHaveText('0/30')
  await page.locator('.tile-cell').first().locator('.tile-add').click()
  await expect(page.locator('.deck-fab .fab-count')).toHaveText('1/30')
  await page.locator('.deck-fab').click()
  const sheet = page.locator('.deck-overlay--sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('.counter-current')).toHaveText('1')
  await sheet.locator('.deck-overlay-close').click()
  await expect(sheet).toHaveCount(0)
})
