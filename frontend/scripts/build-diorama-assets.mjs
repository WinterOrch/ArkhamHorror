/* WP19 S1 — diorama asset pipeline (build-time only, never imported by the app).
 *
 * Turns the supervisor-supplied ligne-claire PNGs into the AVIF boards the
 * diorama loads:
 *   1. downsample/crop to the 1400x800 stage board (U5),
 *   2. edge-connected white flood-fill -> full-body alpha (browser canvas, zero
 *      new native dependencies -- the cutout routine is the same one the app
 *      ships in components/2d/cutout.ts),
 *   3. flatten texture/gradient noise in flat regions while preserving ink lines
 *      (study wallpaper, cellar right wall -- work order S1 art note),
 *   4. encode AVIF with ffmpeg's libaom-av1 still-picture mode (U4: AVIF-only,
 *      Safari >= 16.4; the app already gates on AVIF support in App.vue).
 *
 * Run: node scripts/build-diorama-assets.mjs [--src DIR] [--out DIR]
 * Requires: playwright chromium (already a devDependency) + ffmpeg on PATH.
 * The produced AVIFs are committed; the docker build never runs this script.
 */
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, statSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const SRC = resolve(
  process.argv.includes('--src')
    ? process.argv[process.argv.indexOf('--src') + 1]
    : '/home/kumiko/.local/state/herdr-core/default/files/t14',
)
const OUT = resolve(
  process.argv.includes('--out')
    ? process.argv[process.argv.indexOf('--out') + 1]
    : 'public/diorama',
)
const TMP = join(tmpdir(), `diorama-assets-${process.pid}`)

/* S1-B survey: door / ceiling / furniture heights measured off a 50px grid
 * overlay on the encoded board (scripts' .wp19-grid probe). Values are the
 * MEASURED art, not the contract target -- the contract check reports the gap.
 * Rooms not yet surveyed carry 0 + surveyed:false, which the scale gate treats
 * as red: a board may not enter a scene before it has been surveyed. */
const SURVEY = {
  'room-study': {
    doorHeightPx: 374,
    ceilingPx: 637,
    deskPx: 186,
    chairBackPx: 220,
    bookcasePx: 514,
    windowsillPx: 167,
    surveyed: true,
  },
  'room-hallway': { doorHeightPx: 605, ceilingPx: 675, surveyed: true },
  /* attic/cellar carry NO door at all (doorHeightPx 0 = absent, gate red);
   * parlor's door is marginally tall. Every board's ceiling is out of band.
   * All five await scale-anchored regeneration through the supervisor. */
  'room-attic': { doorHeightPx: 0, ceilingPx: 750, surveyed: true },
  'room-cellar': { doorHeightPx: 0, ceilingPx: 630, surveyed: true },
  'room-parlor': { doorHeightPx: 450, ceilingPx: 630, surveyed: true },
}
const SPRITE_TARGET_PX = { 'char-investigator': 340, 'enemy-ghoul-priest': 380 }

/* name, source file, target size, cutout?, flatten? */
const ASSETS = [
  {
    name: 'room-study',
    file: 'room-study.png',
    w: 1400,
    h: 800,
    cutout: true,
    flatten: true,
    zoom: 1.0,
    trimFrame: true,
  },
  {
    name: 'room-hallway',
    file: 'room-hallway.png',
    w: 1400,
    h: 800,
    cutout: true,
    flatten: true,
    zoom: 1.0,
    trimFrame: true,
  },
  {
    name: 'room-attic',
    file: 'room-attic.png',
    w: 1400,
    h: 800,
    cutout: true,
    flatten: true,
    zoom: 1.0,
    trimFrame: true,
  },
  {
    name: 'room-cellar',
    file: 'room-cellar.png',
    w: 1400,
    h: 800,
    cutout: true,
    flatten: true,
    zoom: 1.0,
    trimFrame: true,
  },
  {
    name: 'room-parlor',
    file: 'room-parlor.png',
    w: 1400,
    h: 800,
    cutout: true,
    flatten: true,
    zoom: 1.0,
    trimFrame: true,
  },
  /* Characters keep their native aspect: they are sprites, not stage boards. */
  {
    name: 'char-investigator',
    file: 'char-investigator.png',
    w: 570,
    h: 736,
    cutout: true,
    flatten: false,
  },
  {
    name: 'enemy-ghoul-priest',
    file: 'enemy-ghoul-priest.png',
    w: 570,
    h: 736,
    cutout: true,
    flatten: false,
  },
]

/* The canvas worker. Kept as a string so the exact same algorithm can be
 * mirrored by the runtime cutout module without a bundler in the way. */
const WORKER = `
async function processAsset({ url, w, h, cutout, flatten, zoom, trimFrame }) {
  const img = new Image()
  img.src = url
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  /* Cover-crop: fill the target box, centred, no distortion. */
  /* D3: the generated cross-sections carry a drawn outer frame / corner bump;
   * zoom past cover so the frame is cropped off instead of shipped. */
  const scale = Math.max(w / img.width, h / img.height) * (zoom || 1)
  const dw = img.width * scale
  const dh = img.height * scale
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
  const image = ctx.getImageData(0, 0, w, h)
  const d = image.data
  const nearWhite = (i, tol) => {
    const r = d[i], g = d[i + 1], b = d[i + 2]
    return r >= tol && g >= tol && b >= tol && Math.max(r, g, b) - Math.min(r, g, b) <= 14
  }
  let removed = 0
  if (cutout) {
    /* Edge-connected flood fill: only white reachable from the border goes
     * transparent, so enclosed whites (shirt, eyes, paper) survive. */
    const seen = new Uint8Array(w * h)
    const stack = []
    const push = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return
      const p = y * w + x
      if (seen[p]) return
      seen[p] = 1
      if (nearWhite(p * 4, 238)) stack.push(p)
    }
    for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1) }
    for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y) }
    while (stack.length) {
      const p = stack.pop()
      d[p * 4 + 3] = 0
      removed++
      const x = p % w, y = (p / w) | 0
      push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1)
    }
    /* One fringe pass: a still-near-white pixel touching a removed one is the
     * anti-alias halo, so it goes too (QA wants fringe <= 1px). */
    const fringe = []
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x
        if (d[p * 4 + 3] === 0) continue
        if (!nearWhite(p * 4, 226)) continue
        if (d[(p - 1) * 4 + 3] === 0 || d[(p + 1) * 4 + 3] === 0 ||
            d[(p - w) * 4 + 3] === 0 || d[(p + w) * 4 + 3] === 0) fringe.push(p)
      }
    }
    for (const p of fringe) { d[p * 4 + 3] = 0; removed++ }
  }
  let flattened = 0
  if (flatten) {
    /* D5 (partial, ledger-recorded): collapse only near-uniform 3x3
     * neighbourhoods to their snapped mean. This removes grain and the cellar
     * wall gradient without touching ink lines or hue. The study wallpaper's
     * damask is a deliberate periodic pattern with higher local contrast, so it
     * survives this pass; full flatness QA is S4 (work order permits deferral).
     * A 5x5 mean and a global palette quantization were both tried and produced
     * blotches / hue loss, so neither is used. */
    const src = new Uint8ClampedArray(d)
    const STEP = 10
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = (y * w + x) * 4
        if (src[p + 3] === 0) continue
        let min = 255, max = 0, sr = 0, sg = 0, sb = 0, n = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const q = ((y + dy) * w + (x + dx)) * 4
            if (src[q + 3] === 0) continue
            const lum = (src[q] + src[q + 1] + src[q + 2]) / 3
            if (lum < min) min = lum
            if (lum > max) max = lum
            sr += src[q]; sg += src[q + 1]; sb += src[q + 2]; n++
          }
        }
        if (n === 0 || max - min > 26) continue
        const snap = (v) => Math.min(255, Math.round(v / n / STEP) * STEP)
        d[p] = snap(sr); d[p + 1] = snap(sg); d[p + 2] = snap(sb)
        flattened++
      }
    }
  }
  /* D3: trim the drawn cutaway frame precisely. After the cutout, take the
   * opaque content bbox and inset it by a fixed margin, then rescale to the
   * board. Cropping by zoom alone either left the frame or cut furniture. */
  let outCanvas = canvas
  if (cutout && trimFrame) {
    let minX = w, minY = h, maxX = 0, maxY = 0
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 8) {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    if (maxX > minX && maxY > minY) {
      const mx = Math.round((maxX - minX) * 0.028)
      const my = Math.round((maxY - minY) * 0.028)
      const sx = minX + mx, sy = minY + my
      const sw = maxX - minX - mx * 2, sh = maxY - minY - my * 2
      if (sw > 0 && sh > 0) {
        outCanvas = document.createElement('canvas')
        outCanvas.width = w
        outCanvas.height = h
        const octx = outCanvas.getContext('2d')
        /* COVER, never stretch: one uniform scale, centred crop (S1-B forbids
           non-uniform scaling of a board). */
        const k = Math.max(w / sw, h / sh)
        const dw = sw * k, dh = sh * k
        octx.drawImage(canvas, sx, sy, sw, sh, (w - dw) / 2, (h - dh) / 2, dw, dh)
      }
    }
  }
  ctx.putImageData(image, 0, 0)
  /* Luminance mask: white where the cutout kept pixels, black where it removed
   * them. Encoded as its own AVIF and applied with CSS mask-mode: luminance. */
  const maskCanvas = document.createElement('canvas')
  maskCanvas.width = w
  maskCanvas.height = h
  const mctx = maskCanvas.getContext('2d')
  const finalData = outCanvas.getContext('2d').getImageData(0, 0, w, h).data
  const maskImage = mctx.createImageData(w, h)
  for (let i = 0; i < finalData.length; i += 4) {
    const v = finalData[i + 3] > 8 ? 255 : 0
    maskImage.data[i] = v
    maskImage.data[i + 1] = v
    maskImage.data[i + 2] = v
    maskImage.data[i + 3] = 255
  }
  mctx.putImageData(maskImage, 0, 0)
  /* Alpha coverage + bounding box, so a failed cutout is visible in the log. */
  let opaque = 0, minX = w, minY = h, maxX = 0, maxY = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (finalData[(y * w + x) * 4 + 3] > 8) {
        opaque++
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  return {
    png: outCanvas.toDataURL('image/png'),
    alphaBBox: [minX, minY, maxX, maxY],
    maskPng: cutout ? maskCanvas.toDataURL('image/png') : null,
    stats: { removed, flattened, opaque, coverage: +(opaque / (w * h)).toFixed(4), bbox: [minX, minY, maxX, maxY] },
  }
}
`

async function main() {
  mkdirSync(OUT, { recursive: true })
  mkdirSync(TMP, { recursive: true })
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto('about:blank')
  await page.addScriptTag({ content: WORKER })
  const report = []
  for (const asset of ASSETS) {
    const srcPath = join(SRC, asset.file)
    const dataUrl = `data:image/png;base64,${readFileSync(srcPath).toString('base64')}`
    const result = await page.evaluate((arg) => processAsset(arg), {
      url: dataUrl,
      w: asset.w,
      h: asset.h,
      cutout: asset.cutout,
      flatten: asset.flatten,
      zoom: asset.zoom,
      trimFrame: asset.trimFrame,
    })
    const pngPath = join(TMP, `${asset.name}.png`)
    writeFileSync(pngPath, Buffer.from(result.png.split(',')[1], 'base64'))
    const avifPath = join(OUT, `${asset.name}.avif`)
    /* libaom still-picture AVIF. CRF 26 sits in the requested q50-65 band for
     * flat ligne-claire art and still lands two orders of magnitude under the
     * 1.2MB transfer cap. yuva420p keeps the cutout alpha. */
    execFileSync(
      'ffmpeg',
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
        '26',
        '-b:v',
        '0',
        '-cpu-used',
        '6',
        '-row-mt',
        '1',
        '-pix_fmt',
        'yuva420p',
        '-y',
        avifPath,
      ],
      { stdio: 'inherit' },
    )
    let maskBytes = 0
    if (result.maskPng) {
      const maskPngPath = join(TMP, `${asset.name}-mask.png`)
      writeFileSync(maskPngPath, Buffer.from(result.maskPng.split(',')[1], 'base64'))
      const maskPath = join(OUT, `${asset.name}-mask.avif`)
      execFileSync(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          maskPngPath,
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
          maskPath,
        ],
        { stdio: 'inherit' },
      )
      maskBytes = statSync(maskPath).size
    }
    const bytes = statSync(avifPath).size
    report.push({
      name: asset.name,
      size: `${asset.w}x${asset.h}`,
      bytes,
      maskBytes,
      alphaBBox: result.alphaBBox,
      ...result.stats,
    })
    console.log(
      `${asset.name}: ${bytes} B + mask ${maskBytes} B  coverage=${result.stats.coverage}`,
    )
  }
  await browser.close()
  rmSync(TMP, { recursive: true, force: true })
  const total = report.reduce((s, r) => s + r.bytes + r.maskBytes, 0)
  console.log(
    `\n${report.length} assets, ${total} B total (${(total / 1024).toFixed(1)} KB) -> ${OUT}`,
  )
  /* Generated, committed, type-safe: the app reads scale metrics from here, so
   * there is no runtime fetch and no hand-maintained duplicate. */
  const spriteMetrics = {}
  const boardScale = {}
  for (const r of report) {
    if (SPRITE_TARGET_PX[r.name]) {
      spriteMetrics[r.name] = {
        assetWidth: r.size.split('x').map(Number)[0],
        assetHeight: r.size.split('x').map(Number)[1],
        alphaBBox: r.alphaBBox,
        targetPx: SPRITE_TARGET_PX[r.name],
      }
    } else {
      const survey = SURVEY[r.name] ?? { doorHeightPx: 0, ceilingPx: 0, surveyed: false }
      boardScale[r.name] = {
        doorHeightPx: survey.doorHeightPx,
        ceilingPx: survey.ceilingPx,
        pxPerMeter: 200,
        spriteTargetPx: 340,
        ...(survey.deskPx != null ? { deskPx: survey.deskPx } : {}),
        ...(survey.chairBackPx != null ? { chairBackPx: survey.chairBackPx } : {}),
        ...(survey.bookcasePx != null ? { bookcasePx: survey.bookcasePx } : {}),
        ...(survey.windowsillPx != null ? { windowsillPx: survey.windowsillPx } : {}),
        surveyed: survey.surveyed,
        pendingRegeneration: true,
      }
    }
  }
  const ts = `/* GENERATED by scripts/build-diorama-assets.mjs -- do not edit by hand.\n * S1-B scale ruler records: measured board survey + cutout alpha bboxes. */\nimport type { BoardScaleRecord } from './scaleContract'\n\nexport interface SpriteMetric {\n  assetWidth: number\n  assetHeight: number\n  alphaBBox: [number, number, number, number]\n  targetPx: number\n}\n\nexport const SPRITE_METRICS: Record<string, SpriteMetric> = ${JSON.stringify(spriteMetrics, null, 2)}\n\nexport const BOARD_SCALE: Record<string, BoardScaleRecord & { surveyed: boolean }> = ${JSON.stringify(boardScale, null, 2)}\n\nexport const ASSET_TOTAL_BYTES = ${total}\n`
  writeFileSync('src/arkham/components/2d/dioramaManifest.ts', ts)
  writeFileSync(
    join(OUT, 'manifest.json'),
    JSON.stringify(
      {
        generatedBy: 'scripts/build-diorama-assets.mjs',
        encoder: 'ffmpeg libaom-av1 still-picture crf26 yuva420p',
        board: { width: 1400, height: 800 },
        scale: { pxPerMeter: 200, mmPerDesignPx: 5, boardMetres: { width: 7, height: 4 } },
        boardScale,
        spriteMetrics,
        assets: report,
        totalBytes: total,
      },
      null,
      2,
    ) + '\n',
  )
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
