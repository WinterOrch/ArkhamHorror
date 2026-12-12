// Machine gate for the Arkham Serif SC coverage seams (F-05/S1-S4, Phase 6
// adversarial review). Asserts the four artifacts stay coherent:
//
//   (a) a fresh corpus scan (build-serif-corpus.cjs, the D12 adopted scope)
//       reproduces the committed corpus/union files byte-for-byte;
//   (b) every corpus character is inside some declared unicode-range in
//       fonts.css, EXCEPT the rationale-documented exemptions in
//       fonts-src/serif-range-exemptions.txt (intentional per-glyph fallback
//       to the system serif — Greek codename letters, suits, arrows, Latin-1
//       punctuation/accents). Exemptions must be current (in the corpus,
//       outside the ranges), and any runtime nameplate character outside the
//       ranges must be exempted — no silent drift;
//   (c) each CJK face's cmap covers 100% of the corpus AND of the adopted
//       runtime scope (investigator name/subname/traits) characters that fall
//       in the declared ranges; each latin face's cmap covers U+0020-007E.
//
// Wired as `npm run check:serif-coherence` and called by build-fonts.sh's
// serif branch (it reads the shipped woff2, so it also guards a fresh clone
// that has not fetched the OTF sources). Requires fonttools[woff] on the
// pyftsubset interpreter to read woff2 cmaps.

const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const { buildCorpus, serialize, outFile, unionFile } = require('./build-serif-corpus.cjs')

const root = path.join(__dirname, '..')
const fontsCssPath = path.join(root, 'src/styles/fonts.css')
const exemptionsPath = path.join(root, 'fonts-src/serif-range-exemptions.txt')
const cardDataFiles = ['public/cards_zh-cn.json', 'public/cards_zh.json']

const failures = []
const fail = (msg) => failures.push(msg)
const hex = (cp) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`
const show = (cps) => cps.map((cp) => `${String.fromCodePoint(cp)} ${hex(cp)}`).join(' ')

// ── (a) recomputed corpus == committed files ────────────────────────────────
const scan = buildCorpus()
for (const [label, file, chars] of [
  ['corpus', outFile, scan.corpus],
  ['union', unionFile, scan.union],
]) {
  const committed = fs.readFileSync(file, 'utf8')
  if (committed !== serialize(chars)) {
    fail(`(a) committed ${label} is stale (${path.relative(root, file)}) — run: node scripts/build-serif-corpus.cjs`)
  }
}
const corpusCps = scan.corpus.map((c) => c.codePointAt(0))

// ── declared unicode-ranges from fonts.css ──────────────────────────────────
const css = fs.readFileSync(fontsCssPath, 'utf8')
const faceRe = /@font-face\s*{[^}]*}/g
const faces = []
for (const block of css.match(faceRe) ?? []) {
  if (!/font-family:\s*"Arkham Serif SC"/.test(block)) continue
  const url = block.match(/url\("([^"]+)"\)/)?.[1]
  const weight = block.match(/font-weight:\s*(\d+)/)?.[1]
  const rangeText = block.match(/unicode-range:\s*([^;]+);/)?.[1] ?? ''
  const ranges = []
  for (const m of rangeText.matchAll(/U\+([0-9A-Fa-f]{4,6})(?:-([0-9A-Fa-f]{4,6}))?/g)) {
    const lo = parseInt(m[1], 16)
    ranges.push([lo, m[2] ? parseInt(m[2], 16) : lo])
  }
  if (!url || !weight || ranges.length === 0) {
    fail(`fonts.css: malformed Arkham Serif SC @font-face (url/weight/unicode-range missing)`)
    continue
  }
  const isLatin = ranges.some(([lo, hi]) => lo <= 0x20 && hi >= 0x7e)
  faces.push({
    kind: isLatin ? 'latin' : 'cjk',
    weight,
    file: path.resolve(path.dirname(fontsCssPath), url),
    ranges,
  })
}
for (const kind of ['cjk', 'latin']) {
  const weights = faces.filter((f) => f.kind === kind).map((f) => f.weight).sort()
  if (weights.join(',') !== '400,700') {
    fail(`fonts.css: expected ${kind} faces at weights 400,700; found [${weights.join(',')}]`)
  }
}
const allRanges = faces.flatMap((f) => f.ranges)
const inRanges = (cp) => allRanges.some(([lo, hi]) => cp >= lo && cp <= hi)

// ── (b) exemptions: current, documented, and covering every out-of-range char ─
const exempt = new Map() // cp -> rationale
const exemptionLines = fs.readFileSync(exemptionsPath, 'utf8').split('\n')
for (const line of exemptionLines) {
  if (!line || line.startsWith('#')) continue
  const parts = line.split('\t')
  const m = parts[0]?.match(/^U\+([0-9A-Fa-f]{4,6})$/)
  if (!m || parts.length < 3 || !parts[2].trim()) {
    fail(`serif-range-exemptions.txt: malformed line (want U+XXXX<TAB>char<TAB>rationale): ${line}`)
    continue
  }
  const cp = parseInt(m[1], 16)
  if (parts[1] !== String.fromCodePoint(cp)) {
    fail(`serif-range-exemptions.txt: ${parts[0]} char column does not match the codepoint`)
  }
  exempt.set(cp, parts[2])
}
const corpusSet = new Set(corpusCps)
for (const cp of exempt.keys()) {
  if (!corpusSet.has(cp)) fail(`(b) stale exemption ${hex(cp)}: not in the corpus`)
  if (inRanges(cp)) fail(`(b) stale exemption ${hex(cp)}: now inside a declared range`)
}
const uncovered = corpusCps.filter((cp) => !inRanges(cp) && !exempt.has(cp))
if (uncovered.length) {
  fail(`(b) ${uncovered.length} corpus chars outside every declared range and not exempted: ${show(uncovered)}`)
}

// The runtime serif text: investigator nameplates (name + subname), the only
// card-data text on bundled-serif surfaces (D12). Any of its chars outside
// the ranges must be a documented exemption (·/é doctrine), never a surprise.
const nameplateCps = new Set()
for (const rel of cardDataFiles) {
  const data = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'))
  for (const card of data) {
    if (card.type_code !== 'investigator') continue
    for (const field of ['name', 'subname']) {
      if (typeof card[field] !== 'string') continue
      for (const ch of card[field]) nameplateCps.add(ch.codePointAt(0))
    }
  }
}
const nameplateDrift = [...nameplateCps].filter((cp) => cp > 0x7f && !inRanges(cp) && !exempt.has(cp))
if (nameplateDrift.length) {
  fail(`(b) runtime nameplate chars outside the ranges without an exemption: ${show(nameplateDrift)}`)
}

// ── (c) cmap coverage of the shipped faces ──────────────────────────────────
let py
try {
  const bin = execFileSync('bash', ['-c', 'command -v pyftsubset'], { encoding: 'utf8' }).trim()
  py = fs.readFileSync(bin, 'utf8').split('\n')[0].replace(/^#!\s*/, '').trim()
} catch {
  fail('(c) pyftsubset not found — pip install \'fonttools[woff]\' (needed to read woff2 cmaps)')
}
if (py) {
  const pyCode = `
import sys, json
from fontTools.ttLib import TTFont
out = {}
for p in sys.argv[1:]:
    out[p] = sorted(TTFont(p).getBestCmap().keys())
print(json.dumps(out))
`
  let cmaps
  try {
    const files = faces.map((f) => f.file)
    cmaps = JSON.parse(execFileSync(py, ['-c', pyCode, ...files], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
  } catch (err) {
    fail(`(c) cannot read woff2 cmaps: ${err.message}`)
  }
  if (cmaps) {
    const adoptedInRanges = [...scan.investigatorChars]
      .map((c) => c.codePointAt(0))
      .filter(inRanges)
    for (const face of faces) {
      const cmap = new Set(cmaps[face.file] ?? [])
      const label = `${path.basename(face.file)} (${face.kind} ${face.weight})`
      if (face.kind === 'cjk') {
        const missCorpus = corpusCps.filter((cp) => !cmap.has(cp))
        if (missCorpus.length) fail(`(c) ${label}: cmap misses ${missCorpus.length}/${corpusCps.length} corpus chars: ${show(missCorpus)}`)
        const missRuntime = adoptedInRanges.filter((cp) => !cmap.has(cp))
        if (missRuntime.length) fail(`(c) ${label}: cmap misses ${missRuntime.length} adopted runtime-scope chars in range: ${show(missRuntime)}`)
      } else {
        const ascii = []
        for (let cp = 0x20; cp <= 0x7e; cp++) ascii.push(cp)
        const missAscii = ascii.filter((cp) => !cmap.has(cp))
        if (missAscii.length) fail(`(c) ${label}: cmap misses ${missAscii.length}/95 U+0020-007E chars: ${show(missAscii)}`)
      }
    }
  }
}

if (failures.length) {
  console.error(`serif coherence: ${failures.length} failure(s)`)
  for (const f of failures) console.error(`  ${f}`)
  process.exit(1)
}
const cjkCount = faces.filter((f) => f.kind === 'cjk').length
const latinCount = faces.filter((f) => f.kind === 'latin').length
console.log(
  `serif coherence OK: corpus ${scan.corpus.length} == committed; union ${scan.union.length} == committed; ` +
    `${exempt.size} documented range exemptions; ${cjkCount} CJK + ${latinCount} latin faces cover corpus + runtime scope`,
)
