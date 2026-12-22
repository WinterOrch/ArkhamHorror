#!/usr/bin/env node
/*
 * SPEC v1.2 R9' — bake the banker-lamp base/stem brass baseColorTexture.
 *
 * D6 previously rendered the lamp base/stem as a PLAIN baseColorFactor (pal8
 * brass). R9' closes that "plain colour gap": the base/stem now carry a baked
 * baseColorTexture (brass with turned panel-line rings), consistent with the
 * unlit baked-albedo pipeline. ZERO new hex: pal8 brass [132,98,39] base +
 * ink [18,15,11] panel-line bands (both pal8 master colours). The cyl-wrap UV
 * (u[0,0.75]) samples this texture; v runs along the stem height so the rings
 * read as turned brass. Run: node scripts/bake-brass-stem.mjs  (8089 up)
 */
import { chromium } from 'playwright'
import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const BASE = process.env.MOBILE_SMOKE_BASE_URL || 'http://127.0.0.1:8089'
const OUT = 'public/diorama/kit-study/atlas-brass-half.png'
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
})
const page = await (await browser.newContext()).newPage()
await page.goto(`${BASE}/tests/diorama-rig-harness.html`)
const png = await page.evaluate(() => {
  const W = 64,
    H = 64
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(W, H)
  const brass = [132, 98, 39] /* pal8 brass */
  const ink = [18, 15, 11] /* pal8 ink */
  /* v1 §12.6 pal32 / ZERO new hex: ONLY the two pal8 master colours (no grain /
   * shade mixes, which would mint intermediate hex). Turned rings = 2px ink
   * panel-line groove every 16px on a solid brass field; palUnique = 2. */
  for (let y = 0; y < H; y++) {
    const groove = y % 16 < 2
    const c = groove ? ink : brass
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      img.data[i] = c[0]
      img.data[i + 1] = c[1]
      img.data[i + 2] = c[2]
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return c.toDataURL('image/png')
})
await browser.close()
writeFileSync(OUT, Buffer.from(png.split(',')[1], 'base64'))
const b = readFileSync(OUT)
console.log(
  `atlas-brass-half.png ${b.readUInt32BE(16)}x${b.readUInt32BE(20)} ${b.length}B sha=${createHash('sha256').update(b).digest('hex').slice(0, 12)}`,
)
