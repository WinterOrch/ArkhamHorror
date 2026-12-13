/* WP10 item 1 (r8 §5.2 C1 / T1): the slim factory gate. Every investigator
 * record keeps its six stats; the deck_options gap set equals the declared
 * upstream table exactly; KEEP_FIELDS retains the deckbuilding groups. A
 * regression in any of these fails the prebuild (and the Docker build). */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { KEEP_FIELDS, slimCards, assertCoverage, STAT_FIELDS } = require('../scripts/slim-cards.cjs')
const gaps = require('../src/arkham/data/deckDataGaps.json')

const full = JSON.parse(readFileSync(new URL('../public/cards_en.json', import.meta.url), 'utf8'))
const cards = Array.isArray(full) ? full : full.cards

test('slim keeps every investigator stat and the deckbuilding field groups', () => {
  const slim = slimCards(cards)
  const investigators = slim.filter((c) => c.type_code === 'investigator')
  assert.ok(investigators.length >= 100)
  for (const c of investigators) {
    for (const k of STAT_FIELDS) {
      assert.equal(typeof c[k], 'number', `${c.code} missing ${k}`)
    }
  }
  for (const field of ['deck_options', 'deck_requirements', 'restrictions', ...STAT_FIELDS]) {
    assert.ok(KEEP_FIELDS.includes(field), `KEEP_FIELDS dropped ${field}`)
  }
})

test('the deck_options gap set equals the declared upstream table exactly', () => {
  const slim = slimCards(cards)
  const missing = slim
    .filter((c) => c.type_code === 'investigator' && !c.deck_options)
    .map((c) => c.code)
    .sort()
  assert.deepEqual(missing, Object.keys(gaps).sort())
  const coverage = assertCoverage(slim, 'cards_en.json')
  assert.equal(coverage.gaps, missing.length)
})

test('the gate rejects a dropped stat, an undeclared gap and a stale declaration', () => {
  const slim = slimCards(cards)
  const inv = slim.find((c) => c.type_code === 'investigator' && c.deck_options)
  const noStat = slim.map((c) => (c === inv ? { ...c, health: undefined } : c))
  assert.throws(() => assertCoverage(noStat, 'fixture'), /missing stats/)

  const undeclared = slim.map((c) => (c === inv ? { ...c, deck_options: undefined } : c))
  assert.throws(() => assertCoverage(undeclared, 'fixture'), /undeclared upstream/)

  const stale = slim.map((c) =>
    c.code === Object.keys(gaps)[0] ? { ...c, deck_options: [{ faction: ['neutral'] }] } : c,
  )
  assert.throws(() => assertCoverage(stale, 'fixture'), /stale gap declaration/)
})

test('every declared gap pins evidence and a buildability verdict', () => {
  for (const [code, gap] of Object.entries(gaps)) {
    assert.ok(gap.source && gap.source.length > 10, `${code} needs an evidence pin`)
    assert.equal(typeof gap.buildable, 'boolean', `${code} needs a verdict`)
    assert.ok(['bonded-face', 'unbuildable', 'options-missing'].includes(gap.kind))
  }
  /* Hank's bonded faces borrow the owner's portrait (CDN has none for them). */
  assert.equal(gaps['10016a'].portraitAlias, '10015')
  assert.equal(gaps['10016b'].portraitAlias, '10015')
})
