/* Issue-4 source + pure-logic pins for the faction/slot/cost facets and the
 * single-row mobile toolbar / sheet redesign. */
/* global URL */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')
const flat = (s) => s.replace(/\s+/g, ' ')

test('Issue-4: matchesFacets is OR-within / AND-across, null cost never matches', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  const mod = await server.ssrLoadModule('/src/arkham/deckBuilderCatalog.ts')
  const { matchesFacets, costBucket, defaultCatalogFilters } = mod
  const card = { classes: ['guardian', 'neutral'], slots: ['hand'], cost: 1 }
  const none = { factions: [], slots: [], costs: [] }
  assert.equal(matchesFacets(card, none), true)
  assert.equal(matchesFacets(card, { ...none, factions: ['guardian'] }), true)
  assert.equal(matchesFacets(card, { ...none, factions: ['seeker'] }), false)
  assert.equal(matchesFacets(card, { ...none, factions: ['seeker', 'guardian'] }), true)
  assert.equal(matchesFacets(card, { ...none, slots: ['hand', 'body'] }), true)
  assert.equal(matchesFacets(card, { ...none, slots: ['body'] }), false)
  assert.equal(matchesFacets({ ...card, slots: [] }, { ...none, slots: ['none'] }), true)
  assert.equal(matchesFacets(card, { ...none, slots: ['none'] }), false)
  assert.equal(matchesFacets(card, { ...none, costs: ['1'] }), true)
  assert.equal(matchesFacets(card, { ...none, costs: ['2'] }), false)
  assert.equal(matchesFacets({ ...card, cost: null }, { ...none, costs: ['0'] }), false)
  assert.equal(matchesFacets({ ...card, cost: 7 }, { ...none, costs: ['4+'] }), true)
  assert.equal(costBucket(4), '4+')
  assert.equal(costBucket(0), '0')
  assert.equal(costBucket(null), null)
  /* AND across facets */
  assert.equal(matchesFacets(card, { factions: ['guardian'], slots: ['hand'], costs: ['1'] }), true)
  assert.equal(
    matchesFacets(card, { factions: ['guardian'], slots: ['hand'], costs: ['2'] }),
    false,
  )
  const d = defaultCatalogFilters()
  assert.deepEqual(d.factions, [])
  assert.deepEqual(d.slots, [])
  assert.deepEqual(d.costs, [])
  await server.close()
})

test('Issue-4: mobile toolbar <=56px, chips only when non-empty, sheet a11y', () => {
  const vue = flat(read('../src/arkham/components/DeckBuilderCollection.vue'))
  /* single-row sticky toolbar with a 56px ceiling and a compressed state */
  assert.match(vue, /\.m-toolbar \{ position: sticky; top: 0;/)
  assert.match(vue, /max-height: 56px;/)
  assert.match(vue, /m-toolbar--compressed/)
  /* chip row renders only when non-empty */
  assert.match(vue, /v-if="activeChips\.length > 0" class="facet-chips"/)
  /* one control stack, teleported into the sheet on mobile (deferred target) */
  assert.match(vue, /<Teleport to="#facet-sheet-body" :disabled="!isMobile" defer>/)
  /* dialog semantics + focus return + trap */
  assert.match(vue, /role="dialog" aria-modal="true"/)
  assert.match(vue, /:aria-expanded="sheetOpen"/)
  assert.match(vue, /function onSheetKey/)
  assert.match(vue, /triggerRef\.value\?\.focus\(\)/)
  /* facets persist per browser and restore in the same patch as sort */
  assert.match(vue, /deckbuilder-facets/)
  /* clear-all resets the new facets too */
  const clear = vue.slice(
    vue.indexOf('function clearFilters'),
    vue.indexOf('const FACET_STORE_KEY'),
  )
  assert.match(clear, /factions: \[\], slots: \[\], costs: \[\],/)
})

test('ISSUE-4-DESKTOP-CRUSH: facet bar and chip row are unshrinkable flex items', () => {
  const vue = flat(read('../src/arkham/components/DeckBuilderCollection.vue'))
  for (const sel of ['.facet-inline {', '.facet-chips {']) {
    const rule = vue.slice(vue.indexOf(sel), vue.indexOf('}', vue.indexOf(sel)))
    assert.match(rule, /flex: none;/, `${sel} must not shrink in the .collection column`)
  }
  /* the collection is a fixed-height flex column: the crush mechanism */
  assert.match(vue, /\.collection \{ display: flex; flex-direction: column;/)
})
