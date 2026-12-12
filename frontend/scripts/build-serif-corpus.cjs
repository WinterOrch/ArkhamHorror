// Builds the Arkham Serif SC subset corpus (design-language.md §3.1, D5/D8;
// card-data scope decision D12, docs/deckbuilder-design/README.md).
//
// Scans every file under src/locales/zh-cn and src/locales/zh, plus the
// investigator name/subname/traits fields of the runtime card data
// (public/cards_zh-cn.json + public/cards_zh.json, type_code "investigator"),
// and collects each distinct non-ASCII character those sources actually use.
// The result is fonts-src/arkham-serif-sc-corpus.txt, one character per line
// so source changes show up as reviewable diffs.
//
// D12 (Phase 7): the adopted card-data scope is investigator names only —
// exactly the card-data text the builder renders on bundled-serif surfaces
// (the nameplate, via localizedInvestigatorName). Card-name rows and reading
// body stay on the UI stack. Extending serif scope to them requires
// re-measuring the full scopes AND renegotiating the D8 budget: at Phase 7
// both overran the 1,228,800 B/weight gate (S_names = all card
// name/subname/traits: 1,385,444/1,464,176 B; S_full = + rules/flavor text:
// 1,500,560/1,589,284 B; S_full also carries U+200B, which the source OTF
// does not cover). Do not pre-build for that expansion.
//
// It also writes the subset text-file build-fonts.sh actually feeds to
// pyftsubset: fonts-src/arkham-serif-sc-union.txt = GB2312 level-1 (the 3755
// common hanzi, rows B0-D7) UNION the corpus. Keeping the union here rather
// than inline in the shell branch makes the 4341-character coverage
// (3755 + 3635 - 3049 overlap; corpus 3635 = 3519 locale + 486 investigator
// - 370 shared) reproducible from one script. GB2312 level-1 is decoded with TextDecoder('gbk') — 'gb2312' is a
// gbk label in the Encoding Standard, and Node ships full ICU. Characters
// outside the font's coverage are ignored by pyftsubset, so collecting
// broadly is safe.
//
// Re-run after any zh locale change OR any change to the investigator names
// in the card data (the R2 doctrine now covers both sources):
//   node scripts/build-serif-corpus.cjs
// scripts/check-serif-coherence.cjs asserts the committed files match a fresh
// scan, so a stale corpus fails the font build.

const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const localeDirs = ['src/locales/zh-cn', 'src/locales/zh']
// The committed card-data exports; the runtime fetches the slim copies under
// public/cards/ (prebuild), which keep these fields (slim-cards KEEP_FIELDS).
const cardDataFiles = ['public/cards_zh-cn.json', 'public/cards_zh.json']
const investigatorNameFields = ['name', 'subname', 'traits']
const outFile = path.join(root, 'fonts-src', 'arkham-serif-sc-corpus.txt')
const unionFile = path.join(root, 'fonts-src', 'arkham-serif-sc-union.txt')

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

function collectNonAscii(text, chars) {
  for (const ch of text) {
    if (ch.codePointAt(0) > 0x7f) chars.add(ch)
  }
}

function scanLocales() {
  const chars = new Set()
  let files = 0
  for (const rel of localeDirs) {
    const dir = path.join(root, rel)
    if (!fs.existsSync(dir)) {
      console.error(`missing locale dir: ${rel}`)
      process.exit(1)
    }
    for (const file of walk(dir, [])) {
      files++
      collectNonAscii(fs.readFileSync(file, 'utf8'), chars)
    }
  }
  return { chars, files }
}

function scanInvestigatorNames() {
  const chars = new Set()
  let investigators = 0
  for (const rel of cardDataFiles) {
    const file = path.join(root, rel)
    if (!fs.existsSync(file)) {
      console.error(`missing card data: ${rel}`)
      process.exit(1)
    }
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    for (const card of data) {
      if (card.type_code !== 'investigator') continue
      investigators++
      for (const field of investigatorNameFields) {
        if (typeof card[field] === 'string') collectNonAscii(card[field], chars)
      }
    }
  }
  return { chars, investigators }
}

// GB2312 level-1: rows B0-D7, cells A1-FE, minus the unassigned tail of row
// D7 (level-1 ends at D7F9). Mirrors the foundation measurement exactly.
function gb2312Level1() {
  const gb2312 = new TextDecoder('gbk')
  const level1 = []
  for (let hi = 0xb0; hi <= 0xd7; hi++) {
    for (let lo = 0xa1; lo <= 0xfe; lo++) {
      if (hi === 0xd7 && lo > 0xf9) continue
      level1.push(gb2312.decode(Buffer.from([hi, lo])))
    }
  }
  return level1
}

const sortedChars = (set) => [...set].sort((a, b) => a.codePointAt(0) - b.codePointAt(0))
const serialize = (chars) => chars.join('\n') + '\n'

/* The whole scan, exposed so check-serif-coherence.cjs can recompute the
 * committed files without duplicating the scope definition. */
function buildCorpus() {
  const locales = scanLocales()
  const investigators = scanInvestigatorNames()
  const level1 = gb2312Level1()
  const corpus = new Set([...locales.chars, ...investigators.chars])
  const union = new Set([...level1, ...corpus])
  return {
    level1,
    localeChars: locales.chars,
    localeFiles: locales.files,
    investigatorChars: investigators.chars,
    investigatorRecords: investigators.investigators,
    corpus: sortedChars(corpus),
    union: sortedChars(union),
  }
}

function main() {
  const scan = buildCorpus()
  fs.writeFileSync(outFile, serialize(scan.corpus))
  fs.writeFileSync(unionFile, serialize(scan.union))
  const overlap = scan.level1.length + scan.corpus.length - scan.union.length
  console.log(
    `arkham-serif-sc corpus: ${scan.localeFiles} locale files (${scan.localeChars.size} chars) + ` +
      `${scan.investigatorRecords} investigator records (${scan.investigatorChars.size} chars) -> ` +
      `${scan.corpus.length} distinct non-ASCII characters -> ${path.relative(root, outFile)}`,
  )
  console.log(
    `arkham-serif-sc union: GB2312 level-1 ${scan.level1.length} + corpus ${scan.corpus.length} - ` +
      `${overlap} overlap -> ${scan.union.length} distinct characters -> ${path.relative(root, unionFile)}`,
  )
}

if (require.main === module) main()

module.exports = { buildCorpus, serialize, outFile, unionFile }
