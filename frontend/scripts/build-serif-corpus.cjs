// Builds the Arkham Serif SC subset corpus (design-language.md §3.1, D5/D8).
//
// Scans every file under src/locales/zh-cn and src/locales/zh and collects
// each distinct non-ASCII character the Chinese locales actually use. The
// result is fonts-src/arkham-serif-sc-corpus.txt, one character per line so
// locale changes show up as reviewable diffs.
//
// It also writes the subset text-file build-fonts.sh actually feeds to
// pyftsubset: fonts-src/arkham-serif-sc-union.txt = GB2312 level-1 (the 3755
// common hanzi, rows B0-D7) UNION the locale corpus. Keeping the union here
// rather than inline in the shell branch makes the 4227-character coverage
// (3755 + 3518 - 3046 overlap) reproducible from one script. GB2312 level-1
// is decoded with TextDecoder('gbk') — 'gb2312' is a gbk label in the Encoding
// Standard, and Node ships full ICU. Characters outside the font's coverage
// are ignored by pyftsubset, so collecting broadly is safe.
//
// Re-run after any zh locale change:
//   node scripts/build-serif-corpus.cjs

const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const localeDirs = ['src/locales/zh-cn', 'src/locales/zh']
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
    const text = fs.readFileSync(file, 'utf8')
    for (const ch of text) {
      if (ch.codePointAt(0) > 0x7f) chars.add(ch)
    }
  }
}

const sorted = [...chars].sort((a, b) => a.codePointAt(0) - b.codePointAt(0))
fs.writeFileSync(outFile, sorted.join('\n') + '\n')
console.log(
  `arkham-serif-sc corpus: ${files} locale files -> ${sorted.length} distinct non-ASCII characters -> ${path.relative(root, outFile)}`,
)

// GB2312 level-1: rows B0-D7, cells A1-FE, minus the unassigned tail of row
// D7 (level-1 ends at D7F9). Mirrors the foundation measurement exactly.
const gb2312 = new TextDecoder('gbk')
const level1 = []
for (let hi = 0xb0; hi <= 0xd7; hi++) {
  for (let lo = 0xa1; lo <= 0xfe; lo++) {
    if (hi === 0xd7 && lo > 0xf9) continue
    level1.push(gb2312.decode(Buffer.from([hi, lo])))
  }
}
const union = new Set([...level1, ...chars])
const unionSorted = [...union].sort((a, b) => a.codePointAt(0) - b.codePointAt(0))
fs.writeFileSync(unionFile, unionSorted.join('\n') + '\n')
console.log(
  `arkham-serif-sc union: GB2312 level-1 ${level1.length} + corpus ${sorted.length} -> ${unionSorted.length} distinct characters -> ${path.relative(root, unionFile)}`,
)
