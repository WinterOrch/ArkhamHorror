// Seeds src/arkham/data/recommended-decks.json (decision D3: community
// top-liked ArkhamDB decks, one-click load into the deckbuilder) from the
// cached fixtures in harness/fixtures/decks/. Reads only the cache — never
// scrapes the network itself.
//
// Refresh (cadence: each cycle release, D3):
//   ./harness/scripts/scrape-arkhamdb.sh          # overall top-liked page
//   node scripts/seed-recommended-decks.cjs
//
// Per-investigator refresh: the scrape script takes any decklist page URL as
// its first argument, so an investigator-filtered likes page works the same
// way:
//   ./harness/scripts/scrape-arkhamdb.sh "https://arkhamdb.com/decklists?sort=likes&investigator=<code>"
// D3 left the live filter URL form to be confirmed at refresh time — verify
// it against the site before relying on it; filtering the overall top-liked
// cache by investigator_code (what this script does) needs no new URL form.
//
// Entry shape (D3): investigator code -> [{name, sourceUrl, seededAt}].
// sourceUrl is the public decklist page, shown in the UI as attribution.

const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const fixturesDir = path.join(root, 'harness', 'fixtures', 'decks')
const outFile = path.join(root, 'src', 'arkham', 'data', 'recommended-decks.json')

const files = fs.readdirSync(fixturesDir).filter((f) => f.endsWith('.json'))
if (files.length === 0) {
  console.error(`no deck fixtures in ${fixturesDir} — run harness/scripts/scrape-arkhamdb.sh first`)
  process.exit(1)
}

const seededAt = new Date().toISOString()
const byInvestigator = new Map()
let skipped = 0

for (const file of files) {
  const deck = JSON.parse(fs.readFileSync(path.join(fixturesDir, file), 'utf8'))
  if (!deck.investigator_code || !deck.name || deck.id === undefined) {
    console.warn(`skipping ${file}: missing investigator_code/name/id`)
    skipped++
    continue
  }
  const entries = byInvestigator.get(deck.investigator_code) ?? []
  entries.push({ id: deck.id, name: deck.name })
  byInvestigator.set(deck.investigator_code, entries)
}

/* WP4-S5: re-seeding refreshes names/dates but must not drop the curated zh
 * aliases keyed by sourceUrl. */
const priorZh = new Map()
if (fs.existsSync(outFile)) {
  const prior = JSON.parse(fs.readFileSync(outFile, 'utf8'))
  for (const list of Object.values(prior))
    for (const e of list) if (e.nameZh) priorZh.set(e.sourceUrl, e.nameZh)
}

const catalog = {}
for (const code of [...byInvestigator.keys()].sort()) {
  catalog[code] = byInvestigator
    .get(code)
    .sort((a, b) => a.id - b.id)
    .map(({ id, name }) => {
      const sourceUrl = `https://arkhamdb.com/decklist/view/${id}`
      const nameZh = priorZh.get(sourceUrl)
      return { name, ...(nameZh ? { nameZh } : {}), sourceUrl, seededAt }
    })
}

fs.writeFileSync(outFile, JSON.stringify(catalog, null, 2) + '\n')
console.log(
  `recommended-decks: ${files.length - skipped} decks over ${Object.keys(catalog).length} investigators -> ${path.relative(root, outFile)} (seededAt ${seededAt})`,
)
