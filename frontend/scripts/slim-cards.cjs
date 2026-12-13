// Reads frontend/public/cards_*.json (the full ArkhamDB exports) and writes
// trimmed copies to frontend/public/cards/cards_*.json containing only the
// fields the frontend actually consumes (see ArkhamDBCard in
// src/stores/dbCards.ts). Each output is also pre-compressed to .gz (served by
// gzip_static) and .br (served by the Accept-Encoding check in prod.nginxconf).
//
// Run after refreshing the source card files:
//   npm run slim-cards
//
// `slimCards` is also used by the dev server (see vite.config.js), which slims
// on demand so `vite dev` does not need this to have been run first.

const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const { isCardDataFilename } = require('./card-data-files.cjs')
const { brotliSync } = require('./precompress.cjs')

const KEEP_FIELDS = [
  'code',
  'name',
  'xp',
  'subname',
  'traits',
  'text',
  'back_name',
  'back_traits',
  'back_text',
  'customization_text',
  'flavor',
  'back_flavor',
  'faction_name',
  'faction2_name',
  'faction3_name',
  'faction_code',
  'type_name',
  'pack_name',
  'real_name',
  'real_traits',
  'real_text',
  'type_code',
  'subtype_code',
  'is_unique',
  'double_sided',
  'encounter_code',
  'deck_requirements',
  // Deckbuilding fields (deckbuilder G3): class/level options, copy limits,
  // pack identity, and per-card restrictions/slots.
  'deck_options',
  'deck_limit',
  'pack_code',
  'quantity',
  'exceptional',
  'myriad',
  'permanent',
  'restrictions',
  'slot',
  'real_slot',
  // Investigator stats for the deckbuilder's left panel (skill pips, health,
  // sanity). Only investigator records carry them.
  'skill_willpower',
  'skill_intellect',
  'skill_combat',
  'skill_agility',
  'health',
  'sanity',
]

function slimCards(cards) {
  return cards.map((c) => {
    const o = {}
    for (const k of KEEP_FIELDS) if (c[k] !== undefined) o[k] = c[k]
    return o
  })
}

/* WP10 factory gate (r8 §5.2 C1): bad data cannot ship. Every investigator
 * record must carry the six stats; the set lacking deck_options must equal the
 * declared upstream-gap table EXACTLY (shared with src/arkham/deckDataSupplements.ts
 * via data/deckDataGaps.json) -- an undeclared gap or a stale entry fails the
 * prebuild, which fails the Docker build. No options are invented here (C2). */
const DECK_DATA_GAPS = require('../src/arkham/data/deckDataGaps.json')
const STAT_FIELDS = [
  'skill_willpower',
  'skill_intellect',
  'skill_combat',
  'skill_agility',
  'health',
  'sanity',
]

function assertCoverage(slim, label) {
  const investigators = slim.filter((c) => c.type_code === 'investigator')
  const missingStats = investigators.filter((c) =>
    STAT_FIELDS.some((k) => typeof c[k] !== 'number' || !Number.isFinite(c[k])),
  )
  if (missingStats.length > 0) {
    throw new Error(
      `${label}: ${missingStats.length} investigator(s) missing stats: ` +
        missingStats.map((c) => c.code).join(', '),
    )
  }
  const missingOptions = investigators.filter((c) => !c.deck_options).map((c) => c.code)
  const undeclared = missingOptions.filter((code) => !DECK_DATA_GAPS[code])
  if (undeclared.length > 0) {
    throw new Error(
      `${label}: undeclared upstream deck_options gap(s): ${undeclared.join(', ')} ` +
        '(declare them in src/arkham/data/deckDataGaps.json with evidence)',
    )
  }
  const stale = Object.keys(DECK_DATA_GAPS).filter((code) => !missingOptions.includes(code))
  if (stale.length > 0) {
    throw new Error(
      `${label}: stale gap declaration(s) now covered upstream: ${stale.join(', ')}`,
    )
  }
  for (const field of ['deck_options', 'deck_requirements', 'restrictions', ...STAT_FIELDS]) {
    if (!KEEP_FIELDS.includes(field)) {
      throw new Error(`${label}: KEEP_FIELDS dropped ${field}`)
    }
  }
  return { investigators: investigators.length, gaps: missingOptions.length }
}

module.exports = { KEEP_FIELDS, slimCards, assertCoverage, STAT_FIELDS }

if (require.main !== module) return

const publicDir = path.join(__dirname, '..', 'public')
const outDir = path.join(publicDir, 'cards')

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

const sources = fs
  .readdirSync(publicDir)
  .filter(isCardDataFilename)

if (sources.length === 0) {
  console.error('No cards_*.json source files found in', publicDir)
  process.exit(1)
}

let totalIn = 0
let totalOut = 0
let totalGz = 0
let totalBr = 0

for (const file of sources) {
  const src = path.join(publicDir, file)
  const raw = fs.readFileSync(src, 'utf8').trim()
  if (!raw) {
    console.log(`${file}: empty source, skipping`)
    continue
  }
  const slim = slimCards(JSON.parse(raw))
  const coverage = assertCoverage(slim, file)
  console.log(
    `${file}: coverage OK (${coverage.investigators} investigators, ` +
      `${coverage.gaps} declared upstream gaps)`,
  )
  const json = JSON.stringify(slim)
  const dst = path.join(outDir, file)
  fs.writeFileSync(dst, json)
  const gz = zlib.gzipSync(json, { level: 9 })
  fs.writeFileSync(dst + '.gz', gz)
  const br = brotliSync(json)
  fs.writeFileSync(dst + '.br', br)

  const inSize = fs.statSync(src).size
  totalIn += inSize
  totalOut += json.length
  totalGz += gz.length
  totalBr += br.length

  const pct = ((gz.length / inSize) * 100).toFixed(1)
  const brPct = ((br.length / gz.length) * 100).toFixed(1)
  console.log(
    `${file}: ${inSize} -> ${json.length} bytes (slim), ${gz.length} bytes (gz, ${pct}% of original), ${br.length} bytes (br, ${brPct}% of gz)`,
  )
}

console.log(
  `\nTotal: ${totalIn} -> ${totalOut} bytes (slim), ${totalGz} bytes (gz), ${totalBr} bytes (br)`,
)
