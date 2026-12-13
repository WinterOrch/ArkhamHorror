#!/usr/bin/env node
/* WP11 portrait thumbnails (r9 §3.3 P0-B, adapted to what this fork can ship).
 *
 * The upstream CDN bucket is not ours to upload to, so the reviewed "sync
 * thumbs to S3" path is unavailable. Instead the derived tree is COMMITTED:
 * public/img/arkham/portraits/thumbs/<code>-{240,480}.avif, served same-origin
 * by nginx/dev (LAN TTFB <10ms) with a build-stamped query + immutable cache.
 * Masters are fetched from the public CDN once, at authoring time -- the
 * Docker build needs no network for this (public/ is copied into dist).
 *
 * Art source per version (r9 §3.3 P1 interim): parallel (900xx) and alt-art
 * (980xx) portraits are byte-identical to the original, so those tiles crop
 * the version's own CARD FACE (distinct art); every other code uses its
 * portrait master. The cycle ranges come from sets.json -- the same single
 * source investigatorVersion.ts reads.
 *
 * Usage: node scripts/portrait-thumbs.cjs [--force] [--jobs 4]
 * Requires ffmpeg with libaom-av1 (no new npm dependency).
 */
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const root = path.join(__dirname, '..')
const CDN = 'https://assets.arkhamhorror.app/img/arkham'
const outDir = path.join(root, 'public', 'img', 'arkham', 'portraits', 'thumbs')
const manifestPath = path.join(root, 'src', 'arkham', 'data', 'portraitThumbs.json')
const gaps = require(path.join(root, 'src', 'arkham', 'data', 'deckDataGaps.json'))
const sets = require(path.join(root, 'src', 'arkham', 'data', 'sets.json'))

const force = process.argv.includes('--force')
const jobsIdx = process.argv.indexOf('--jobs')
const JOBS = jobsIdx > -1 ? parseInt(process.argv[jobsIdx + 1], 10) : 4

const cycleOf = (code) => {
  const n = parseInt(code.replace(/[ab]$/, ''), 10)
  const row = sets.find((s) => n >= s.min && n <= s.max)
  return row ? row.cycle : null
}

const cards = JSON.parse(fs.readFileSync(path.join(root, 'public', 'cards_en.json'), 'utf8'))
const list = (Array.isArray(cards) ? cards : cards.cards).filter(
  (c) => c.type_code === 'investigator' && !gaps[c.code] && !c.code.startsWith(':'),
)

fs.mkdirSync(outDir, { recursive: true })
const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'thumbs-'))

function fetch(url, dest) {
  execFileSync('curl', ['-sf', '--retry', '2', '-o', dest, url], { stdio: 'pipe' })
}

function encode(src, dest, width, crop, budget) {
  const vf = crop ? `crop=iw*0.46:ih*0.86:iw*0.04:ih*0.07,scale=${width}:-2` : `scale=${width}:-2`
  /* r9 §3.4 byte budget: a few busy portraits need a higher crf at 480w. */
  for (const crf of [40, 46, 50, 54]) {
    execFileSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        src,
        '-vf',
        vf,
        '-c:v',
        'libaom-av1',
        '-crf',
        String(crf),
        '-cpu-used',
        '6',
        '-still-picture',
        '1',
        '-pix_fmt',
        'yuv420p',
        dest,
      ],
      { stdio: 'pipe' },
    )
    if (!budget || fs.statSync(dest).size <= budget) return
  }
}

const manifest =
  fs.existsSync(manifestPath) && !force ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {}

let done = 0
let skipped = 0
const queue = [...list]
const sizes = { 240: [], 480: [] }

function work() {
  while (queue.length > 0) {
    const card = queue.shift()
    const code = card.code
    const cycle = cycleOf(code)
    const face = cycle === 90 || (cycle === 80 && /^980\d\d$/.test(code))
    const kind = face ? 'face' : 'portrait'
    const f240 = path.join(outDir, `${code}-240.avif`)
    const f480 = path.join(outDir, `${code}-480.avif`)
    if (!force && fs.existsSync(f240) && fs.existsSync(f480) && manifest[code] === kind) {
      skipped += 1
      sizes[240].push(fs.statSync(f240).size)
      sizes[480].push(fs.statSync(f480).size)
      continue
    }
    const master = path.join(tmp, `${code}.${face ? 'avif' : 'jpg'}`)
    try {
      fetch(`${CDN}/${face ? 'cards' : 'portraits'}/${code}.${face ? 'avif' : 'jpg'}`, master)
      encode(master, f240, 240, face, 18 * 1024)
      encode(master, f480, 480, face, 28 * 1024)
      manifest[code] = kind
      done += 1
      sizes[240].push(fs.statSync(f240).size)
      sizes[480].push(fs.statSync(f480).size)
      console.log(`${code} (${kind}) 240=${fs.statSync(f240).size}B 480=${fs.statSync(f480).size}B`)
    } catch (err) {
      console.error(`${code}: FAILED ${String(err.message).slice(0, 160)}`)
    } finally {
      if (fs.existsSync(master)) fs.unlinkSync(master)
    }
  }
}

/* Sequential on purpose: ffmpeg already threads internally; JOBS is kept as
 * a knob for future parallel masters fetch, not a promise of concurrency. */
void JOBS
work()

fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0
}
const sum = (a) => a.reduce((x, y) => x + y, 0)
console.log(
  `thumbs: ${done} generated, ${skipped} cached, ${Object.keys(manifest)} codes; ` +
    `240w mean=${Math.round(sum(sizes[240]) / (sizes[240].length || 1))}B p95=${pct(sizes[240], 0.95)}B; ` +
    `480w mean=${Math.round(sum(sizes[480]) / (sizes[480].length || 1))}B p95=${pct(sizes[480], 0.95)}B; ` +
    `total=${(sum(sizes[240]) / 1048576).toFixed(2)}MB(240)`,
)
fs.rmSync(tmp, { recursive: true, force: true })
