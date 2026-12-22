/* SPEC v1.1 R10 — clean overview poster bake (844x390, true derive).
 *
 * The PWA loading poster is a CLEAN building-overview render: NO RESULT dev
 * label, NO hand fan, NO HUD / dev button bar (C1/A1). Baked from the building
 * harness overview (study revealed +其余 sealed at setup), hiding the harness
 * controls and screenshotting the #stage-wrap canvas only. Zero decoded bytes
 * at runtime (CSS background). Re-run after any shell/roof/camera change:
 *
 *   MOBILE_SMOKE_BASE_URL=http://127.0.0.1:8089 \
 *   LD_LIBRARY_PATH=/tmp/pw-libs/usr/lib/x86_64-linux-gnu:/tmp/pw-libs/lib/x86_64-linux-gnu \
 *   node scripts/bake-poster-overview.mjs
 *
 * Writes evidence/fullframe/poster-overview-844x390.png + copies to
 * public/diorama/poster-overview-844x390.png + updates the sha256 manifest.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import { createHash } from 'node:crypto'

const BASE = process.env.MOBILE_SMOKE_BASE_URL || 'http://127.0.0.1:8089'
const EV = 'evidence/fullframe/'
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
})
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage()
await page.goto(BASE + '/tests/diorama-building-harness.html')
/* R10: hide the dev button bar; canvas fills the frame. */
await page.addStyleTag({
  content: '.harness-controls{display:none!important}#stage-wrap{height:100vh!important}',
})
await page.waitForFunction(() => window.__dioramaBuilding?.ready(), null, { timeout: 30000 })
await page.evaluate(() => {
  window.__dioramaBuilding.setLocations({ s: { cardCode: 'c01111', revealed: true } })
  window.__dioramaBuilding.setCameraMode('overview')
})
await page.waitForTimeout(2500)
const el = await page.$('#stage-wrap')
await el.screenshot({ path: EV + 'poster-overview-844x390.png' })
fs.copyFileSync(EV + 'poster-overview-844x390.png', 'public/diorama/poster-overview-844x390.png')
const man = JSON.parse(fs.readFileSync(EV + 'manifest.json', 'utf8'))
man['poster-overview-844x390.png'] = createHash('sha256')
  .update(fs.readFileSync(EV + 'poster-overview-844x390.png'))
  .digest('hex')
fs.writeFileSync(EV + 'manifest.json', JSON.stringify(man, null, 2) + '\n')
await browser.close()
console.log('poster-overview-844x390 baked clean (R10: no RESULT / hand fan / HUD)')
