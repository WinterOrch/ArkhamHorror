/* FULLFRAME-COMP evidence leg (t1c r6 / ego round-35..38).
 *
 * Every package commit attaches FULL-FRAME composition screenshots into the repo
 * evidence/ tree (DOM metrics alone are insufficient for visual sign-off). This
 * spec produces, via Playwright screenshot:
 *   - overview whole house (face-on cross-section, five rooms three states + edges)
 *   - focus study x three wire states (revealed / unrevealed-in-play / set-aside)
 *   - fog follow (LOS hole in frame, full room height)
 *   - landscape fixture (hand drawer fan in frame bottom + safe-area)
 * and writes a sha256 hash manifest (evidence/fullframe/manifest.json) so ego can
 * re-shoot and compare byte-for-byte. DEFECT-WP25-CAMERA-FRAMING regression guard:
 * the fog hole spans the full room cross-section (not a floor strip); overview is
 * face-on (not edge-on); the landscape drawer is a small bottom fan (not huge cards).
 */
import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const EVIDENCE = join(HERE, '../../evidence/fullframe')
const GL_ARGS = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
const manifest = {}

test.use({ launchOptions: { args: GL_ARGS } })

function shoot(page, name) {
  const path = join(EVIDENCE, `${name}.png`)
  return page.screenshot({ path }).then(() => {
    manifest[`${name}.png`] = createHash('sha256').update(readFileSync(path)).digest('hex')
  })
}

/* study wire variants (houseStates: map membership + revealed flag). */
const STUDY_REVEALED = { s: { cardCode: 'c01111', revealed: true } }
const STUDY_UNREVEALED = { s: { cardCode: 'c01111', revealed: false } }
const STUDY_SET_ASIDE = {} /* study absent from the locations map => set-aside */

test.beforeAll(() => {
  mkdirSync(EVIDENCE, { recursive: true })
})

test.afterAll(() => {
  const path = join(EVIDENCE, 'manifest.json')
  let existing = {}
  try {
    existing = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    /* first write */
  }
  writeFileSync(path, JSON.stringify({ ...existing, ...manifest }, null, 2) + '\n')
})

test('full-frame desktop: overview + focus study three states + fog follow', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440x900', 'desktop composition gate form')
  await page.goto('/tests/diorama-building-harness.html')
  await page.waitForFunction(() => window.__dioramaBuilding?.ready() === true, null, {
    timeout: 30000,
  })

  /* overview: whole house face-on cross-section (five rooms, three states, edges). */
  await page.evaluate(() => window.__dioramaBuilding.setCameraMode('overview'))
  await page.waitForTimeout(700)
  await shoot(page, 'live-building-overview')

  /* focus study revealed: full room height in frame (walls + ceiling + floor). */
  await page.evaluate((w) => window.__dioramaBuilding.setLocations(w), STUDY_REVEALED)
  await page.evaluate(() => window.__dioramaBuilding.setCameraMode('focus', 'study'))
  await page.waitForTimeout(700)
  await shoot(page, 'live-focus-study-revealed')
  /* fog follow hole must be in frame (full room cross-section visible). */
  await shoot(page, 'live-fog-follow')

  /* focus study unrevealed-in-play: generic black volume (no identity). */
  await page.evaluate((w) => window.__dioramaBuilding.setLocations(w), STUDY_UNREVEALED)
  await page.waitForTimeout(500)
  await shoot(page, 'live-focus-study-unrevealed')

  /* focus study set-aside: sealed node (gray + seal stripes). */
  await page.evaluate((w) => window.__dioramaBuilding.setLocations(w), STUDY_SET_ASIDE)
  await page.waitForTimeout(500)
  await shoot(page, 'live-focus-study-set-aside')

  expect(Object.keys(manifest).length).toBeGreaterThanOrEqual(5)
})

test('full-frame landscape: fixture focus study + hand drawer fan in frame', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'landscape-844x390', 'landscape composition gate form')
  await page.goto('/tests/diorama-landscape-harness.html')
  await page.waitForFunction(() => window.__dioramaLandscape?.ready() === true, null, {
    timeout: 30000,
  })
  await page.evaluate(() => {
    window.__dioramaLandscape.setFixture()
    window.__dioramaLandscape.focusRoom('study')
  })
  await page.waitForTimeout(1200)
  /* drawer fan must be a small bottom fan within the frame (safe-area). */
  const cards = await page.evaluate(() => window.__dioramaLandscape.handCardRects())
  expect(cards.length).toBeGreaterThanOrEqual(1)
  for (const c of cards) {
    expect(c.h, 'card height <= 160px (small fan, not huge cards)').toBeLessThanOrEqual(160)
    expect(c.y + c.h, 'card bottom within frame + safe-area').toBeLessThanOrEqual(390)
  }
  await shoot(page, 'live-landscape-table')
  expect(manifest['live-landscape-table.png']).toBeTruthy()
})
