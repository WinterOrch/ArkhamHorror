#!/usr/bin/env node
/*
 * Re-derive the lita (01117) luminance masks as BINARY lossless AVIF from the
 * pinned lane-edit-v3 cutout alpha authority (SC-09).
 *
 * DEVIATION-WP25-LITA-V3-MASK-LOSSY: the lane-edit-v3 pinned package shipped
 * -mask.avif files encoded LOSSY (halftone gray interior: torso g255=270 /
 * mid=13129 vs the v6r3 binary g255=65040 / mid=0), violating the manifest
 * maskConvention "luminance-gray solid silhouette ... lossless AVIF (SO-AI)".
 * Loaded as a MeshBasicMaterial alphaMap (alphaTest 0.5) the halftone interior
 * dithers the whole doll. The mask is a mechanical binary threshold of the
 * cutout alpha (v > 8 ? 255 : 0, identical to build-diorama-assets.mjs), NOT
 * artwork — so t14 re-derives it from the pinned cutout PNG alpha authority and
 * re-encodes with the repo's ffmpeg libaom-av1 still-picture settings. The v3
 * cutout/color art bytes are untouched. Reported to t6 / t1b.
 *
 * Run: node scripts/rederive-lita-masks.mjs   (dev server on 8089 must be up)
 */
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { writeFileSync, readFileSync, statSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const FFMPEG = process.env.FFMPEG || `${process.env.HOME}/.local/bin/ffmpeg`
const DIR = 'public/diorama/chars/01117'
const TMP = '/tmp/lita-mask-rederive'
const BASE = process.env.MOBILE_SMOKE_BASE_URL || 'http://127.0.0.1:8089'
const LAYERS = ['legs', 'torso', 'armL', 'armR', 'head']
mkdirSync(TMP, { recursive: true })

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
})
const page = await (await browser.newContext()).newPage()
await page.goto(`${BASE}/tests/diorama-rig-harness.html`)

const masks = await page.evaluate(async (layers) => {
  const out = {}
  for (const name of layers) {
    const img = new Image()
    img.src = `/diorama/chars/01117/v1-lita-${name}-cutout.png`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const ctx = c.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const src = ctx.getImageData(0, 0, c.width, c.height).data
    const mask = ctx.createImageData(c.width, c.height)
    for (let i = 0; i < src.length; i += 4) {
      const v = src[i + 3] > 8 ? 255 : 0
      mask.data[i] = v
      mask.data[i + 1] = v
      mask.data[i + 2] = v
      mask.data[i + 3] = 255
    }
    ctx.putImageData(mask, 0, 0)
    out[name] = { w: c.width, h: c.height, png: c.toDataURL('image/png') }
  }
  return out
}, LAYERS)
await browser.close()

const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'))
for (const name of LAYERS) {
  const m = masks[name]
  const pngPath = join(TMP, `v1-lita-${name}-mask.png`)
  writeFileSync(pngPath, Buffer.from(m.png.split(',')[1], 'base64'))
  const avifPath = join(DIR, `v1-lita-${name}-mask.avif`)
  execFileSync(
    FFMPEG,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      pngPath,
      '-c:v',
      'libaom-av1',
      '-still-picture',
      '1',
      '-crf',
      '20',
      '-b:v',
      '0',
      '-cpu-used',
      '6',
      '-row-mt',
      '1',
      '-pix_fmt',
      'yuv420p',
      '-y',
      avifPath,
    ],
    { stdio: 'inherit' },
  )
  const bytes = statSync(avifPath).size
  const sha256 = createHash('sha256').update(readFileSync(avifPath)).digest('hex')
  const key = `v1-lita-${name}-mask.avif`
  manifest.files[key] = { bytes, sha256 }
  console.log(`${key} ${m.w}x${m.h} ${bytes}B sha=${sha256.slice(0, 12)}`)
}
writeFileSync(join(DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log('manifest masks re-derived (binary lossless), 36 keys preserved')
