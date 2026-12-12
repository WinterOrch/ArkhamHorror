/* WP5 zh proofreading audit (read-only).
 *
 * Canonical source = GitHub Kamalisk/arkhamdb-json-data translations/zh-cn
 * (sparse clone, pinned commit recorded in the output). Local TTS fan leaks
 * are a SUPPLEMENT only: nothing here adopts a translation. High-frequency
 * cross-corpus disagreements are queued in
 * translation-overrides/zh-cn-p2-needs-review.json for adjudication; the
 * override/locales PR + gates happen only after review sign-off.
 *
 * Usage: node scripts/audit-zh-terms.mjs [canonicalCloneDir] [ttsDir]
 * The emitted needs-review JSON is a generated artifact: run
 * `npx prettier --write translation-overrides/zh-cn-p2-needs-review.json`
 * after regeneration to keep the format gate clean.
 */
import fs from 'node:fs'
import path from 'node:path'

const cloneDir = process.argv[2] ?? '/home/kumiko/arkhamdb-json-data'
const ttsDir = process.argv[3] ?? '/home/kumiko/.local/state/herdr-core/default/files/t2'
const here = path.dirname(new URL(import.meta.url).pathname)
const front = path.resolve(here, '..')

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const walk = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory()
        ? walk(path.join(d, e.name))
        : e.name.endsWith('.json')
          ? [path.join(d, e.name)]
          : [],
    )

/* ---- corpora ---- */
const canonCards = walk(path.join(cloneDir, 'translations/zh-cn/pack')).flatMap((f) => {
  const j = readJson(f)
  return Array.isArray(j) ? j : (j.cards ?? [])
})
const canonTypes = readJson(path.join(cloneDir, 'translations/zh-cn/types.json'))
const canonFactions = readJson(path.join(cloneDir, 'translations/zh-cn/factions.json'))
const served = readJson(path.join(front, 'public/cards/cards_zh-cn.json'))
const servedCards = served.cards ?? served
const servedEn = readJson(path.join(front, 'public/cards/cards_en.json'))
const servedEnCards = servedEn.cards ?? servedEn
const overrides = readJson(path.join(front, 'translation-overrides/zh-cn.json'))
const uiText = walk(path.join(front, 'src/locales/zh-cn'))
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n')
const tts = readJson(path.join(ttsDir, 'zh-tts-corpus.json'))
/* numeric keys are fan-leak cards; `_meta` / `extra:*` keys are corpus
 * metadata and literal-translation notes, not cards. */
const ttsCards = Object.entries(tts)
  .filter(([code]) => /^\d+$/.test(code))
  .map(([code, c]) => ({ code, ...c }))
const guides = fs.readFileSync(path.join(ttsDir, 'zh-tts-campaign-guides.txt'), 'utf8')

const cardText = (c) =>
  [c.name, c.subname, c.text, c.back_text, c.flavor, c.back_flavor, c.traits]
    .filter(Boolean)
    .join('\n')
const canonText = canonCards.map(cardText).join('\n')
const servedText = servedCards.map(cardText).join('\n')
const overrideText = JSON.stringify(overrides)
const ttsText = ttsCards.map(cardText).join('\n')

const count = (hay, needle) => hay.split(needle).length - 1
const sources = {
  canonical: canonText,
  served: servedText,
  overrides: overrideText,
  ui: uiText,
  tts: ttsText,
  guides,
}
const tally = (zh) =>
  Object.fromEntries(Object.entries(sources).map(([k, hay]) => [k, count(hay, zh)]))
/* two 40-char context snippets per source so adjudicators can tell class /
 * type labels apart from legitimate prose (e.g. 资产 as "valuable asset"). */
const examples = (zh) =>
  Object.fromEntries(
    Object.entries(sources).map(([k, hay]) => {
      const out = []
      let i = hay.indexOf(zh)
      while (i >= 0 && out.length < 2) {
        out.push(hay.slice(Math.max(0, i - 20), i + zh.length + 20).replace(/\s+/g, ' '))
        i = hay.indexOf(zh, i + zh.length)
      }
      return [k, out]
    }),
  )

/* ---- disputed term pairs (work-order WP5): queue, never pick ---- */
const disputed = [
  { id: 'exhaust', en: 'exhaust', candidates: ['横置', '消耗'] },
  { id: 'heal', en: 'heal', candidates: ['治疗', '治愈'] },
  { id: 'horror', en: 'horror', candidates: ['恐怖', '恐惧'] },
  { id: 'asset-type', en: 'asset (card type)', candidates: ['资产', '支援'] },
]
const terms = disputed.map((d) => ({
  ...d,
  status: 'needs-review',
  candidates: d.candidates.map((zh) => ({ zh, counts: tally(zh), examples: examples(zh) })),
}))
/* D13 adjudicated the survivor class anchor to 求生者, but the canonical
 * GitHub zh-cn itself writes 生存者 in 12001 back_text (deck-options prose).
 * Queue as an override candidate; never silent-fix canonical-derived data. */
const survivorHits = servedCards
  .filter((c) => JSON.stringify(c).includes('生存者'))
  .map((c) => c.code)
terms.push({
  id: 'survivor-class-label',
  en: 'survivor (class label in card data)',
  status: 'needs-review',
  note: 'D13 anchor = 求生者 (adjudicated). faction_name labels already comply; canonical zh-cn deviates in 12001.back_text only. Override candidate pending sign-off.',
  servedDeviations: survivorHits,
  candidates: ['求生者', '生存者'].map((zh) => ({ zh, counts: tally(zh), examples: examples(zh) })),
})

/* ---- consistency verification (work-order: already-aligned terms) ---- */
const typeZh = Object.fromEntries(
  (Array.isArray(canonTypes)
    ? canonTypes
    : Object.entries(canonTypes).map(([code, name]) => ({ code, name }))
  ).map((t) => [t.code, t.name]),
)
const factionZh = Object.fromEntries(
  (Array.isArray(canonFactions)
    ? canonFactions
    : Object.entries(canonFactions).map(([code, name]) => ({ code, name }))
  ).map((t) => [t.code, t.name]),
)
const consistency = []
const check = (term, expected, hay = { canonical: canonText, served: servedText, ui: uiText }) => {
  const observed = Object.fromEntries(Object.entries(hay).map(([k, v]) => [k, count(v, expected)]))
  consistency.push({ term, expected, observed, ok: Object.values(observed).every((n) => n > 0) })
}
for (const [code, zh] of Object.entries(factionZh)) check(`faction:${code}`, zh)
for (const [code, zh] of Object.entries(typeZh)) check(`type:${code}`, zh)
check('weakness', '弱点')
for (const zh of ['意志', '知识', '战斗', '敏捷']) check(`skill:${zh}`, zh)
check('deck', '牌组')
check('library', '牌库')
check('act', '场景')
check('agenda', '密谋')
/* D13 anchor at LABEL level: faction_name values, builder UI and overrides
 * must read 求生者; prose occurrences (幸存者/生存者 as "survivor person")
 * are legitimate Chinese and are reported via the term queue instead. */
const factionLabels = [...new Set(servedCards.map((c) => c.faction_name).filter(Boolean))]
const builderUi = fs.readFileSync(path.join(front, 'src/locales/zh-cn/deckBuilder.ts'), 'utf8')
consistency.push({
  term: 'D13 survivor anchor (labels)',
  expected: '求生者',
  observed: {
    servedFactionLabels: factionLabels.filter((f) => /survivor|求生|生存/.test(f)),
    builderUi_生存者: count(builderUi, '生存者'),
    overrides_生存者: count(overrideText, '生存者'),
  },
  ok:
    factionLabels.includes('求生者') &&
    !factionLabels.includes('生存者') &&
    count(builderUi, '生存者') === 0 &&
    count(overrideText, '生存者') === 0,
})

/* ---- TTS fan-leak join proposals (supplement only, needs-review) ---- */
const ttsJoins = ttsCards.map((c) => {
  const matches = servedEnCards.filter(
    (e) => (e.real_name ?? e.name ?? '').toLowerCase() === (c.enName ?? '').toLowerCase(),
  )
  const inStarter = matches.filter((e) => (e.pack_name ?? '') === (c.starterDeck ?? ''))
  const pick = inStarter[0] ?? matches[0] ?? null
  return {
    ttsCode: c.code,
    enName: c.enName,
    enNameConfidence: c.enNameConfidence ?? null,
    starterDeck: c.starterDeck ?? null,
    collectorNumber: c.collectorNumber ?? null,
    proposedCode: pick ? pick.code : null,
    proposedPack: pick ? pick.pack_name : null,
    matchCount: matches.length,
    starterMatch: inStarter.length > 0,
    /* collectorNumber cannot be verified locally: cards_en carries no
     * position field; adjudication must check against ArkhamDB directly. */
    basis: pick
      ? `enName exact match (${matches.length})${inStarter.length ? ' + starterDeck pack match' : ''}; collectorNumber unverified locally`
      : 'no enName match in served cards_en -- suspected cut/unreleased card',
    status: 'needs-review',
  }
})
const suspectedCut = ttsJoins.filter((j) => !j.proposedCode)

/* ---- output ---- */
const canonicalRef =
  'Kamalisk/arkhamdb-json-data translations/zh-cn (sparse clone; pin commit before any import)'
const out = {
  generatedAt: new Date().toISOString(),
  canonicalRef,
  policy:
    'No silent direction pick across corpora. Adjudicate each term, then override/locales PR + full gates. Fan-leak (TTS) translations are never bulk-adopted.',
  corpusSizes: {
    canonicalCards: canonCards.length,
    servedCards: servedCards.length,
    ttsCards: ttsCards.length,
    guideChars: guides.length,
  },
  terms,
  consistency,
  ttsJoins,
  suspectedCut: suspectedCut.map((j) => ({
    ttsCode: j.ttsCode,
    enName: j.enName,
    starterDeck: j.starterDeck,
  })),
}
const outFile = path.join(front, 'translation-overrides/zh-cn-p2-needs-review.json')
fs.writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n')
console.log('wrote', outFile)
console.log('corpus sizes', JSON.stringify(out.corpusSizes))
for (const t of terms)
  console.log(
    t.id,
    t.candidates
      .map(
        (c) =>
          `${c.zh}:${Object.entries(c.counts)
            .map(([k, v]) => `${k}=${v}`)
            .join(',')}`,
      )
      .join(' | '),
  )
console.log(
  'consistency failures:',
  consistency.filter((c) => !c.ok).map((c) => c.term),
)
console.log(
  'tts joins:',
  ttsJoins.length,
  'proposed:',
  ttsJoins.filter((j) => j.proposedCode).length,
  'suspectedCut:',
  suspectedCut.length,
)
