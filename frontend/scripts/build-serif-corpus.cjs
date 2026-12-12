// Builds the Arkham Serif SC subset corpus (design-language.md §3.1, D5).
//
// Scans every file under src/locales/zh-cn and src/locales/zh and collects
// each distinct non-ASCII character the Chinese locales actually use. The
// result is fonts-src/arkham-serif-sc-corpus.txt, one character per line so
// locale changes show up as reviewable diffs; build-fonts.sh feeds it to
// pyftsubset alongside GB2312 level-1 and the fixed CJK/punctuation ranges.
// Characters outside the font's coverage are ignored by pyftsubset, so
// collecting broadly is safe.
//
// Re-run after any zh locale change:
//   node scripts/build-serif-corpus.cjs

const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const localeDirs = ['src/locales/zh-cn', 'src/locales/zh']
const outFile = path.join(root, 'fonts-src', 'arkham-serif-sc-corpus.txt')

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
