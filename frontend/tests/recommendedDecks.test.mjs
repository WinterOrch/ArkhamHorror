import assert from 'node:assert/strict'
import fs from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { createServer } from 'vite'

// The catalog (D3) must mirror the cached ArkhamDB fixtures exactly: one
// entry per fixture deck, keyed by investigator_code, attributed by the
// public decklist URL.

const root = resolve('.')
const catalog = JSON.parse(
  fs.readFileSync(resolve(root, 'src/arkham/data/recommended-decks.json'), 'utf8'),
)
const fixturesDir = resolve(root, 'harness/fixtures/decks')
const fixtures = fs
  .readdirSync(fixturesDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(resolve(fixturesDir, f), 'utf8')))

test('recommended-decks catalog covers every fixture deck with attribution', () => {
  const entries = Object.values(catalog).flat()
  assert.equal(entries.length, fixtures.length)
  for (const deck of fixtures) {
    const list = catalog[deck.investigator_code]
    assert.ok(Array.isArray(list), `no entries for ${deck.investigator_code}`)
    const entry = list.find((e) => e.sourceUrl === `https://arkhamdb.com/decklist/view/${deck.id}`)
    assert.ok(entry, `fixture ${deck.id} missing from catalog`)
    assert.equal(entry.name, deck.name)
    assert.ok(!Number.isNaN(Date.parse(entry.seededAt)), 'seededAt must be a date')
  }
})

test('recommendedDecksFor answers per investigator and empty when uncovered', async (t) => {
  const server = await createServer({
    root,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  t.after(() => server.close())
  const { recommendedDecksFor } = await server.ssrLoadModule('/src/arkham/recommendedDecks.ts')
  const roland = recommendedDecksFor('01001')
  assert.ok(roland.length > 0)
  for (const entry of roland) {
    assert.match(entry.sourceUrl, /^https:\/\/arkhamdb\.com\/decklist\/view\/\d+$/)
  }
  assert.deepEqual(recommendedDecksFor('99999'), [])
})
