/* P4 mobile smoke: in-game assertions. These need a REAL backend -- a logged
 * in session and an active game -- so they skip unless MOBILE_SMOKE_GAME_URL
 * names one (see README.md). The plan §5 matrix marks the game flow as
 * real-device verification; this spec is the automatable subset of it.
 *
 * MOBILE_SMOKE_GAME_URL: full URL of an active game, hash route included,
 *   e.g. http://127.0.0.1:8080/#/game/1234
 * MOBILE_SMOKE_STORAGE_STATE: optional Playwright storageState JSON carrying
 *   the session (localStorage token) for that server.
 */
import { test, expect } from '@playwright/test'

const gameUrl = process.env.MOBILE_SMOKE_GAME_URL
/* The bottom tab bar is PORTRAIT-only: PlayerTabs.vue renders the nav under
 * isMobile (<=800, any orientation) but its baseline style is display:none;
 * only @media (max-width: 800px) and (orientation: portrait) shows it
 * (PlayerTabs.vue .mobile-player-tabs, tokens.css --mobile-player-tabs-height
 * is 0px in landscape). So <=800 landscape asserts hidden, not visible. */
const PORTRAIT_PROJECTS = new Set(['phone-360x640', 'phone-390x844', 'phone-414x896'])
const LANDSCAPE_MOBILE_PROJECTS = new Set(['landscape-667x375'])

test.skip(!gameUrl, 'needs a running backend and an active game: set MOBILE_SMOKE_GAME_URL (tests/mobile-smoke/README.md)')

test.beforeEach(async ({ page }) => {
  await page.goto(gameUrl)
  // Upstream markup nests TWO id="game" divs: the Game.vue outer wrapper plus an
  // inner one in StandaloneScenario/Campaign/Scenario/ReplayGame, so a bare '#game'
  // locator always double-matches in a live game and fails expect's strict mode.
  // .first() gates on the outer wrapper; assertions below are unchanged.
  await expect(page.locator('#game').first()).toBeVisible({ timeout: 30000 })
})

test('body stays 16px in game', async ({ page }) => {
  const fontSize = await page.evaluate(() => getComputedStyle(document.body).fontSize)
  expect(fontSize).toBe('16px')
})

test('no page-level horizontal scroll in game', async ({ page }) => {
  // The board canvas pans inside its own scroller; the page itself must not.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})

test('bottom player tab bar visibility follows the portrait branch', async ({ page }, testInfo) => {
  const tabs = page.locator('nav.mobile-player-tabs')
  if (PORTRAIT_PROJECTS.has(testInfo.project.name)) {
    // Portrait <=800: the fixed bottom bar is shown with its four buttons.
    await expect(tabs).toBeVisible()
    const buttons = tabs.locator('button')
    await expect(buttons).toHaveCount(4)
    for (const button of await buttons.all()) {
      await expect(button).toBeVisible()
    }
  } else if (LANDSCAPE_MOBILE_PROJECTS.has(testInfo.project.name)) {
    // Landscape <=800: isMobile still renders the nav, but the portrait-only
    // media branch never applies, so the bar stays display:none.
    await expect(tabs).toHaveCount(1)
    await expect(tabs).toBeHidden()
  } else {
    // >800 keeps the desktop tabs; the mobile nav must not exist.
    await expect(tabs).toHaveCount(0)
  }
})

test('game-main fits the viewport height (dvh layout)', async ({ page }, testInfo) => {
  const viewport = testInfo.project.use.viewport
  const box = await page.locator('.game-main').boundingBox()
  expect(box).not.toBeNull()
  expect(box.height).toBeGreaterThan(0)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1)
})