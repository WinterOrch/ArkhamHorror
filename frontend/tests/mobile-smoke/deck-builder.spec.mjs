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
 *
 * Two desktop-only chain tests round out the MVP: the hover magnifier
 * (document-level CardOverlay with the zh-cn dbCardPreview text panel -- the
 * accepted DEVIATION-PREVIEW surface, since MobileCardSheet needs a live game)
 * and the recommended-deck load (D3 catalog -> POST decks/fetch -> draft rows
 * -> save payload, D1 url detach).
 */
import { readFileSync } from 'node:fs'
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
  /* bonded (deck_limit 0): buildable=false but in-class, so it surfaces as a
     disabled tile once buildable-only is lifted -- WP3 disabled-face target */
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

/* The POST /arkham/decks body captured by the save test. */
let createdDeckBody = null
/* The engine catalog the cards route serves; a test may extend it (routes are
 * first-match-wins, so an override route registered later would not fire). */
let stubEngineCards = STUB_CARDS

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(
    !['desktop-1440x900', 'phone-390x844'].includes(testInfo.project.name),
    'deckbuilder flow runs on the desktop and one phone project',
  )
  createdDeckBody = null
  stubEngineCards = STUB_CARDS
  await page.addInitScript(() => {
    localStorage.setItem('arkham-token', 'smoke-token')
    localStorage.setItem('language', 'en')
  })
  /* The dev proxy now reaches a LIVE backend on 3002: any unstubbed authed
   * endpoint answers 401 and the global interceptor signs the smoke session
   * out. Stub the personal collections the shell polls. */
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
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(stubEngineCards),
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
  await expect(page.locator('.sort-mode').first()).toHaveText('Code')
  /* Signatures + random basic weakness auto-add into the locked group (3 rows). */
  await expect(page.locator('.locked-group .locked-row')).toHaveCount(3)
})

test('add and remove update the counter, tile badge and deck row', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  const firstTile = page.locator('.tile-cell').first()
  /* WP3: the face itself is the add affordance; the footer is gone. */
  await expect(firstTile.locator('.tile-footer')).toHaveCount(0)
  await expect(firstTile.locator('.tile-badge')).toHaveCSS('visibility', 'hidden')
  await firstTile.locator('.tile-face').click()
  await expect(page.locator('.counter-current')).toHaveText('1')
  await expect(firstTile.locator('.tile-badge .badge-count')).toHaveText('1/2')
  const row = page.locator('.deck-body .deck-group:not(.locked-group) .deck-row').first()
  await expect(row.locator('.row-count')).toHaveText('×1')
  await row.locator('.row-remove').click()
  await expect(page.locator('.counter-current')).toHaveText('0')
  await expect(firstTile.locator('.tile-badge .badge-count')).toHaveText('0/2')
  await expect(firstTile.locator('.tile-badge')).toHaveCSS('visibility', 'hidden')
})

test('save POSTs the deck; an illegal deck cannot start (D2)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  await page.locator('.tile-cell').first().locator('.tile-face').click()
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
  await page.locator('.tile-cell').first().locator('.tile-face').click()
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
  await page.locator('.tile-cell').first().locator('.tile-face').click()
  await expect(page.locator('.deck-fab .fab-count')).toHaveText('1/30')
  await page.locator('.deck-fab').click()
  const sheet = page.locator('.deck-overlay--sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('.counter-current')).toHaveText('1')
  await sheet.locator('.deck-overlay-close').click()
  await expect(sheet).toHaveCount(0)
})

test('hover opens the document-level preview with zh-cn card text and the enlarged scan', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-1440x900',
    'the hover magnifier is the desktop branch',
  )
  /* Card face scans live on the CDN, not in the repo; answer every face URL
   * with a committed portrait card scan so the magnifier probes, aspect cache
   * and SVG <image> all decode real pixels (a 404 marks the face broken and
   * suppresses the whole overlay). */
  /* fixture scan at exactly the reserved 1000:1414 aspect so the WP7 no-CLS
     pin measures layout, not the stub back's own 1.43 aspect */
  const scanStub = readFileSync(new URL('./fixtures/scan-reserve.png', import.meta.url))
  await page.route('**/img/arkham/cards/*.avif', (route) =>
    route.fulfill({ status: 200, contentType: 'image/avif', body: scanStub }),
  )
  /* Boot zh-cn: this init script registers after the beforeEach one, so it
   * wins on the reload. The panel text comes from the same committed export
   * vite serves (cards_zh-cn.json -> dbCards -> dbCardPreview). */
  await page.addInitScript(() => localStorage.setItem('language', 'zh-cn'))
  await page.reload()
  const firstTile = page.locator('.tile-cell').first()
  await expect(firstTile).toBeVisible()
  const zhCard = JSON.parse(
    readFileSync(new URL('../../public/cards_zh-cn.json', import.meta.url), 'utf8'),
  ).find((c) => c.code === '01016')

  /* The implemented trigger: CardImage carries data-image-id, and the
   * document-level CardOverlay opens on mouseover (no delay on builder
   * tiles). Escape closes the page's own overlays, not the magnifier. */
  const faceBox = await firstTile.locator('.tile-face').boundingBox()
  await page.mouse.move(faceBox.x + faceBox.width / 2, faceBox.y + faceBox.height / 2)
  const overlay = page.locator('.card-overlay')
  const svg = overlay.locator('.card-svg')
  await expect(svg).toBeVisible()

  /* Enlarged scan: the overlay resolves the tile's data-image-id to the face
   * URL and draws it at 300px, wider than the tile. SVG <image> has no
   * naturalWidth, so decode the exact href it draws through an Image(). */
  const href = await svg.locator('image').first().getAttribute('href')
  /* WP6-P0: the engine's c-prefixed CardCode must resolve to the bare CDN
   * art name; a c-prefixed href here means the 404 suppression is back. */
  expect(href).toMatch(/\/img\/arkham\/cards\/01016\.avif$/)
  const naturalWidth = await page.evaluate(
    (url) =>
      new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img.naturalWidth)
        img.onerror = () => reject(new Error(`preview image failed to load: ${url}`))
        img.src = url
      }),
    href,
  )
  expect(naturalWidth).toBeGreaterThan(0)
  const tileImg = firstTile.locator('img.card-front')
  expect(await tileImg.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)
  const svgBox = await svg.boundingBox()
  const tileBox = await tileImg.boundingBox()
  expect(svgBox.width).toBeGreaterThan(tileBox.width)

  /* Localized text panel (dbCardPreview): the face is the English scan (the
   * host has no zh-cn art), so the overlay fills the reading panel from the
   * zh-cn ArkhamDB record -- name/type/traits/faction and the card text. */
  /* WP6 §3.3: the builder reads the unified brass panel, not the legacy
   * two-box art; name/meta/traits/body hierarchy per DL §3.3 (D12 UI stack). */
  const panel = overlay.locator('.card-data--brass')
  await expect(panel).toBeVisible()
  await expect(panel.locator('.brass-name')).toHaveText(zhCard.name)
  /* S3 (R5): the panel is genuinely CJK and its name is the db record's. */
  expect(zhCard.name).toMatch(/[\u4e00-\u9fff]/)
  expect(await panel.innerText()).toMatch(/[\u4e00-\u9fff]/)
  await expect(panel.locator('.brass-meta')).toContainText(zhCard.type_name)
  await expect(panel.locator('.brass-meta')).toContainText(zhCard.faction_name)
  await expect(panel.locator('.brass-traits')).toContainText(zhCard.traits.split('.')[0])
  /* Icon tokens ([action], [combat]) render as spans; the leading sentence
   * before the first token is plain text on both sides. */
  await expect(panel.locator('.brass-text')).toContainText(zhCard.text.split('[')[0].trim())
  /* Frame contract: opaque dark panel, 2px radius, interactive surface. */
  await expect(overlay).toHaveClass(/card-overlay--brass/)
  await expect(overlay).toHaveClass(/card-overlay--interactive/)
  const frame = await overlay.evaluate((el) => {
    const cs = getComputedStyle(el)
    return { bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, pe: cs.pointerEvents }
  })
  /* WP15 direction A: the builder reading panel is paper, not the dark brass box */
  expect(frame.bg).toBe('rgb(240, 227, 201)')
  expect(frame.radius).toBe('2px')
  expect(frame.pe).toBe('auto')
  expect(await panel.locator('.brass-name').evaluate((el) => getComputedStyle(el).fontSize)).toBe(
    '18px',
  )

  /* Implemented desktop close: mouseover of a non-card clears the overlay. */
  await page.locator('.collection-head .brass-panel-title').hover()
  await expect(svg).toHaveCount(0)
  await expect(panel).toHaveCount(0)
  await expect(overlay).toHaveClass(/card-overlay--empty/)
})

/* WP6 (r6 §4.1/§4.2): the popup stays anchored to its origin card -- stationary
 * drift <=2px, the 100ms gap grace, the card->popup bridge, scroll re-anchor
 * inside the grid's own scrollport, and hide when the origin leaves viewport.
 * Also the two Package-4 recheck items: previewHint consumer and live flip. */
test('WP6 desktop: anchored popup, gap grace, bridge, scroll re-anchor, hint and live flip', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'hover magnifier is desktop')
  /* Deterministic faces: the CDN rate-limits serial contexts, so answer face
   * and player-back URLs with committed local scans (portrait 1159x1657). */
  /* fixture scan at exactly the reserved 1000:1414 aspect so the WP7 no-CLS
     pin measures layout, not the stub back's own 1.43 aspect */
  const scanStub = readFileSync(new URL('./fixtures/scan-reserve.png', import.meta.url))
  await page.route('**/img/arkham/cards/*.avif', (route) =>
    route.fulfill({ status: 200, contentType: 'image/avif', body: scanStub }),
  )
  /* The shared six-card stub cannot overflow the grid scrollport, and the
   * re-anchor assertions need a real inner scroll: extend the catalog with
   * real guardian codes for this test only. */
  const enCards = JSON.parse(
    readFileSync(new URL('../../public/cards/cards_en.json', import.meta.url), 'utf8'),
  )
  const filler = (enCards.cards ?? enCards)
    .filter((c) => c.faction_code === 'guardian' && c.type_code === 'asset')
    .slice(0, 40)
    .map((c) => ({
      art: c.code,
      cardCode: 'c' + c.code,
      cardType: 'AssetType',
      classSymbols: ['Guardian'],
      slots: [],
      name: { title: c.real_name ?? c.name, subtitle: null },
      level: 0,
      stage: null,
      doubleSided: false,
      cardTraits: [],
      skills: [],
    }))
  await page.route('**/api/v1/arkham/cards**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        /* double-sided 01016 so the shared flip button exists (WP6 scope
         * item 1: re-verify its top-left seat live post c-prefix P0) */
        ...STUB_CARDS.map((c) => (c.cardCode === 'c01016' ? { ...c, doubleSided: true } : c)),
        ...filler,
      ]),
    }),
  )
  await page.route('**/api/v1/site-settings', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        /* relative asset URLs stay unmarked (no unwatermark fetch stall) */
        assetHost: '',
        inviteOnly: false,
        maintenance: false,
      }),
    }),
  )
  await page.reload()
  const firstTile = page.locator('.tile-cell').first()
  await expect(firstTile).toBeVisible()
  await page.waitForFunction(() => {
    const img = document.querySelector('.tile-cell .tile-face img.card-front')
    return img && img.complete && img.naturalWidth > 0
  })
  const face = firstTile.locator('.tile-face')
  const faceCenter = async () => {
    const b = await face.boundingBox()
    return [b.x + b.width / 2, b.y + b.height / 2]
  }
  const [fx, fy] = await faceCenter()
  await page.mouse.move(fx, fy)
  const overlay = page.locator('.card-overlay')
  const svg = overlay.locator('.card-svg')
  /* Harness settle: the :hover face transform can emit a boundary mouseover
   * that races the open tick under load; one re-hover settles it. */
  if (!(await svg.isVisible().catch(() => false))) {
    await page.waitForTimeout(300)
    if (!(await svg.isVisible().catch(() => false))) {
      await page.mouse.move(5, 5)
      const [rx, ry] = await faceCenter()
      await page.mouse.move(rx, ry)
    }
  }
  await expect(svg).toBeVisible()
  const href0 = await svg.locator('image').first().getAttribute('href')

  /* stationary 3s: rect drift <= 2px. Settle first: under suite load the open
   * tick can start late, so a fixed 200ms wait may sample the 140ms entry anim
   * in flight; wait until two consecutive rects agree, then measure drift. */
  let prev = await overlay.boundingBox()
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(150)
    const cur = await overlay.boundingBox()
    if (Math.abs(cur.x - prev.x) <= 0.5 && Math.abs(cur.y - prev.y) <= 0.5) break
    prev = cur
  }
  const boxes = []
  for (let i = 0; i < 4; i++) {
    boxes.push(await overlay.boundingBox())
    if (i < 3) await page.waitForTimeout(1000)
  }
  for (const b of boxes) {
    expect(Math.abs(b.x - boxes[0].x)).toBeLessThanOrEqual(2)
    expect(Math.abs(b.y - boxes[0].y)).toBeLessThanOrEqual(2)
  }

  /* bridge: pointer inside the popup keeps it open and does not re-target */
  const ob = await overlay.boundingBox()
  await page.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2)
  await page.waitForTimeout(1200)
  await expect(svg).toBeVisible()
  expect(await svg.locator('image').first().getAttribute('href')).toBe(href0)

  /* gap grace: crossing a grid gap hides only after the 100ms grace */
  const tb = await firstTile.locator('img.card-front').boundingBox()
  await page.mouse.move(tb.x + tb.width + 4, tb.y + tb.height / 2)
  await page.waitForTimeout(60)
  await expect(svg).toBeVisible()
  const [gx, gy] = await faceCenter()
  await page.mouse.move(gx, gy)
  await page.waitForTimeout(150)
  await expect(svg).toBeVisible()

  /* scroll re-anchor: programmatic inner scroll (no synthetic mouseover).
   * WP15: start part-scrolled and scroll UP so the popup stays clear of the
   * bottom clamp in both samples -- scrolling down from the top row can cross
   * the clamp boundary and move the popup by the clamp slack, which is correct
   * clamp behaviour but not what re-anchoring means. */
  await page.locator('.card-grid').evaluate((el) => {
    el.scrollTop = 200
  })
  await page.waitForTimeout(200)
  const rel = async () => {
    const o = await overlay.boundingBox()
    const t = await firstTile.locator('img.card-front').boundingBox()
    return { dx: o.x - (t.x + t.width), dy: o.y - t.y }
  }
  const before = await rel()
  await page.locator('.card-grid').evaluate((el) => {
    el.scrollTop -= 60
  })
  await page.waitForTimeout(200)
  await expect(svg).toBeVisible()
  const after = await rel()
  expect(Math.abs(after.dx - before.dx)).toBeLessThanOrEqual(2)
  expect(Math.abs(after.dy - before.dy)).toBeLessThanOrEqual(2)

  /* origin scrolled out of the viewport -> hidden, no auto-revive */
  await page.locator('.card-grid').evaluate((el) => {
    el.scrollTop += 3000
  })
  await page.waitForTimeout(250)
  await expect(svg).toHaveCount(0)
  await page.locator('.card-grid').evaluate((el) => {
    el.scrollTop = 0
  })
  await page.waitForTimeout(250)
  await expect(svg).toHaveCount(0)

  /* previewHint consumer: hover chip on fine pointers */
  const [hx, hy] = await faceCenter()
  await page.mouse.move(hx, hy)
  await expect(firstTile.locator('.tile-hint')).toBeVisible()
  await expect(firstTile.locator('.tile-hint')).toHaveText('Click to add')

  /* Package-4 recheck: flip button live at the top-left seat after the P0 fix */
  await face.hover()
  const flip = firstTile.locator('.card-container button:visible').first()
  await expect(flip).toBeVisible()
  const seat = await flip.evaluate((el) => {
    const cs = getComputedStyle(el)
    return { left: cs.left, top: cs.top }
  })
  expect(seat.left).toBe('34px') /* Issue-3: flip keeps clear of the printed cost banner */
  expect(seat.top).toBe('5px')

  await page.screenshot({ path: testInfo.outputPath('wp6-d-popup.png') })
})

/* WP6 (r6 §4.3): touch long-press survives <=10px jitter, a real pan cancels
 * it, and lifting hides the builder preview (game stickiness untouched). */
test('WP6 phone: jitter-tolerant long-press, lift hides, hint hidden on coarse', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'touch matrix is phone')
  await page.route('**/api/v1/site-settings', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        assetHost: 'https://assets.arkhamhorror.app',
        inviteOnly: false,
        maintenance: false,
      }),
    }),
  )
  await page.reload()
  const cell = page.locator('.tile-cell').first()
  await expect(cell).toBeVisible()
  await page.waitForFunction(() => {
    const img = document.querySelector('.tile-cell .tile-face img.card-front')
    return img && img.complete && img.naturalWidth > 0
  })
  await expect(cell.locator('.tile-hint')).toBeHidden()
  const bb = await cell.locator('.tile-face').boundingBox()
  const cx = bb.x + bb.width / 2
  const cy = bb.y + bb.height / 2
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    })
  /* 4px jitter at 100ms: inside the tap tolerance, preview still opens */
  await touch('touchStart', cx, cy)
  await page.waitForTimeout(100)
  await touch('touchMove', cx + 4, cy + 2)
  await page.waitForTimeout(250)
  const overlay = page.locator('.card-overlay')
  await expect(overlay).toBeVisible()
  await expect(overlay).toHaveClass(/isMobile/)
  await page.screenshot({ path: testInfo.outputPath('wp6-m-hold.png') })
  await touch('touchEnd', cx + 4, cy + 2)
  await page.waitForTimeout(200)
  await expect(overlay).toHaveClass(/card-overlay--empty/)
  /* 15px pan: cancels the long-press, hands the gesture back to scroll */
  await touch('touchStart', cx, cy)
  await page.waitForTimeout(100)
  await touch('touchMove', cx + 15, cy + 6)
  await page.waitForTimeout(300)
  await expect(overlay).toHaveClass(/card-overlay--empty/)
  await touch('touchEnd', cx + 15, cy + 6)
  /* lift after a long press must not add a card (WP3 duration guard) */
  await expect(page.locator('.deck-fab .fab-count')).toHaveText('0/30')
})

test('recommended deck loads the fixture list as a draft and saves it detached (D3/D1)', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  /* The seed maps each catalog sourceUrl to harness/fixtures/decks/<id>.json;
   * take the first covered entry for the stub investigator (01001). */
  const catalog = JSON.parse(
    readFileSync(new URL('../../src/arkham/data/recommended-decks.json', import.meta.url), 'utf8'),
  )
  const entry = catalog['01001'][0]
  const deckId = entry.sourceUrl.match(/\/view\/(\d+)$/)[1]
  const fixture = JSON.parse(
    readFileSync(new URL(`../../harness/fixtures/decks/${deckId}.json`, import.meta.url), 'utf8'),
  )
  let fetchBody = null
  await page.route('**/api/v1/arkham/decks/fetch', (route) => {
    fetchBody = route.request().postDataJSON()
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(fixture),
    })
  })

  await page.getByRole('tab', { name: 'Recommended' }).click()
  await expect(page.locator('.recommended-item')).toHaveCount(catalog['01001'].length)
  const firstItem = page.locator('.recommended-item').first()
  await expect(firstItem.locator('.recommended-name')).toHaveText(entry.name)
  /* D3 attribution: the entry's source link is visible before loading. */
  const source = firstItem.locator('.recommended-source')
  await expect(source).toBeVisible()
  await expect(source).toHaveAttribute('href', entry.sourceUrl)

  await firstItem.locator('button').click()
  await expect(page.locator('.toast--success', { hasText: 'Loaded' })).toBeVisible()
  expect(fetchBody).toEqual({ url: entry.sourceUrl })
  /* Loading hands the list up as a draft and switches back to the deck view. */
  await expect(page.locator('.recommended')).toHaveCount(0)
  await expect(page.locator('.deck-name')).toHaveValue(entry.name)
  await expect(page.locator('.dirty-badge')).toHaveCount(0)

  /* Rows and counter reflect the fixture: Roland's two signatures (01006,
   * 01007) and the random basic weakness slot (01000) lock, everything else
   * counts toward the 30-card target. The full card data behind the join is
   * the real cards_en.json vite serves, not the five-card catalog stub. */
  const lockedCodes = ['01006', '01007', '01000']
  const mainTotal = Object.entries(fixture.slots).reduce(
    (n, [code, count]) => (lockedCodes.includes(code) ? n : n + count),
    0,
  )
  const mainRows = Object.keys(fixture.slots).filter((code) => !lockedCodes.includes(code)).length
  await expect(page.locator('.counter-current')).toHaveText(String(mainTotal))
  await expect(page.locator('.counter-target')).toHaveText('30')
  await expect(page.locator('.locked-group .locked-row')).toHaveCount(lockedCodes.length)
  const rows = page.locator('.deck-body .deck-group:not(.locked-group) .deck-row')
  await expect(rows).toHaveCount(mainRows)
  for (const card of STUB_CARDS) {
    const count = fixture.slots[card.art]
    if (!count) continue
    await expect(rows.filter({ hasText: card.name.title }).locator('.row-count')).toHaveText(
      `×${count}`,
    )
  }

  /* Draft: save is allowed, and the fixture is a legal 30-card Roland deck. */
  await expect(page.locator('.save-btn')).toBeEnabled()
  await expect(page.locator('.legality')).toHaveClass(/legality--ok/)
  await expect(page.locator('.start-btn')).toBeEnabled()

  /* No deckId was loaded, so save POSTs a new deck carrying the fixture slots
   * verbatim and no source url (D1: a seeded draft never keeps its url). */
  await page.locator('.save-btn').click()
  await expect(page.locator('.toast--success', { hasText: 'Saved' })).toBeVisible()
  expect(createdDeckBody).not.toBeNull()
  expect(createdDeckBody.deckName).toBe(entry.name)
  expect(createdDeckBody.deckList.investigator_code).toBe('01001')
  expect(createdDeckBody.deckList.slots).toEqual(fixture.slots)
  expect(createdDeckBody.deckUrl).toBeNull()
  await expect(page.locator('.action-row .danger')).toBeVisible()
})

/* WP4-S5: zh locales display the curated nameZh alias and hand it up as the
 * draft name; the fetch payload and attribution keep the canonical source. */
test('WP4-S5: zh recommended alias displays and loads as the draft name', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  await page.addInitScript(() => localStorage.setItem('language', 'zh-cn'))
  const catalog = JSON.parse(
    readFileSync(new URL('../../src/arkham/data/recommended-decks.json', import.meta.url), 'utf8'),
  )
  const entry = catalog['01001'][0]
  expect(entry.nameZh).toBeTruthy()
  const deckId = entry.sourceUrl.match(/\/view\/(\d+)$/)[1]
  const fixture = JSON.parse(
    readFileSync(new URL(`../../harness/fixtures/decks/${deckId}.json`, import.meta.url), 'utf8'),
  )
  let fetchBody = null
  await page.route('**/api/v1/arkham/decks/fetch', (route) => {
    fetchBody = route.request().postDataJSON()
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(fixture),
    })
  })
  await page.reload()
  await page.getByRole('tab', { name: '推荐牌组' }).click()
  const firstItem = page.locator('.recommended-item').first()
  await expect(firstItem.locator('.recommended-name')).toHaveText(entry.nameZh)
  await expect(firstItem.locator('.recommended-source')).toHaveAttribute('href', entry.sourceUrl)
  await firstItem.locator('button').click()
  await expect(page.locator('.deck-name')).toHaveValue(entry.nameZh)
  expect(fetchBody).toEqual({ url: entry.sourceUrl })
})

/* WP1 (R1 §4) geometry gate: the footer stays in the panel flow, every close
 * is the square in-flow .brass-close optically centered on the title TEXT line,
 * and every native select shares the .brass-select caret rhythm. */
async function closeBox(page, selector) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const range = document.createRange()
      range.selectNodeContents(el)
      const ink = range.getBoundingClientRect()
      return {
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
        cx: r.x + r.width / 2,
        cy: r.y + r.height / 2,
        inkCx: ink.x + ink.width / 2,
        inkCy: ink.y + ink.height / 2,
        position: cs.position,
      }
    })
}

async function selectRhythm(page, selector) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      return {
        appearance: cs.appearance,
        caret: cs.backgroundImage.includes('data:image'),
        pos: cs.backgroundPosition,
        h: r.height,
      }
    })
}

test('WP1 geometry desktop: footer in flow, closes square and optical, selects share caret', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  /* real CDN faces: decode can exceed the default 30s under serial-context
   * rate limiting (documented intermittent); geometry assertions unchanged */
  test.setTimeout(60_000)
  const panel = await page.locator('.col-right').boundingBox()
  const footer = await page.locator('.deck-footer').evaluate((el) => {
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return {
      position: cs.position,
      width: r.width,
      right: r.right,
      bottom: r.bottom,
      fontSize: cs.fontSize,
    }
  })
  expect(footer.position).toBe('static')
  /* panel content width = width - 2*16 padding - 2*1 border */
  expect(Math.abs(footer.width - (panel.width - 34))).toBeLessThanOrEqual(1)
  expect(footer.right).toBeLessThanOrEqual(panel.x + panel.width - 16 + 1)
  expect(footer.bottom).toBeLessThanOrEqual(panel.y + panel.height - 15 + 1)
  expect(footer.fontSize).not.toBe('8px')
  const save = await page.locator('.save-btn').boundingBox()
  const start = await page.locator('.start-btn').boundingBox()
  expect(Math.abs(save.y - start.y)).toBeLessThanOrEqual(0.5)
  expect(save.height).toBe(36)
  expect(start.height).toBe(36)
  expect(start.x + start.width).toBeLessThanOrEqual(panel.x + panel.width - 16 + 1)

  for (const sel of ['.pool-select select', '.col-middle .level-select']) {
    const s = await selectRhythm(page, sel)
    expect(s.appearance).toBe('none')
    expect(s.caret).toBe(true)
    expect(s.pos).toContain('10px')
    expect(s.h).toBe(36)
  }

  await page.locator('.action-row .brass-secondary').first().click()
  const libClose = await closeBox(page, '.library-close')
  const libTitle = await page.locator('.library-head .brass-panel-title').boundingBox()
  expect(libClose.w).toBe(32)
  expect(libClose.h).toBe(32)
  expect(libClose.position).not.toBe('absolute')
  expect(Math.abs(libClose.cy - (libTitle.y + 13))).toBeLessThanOrEqual(1)
  expect(Math.abs(libClose.inkCx - libClose.cx)).toBeLessThanOrEqual(0.5)
  const libSort = await selectRhythm(page, '.library select.sort-select')
  expect(libSort.h).toBe(36)
  await page.screenshot({
    path: '/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp1-d-library-head.png',
    clip: { x: libClose.x - 260, y: libClose.y - 12, width: 300, height: 56 },
  })
  await page.locator('.library-close').click()

  await page.locator('.change-btn').click()
  const pickClose = await closeBox(page, '.picker-close')
  const pickTitle = await page.locator('.picker-head .brass-panel-title').boundingBox()
  expect(pickClose.w).toBe(32)
  expect(pickClose.h).toBe(32)
  expect(Math.abs(pickClose.cy - (pickTitle.y + 13))).toBeLessThanOrEqual(1)
  expect(Math.abs(pickClose.inkCx - pickClose.cx)).toBeLessThanOrEqual(0.5)
  await page.locator('.picker-close').click()

  /* locked signature rows may lack a server def under the stub catalog; the
     collection tile face always carries one. WP3: details live in the menu. */
  /* real asset host: unloaded stub faces are 42px tall and would clip the
     upward menu; the geometry under test assumes printed face heights */
  await page.route('**/api/v1/site-settings', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        assetHost: 'https://assets.arkhamhorror.app',
        inviteOnly: false,
        maintenance: false,
      }),
    }),
  )
  await page.reload()
  await expect(page.locator('.card-grid .tile-cell').first()).toBeVisible()
  await page.waitForFunction(() => {
    const img = document.querySelector('.tile-cell .tile-face img.card')
    return img && img.complete && img.naturalWidth > 0
  })
  const firstCell = page.locator('.tile-cell').first()
  await firstCell.hover()
  await firstCell.locator('.tile-menu-wrap .tile-icon').click()
  await firstCell.locator('.tile-menu button').last().click()
  const modalClose = await closeBox(page, '.details .close')
  expect(modalClose.w).toBe(32)
  expect(modalClose.h).toBe(32)
  expect(Math.abs(modalClose.inkCx - modalClose.cx)).toBeLessThanOrEqual(0.5)
  const controls = await page.locator('.details .controls').evaluate((el) => {
    const cs = getComputedStyle(el)
    return { top: cs.top, right: cs.right }
  })
  expect(controls.top).toBe('20px')
  expect(controls.right).toBe('20px')
  await page.locator('.details .close').click()

  const f = await page.locator('.deck-footer').boundingBox()
  await page.screenshot({
    path: '/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp1-d-footer.png',
    clip: { x: panel.x, y: f.y - 8, width: panel.width, height: f.height + 16 },
  })
})

test('WP1 geometry mobile: sheet footer in flow and close in head row', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'bottom-sheet branch is <=800')
  await page.locator('.m-filter-btn').click()
  await page.locator('#facet-sheet').waitFor()
  const sortBefore = await selectRhythm(page, '.pool-select select')
  expect(sortBefore.appearance).toBe('none')
  expect(sortBefore.h).toBe(36)
  await page.keyboard.press('Escape')
  await page.locator('.tile-cell').first().locator('.tile-face').click()
  await page.locator('.deck-fab').click()
  const sheet = page.locator('.deck-overlay--sheet')
  await expect(sheet).toBeVisible()
  const body = await sheet.locator('.deck-body').boundingBox()
  const footer = await sheet.locator('.deck-footer').evaluate((el) => {
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return { position: cs.position, top: r.top, right: r.right, width: r.width }
  })
  expect(footer.position).toBe('static')
  expect(footer.top).toBeGreaterThanOrEqual(body.y + body.height - 1)
  expect(footer.right).toBeLessThanOrEqual(390 - 16 + 1)
  const close = await closeBox(page, '.deck-overlay-close')
  expect(close.w).toBe(32)
  expect(close.h).toBe(32)
  /* base.css mobile button baseline sets position:relative; the contract is
     in-flow (not the old absolute corner sticker). */
  expect(['static', 'relative']).toContain(close.position)
  expect(Math.abs(close.inkCx - close.cx)).toBeLessThanOrEqual(0.5)
  const title = await sheet.locator('.deck-head .brass-panel-title').boundingBox()
  expect(Math.abs(close.cy - (title.y + 13))).toBeLessThanOrEqual(1)
  await page.screenshot({
    path: '/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp1-m-sheet.png',
  })
  await sheet.locator('.deck-overlay-close').click()
  await expect(sheet).toHaveCount(0)
})

/* D14: the zh (Traditional) chrome keeps its locale, but card data falls back
 * to zh-cn -- the nameplate must read simplified 罗兰, not traditional 羅蘭. */
test('D14: zh locale loads zh-cn card data for the nameplate', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'nameplate branch is desktop')
  await page.addInitScript(() => localStorage.setItem('language', 'zh'))
  await page.reload()
  await expect(page.locator('.inv-name')).toContainText('罗兰')
  expect(await page.locator('.inv-name').innerText()).not.toContain('羅蘭')
})

/* WP2 (R2): the investigator column reads as one printed card object --
 * parchment stat plates with the canonical glyphs, a shield straddling the
 * nameplate seam, level ranges riding in the filter rows, deck size in the
 * group head badge. The old bright pills and access prose are gone. */
test('WP2 desktop: parchment pips, shield nameplate, ranges in filter rows', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  /* real asset host so the evidence screenshot carries the portrait */
  await page.route('**/api/v1/site-settings', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        assetHost: 'https://assets.arkhamhorror.app',
        inviteOnly: false,
        maintenance: false,
      }),
    }),
  )
  await page.reload()
  await expect(page.locator('.card-grid .tile-cell').first()).toBeVisible()
  const inv = page.locator('.investigator')
  await expect(inv.locator('.stat-pip')).toHaveCount(6)
  await expect(inv.locator('.pip')).toHaveCount(0)
  for (const [kind, label] of [
    ['willpower', 'Willpower'],
    ['intellect', 'Intellect'],
    ['combat', 'Combat'],
    ['agility', 'Agility'],
    ['health', 'Health'],
    ['sanity', 'Sanity'],
  ]) {
    await expect(inv.locator(`.stat-pip.${kind}`)).toHaveAttribute(
      'aria-label',
      new RegExp(`^${label} \\d+$`),
    )
  }
  /* parchment ground + ink numeral: the 4.28:1 white-on-base pills are gone */
  const pipBg = await inv
    .locator('.stat-pip.willpower')
    .evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(pipBg).toBe('rgb(240, 223, 201)')
  const badge = inv.locator('.nameplate .faction-badge')
  await expect(badge).toHaveAttribute('aria-label', 'Guardian')
  /* supervisor geometry: ink centering is the component contract -- the
   * symbol center sits at viewBox (12,14) on every size (lg here, sm below;
   * chip is covered by tests/badgeGeometry.test.mjs). */
  const axis = async (loc) => {
    const outer = await loc.boundingBox()
    const inner = await loc.locator('svg').boundingBox()
    return {
      vx: ((inner.x + inner.width / 2 - outer.x) / outer.width) * 24,
      vy: ((inner.y + inner.height / 2 - outer.y) / outer.height) * 28,
      outer,
    }
  }
  const lg = await axis(badge)
  expect(Math.abs(lg.vx - 12)).toBeLessThanOrEqual(0.5)
  expect(Math.abs(lg.vy - 14)).toBeLessThanOrEqual(0.5)
  /* nameplate carrier placement is DESIGN (printed top-left straddle), pinned
   * so a future "center it" patch reads as a regression */
  const plate = await inv.locator('.nameplate').boundingBox()
  expect(Math.abs(lg.outer.x - plate.x - 10)).toBeLessThanOrEqual(1)
  expect(Math.abs(lg.outer.y - plate.y + 14)).toBeLessThanOrEqual(1)
  const guardianRow = inv.locator('.class-row', { hasText: 'Guardian' })
  const sm = await axis(guardianRow.locator('.faction-badge'))
  expect(Math.abs(sm.vx - 12)).toBeLessThanOrEqual(0.5)
  expect(Math.abs(sm.vy - 14)).toBeLessThanOrEqual(0.5)
  const rowText = await guardianRow.locator('span').nth(0).boundingBox()
  expect(
    Math.abs(sm.outer.y + sm.outer.height / 2 - (rowText.y + rowText.height / 2)),
  ).toBeLessThanOrEqual(0.5)
  await expect(inv.locator('.access-text')).toHaveCount(0)
  await expect(inv.locator('.access-head .brass-badge')).toHaveText('30')
  for (const [name, range] of [
    ['Guardian', 'levels 0–5'],
    ['Seeker', 'levels 0–2'],
    ['Neutral', 'levels 0–5'],
  ]) {
    await expect(inv.locator('.class-row', { hasText: name }).locator('.row-range')).toHaveText(
      range,
    )
  }
  await page.waitForFunction(() => {
    const img = document.querySelector('.investigator .portrait')
    return img && img.complete && img.naturalWidth > 0
  })
  const box = await inv.boundingBox()
  console.log(`WP2 left column height: ${box.height}px`)
  await page.screenshot({
    path: '/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp2-d-left.png',
    clip: {
      x: box.x - 4,
      y: box.y - 4,
      width: box.width + 8,
      height: Math.min(box.height + 8, 892),
    },
  })
})

test('WP2 mobile: summary bar carries compact parchment pips and the shield', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'summary bar is the mobile branch')
  await page.route('**/api/v1/site-settings', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        assetHost: 'https://assets.arkhamhorror.app',
        inviteOnly: false,
        maintenance: false,
      }),
    }),
  )
  await page.reload()
  await expect(page.locator('.summary-bar')).toBeVisible()
  const bar = page.locator('.summary-bar')
  /* all six plates on a single row */
  const tops = await bar
    .locator('.stat-pip')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
  expect(new Set(tops.map((t) => Math.round(t))).size).toBe(1)
  await expect(bar.locator('.stat-pip.compact')).toHaveCount(6)
  await expect(bar.locator('.pip')).toHaveCount(0)
  await expect(bar.locator('.faction-badge')).toBeVisible()
  await page.waitForFunction(() => {
    const img = document.querySelector('.summary-portrait')
    return img && img.complete && img.naturalWidth > 0
  })
  await page.screenshot({
    path: '/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp2-m-summary.png',
    clip: await bar.boundingBox(),
  })
})

/* WP3 (R3): the face is the add affordance; badge/right-click remove; the
 * menu is the fallback and the details home; maxed/disabled rejects are
 * never silent; keyboard keeps Enter=add on the cell but the badge owns
 * its own Enter (remove). */
test('WP3 desktop: click adds, right-click and badge remove, menu fallback, rejects', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  /* real asset host: unloaded stub faces are 42px tall and would clip the
     upward menu; the geometry under test assumes printed face heights */
  await page.route('**/api/v1/site-settings', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        /* relative asset URLs stay unmarked (no unwatermark fetch stall) */
        assetHost: '',
        inviteOnly: false,
        maintenance: false,
      }),
    }),
  )
  /* Deterministic portrait faces from the committed scan (CDN rate-limits
   * serial contexts and marked absolute URLs stall the unwatermark pass). */
  /* fixture scan at exactly the reserved 1000:1414 aspect so the WP7 no-CLS
     pin measures layout, not the stub back's own 1.43 aspect */
  const scanStub = readFileSync(new URL('./fixtures/scan-reserve.png', import.meta.url))
  await page.route('**/img/arkham/cards/*.avif', (route) =>
    route.fulfill({ status: 200, contentType: 'image/avif', body: scanStub }),
  )
  await page.reload()
  await expect(page.locator('.card-grid .tile-cell').first()).toBeVisible()
  await page.waitForFunction(() => {
    const img = document.querySelector('.tile-cell .tile-face img.card')
    return img && img.complete && img.naturalWidth > 0
  })
  const cell = page.locator('.tile-cell').first()
  const face = cell.locator('.tile-face')
  const badge = cell.locator('.tile-badge')
  await face.click()
  await expect(badge.locator('.badge-count')).toHaveText('1/2')
  /* WP15: the added (non-full) count badge is the oxidized red stamp */
  await expect(badge).toHaveCSS('background-color', 'rgb(138, 51, 36)')
  await face.click()
  await expect(badge.locator('.badge-count')).toHaveText('2/2')
  /* WP15: maxed (--full) switches to the ink press; wait out the 160ms
     background transition so the assertion reads the settled color */
  await expect(badge).toHaveCSS('background-color', 'rgb(29, 23, 15)')
  /* maxed face click: no add, shake + live announcement */
  await face.click()
  await expect(page.locator('.counter-current')).toHaveText('2')
  await expect(page.locator('p[role="status"]')).toContainText('Copy limit reached')
  /* badge click removes one */
  await badge.click()
  await expect(badge.locator('.badge-count')).toHaveText('1/2')
  /* right-click on the face removes one */
  await face.click({ button: 'right' })
  await expect(badge.locator('.badge-count')).toHaveText('0/2')
  /* right-click at 0 copies falls back to the menu, opening upward */
  await face.click({ button: 'right' })
  const menu = cell.locator('.tile-menu')
  await expect(menu).toBeVisible()
  const mb = await menu.boundingBox()
  const tb = await cell.locator('.tile-menu-wrap .tile-icon').boundingBox()
  expect(mb.y + mb.height).toBeLessThanOrEqual(tb.y + 1)
  await page.locator('.brass-panel-title').first().click()
  await expect(menu).toHaveCount(0)
  /* disabled card: face click rejects, no badge rendered. The default
     buildable-only filter hides off-class cards, so lift it first. */
  await page.locator('.buildable-row input').setChecked(false)
  const disabledCell = page.locator('.tile-cell', { has: page.locator('.tile--disabled') }).first()
  await expect(disabledCell.locator('.tile-badge')).toHaveCount(0)
  const before = await page.locator('.counter-current').innerText()
  await disabledCell.locator('.tile-face').click()
  await expect(page.locator('.counter-current')).toHaveText(before)
  /* keyboard: cell Enter adds; badge Enter removes (inner-control guard) */
  await cell.focus()
  await page.keyboard.press('Enter')
  await expect(badge.locator('.badge-count')).toHaveText('1/2')
  await badge.focus()
  await page.keyboard.press('Enter')
  await expect(badge.locator('.badge-count')).toHaveText('0/2')
  const mid = await page.locator('.col-middle').boundingBox()
  await page.screenshot({
    path: '/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp3-d-grid.png',
    clip: { x: mid.x, y: mid.y, width: mid.width, height: Math.min(mid.height, 880) },
  })
})

/* WP3 tap guard (R3 §3.1, mandatory): a long-press preview lift must NOT
 * add; a real tap adds; coarse pointers keep menu and 0-state badge visible. */
test('WP3 phone: tap adds, long-press lift does not add, coarse affordances visible', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'bottom-sheet branch is <=800')
  /* Deterministic faces: the CDN rate-limits serial contexts, so answer face
   * and player-back URLs with committed local scans (portrait 1159x1657). */
  /* fixture scan at exactly the reserved 1000:1414 aspect so the WP7 no-CLS
     pin measures layout, not the stub back's own 1.43 aspect */
  const scanStub = readFileSync(new URL('./fixtures/scan-reserve.png', import.meta.url))
  await page.route('**/img/arkham/cards/*.avif', (route) =>
    route.fulfill({ status: 200, contentType: 'image/avif', body: scanStub }),
  )
  /* real asset host: printed face heights keep badge and menu trigger apart */
  await page.route('**/api/v1/site-settings', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        /* relative asset URLs stay unmarked (no unwatermark fetch stall) */
        assetHost: '',
        inviteOnly: false,
        maintenance: false,
      }),
    }),
  )
  await page.reload()
  await expect(page.locator('.card-grid .tile-cell').first()).toBeVisible()
  /* settle the face before gesturing: pressing during the load window made
     the preview assertion race the AR/open gate (flaky under serial runs) */
  await page.waitForFunction(() => {
    const img = document.querySelector('.tile-cell .tile-face img.card-front')
    return img && img.complete && img.naturalWidth > 0
  })
  const cell = page.locator('.tile-cell').first()
  await expect(cell.locator('.tile-menu-wrap')).toHaveCSS('visibility', 'visible')
  const zero = cell.locator('.tile-badge')
  await expect(zero).toHaveCSS('visibility', 'visible')
  await expect(zero.locator('.badge-plus')).toBeVisible()
  const box = await cell.locator('.tile-face').boundingBox()
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  /* real tap = add */
  await page.touchscreen.tap(cx, cy)
  await expect(page.locator('.deck-fab .fab-count')).toHaveText('1/30')
  /* badge tap = remove */
  await cell.locator('.tile-badge').click()
  await expect(page.locator('.deck-fab .fab-count')).toHaveText('0/30')
  /* long-press 350ms then lift: preview owns the gesture, no add */
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: cx, y: cy }],
  })
  await page.waitForTimeout(350)
  await expect(page.locator('.card-overlay')).toBeVisible()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(150)
  await expect(page.locator('.deck-fab .fab-count')).toHaveText('0/30')
  await page.screenshot({
    path: '/home/kumiko/arkham-horror/docs/deckbuilder-design/evidence/wp3-m-grid.png',
  })
})

test('WP7 desktop: loading placeholder reserves the face; error keeps the back and retries', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'face lifecycle matrix is desktop')
  /* fixture scan at exactly the reserved 1000:1414 aspect so the WP7 no-CLS
     pin measures layout, not the stub back's own 1.43 aspect */
  const scanStub = readFileSync(new URL('./fixtures/scan-reserve.png', import.meta.url))
  let faceMode = 'delay'
  await page.route('**/img/arkham/cards/*.avif', async (route) => {
    if (faceMode === 'delay') {
      await new Promise((r) => setTimeout(r, 900))
      return route.fulfill({ status: 200, contentType: 'image/png', body: scanStub })
    }
    if (faceMode === '404') return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ status: 200, contentType: 'image/png', body: scanStub })
  })
  await page.reload()
  const firstTile = page.locator('.tile-cell').first()
  const tile = firstTile.locator('.tile')
  await expect(firstTile).toBeVisible()
  /* Loading: card-back placeholder at the reserved scan aspect, broken icon
   * suppressed, face box already at full height (no CLS when the face lands). */
  await expect(tile).toHaveClass(/tile--loading/)
  const loadBox = await firstTile.locator('.tile-face').boundingBox()
  expect(loadBox.height).toBeGreaterThan(150)
  const loadingStyle = await firstTile.locator('img.card-front').evaluate((el) => {
    const cs = getComputedStyle(el)
    return { opacity: cs.opacity, bg: cs.backgroundImage }
  })
  expect(loadingStyle.opacity).toBe('0')
  expect(loadingStyle.bg).toContain('backs/')
  await page.screenshot({ path: testInfo.outputPath('wp7-d-loading.png') })
  /* Face lands: placeholder gone, box unchanged, face opaque. */
  await expect(tile).not.toHaveClass(/tile--loading/, { timeout: 6000 })
  await page.waitForFunction(() => {
    const img = document.querySelector('.tile-cell .tile-face img.card-front')
    return img && img.complete && img.naturalWidth > 0
  })
  const readyBox = await firstTile.locator('.tile-face').boundingBox()
  expect(Math.abs(readyBox.height - loadBox.height)).toBeLessThanOrEqual(2)
  expect(
    await firstTile.locator('img.card-front').evaluate((el) => getComputedStyle(el).opacity),
  ).toBe('1')
  /* Every candidate 404s: the tile keeps the back and offers a retry. */
  faceMode = '404'
  await page.reload()
  await expect(tile).toHaveClass(/tile--error/, { timeout: 9000 })
  const retry = firstTile.locator('.tile-retry')
  await expect(retry).toBeVisible()
  const errStyle = await firstTile.locator('img.card-front').evaluate((el) => {
    const cs = getComputedStyle(el)
    return { opacity: cs.opacity, bg: cs.backgroundImage }
  })
  expect(errStyle.opacity).toBe('0')
  expect(errStyle.bg).toContain('backs/')
  const errBox = await firstTile.locator('.tile-face').boundingBox()
  expect(Math.abs(errBox.height - loadBox.height)).toBeLessThanOrEqual(2)
  await page.screenshot({ path: testInfo.outputPath('wp7-d-error.png') })
  /* Retry with healthy faces recovers, and the retry click never adds. */
  faceMode = 'ok'
  await retry.click()
  await expect(tile).not.toHaveClass(/tile--error/, { timeout: 6000 })
  await page.waitForFunction(() => {
    const img = document.querySelector('.tile-cell .tile-face img.card-front')
    return img && img.complete && img.naturalWidth > 0
  })
  await expect(page.locator('.counter-current')).toHaveText('0')
  await expect(firstTile.locator('.tile-badge .badge-count')).toHaveText('0/2')
})

test('WP7 phone: error keeps the back; tap retry recovers without adding', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'face lifecycle matrix is phone')
  /* fixture scan at exactly the reserved 1000:1414 aspect so the WP7 no-CLS
     pin measures layout, not the stub back's own 1.43 aspect */
  const scanStub = readFileSync(new URL('./fixtures/scan-reserve.png', import.meta.url))
  let faceMode = '404'
  await page.route('**/img/arkham/cards/*.avif', async (route) => {
    if (faceMode === '404') return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ status: 200, contentType: 'image/png', body: scanStub })
  })
  await page.reload()
  const cell = page.locator('.tile-cell').first()
  const tile = cell.locator('.tile')
  await expect(tile).toHaveClass(/tile--error/, { timeout: 9000 })
  const retry = cell.locator('.tile-retry')
  await expect(retry).toBeVisible()
  await expect(cell.locator('.tile-hint')).toBeHidden()
  const bb = await cell.locator('.tile-face').boundingBox()
  expect(bb.height).toBeGreaterThan(120)
  await page.screenshot({ path: testInfo.outputPath('wp7-m-error.png') })
  faceMode = 'ok'
  await retry.tap()
  await expect(tile).not.toHaveClass(/tile--error/, { timeout: 6000 })
  await page.waitForFunction(() => {
    const img = document.querySelector('.tile-cell .tile-face img.card-front')
    return img && img.complete && img.naturalWidth > 0
  })
  await expect(page.locator('.deck-fab .fab-count')).toHaveText('0/30')
})

/* WP8 (r7 A/C): the store/catalog single source, observed through the UI. */
test('WP8 Zoey pool hides other signatures; all-cards shows them disabled', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  /* Local override (later route wins): the ownership targets join the pool
   * without reordering the shared stub's first tile for the other tests. */
  const ownershipDefs = ['01006', '01506'].map((art) => ({
    art,
    cardCode: `c${art}`,
    cardType: 'AssetType',
    classSymbols: ['Neutral'],
    slots: ['HandSlot'],
    name: { title: "Roland's .38 Special", subtitle: null },
    level: 0,
    stage: null,
    doubleSided: false,
    cardTraits: [],
    skills: [],
  }))
  stubEngineCards = [...STUB_CARDS, ...ownershipDefs]
  await page.goto('/#/deck-builder?investigator=02001')
  /* beforeEach already navigated (and the cards store caches), so reload to
   * pick up the extended engine stub. */
  await page.reload({ waitUntil: 'networkidle' })
  await expect(page.locator('.card-grid .tile-cell').first()).toBeVisible()
  await expect(page.locator('.tile-face [data-image-id="c01006"]')).toHaveCount(0)
  await expect(page.locator('.tile-face [data-image-id="c01506"]')).toHaveCount(0)
  /* The pool toggle lives in the left panel (shared filters object). */
  await page.locator('.buildable-row input').uncheck()
  const other = page.locator('.tile-cell', { has: page.locator('[data-image-id="c01006"]') })
  await expect(other).toHaveCount(1)
  /* aria-disabled lives on the cell (Collection); the face carries the flag. */
  await expect(other).toHaveAttribute('aria-disabled', 'true')
  await expect(other.locator('.tile-flag')).toContainText('Specific investigator only')
})

test('WP8 parallel Zoey starts without deckOnly false positives', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'inline three-panel branch is >=1024')
  await page.goto('/#/deck-builder?investigator=90059')
  await expect(page.locator('.card-grid .tile-cell').first()).toBeVisible()
  await expect(page.locator('.locked-group .locked-row')).toHaveCount(3)
  const right = await page.locator('.col-right').innerText()
  expect(right).not.toContain('restricted to another investigator')
  expect(right).toContain('more cards needed')
})

test('WP9 F-WP8-NAV: a mounted ?investigator= change switches the build (dirty confirms)', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'route-watch probe on desktop')
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  await page.evaluate(() => {
    location.hash = '#/deck-builder?investigator=02001'
  })
  await page.waitForFunction(
    () =>
      document.querySelector('.inv-name')?.textContent?.includes('Zoey') ||
      document.body.textContent.includes('佐伊'),
    null,
    { timeout: 15_000 },
  )
  /* dirty build: switching again must confirm, not silently discard */
  await page.locator('.tile-cell .tile').first().click()
  await page.evaluate(() => {
    location.hash = '#/deck-builder?investigator=01001'
  })
  await page.locator('.prompt-text').waitFor({ timeout: 10_000 })
  await page.locator('.btn--confirm').click()
  await expect(page.locator('.inv-name')).toContainText('Roland')
})

test('WP9 sort redesign: visible label + dir chip + level filter + persistence', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'sort probe on desktop')
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  await expect(page.locator('.sort-index-label')).toBeVisible()
  await expect(page.locator('.sort-chip')).toContainText('↑')
  await page.locator('.sort-dir').click()
  await expect(page.locator('.sort-chip')).toContainText('↓')
  const stored = await page.evaluate(() => localStorage.getItem('deckbuilder-sort'))
  expect(JSON.parse(stored).sortDir).toBe('desc')
  await page.locator('[data-sort="xp"]').click()
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  /* both fields survive the reload in one patch (no stale-props race) */
  expect(await page.locator('[data-sort="xp"]').getAttribute('aria-checked')).toBe('true')
  await expect(page.locator('.sort-chip')).toContainText('↓')
  await page.locator('[data-sort="code"]').click()
  await page.locator('.sort-dir').click()
  await page.locator('.level-select').selectOption('0')
  const levels = await page.locator('.tile .sleeve-rom').allTextContents()
  expect(levels.length).toBeGreaterThan(0)
  expect(levels.every((l) => l.trim() === 'N')).toBe(true)
  await page.locator('.level-select').selectOption('all')
  /* G-WP9-SORT8: all eight comparators are selectable and surface in the chip. */
  const modes = [
    ['code', 'Code'],
    ['name', 'Name'],
    ['level', 'Level'],
    ['cost', 'Cost'],
    ['class', 'Class'],
    ['type', 'Type'],
    ['xp', 'XP'],
    ['slot', 'Slot'],
  ]
  for (const [value, label] of modes) {
    await page.locator(`[data-sort="${value}"]`).click()
    await expect(page.locator('.sort-chip')).toContainText(label)
    expect(await page.locator('.tile-cell').count()).toBeGreaterThan(0)
  }
})

test('WP9 Mandy selects: size 50 links the signature to x3 and the target to 50', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'select probe on desktop')
  /* Mandy's union is seeker/mystic/neutral: the shared guardian stub would
   * render an empty pool, so join real seeker/neutral defs for this test. */
  const enCards = JSON.parse(
    readFileSync(new URL('../../public/cards/cards_en.json', import.meta.url), 'utf8'),
  )
  const extra = (enCards.cards ?? enCards)
    .filter((c) => ['seeker', 'neutral'].includes(c.faction_code) && c.type_code === 'asset')
    .slice(0, 6)
    .map((c) => ({
      art: c.code,
      cardCode: 'c' + c.code,
      cardType: 'AssetType',
      classSymbols: [c.faction_code.charAt(0).toUpperCase() + c.faction_code.slice(1)],
      slots: ['HandSlot'],
      name: { title: c.real_name ?? c.name, subtitle: null },
      level: c.xp ?? 0,
      stage: null,
      doubleSided: false,
      cardTraits: [],
      skills: [],
    }))
  stubEngineCards = [...STUB_CARDS, ...extra]
  await page.goto('/#/deck-builder?investigator=06002', { waitUntil: 'load' })
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  const sizeSelect = page.locator('.select-row select').first()
  await sizeSelect.selectOption('50')
  await expect(page.locator('.locked-row').filter({ hasText: 'Occult Evidence' })).toContainText(
    '3',
  )
  await expect(page.locator('.counter-target')).toContainText('50')
})

/* --- WP10: freshness, honest gap state, undefined defense, official icons,
 *     investigator hover/details --- */

test('WP10 card data is requested with a build-stamped version query', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'network probe on desktop')
  const urls = []
  page.on('request', (r) => {
    if (r.url().includes('/cards/cards_')) urls.push(r.url())
  })
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  /* beforeEach already loaded the store; a hash-only goto would not refetch. */
  await page.reload({ waitUntil: 'load' })
  await page.locator('.stat-pip').first().waitFor({ timeout: 30_000 })
  expect(urls.length).toBeGreaterThan(0)
  expect(urls.every((u) => /[?&]v=/.test(u))).toBe(true)
})

test('WP10 Hank bonded face: honest gap state, em-dash deck size, owner portrait', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'panel probe on desktop')
  await page.goto('/#/deck-builder?investigator=10016a', { waitUntil: 'load' })
  await page.locator('.stat-pip').first().waitFor({ timeout: 30_000 })
  const panel = page.locator('.investigator')
  await expect(panel.locator('.access-head .brass-badge')).toHaveText('—')
  await expect(panel.locator('.data-missing')).toContainText(/附属面|Bonded face/)
  const portraitSrc = await panel.locator('.portrait').getAttribute('src')
  expect(portraitSrc).toContain('10015')
  /* stats still render (they exist upstream); no undefined anywhere */
  expect(await panel.locator('.stat-pip').count()).toBe(6)
  expect(await panel.innerText()).not.toContain('undefined')
})

test('WP10 official stat symbols: six pips use the game icon channel', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'panel probe on desktop')
  await page.goto('/#/deck-builder?investigator=02001', { waitUntil: 'load' })
  await page.locator('.stat-pip').first().waitFor({ timeout: 30_000 })
  const pips = page.locator('.investigator .stat-pip')
  expect(await pips.count()).toBe(6)
  for (const kind of ['willpower', 'intellect', 'combat', 'agility']) {
    await expect(
      page.locator(`.investigator .stat-pip.${kind} .pip-glyph--font.${kind}-icon`),
    ).toHaveCount(1)
  }
  for (const kind of ['health', 'sanity']) {
    const mask = page.locator(`.investigator .stat-pip.${kind} .pip-glyph--mask`)
    await expect(mask).toHaveCount(1)
    const style = await mask.getAttribute('style')
    expect(style).toContain('icons/')
    expect(style).toContain('mask-image')
  }
  /* no self-drawn svg glyph remains in the pip */
  expect(await page.locator('.investigator .stat-pip svg').count()).toBe(0)
  /* Zoey 9/6 + four skills, ranges present */
  await expect(page.locator('.investigator .stat-pip.health .pip-value')).toHaveText('9')
  await expect(page.locator('.investigator .stat-pip.sanity .pip-value')).toHaveText('6')
})

test('WP10 investigator portrait: hover previews, click opens read-only details', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'hover probe on desktop')
  /* The overlay turns itself off for an image known to 404; dev has no local
   * card scans, so answer face URLs with a committed scan (WP6 pattern). */
  /* fixture scan at exactly the reserved 1000:1414 aspect so the WP7 no-CLS
     pin measures layout, not the stub back's own 1.43 aspect */
  const scanStub = readFileSync(new URL('./fixtures/scan-reserve.png', import.meta.url))
  await page.route('**/img/arkham/cards/*.avif', (route) =>
    route.fulfill({ status: 200, contentType: 'image/avif', body: scanStub }),
  )
  /* The details modal renders an engine CardDef; join Zoey's investigator def
   * onto the shared stub (prod's /arkham/cards carries all 103). */
  stubEngineCards = [
    ...STUB_CARDS,
    {
      art: '02001',
      cardCode: 'c02001',
      cardType: 'InvestigatorType',
      classSymbols: ['Guardian'],
      slots: [],
      name: { title: 'Zoey Samaras', subtitle: 'The Chef' },
      level: 0,
      stage: null,
      doubleSided: false,
      cardTraits: [],
      skills: [],
    },
  ]
  await page.goto('/#/deck-builder?investigator=02001', { waitUntil: 'load' })
  await page.reload({ waitUntil: 'load' })
  await page.locator('.stat-pip').first().waitFor({ timeout: 30_000 })
  const portrait = page.locator('.investigator .portrait')
  expect(await portrait.getAttribute('data-image-id')).toBe('c02001')
  const box = await portrait.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(600)
  const overlay = page.locator('.card-overlay')
  if (
    !(await overlay
      .locator('.card-svg')
      .isVisible()
      .catch(() => false))
  ) {
    await page.mouse.move(5, 5)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(600)
  }
  await expect(overlay.locator('.card-svg')).toBeVisible()
  /* Let the interactive popup close before clicking: while it is up it owns
   * pointer events near the portrait and would swallow the click. */
  await page.mouse.move(5, 5)
  await expect(overlay.locator('.card-svg')).toBeHidden({ timeout: 8_000 })
  await portrait.click()
  const modal = page.locator('.details[role="dialog"]')
  await expect(modal).toBeVisible()
  await expect(modal).toContainText(/佐伊|Zoey/)
  await page.locator('.details .close').click()
  await expect(modal).toHaveCount(0)
})

test('WP10 undefined scan: every investigator panel renders without "undefined"', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'full scan on desktop')
  test.setTimeout(240_000)
  const enCards = JSON.parse(
    readFileSync(new URL('../../public/cards/cards_en.json', import.meta.url), 'utf8'),
  )
  const codes = (enCards.cards ?? enCards)
    .filter((c) => c.type_code === 'investigator')
    .map((c) => c.code)
  await page.route('**/api/v1/arkham/investigators', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(codes) }),
  )
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.locator('.stat-pip').first().waitFor({ timeout: 30_000 })
  const bad = []
  for (const code of codes) {
    await page.evaluate((c) => {
      location.hash = `#/deck-builder?investigator=${c}`
    }, code)
    await page.waitForFunction(
      (c) => document.querySelector('.investigator')?.getAttribute('data-investigator-code') === c,
      code,
      { timeout: 15_000 },
    )
    const report = await page.evaluate(() => {
      const panel = document.querySelector('.investigator')
      const texts = [panel.innerText]
      for (const el of panel.querySelectorAll('*')) {
        for (const attr of ['title', 'aria-label', 'alt']) {
          const v = el.getAttribute(attr)
          if (v) texts.push(v)
        }
      }
      return texts.filter((t) => t.includes('undefined'))
    })
    if (report.length > 0) bad.push({ code, report })
  }
  expect(bad).toEqual([])
})

test('WP10 phone summary: six official pips, no undefined', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'phone summary probe')
  await page.goto('/#/deck-builder?investigator=10016a', { waitUntil: 'load' })
  await page.locator('.summary-stats .stat-pip').first().waitFor({ timeout: 30_000 })
  expect(await page.locator('.summary-stats .stat-pip').count()).toBe(6)
  expect(await page.locator('.summary-stats .pip-glyph--font').count()).toBe(4)
  expect(await page.locator('.summary-stats .pip-glyph--mask').count()).toBe(2)
  const text = await page.locator('.summary-stats').innerText()
  expect(text).not.toContain('undefined')
})

/* --- WP11: picker version identity, filters, thumbs, exclusion, a11y --- */

const WP11_CODES = [
  '01001',
  '01002',
  '01501',
  '98004',
  '90024',
  '90037',
  '60101',
  '60151',
  '12001',
  '99001',
  '89001',
  '11007',
  '11008',
  '02001',
  '10015',
  /* unbuildable / gap records must never reach the grid */
  '10016a',
  '10016b',
  '11068b',
  '04244',
  '05046',
]

async function openPickerWithVersions(page) {
  await page.route('**/api/v1/arkham/investigators', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(WP11_CODES),
    }),
  )
  /* Drop the beforeEach query first (hash-only goto does not remount), then
   * reload so the builder boots with no investigator and opens the picker. */
  await page.goto('/#/deck-builder')
  await page.reload({ waitUntil: 'load' })
  await page.locator('.picker-grid .picker-card').first().waitFor({ timeout: 30_000 })
}

test('WP11 picker: version badges, subname, faction shield, tooltip, exclusion', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'picker probe on desktop')
  await openPickerWithVersions(page)
  const tile = (code) => page.locator(`.picker-card[data-code="${code}"]`)
  await expect(tile('90024').locator('.picker-version')).toHaveText(/平行|Parallel/)
  await expect(tile('98004').locator('.picker-version')).toHaveText(/异画|Alt art/)
  await expect(tile('01501').locator('.picker-version')).toHaveText(/修订核心|Revised core/)
  await expect(tile('60101').locator('.picker-version')).toHaveText(/起始|Starter/)
  await expect(tile('12001').locator('.picker-version')).toHaveText(/核心2026|Core 2026/)
  await expect(tile('99001').locator('.picker-version')).toHaveText(/促销|Promo/)
  await expect(tile('89001').locator('.picker-version')).toHaveText(/支线|Side story/)
  /* the original printing stays clean */
  await expect(tile('01001').locator('.picker-version')).toHaveCount(0)
  /* subname + faction shield are ever-present, incl. Agatha's two classes */
  for (const code of ['01001', '11007', '11008']) {
    await expect(tile(code).locator('.picker-subname')).not.toHaveText('')
    expect(await tile(code).locator('.picker-faction svg').count()).toBeGreaterThan(0)
  }
  const agathaFactions = await page.evaluate(() =>
    ['11007', '11008'].map(
      (c) =>
        document
          .querySelector(`.picker-card[data-code="${c}"] .picker-faction svg path`)
          ?.getAttribute('fill') ?? '',
    ),
  )
  expect(agathaFactions[0]).not.toBe('')
  expect(agathaFactions[0]).not.toBe(agathaFactions[1])
  /* tooltip carries pack + code */
  expect(await tile('90024').getAttribute('title')).toContain('90024')
  /* unbuildable records never appear */
  for (const code of ['10016a', '10016b', '11068b', '04244', '05046']) {
    await expect(tile(code)).toHaveCount(0)
  }
})

test('WP11 picker: committed thumbs with srcset, parallel tiles use face art', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'network probe on desktop')
  await openPickerWithVersions(page)
  const img = page.locator('.picker-card[data-code="01001"] .picker-portrait')
  await expect(img).toHaveAttribute('src', /\/img\/arkham\/portraits\/thumbs\/01001-240\.avif\?v=/)
  const srcset = await img.getAttribute('srcset')
  expect(srcset).toContain('240w')
  expect(srcset).toContain('480w')
  await expect
    .poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0), { timeout: 15_000 })
    .toBe(true)
  /* parallel portrait masters are byte-identical to the original: the thumb
   * pipeline crops the version's own card face instead (manifest = face). */
  const parallelSrc = await page
    .locator('.picker-card[data-code="90024"] .picker-portrait')
    .getAttribute('src')
  expect(parallelSrc).toContain('90024-240.avif')
})

test('WP11 picker: faction + cycle + search compose with AND, clear restores', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'picker probe on desktop')
  await openPickerWithVersions(page)
  const count = () => page.locator('.picker-grid .picker-card').count()
  /* tiles mount in rAF chunks; wait for the whole grid before counting */
  await expect(page.locator('.picker-grid .picker-card')).toHaveCount(WP11_CODES.length - 5)
  const all = await count()
  /* faction chip: survivor keeps Wendy(90037 parallel survivor)+Hank(10015) */
  await page.locator('.faction-chip', { hasText: /求生者|Survivor/ }).click()
  await expect(page.locator('.picker-grid .picker-card')).toHaveCount(2)
  const survivorCodes = await page
    .locator('.picker-grid .picker-card')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-code')))
  expect(survivorCodes).toContain('10015')
  expect(survivorCodes).not.toContain('01001')
  /* search narrows within the faction filter (AND), matching the subname */
  await page.locator('.picker-search').fill('Farmhand')
  await expect(page.locator('.picker-grid .picker-card')).toHaveCount(1)
  await expect(page.locator('.picker-card[data-code="10015"]')).toHaveCount(1)
  /* clear restores everything */
  await page.locator('.picker-clear').click()
  await expect(page.locator('.picker-grid .picker-card')).toHaveCount(all)
  /* cycle select: parallel cycle keeps only 900xx */
  await page.locator('.cycle-select').selectOption('90')
  await expect(page.locator('.picker-grid .picker-card')).toHaveCount(2)
  const cycleCodes = await page
    .locator('.picker-grid .picker-card')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-code')))
  expect(cycleCodes.every((c) => c.startsWith('900'))).toBe(true)
  expect(cycleCodes.length).toBeGreaterThan(0)
})

test('WP11 picker: skeleton holds the grid geometry (CLS 0), keyboard + Esc', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'picker probe on desktop')
  /* delay the code list so the skeleton is observable */
  await page.route('**/api/v1/arkham/investigators', async (route) => {
    await new Promise((r) => setTimeout(r, 1500))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(WP11_CODES),
    })
  })
  await page.goto('/#/deck-builder')
  await page.reload({ waitUntil: 'load' })
  const skeleton = page.locator('.picker-skeleton').first()
  await skeleton.waitFor({ timeout: 15_000 })
  const before = await skeleton.boundingBox()
  await page.locator('.picker-grid .picker-card').first().waitFor({ timeout: 30_000 })
  const after = await page.locator('.picker-card').first().boundingBox()
  expect(Math.abs(before.x - after.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(before.y - after.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(before.width - after.width)).toBeLessThanOrEqual(1)
  /* focus lands in search; arrows walk the grid; Esc closes the dialog */
  expect(await page.evaluate(() => document.activeElement?.className)).toContain('picker-search')
  await page.keyboard.press('ArrowDown')
  expect(await page.evaluate(() => document.activeElement?.className)).toContain('picker-card')
  await page.keyboard.press('ArrowRight')
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-code'))
  expect(focused).toBeTruthy()
  await page.keyboard.press('Escape')
  await expect(page.locator('.picker')).toHaveCount(0)
})

test('WP11 picker mobile: two columns, scrolling chips, stacked selects', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'mobile layout probe')
  await openPickerWithVersions(page)
  const cols = await page
    .locator('.picker-grid')
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
  expect(cols).toBe(2)
  const chips = page.locator('.faction-chips')
  const scrollable = await chips.evaluate((el) => el.scrollWidth > el.clientWidth)
  expect(scrollable).toBe(true)
  const selectsBox = await page.locator('.picker-selects').boundingBox()
  const labelBox = await page.locator('.picker-select-label').boundingBox()
  expect(Math.abs(selectsBox.width - labelBox.width)).toBeLessThanOrEqual(2)
})

/* --- WP12: multi-copy signatures, hunch prerequisite, Lily Discipline --- */

test('WP12 Sefina: three Painted World auto-add with the needs-x3 badge', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'panel probe on desktop')
  await page.goto('/#/deck-builder?investigator=03003', { waitUntil: 'load' })
  await page.locator('.locked-row').first().waitFor({ timeout: 30_000 })
  const row = page.locator('.locked-row', { hasText: /The Painted World|画中世界/ })
  await expect(row.locator('.row-count')).toHaveText('×3')
  await expect(row.locator('.sig-need')).toHaveText(/需 ×3|Needs ×3/)
})

test('WP12 Joe: hunch badge counts Insight and the prerequisite gates legality', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'panel probe on desktop')
  /* the collection joins engine defs: stub the five Insight events we add */
  stubEngineCards = [
    ...STUB_CARDS,
    ...[
      ['01038', 'Barricade'],
      ['01036', 'Mind over Matter'],
      ['01037', 'Working a Hunch'],
      ['01043', 'Cryptic Research'],
      ['02023', 'Seeking Answers'],
    ].map(([art, name]) => ({
      art,
      cardCode: `c${art}`,
      cardType: 'EventType',
      classSymbols: ['Seeker'],
      slots: [],
      name: { title: name, subtitle: null },
      level: 0,
      stage: null,
      doubleSided: false,
      cardTraits: [],
      skills: [],
    })),
  ]
  await page.goto('/#/deck-builder?investigator=05002', { waitUntil: 'load' })
  /* hash-only goto keeps the beforeEach engine-card cache; reload refetches */
  await page.reload({ waitUntil: 'load' })
  await page.locator('.hunch-badge').waitFor({ timeout: 30_000 })
  await expect(page.locator('.hunch-badge')).toContainText(/当前 1|currently 1/)
  await expect(page.locator('.legality--bad')).toBeVisible()
  await page.locator('.legality-toggle').click()
  await expect(page.locator('.legality-list')).toContainText(/Insight/)
  /* ten more Insight events (5 titles x2) + Unsolved Case = 11 */
  for (const title of [
    'Barricade',
    'Mind over Matter',
    'Working a Hunch',
    'Cryptic Research',
    'Seeking Answers',
  ]) {
    await page.locator('.search-input').fill(title)
    const face = page.locator('.tile-cell .tile-face').first()
    await face.waitFor({ timeout: 30_000 })
    await face.click()
    await face.click()
  }
  await expect(page.locator('.hunch-badge')).toContainText(/当前 11|currently 11/)
  await expect(page.locator('.hunch-badge--ok')).toBeVisible()
  await expect(page.locator('.legality-list')).not.toContainText(/hunch 前置|Hunch prerequisite/)
})

test('WP12 Lily: Discipline choice locks the asset and drives the Burden count', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'panel probe on desktop')
  await page.goto('/#/deck-builder?investigator=08010', { waitUntil: 'load' })
  await page.locator('.discipline-option input').first().waitFor({ timeout: 30_000 })
  expect(await page.locator('.discipline-option').count()).toBe(4)
  await page.locator('.legality-toggle').click()
  await expect(page.locator('.legality-list')).toContainText(/演武|Discipline/)
  await page.locator('.discipline-option input').nth(0).check()
  await expect(page.locator('.locked-row', { hasText: /Discipline|演武/ })).toHaveCount(1)
  await expect(
    page.locator('.locked-row', { hasText: /命运重担|Burden of Destiny/ }).locator('.row-count'),
  ).toHaveText('×1')
  await page.locator('.discipline-option input').nth(1).check()
  await expect(
    page.locator('.locked-row', { hasText: /命运重担|Burden of Destiny/ }).locator('.row-count'),
  ).toHaveText('×2')
  /* deselecting removes the locked Discipline and shrinks the Burden again */
  await page.locator('.discipline-option input').nth(0).uncheck()
  /* the second Discipline stays locked; only the first one left */
  await expect(page.locator('.locked-row', { hasText: /Discipline|演武/ })).toHaveCount(1)
  await expect(
    page.locator('.locked-row', { hasText: /命运重担|Burden of Destiny/ }).locator('.row-count'),
  ).toHaveText('×1')
})

test('WP12 parallel Jim: spirit deck info is surfaced, not enforced', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'panel probe on desktop')
  await page.goto('/#/deck-builder?investigator=90049', { waitUntil: 'load' })
  await page.locator('.spirit-info').waitFor({ timeout: 30_000 })
  await expect(page.locator('.spirit-info')).toContainText(/灵魂牌组|Spirit deck/)
  await expect(page.locator('.spirit-info')).toContainText('10')
  await expect(page.locator('.spirit-info')).toContainText('9')
})

/* --- WP13: hover layout stability (r12) --- */

test('WP13 edge hovers never grow the document or shift the grid', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'panel probe on desktop')
  /* the dev server has no card scans: fulfil them with a committed avif so the
     magnifier's probe decodes real pixels (a 404/HTML fallback marks the face
     broken and suppresses the whole overlay). */
  /* fixture scan at exactly the reserved 1000:1414 aspect so the WP7 no-CLS
     pin measures layout, not the stub back's own 1.43 aspect */
  const scanStub = readFileSync(new URL('./fixtures/scan-reserve.png', import.meta.url))
  await page.route('**/img/arkham/cards/*.avif', (route) =>
    route.fulfill({ status: 200, contentType: 'image/avif', body: scanStub }),
  )
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })

  const measure = () =>
    page.evaluate(() => {
      const d = document.documentElement
      const grid = document.querySelector('.card-grid')
      const cols = document.querySelector('.columns')
      return {
        sw: d.scrollWidth,
        cw: d.clientWidth,
        sh: d.scrollHeight,
        ch: d.clientHeight,
        grid: grid ? grid.clientWidth : -1,
        cols: cols ? cols.clientWidth : -1,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
      }
    })
  const base = await measure()
  expect(base.sw).toBe(base.cw)
  expect(base.sh).toBe(base.ch)
  /* the builder document never scrolls: fixed coords == document coords */
  expect(base.scrollX).toBe(0)
  expect(base.scrollY).toBe(0)

  const overlayBox = () =>
    page.locator('.card-overlay--brass').evaluate((el) => {
      const r = el.getBoundingClientRect()
      return {
        pos: getComputedStyle(el).position,
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        vw: window.innerWidth,
        vh: window.innerHeight,
      }
    })

  /* bottom-right, top-right and mid-right origin tiles */
  for (const kind of ['bottom', 'top', 'middle']) {
    await page.locator('.card-grid').evaluate((el, k) => {
      if (k === 'bottom') el.scrollTop = el.scrollHeight
      else if (k === 'top') el.scrollTop = 0
      else {
        /* mid-right origin: align the MIDDLE row to the grid top so a full
           row is always in view (a half-slack scroll can land between rows
           once the facet bar takes its real 36px) */
        const tops = [...new Set([...el.querySelectorAll('.tile-cell')].map((c) => c.offsetTop))]
        el.scrollTop = tops[Math.floor(tops.length / 2)] ?? 0
      }
    }, kind)
    await page.waitForTimeout(250)
    const idx = await page.locator('.card-grid').evaluate((el) => {
      const cells = [...el.querySelectorAll('.tile-cell')]
      const gr = el.getBoundingClientRect()
      let best = -1
      let bestScore = -Infinity
      cells.forEach((c, i) => {
        const r = c.getBoundingClientRect()
        if (r.top < gr.top || r.bottom > gr.bottom || r.width === 0) return
        /* rightmost column, then closest to the vertical middle of the view */
        const score = r.left * 10000 - Math.abs(r.top + r.height / 2 - (gr.top + gr.height / 2))
        if (score > bestScore) {
          bestScore = score
          best = i
        }
      })
      return best
    })
    expect(idx).toBeGreaterThanOrEqual(0)
    await page.locator('.tile-cell').nth(idx).locator('.tile-face').hover()
    await page.locator('.card-overlay--brass').waitFor({ state: 'visible', timeout: 15_000 })
    await page.waitForTimeout(350) /* let the async brass panel mount + re-place */
    const open = await measure()
    expect(open.sw, `${kind} open scrollWidth`).toBe(open.cw)
    expect(open.sh, `${kind} open scrollHeight`).toBe(open.ch)
    expect(open.grid, `${kind} grid clientWidth delta`).toBe(base.grid)
    expect(open.cols, `${kind} columns clientWidth delta`).toBe(base.cols)
    const box = await overlayBox()
    expect(box.pos, `${kind} overlay position`).toBe('fixed')
    expect(box.left, `${kind} panel left edge`).toBeGreaterThanOrEqual(0)
    expect(box.top, `${kind} panel top edge`).toBeGreaterThanOrEqual(0)
    expect(box.right, `${kind} panel right edge`).toBeLessThanOrEqual(box.vw)
    expect(box.bottom, `${kind} panel bottom edge`).toBeLessThanOrEqual(box.vh)
    /* closed state: identities hold and the grid never moved */
    await page.mouse.move(4, 4)
    await page.locator('.card-overlay--brass').waitFor({ state: 'hidden', timeout: 15_000 })
    const closed = await measure()
    expect(closed.sw, `${kind} closed scrollWidth`).toBe(closed.cw)
    expect(closed.sh, `${kind} closed scrollHeight`).toBe(closed.ch)
    expect(closed.grid, `${kind} closed grid delta`).toBe(base.grid)
  }
})

/* --- WP14: external feedback link (nav + mobile menu + footer) --- */

const FEEDBACK_URL = 'https://github.com/WinterOrch/ArkhamHorror/issues'

test('WP14 desktop: nav and footer link to the fork tracker in a new tab', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'nav probe on desktop')
  await page.goto('/#/decks', { waitUntil: 'load' })
  const navLink = page.locator('.main-links .nav-feedback')
  await navLink.waitFor({ timeout: 30_000 })
  await expect(navLink).toHaveAttribute('href', FEEDBACK_URL)
  await expect(navLink).toHaveAttribute('target', '_blank')
  await expect(navLink).toHaveAttribute('rel', /noopener/)
  expect(await navLink.locator('svg').count()).toBeGreaterThan(0)
  await expect(navLink).toContainText('Feedback')
  /* the internal reports page coexists */
  await expect(page.locator('.main-links .nav-link', { hasText: 'Reports' })).toHaveCount(1)
  const footLink = page.locator('footer .footer-feedback')
  await expect(footLink).toHaveAttribute('href', FEEDBACK_URL)
  await expect(footLink).toHaveAttribute('target', '_blank')
  await expect(footLink).toHaveAttribute('rel', /noopener/)
  expect(await footLink.locator('svg').count()).toBeGreaterThan(0)
  /* clicking really opens the tracker in a new tab. The destination is stubbed
     at context level so the assertion is about the link, not about github's
     reachability from the test host (443 egress is firewalled here). */
  await page.context().route(FEEDBACK_URL, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<html><body>tracker</body></html>',
    }),
  )
  const [popup] = await Promise.all([
    page.context().waitForEvent('page', { timeout: 15_000 }),
    navLink.click(),
  ])
  expect(popup.url()).toBe(FEEDBACK_URL)
  await popup.waitForLoadState('domcontentloaded')
  await expect(popup.locator('body')).toContainText('tracker')
  await popup.close()
  /* zh label */
  await page.addInitScript(() => localStorage.setItem('language', 'zh-cn'))
  await page.reload({ waitUntil: 'load' })
  await expect(page.locator('.main-links .nav-feedback')).toContainText('反馈')
  await expect(page.locator('footer .footer-feedback')).toContainText('反馈')
  await expect(page.locator('.main-links .nav-link', { hasText: '问题报告' })).toHaveCount(1)
})

test('WP14 mobile: the menu carries the feedback link where the footer hides', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'mobile menu probe')
  await page.goto('/#/decks', { waitUntil: 'load' })
  await page.locator('.mobile-menu-btn').waitFor({ timeout: 30_000 })
  /* the portrait footer is hidden by the frozen shell rule */
  await expect(page.locator('footer')).toBeHidden()
  await page.locator('.mobile-menu-btn').click()
  const menuLink = page.locator('.mobile-menu .nav-feedback')
  await expect(menuLink).toBeVisible()
  await expect(menuLink).toHaveAttribute('href', FEEDBACK_URL)
  await expect(menuLink).toHaveAttribute('target', '_blank')
  await expect(menuLink).toHaveAttribute('rel', /noopener/)
  expect(await menuLink.locator('svg').count()).toBeGreaterThan(0)
})

/* --- WP15: direction A+ paper surfaces, typed index, aging preference --- */

test('WP15 desktop: paper surfaces, typed index a11y and the aging preference', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'theme probe on desktop')
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  const paper = 'rgb(240, 227, 201)'
  for (const sel of ['.investigator', '.collection', '.deck']) {
    await expect(page.locator(sel)).toHaveCSS('background-color', paper)
  }
  /* typed index: radiogroup, eight modes, roving tabindex, arrow keys */
  const index = page.locator('.sort-index')
  await expect(index).toHaveAttribute('role', 'radiogroup')
  expect(await page.locator('.sort-mode').count()).toBe(8)
  await expect(page.locator('[data-sort="code"]')).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('[data-sort="code"]')).toHaveAttribute('tabindex', '0')
  await expect(page.locator('[data-sort="name"]')).toHaveAttribute('tabindex', '-1')
  await page.locator('[data-sort="code"]').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-sort="name"]')).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('.sort-chip')).toContainText('Name')
  await page.keyboard.press('End')
  await expect(page.locator('[data-sort="slot"]')).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('.sort-persist')).toBeVisible()
  /* the legacy green leak is gone: the active type segment is the red stamp */
  await page.locator('.type-tabs label', { hasText: 'Assets' }).click()
  await page.mouse.move(4, 4) /* leave hover: the hover fill is a derived mix */
  expect(
    await page
      .locator('.type-tabs.segmented-toggle')
      .evaluate((el) => getComputedStyle(el, '::before').backgroundColor),
  ).toBe('rgb(138, 51, 36)')
  /* aging: three levels, live multiplier, per-user persistence */
  const root = page.locator('.deckbuilder')
  await expect(root).toHaveAttribute('data-aging', 'medium')
  expect(await root.evaluate((el) => getComputedStyle(el).getPropertyValue('--aging').trim())).toBe(
    '0.6',
  )
  await page.locator('[data-aging-level="heavy"]').click()
  await expect(root).toHaveAttribute('data-aging', 'heavy')
  expect(await root.evaluate((el) => getComputedStyle(el).getPropertyValue('--aging').trim())).toBe(
    '1',
  )
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  await expect(page.locator('.deckbuilder')).toHaveAttribute('data-aging', 'heavy')
  await page.locator('[data-aging-level="subtle"]').click()
  expect(
    await page
      .locator('.deckbuilder')
      .evaluate((el) => getComputedStyle(el).getPropertyValue('--aging').trim()),
  ).toBe('0.32')
  await page.locator('[data-aging-level="medium"]').click()
})

test('WP15 mobile: eight sort modes reachable, aging row visible, tile degraded', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'mobile theme probe')
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  /* Issue-4 supplement: on mobile the typed index lives in the filter sheet */
  await page.locator('.m-filter-btn').click()
  await page.locator('#facet-sheet').waitFor({ timeout: 10_000 })
  const modes = page.locator('.facet-sheet .sort-mode')
  expect(await modes.count()).toBe(8)
  for (let i = 0; i < 8; i++) {
    const box = await modes.nth(i).boundingBox()
    expect(box.height).toBeGreaterThanOrEqual(36)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
  }
  await page.keyboard.press('Escape')
  await expect(page.locator('.aging-row')).toBeVisible()
  /* mobile tile: single shadow segment, no curled corner */
  const tile = page.locator('.tile').first()
  const shadow = await tile.evaluate((el) => getComputedStyle(el).boxShadow)
  expect(shadow.split('),').length).toBe(1)
  expect(await tile.evaluate((el) => getComputedStyle(el, '::after').display)).toBe('none')
})

test('WP15 zh: aging and index marginalia are localized', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'zh probe on desktop')
  await page.addInitScript(() => localStorage.setItem('language', 'zh-cn'))
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.reload({ waitUntil: 'load' })
  await page.locator('.sort-index').waitFor({ timeout: 30_000 })
  await expect(page.locator('.sort-index-label')).toContainText('排序')
  await expect(page.locator('.sort-persist')).toContainText('已存于本账号')
  await expect(page.locator('.aging-label')).toContainText('做旧')
  await expect(page.locator('[data-aging-level="subtle"]')).toHaveText('轻')
  await expect(page.locator('[data-aging-level="medium"]')).toHaveText('中')
  await expect(page.locator('[data-aging-level="heavy"]')).toHaveText('重')
})

/* --- Issue-3: level chip must not cover the printed cost banner / skills /
       badge / menu. It now lives in a tile-external tab ABOVE the face. --- */
test('Issue-3/F1: level shown once (label roman), aria keeps arabic, cost clear', async ({
  page,
}, testInfo) => {
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  await page.waitForTimeout(600)
  const tile = page.locator('.tile').first()
  /* F1: the duplicate arabic tab is gone on every viewport */
  expect(await tile.locator('.tile-level').count()).toBe(0)
  const g = await tile.evaluate((el) => {
    const r = (sel) => {
      const n = el.querySelector(sel)
      if (!n) return null
      const b = n.getBoundingClientRect()
      return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }
    }
    return {
      lab: r('.sleeve-lab'),
      face: r('.tile-face'),
      badge: r('.tile-badge'),
      menu: r('.tile-menu-wrap'),
      aria: el.getAttribute('aria-label'),
      roman: el.querySelector('.sleeve-rom')?.textContent,
    }
  })
  expect(g.lab).toBeTruthy()
  expect(g.face).toBeTruthy()
  /* the pen label never touches the printed cost banner (face top-left) */
  const cost = {
    left: g.face.left,
    right: g.face.left + (g.face.right - g.face.left) * 0.15,
    top: g.face.top,
    bottom: g.face.top + (g.face.bottom - g.face.top) * 0.12,
  }
  const hit =
    g.lab.left < cost.right &&
    cost.left < g.lab.right &&
    g.lab.top < cost.bottom &&
    cost.top < g.lab.bottom
  expect(hit).toBe(false)
  /* overlays stay inside the face */
  for (const k of ['badge', 'menu']) {
    if (g[k]) expect(g[k].top).toBeGreaterThanOrEqual(g.face.top - 0.5)
  }
  /* WP9 semantics via the single carrier: roman N for level 0, arabic in aria */
  expect(g.roman).toBe('N')
  expect(g.aria).toMatch(/– 0$/)
  await page.screenshot({ path: testInfo.outputPath('issue3-tab.png') })
})

/* --- Issue-4: faction / slot / cost facets, mobile sheet + chips + count --- */
const SLOT_ENGINE = {
  Hand: 'HandSlot',
  Body: 'BodySlot',
  Ally: 'AllySlot',
  Arcane: 'ArcaneSlot',
  Tarot: 'TarotSlot',
  Accessory: 'AccessorySlot',
  Head: 'HeadSlot',
}
function facetFixture() {
  const en = JSON.parse(
    readFileSync(new URL('../../public/cards/cards_en.json', import.meta.url), 'utf8'),
  )
  const all = en.cards ?? en
  const picked = all
    .filter(
      (c) =>
        ['asset', 'event', 'skill'].includes(c.type_code) &&
        ['guardian', 'seeker', 'neutral'].includes(c.faction_code) &&
        (c.level ?? 0) === 0 &&
        !c.subtype_code,
    )
    .slice(0, 60)
  const engine = picked.map((c) => ({
    art: c.code,
    cardCode: 'c' + c.code,
    cardType:
      c.type_code === 'asset' ? 'AssetType' : c.type_code === 'event' ? 'EventType' : 'SkillType',
    classSymbols: [c.faction_code],
    slots: (c.slot ?? '')
      .split('.')
      .map((s) => SLOT_ENGINE[s.trim()])
      .filter(Boolean),
    name: { title: c.name, subtitle: null },
    level: 0,
    stage: null,
    doubleSided: !!c.double_sided,
    cardTraits: [],
    skills: [],
    cost: c.cost == null ? null : { tag: 'StaticCost', contents: c.cost },
  }))
  const meta = picked.map((c) => ({
    faction: c.faction_code,
    slots: (c.slot ?? '')
      .split('.')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    cost: c.cost == null ? null : c.cost >= 4 ? '4+' : String(c.cost),
  }))
  return { engine, meta }
}
const facetCount = (meta, f) =>
  meta.filter(
    (m) =>
      (!f.factions.length || f.factions.includes(m.faction)) &&
      (!f.slots.length ||
        (f.slots.includes('none') && m.slots.length === 0) ||
        m.slots.some((s) => f.slots.includes(s))) &&
      (!f.costs.length || (m.cost !== null && f.costs.includes(m.cost))),
  ).length

function stubFacetPage(page, engine) {
  /* beforeEach registers the cards route first-match-wins; swap its payload */
  stubEngineCards = engine
}
async function setPoolAll(page, mobile) {
  if (mobile) {
    await page.locator('.m-filter-btn').click()
    await page.locator('#facet-sheet').waitFor()
  }
  await page.locator('.pool-select select').selectOption('all')
  if (mobile) await page.keyboard.press('Escape')
}
async function waitCount(page, mobile, n) {
  const sel = mobile ? '.m-count' : '.collection-head .result-count'
  await page.waitForFunction(
    ([s, want]) => {
      const el = document.querySelector(s)
      return el && parseInt(el.textContent.replace(/\D/g, ''), 10) === want
    },
    [sel, n],
    { timeout: 10_000 },
  )
}
async function readCount(page, mobile) {
  const sel = mobile ? '.m-count' : '.collection-head .result-count'
  const txt = await page.locator(sel).innerText()
  return parseInt(txt.replace(/\D/g, ''), 10)
}

test('Issue-4 mobile: sheet facets compose, chips delete, count links, a11y, space', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'mobile facet probe')
  test.setTimeout(60_000)
  const { engine, meta } = facetFixture()
  await stubFacetPage(page, engine)
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  await setPoolAll(page, true)

  /* default control area = single-row toolbar <=56px, no chip row.
     "before" = the same control stack when it sat inline above the grid:
     measure it while visible in the sheet, then offset the tile tops. */
  await page.locator('.m-filter-btn').click()
  await page.locator('#facet-sheet').waitFor()
  const stackH = await page.evaluate(() => {
    const c = document.querySelector('.controls-host')
    const h = document.querySelector('.collection-head')
    const prev = h.style.display
    h.style.display = 'flex'
    const hh = h.getBoundingClientRect().height
    h.style.display = prev
    return c.offsetHeight + hh
  })
  await page.keyboard.press('Escape')
  const space = await page.evaluate((beforeH) => {
    const tb = document.querySelector('.m-toolbar').getBoundingClientRect()
    const chips = document.querySelector('.facet-chips')
    const tiles = [...document.querySelectorAll('.tile-cell')].map(
      (t) => t.getBoundingClientRect().top,
    )
    const rows = (tops) =>
      new Set(tops.filter((t) => t < innerHeight).map((t) => Math.round(t))).size
    const after = rows(tiles)
    const delta = beforeH - tb.height
    const before = rows(tiles.map((t) => t + delta))
    return {
      toolbarH: tb.height,
      chipsRendered: !!chips,
      beforeControlH: beforeH,
      rowsBefore: before,
      rowsAfter: after,
    }
  }, stackH)
  expect(space.toolbarH).toBeLessThanOrEqual(56)
  expect(space.chipsRendered).toBe(false)
  expect(space.rowsAfter).toBeGreaterThan(space.rowsBefore)
  console.log('ISSUE4-SPACE-390', JSON.stringify(space))

  /* single facet */
  await page.locator('.m-filter-btn').click()
  await page.locator('#facet-sheet').waitFor()
  expect(await page.locator('.m-filter-btn').getAttribute('aria-expanded')).toBe('true')
  await page.locator('[data-facet="factions-guardian"]').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#facet-sheet')).toBeHidden()
  expect(await page.locator('.m-filter-btn').getAttribute('aria-expanded')).toBe('false')
  let f = { factions: ['guardian'], slots: [], costs: [] }
  await waitCount(page, true, facetCount(meta, f))
  expect(await readCount(page, true)).toBe(facetCount(meta, f))
  expect(await page.locator('.tile-cell').count()).toBe(facetCount(meta, f))
  expect(await page.locator('.facet-chip').count()).toBe(1)

  /* multi-facet AND */
  await page.locator('.m-filter-btn').click()
  await page.locator('[data-facet="slots-hand"]').click()
  await page.locator('[data-facet="costs-1"]').click()
  await page.locator('.facet-sheet-foot .brass-primary').click()
  f = { factions: ['guardian'], slots: ['hand'], costs: ['1'] }
  await waitCount(page, true, facetCount(meta, f))
  expect(await readCount(page, true)).toBe(facetCount(meta, f))
  expect(await page.locator('.facet-chip').count()).toBe(3)
  expect(await page.locator('.facet-count').innerText()).toBe('3')

  /* chip single-delete (keyboard) */
  const costChip = page.locator('[data-chip="cost-1"]')
  await costChip.focus()
  await page.keyboard.press('Enter')
  f = { factions: ['guardian'], slots: ['hand'], costs: [] }
  await waitCount(page, true, facetCount(meta, f))
  expect(await readCount(page, true)).toBe(facetCount(meta, f))
  expect(await page.locator('.facet-chip').count()).toBe(2)

  /* clear-all from the chip row */
  await page.locator('.facet-clear').click()
  f = { factions: [], slots: [], costs: [] }
  await waitCount(page, true, facetCount(meta, f))
  expect(await readCount(page, true)).toBe(facetCount(meta, f))
  expect(await page.locator('.facet-chip').count()).toBe(0)

  /* empty state + CTA */
  await page.locator('.m-filter-btn').click()
  await page.locator('[data-facet="factions-guardian"]').click()
  await page.locator('[data-facet="slots-tarot"]').click()
  await page.locator('[data-facet="costs-4+"]').click()
  await page.keyboard.press('Escape')
  await waitCount(page, true, 0)
  await expect(page.locator('.empty-state')).toBeVisible()
  await page.locator('.empty-state .brass-secondary').click()
  await waitCount(page, true, facetCount(meta, f))
  expect(await readCount(page, true)).toBe(facetCount(meta, f))

  /* sheet open/close must not shift the grid (overlay, CLS 0) */
  const topBefore = await page
    .locator('.tile-cell')
    .first()
    .evaluate((el) => el.getBoundingClientRect().top)
  await page.locator('.m-filter-btn').click()
  await page.locator('#facet-sheet').waitFor()
  const topOpen = await page
    .locator('.tile-cell')
    .first()
    .evaluate((el) => el.getBoundingClientRect().top)
  /* focus trap: Tab from the last control wraps inside the dialog */
  await page.locator('.facet-sheet-foot .brass-primary').focus()
  await page.keyboard.press('Tab')
  expect(
    await page.evaluate(() =>
      document.querySelector('#facet-sheet').contains(document.activeElement),
    ),
  ).toBe(true)
  await page.keyboard.press('Escape')
  const topClosed = await page
    .locator('.tile-cell')
    .first()
    .evaluate((el) => el.getBoundingClientRect().top)
  expect(Math.abs(topOpen - topBefore)).toBeLessThanOrEqual(1)
  expect(Math.abs(topClosed - topBefore)).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => document.activeElement.classList.contains('m-filter-btn'))).toBe(
    true,
  )

  /* scroll-aware sticky compression stays interactive */
  await page.mouse.wheel(0, 600)
  await page.mouse.wheel(0, 400)
  await page
    .waitForFunction(() => window.scrollY > 200, null, { timeout: 4000 })
    .catch(() => page.evaluate(() => window.scrollTo(0, 900)))
  await page.waitForFunction(
    () => document.querySelector('.m-toolbar').classList.contains('m-toolbar--compressed'),
    null,
    { timeout: 4000 },
  )
  const comp = await page.evaluate(() => {
    const tb = document.querySelector('.m-toolbar')
    return {
      compressed: tb.classList.contains('m-toolbar--compressed'),
      h: tb.getBoundingClientRect().height,
      top: tb.getBoundingClientRect().top,
    }
  })
  expect(comp.compressed).toBe(true)
  expect(comp.top).toBeLessThanOrEqual(1)
  await page.locator('.m-filter-btn').click()
  await expect(page.locator('#facet-sheet')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.wheel(0, -1500)
  await page
    .waitForFunction(() => window.scrollY < 40, null, { timeout: 4000 })
    .catch(() => page.evaluate(() => window.scrollTo(0, 0)))
  await page.waitForFunction(
    () => !document.querySelector('.m-toolbar').classList.contains('m-toolbar--compressed'),
    null,
    { timeout: 4000 },
  )

  /* 360x640: same guarantees at the smaller viewport */
  await page.setViewportSize({ width: 360, height: 640 })
  await page.waitForTimeout(200)
  const small = await page.evaluate(() => {
    const tb = document.querySelector('.m-toolbar').getBoundingClientRect()
    const tiles = [...document.querySelectorAll('.tile-cell')].map(
      (t) => t.getBoundingClientRect().top,
    )
    return {
      toolbarH: tb.height,
      rows: new Set(tiles.filter((t) => t < innerHeight).map((t) => Math.round(t))).size,
      overflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    }
  })
  expect(small.toolbarH).toBeLessThanOrEqual(56)
  expect(small.overflow).toBe(true)
  console.log('ISSUE4-SPACE-360', JSON.stringify(small))
  await page.screenshot({ path: testInfo.outputPath('issue4-mobile.png') })
})

test('Issue-4 desktop: inline facet groups compose with chips and count', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'desktop facet probe')
  const { engine, meta } = facetFixture()
  await stubFacetPage(page, engine)
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  await page.locator('.pool-select select').selectOption('all')
  await expect(page.locator('.m-toolbar')).toBeHidden()
  await expect(page.locator('.facet-inline')).toBeVisible()
  /* ISSUE-4-DESKTOP-CRUSH: the facet bar must keep a real, clickable height
     inside the fixed-height .collection flex column (was 0.6875px) */
  const barBox = await page.locator('.facet-inline').boundingBox()
  expect(barBox.height).toBeGreaterThanOrEqual(25)
  for (const g of ['factions', 'slots', 'costs']) {
    await expect(page.locator(`.facet-inline [data-facet^="${g}-"]`).first()).toBeVisible()
  }
  const base = facetCount(meta, { factions: [], slots: [], costs: [] })
  await waitCount(page, false, base)
  expect(await readCount(page, false)).toBe(base)
  await page.locator('.facet-inline [data-facet="factions-seeker"]').click()
  await page.locator('.facet-inline [data-facet="costs-2"]').click()
  const f = { factions: ['seeker'], slots: [], costs: ['2'] }
  await waitCount(page, false, facetCount(meta, f))
  expect(await readCount(page, false)).toBe(facetCount(meta, f))
  expect(await page.locator('.facet-chip').count()).toBe(2)
  await page.locator('[data-chip="cost-2"]').click()
  await waitCount(page, false, facetCount(meta, { ...f, costs: [] }))
  await page.locator('.facet-clear').click()
  await waitCount(page, false, base)
  /* persistence: facets survive a reload in one patch */
  await page.locator('.facet-inline [data-facet="factions-guardian"]').click()
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  expect(await page.locator('[data-chip="faction-guardian"]').count()).toBe(1)
  await waitCount(page, false, facetCount(meta, { factions: ['guardian'], slots: [], costs: [] }))
  await page.screenshot({ path: testInfo.outputPath('issue4-desktop.png') })
})

/* --- WP16: sleeve VC bag on collection tiles + deck rows --- */
test('WP16 desktop: sleeve bag, pen label clearance, seeded stability, deck roman', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'sleeve probe on desktop')
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  await page.waitForTimeout(600)
  expect(await page.locator('.tile .sleeve').count()).toBe(await page.locator('.tile').count())
  const lab = page.locator('.tile .sleeve-lab').first()
  await expect(lab).toContainText('.45 Automatic')
  await expect(lab).toContainText('N')
  const fsD = parseFloat(await lab.evaluate((el) => getComputedStyle(el).fontSize))
  expect(fsD).toBeGreaterThanOrEqual(12)
  expect(fsD).toBeLessThanOrEqual(17)
  expect(await lab.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Kaiti/)
  /* adaptive length: the whole name fits (two pen lines), never mid-name ellipsis */
  await page.locator('.tile .sleeve-tape').first().waitFor()
  const fit = await lab.evaluate((el) => {
    const t = el.querySelector('.sleeve-lab-text')
    return {
      sw: t.scrollWidth,
      cw: t.clientWidth,
      sh: t.scrollHeight,
      ch: t.clientHeight,
      h: el.getBoundingClientRect().height,
    }
  })
  expect(fit.sw).toBeLessThanOrEqual(fit.cw + 1)
  /* WP17: vertical clamp may hide a third line on long names */
  expect(fit.sh).toBeLessThanOrEqual(fit.ch + 26)
  expect(fit.h).toBeLessThanOrEqual(72)
  const g = await page
    .locator('.tile')
    .first()
    .evaluate((el) => {
      const face = el.querySelector('.tile-face').getBoundingClientRect()
      const lab = el.querySelector('.sleeve-lab').getBoundingClientRect()
      const sleeve = el.querySelector('.sleeve').getBoundingClientRect()
      const tapeEl = el.querySelector('.sleeve-tape')
      const inter = (a, c) =>
        a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom
      const cost = {
        left: face.left,
        right: face.left + face.width * 0.15,
        top: face.top,
        bottom: face.top + face.height * 0.12,
      }
      return {
        costClear: !inter(lab, cost),
        rulesClear: lab.bottom <= face.top + face.height * 0.35,
        tapeH: tapeEl.offsetHeight,
        tapePct: (tapeEl.offsetWidth / sleeve.width) * 100,
        labZ: getComputedStyle(el.querySelector('.sleeve-lab')).zIndex,
        badgeZ: getComputedStyle(el.querySelector('.tile-badge')).zIndex,
        tabs: el.querySelectorAll('.tile-level').length,
        aria: el.getAttribute('aria-label'),
      }
    })
  expect(g.costClear).toBe(true)
  expect(g.rulesClear).toBe(true)
  expect(g.tapeH).toBe(24)
  expect(g.tapePct).toBeGreaterThanOrEqual(45)
  expect(g.tapePct).toBeLessThanOrEqual(70)
  expect(g.labZ).toBe('3')
  expect(g.badgeZ).toBe('4')
  expect(g.tabs).toBe(0)
  expect(g.aria).toMatch(/– 0$/)
  /* seed stability across reload */
  const styleBefore = await page.locator('.tile .sleeve-tape').first().getAttribute('style')
  const labBefore = await lab.getAttribute('style')
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  expect(await page.locator('.tile .sleeve-tape').first().getAttribute('style')).toBe(styleBefore)
  expect(await page.locator('.tile .sleeve-lab').first().getAttribute('style')).toBe(labBefore)
  /* deck row carries the same roman signature */
  await page.locator('.tile-cell').first().locator('.tile-face').click()
  await page.locator('.deck-row').first().waitFor({ timeout: 10_000 })
  await expect(page.locator('.deck-row .sleeve-rom').first()).toHaveText('N')
  expect(await page.locator('.deck-row .sleeve-mini').count()).toBeGreaterThan(0)
  await page.screenshot({ path: testInfo.outputPath('wp16-desktop.png') })
})

test('WP16 mobile: 15px two-line label, toolbar/flow/rows/picker not regressed', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390x844', 'sleeve probe on phone')
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  await page.waitForTimeout(600)
  const m = await page.evaluate(() => {
    const lab = document.querySelector('.tile .sleeve-lab')
    const cs = getComputedStyle(lab)
    const tiles = [...document.querySelectorAll('.tile-cell')].map(
      (t) => t.getBoundingClientRect().top,
    )
    return {
      font: cs.fontSize,
      clamp: getComputedStyle(lab.querySelector('.sleeve-lab-text')).maxHeight,
      title: lab.getAttribute('title'),
      tabs: document.querySelectorAll('.tile-level').length,
      tileH: document.querySelector('.tile').getBoundingClientRect().height,
      labTop: lab.getBoundingClientRect().top,
      labH: lab.offsetHeight,
      toolbarH: document.querySelector('.m-toolbar').getBoundingClientRect().height,
      docSH: document.documentElement.scrollHeight,
      docCH: document.documentElement.clientHeight,
      rows: new Set(tiles.filter((t) => t < innerHeight).map((t) => Math.round(t))).size,
      hOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }
  })
  expect(parseFloat(m.font)).toBeGreaterThanOrEqual(14)
  expect(parseFloat(m.font)).toBeLessThanOrEqual(15)
  expect(m.title).toMatch(/– N$/)
  expect(m.tabs).toBe(0)
  /* WP17 ISSUE-7: full name wraps, never truncates; roman leaves the label */
  const labM = await page
    .locator('.tile .sleeve-lab')
    .first()
    .evaluate((el) => {
      const t = el.querySelector('.sleeve-lab-text')
      const rom = el.querySelector('.sleeve-rom')
      return {
        fits: t.scrollWidth <= t.clientWidth + 1,
        ws: getComputedStyle(t).whiteSpace,
        to: getComputedStyle(t).textOverflow,
        romHidden: !rom || getComputedStyle(rom).display === 'none',
        text: t.innerText,
      }
    })
  expect(labM.fits).toBe(true)
  expect(labM.ws).toBe('normal')
  expect(labM.to).not.toBe('ellipsis')
  expect(labM.romHidden).toBe(true)
  expect(labM.text).not.toContain('…')
  /* issue-5: cost / skills / badge / menu hit areas stay clear or on top */
  const hits = await page
    .locator('.tile')
    .first()
    .evaluate((el) => {
      const L = el.querySelector('.sleeve-lab').getBoundingClientRect()
      const F = el.querySelector('.tile-face').getBoundingClientRect()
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
      const badge = el.querySelector('.tile-badge').getBoundingClientRect()
      const menu = el.querySelector('.tile-menu-wrap').getBoundingClientRect()
      const at = (r) => {
        const n = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return !!n && !!n.closest('.tile-badge, .tile-menu-wrap')
      }
      return {
        cost: inter(L, cost),
        skills: inter(L, skills),
        badgeHit: at(badge),
        menuHit: at(menu),
        labPE: getComputedStyle(el.querySelector('.sleeve-lab')).pointerEvents,
      }
    })
  expect(hits.cost).toBe(false)
  expect(hits.skills).toBe(false)
  expect(hits.badgeHit).toBe(true)
  expect(hits.menuHit).toBe(true)
  expect(hits.labPE).toBe('none')
  expect(m.toolbarH).toBe(48)
  expect(m.docSH).toBeGreaterThan(m.docCH)
  expect(m.rows).toBeGreaterThanOrEqual(2)
  expect(m.hOverflow).toBe(false)
  /* cost-circle clearance holds on the phone too */
  const clear = await page
    .locator('.tile')
    .first()
    .evaluate((el) => {
      const L = el.querySelector('.sleeve-lab').getBoundingClientRect()
      const F = el.querySelector('.tile-face').getBoundingClientRect()
      const C = {
        left: F.left,
        right: F.left + F.width * 0.15,
        top: F.top,
        bottom: F.top + F.height * 0.12,
      }
      return !(L.left < C.right && C.left < L.right && L.top < C.bottom && C.top < L.bottom)
    })
  expect(clear).toBe(true)
  /* picker geometry not regressed by the sleeve work */
  await page.locator('.summary-change').click({ force: true })
  await page.waitForTimeout(600)
  if (await page.locator('.change-btn').count())
    await page.locator('.change-btn').click({ force: true })
  await page.locator('.picker-card').first().waitFor({ timeout: 30_000 })
  const ph = await page
    .locator('.picker-card')
    .first()
    .evaluate((el) => el.getBoundingClientRect().height)
  expect(ph).toBeGreaterThanOrEqual(200)
  await page.screenshot({ path: testInfo.outputPath('wp16-mobile.png') })
})

test('WP16 zh: label follows the current language, roman unchanged', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'sleeve locale probe')
  await page.addInitScript(() => localStorage.setItem('language', 'zh-cn'))
  await page.goto('/#/deck-builder?investigator=01001', { waitUntil: 'load' })
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor({ timeout: 30_000 })
  const lab = page.locator('.tile .sleeve-lab').first()
  await expect(lab).toContainText('自动手枪')
  await expect(lab).toContainText('N')
  await page.screenshot({ path: testInfo.outputPath('wp16-zh.png') })
})

/* ── issue 6: investigator dossier surfaces (desktop panel / picker preview,
      mobile sheet + persistent compliance badge + illegalReason in menu) ── */
test('issue 6 desktop: dossier panel persistent, picker hover preview, menu reason', async ({
  page,
}, testInfo) => {
  testInfo.skip(testInfo.project.name !== 'desktop-1440x900', 'desktop project only')
  await page.setViewportSize({ width: 1440, height: 900 })
  const wrap = page.locator('.deck-info-wrap')
  await expect(wrap).toBeVisible()
  await expect(wrap.locator('.deck-info-prose').first()).not.toHaveText('')
  expect(await wrap.locator('.deck-info-list li').count()).toBeGreaterThanOrEqual(3)
  await expect(wrap.locator('.deck-info-sec').last()).toContainText(/./)
  /* picker hover preview */
  await page.locator('.change-btn').click()
  await page.locator('.picker-card').first().waitFor()
  await page.locator('.picker-card').first().hover()
  await expect(page.locator('.picker-preview')).toBeVisible()
  await expect(page.locator('.picker-preview .deck-info-name')).not.toHaveText('')
  await page.keyboard.press('Escape')
  /* illegalReason surfaced in the tile menu (bonded card, buildable-only off) */
  await page.locator('.buildable-row input').setChecked(false)
  await page.locator('.search-input').first().fill('05314')
  const cell = page.locator('.tile-cell').first()
  await cell.waitFor()
  await cell.locator('.tile-menu-wrap .tile-icon').click({ force: true })
  await expect(cell.locator('.tile-menu-reason')).toBeVisible()
  await expect(cell.locator('.tile-menu-reason')).not.toHaveText('')
})

test('issue 6 mobile: badge live, header sheet, picker sheet confirm selects', async ({
  page,
}, testInfo) => {
  testInfo.skip(testInfo.project.name !== 'phone-390x844', 'mobile project only')
  await page.setViewportSize({ width: 390, height: 844 })
  const badge = page.locator('.summary-compliance')
  await expect(badge).toBeVisible()
  const before = await badge.textContent()
  expect(before).toMatch(/\d+\/\d+/)
  /* add a card -> badge total increments live */
  await page.locator('.tile-badge').first().click({ force: true })
  await page.waitForTimeout(300)
  const after = await badge.textContent()
  expect(after).not.toEqual(before)
  /* header expand -> dossier sheet with ability + rules; Esc closes, CLS 0 */
  const gridBefore = await page.locator('.card-grid').boundingBox()
  await page.locator('.summary-info').click()
  const sheet = page.locator('.info-sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('.deck-info-prose').first()).not.toHaveText('')
  expect(await sheet.locator('.deck-info-list li').count()).toBeGreaterThanOrEqual(3)
  const gridDuring = await page.locator('.card-grid').boundingBox()
  expect(Math.abs(gridDuring.y - gridBefore.y)).toBeLessThanOrEqual(1)
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  /* picker tap -> sheet with confirm; confirm selects the investigator */
  await page.route('**/api/v1/arkham/investigators', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(['01001', '01002']),
    }),
  )
  await page.reload({ waitUntil: 'load' })
  await page.locator('.tile-cell').first().waitFor()
  await page.locator('.summary-change').click({ force: true })
  const drawerChange = page.locator('.change-btn')
  if (await drawerChange.isVisible().catch(() => false)) await drawerChange.click({ force: true })
  await page.locator('.picker-card').nth(1).waitFor()
  const targetName = await page.locator('.picker-card').nth(1).locator('.picker-name').textContent()
  await page.locator('.picker-card').nth(1).click()
  const psheet = page.locator('.info-sheet')
  await expect(psheet).toBeVisible()
  await expect(psheet.locator('.deck-info-prose').first()).not.toHaveText('')
  await psheet.locator('.info-confirm').click()
  await expect(psheet).toHaveCount(0)
  await expect(page.locator('.summary-name')).toHaveText(targetName.trim())
})
