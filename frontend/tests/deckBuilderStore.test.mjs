import assert from 'node:assert/strict'
import fs from 'node:fs'
import { resolve } from 'node:path'
import { before, after, test } from 'node:test'
import { createPinia, setActivePinia } from 'pinia'
import { createServer } from 'vite'

// Builder editing-state actions (Phase 3): fresh-build auto-add, the locked
// group surviving a clear, deck/draft loading and the display counters. The
// dbCards store is seeded from the real slim export so no network is touched.

const root = resolve('.')
const cards = JSON.parse(fs.readFileSync(resolve(root, 'public/cards/cards_en.json'), 'utf8'))

let server
let useDeckBuilderStore
let useDbCardStore
before(async () => {
  server = await createServer({
    root,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  const store = await server.ssrLoadModule('/src/stores/deckBuilder.ts')
  const db = await server.ssrLoadModule('/src/stores/dbCards.ts')
  useDeckBuilderStore = store.useDeckBuilderStore
  useDbCardStore = db.useDbCardStore
})
after(async () => {
  await server?.close()
})

function freshStore() {
  setActivePinia(createPinia())
  const db = useDbCardStore()
  db.dbCards = cards
  db.dbCardsIndex = new Map(cards.map((c) => [c.code, c]))
  db.lang = 'en'
  return useDeckBuilderStore()
}

test('startBuild auto-adds signatures and the random-weakness placeholder', () => {
  const builder = freshStore()
  builder.startBuild('01001')
  assert.equal(builder.investigatorCode, '01001')
  assert.deepEqual(builder.slots, { '01006': 1, '01007': 1, c01000: 1 })
  assert.equal(builder.dirty, false)
  assert.equal(builder.deckId, null)
  // The auto-added content is locked, so the deck is short by the full target.
  assert.equal(builder.counts.total, 0)
  assert.equal(builder.legality.ok, false)
  assert.ok(builder.legality.errors.some((e) => e.messageKey === 'deckBuilder.legality.sizeUnder'))
})

test('addCard guards bonded, off-class and copy ceilings; remove/setCount work', () => {
  const builder = freshStore()
  builder.startBuild('01001')
  builder.addCard('05317') // bonded Blood-Rite
  assert.equal(builder.slots['05317'], undefined)
  builder.addCard('02305') // rogue 4, off-class for Roland
  assert.equal(builder.slots['02305'], undefined)
  builder.addCard('01016')
  builder.addCard('01016')
  builder.addCard('01016') // ceiling is 2
  assert.equal(builder.slots['01016'], 2)
  assert.equal(builder.dirty, true)
  builder.removeCard('01016')
  assert.equal(builder.slots['01016'], 1)
  builder.setCount('01016', 0)
  assert.equal(builder.slots['01016'], undefined)
  builder.setCount('06020', 9) // myriad ceiling 3
  assert.equal(builder.slots['06020'], 3)
})

test('clearMainDeck keeps the locked signatures and weaknesses', () => {
  const builder = freshStore()
  builder.startBuild('01001')
  builder.addCard('01016', 2)
  builder.addCard('01039', 2)
  builder.clearMainDeck()
  assert.deepEqual(builder.slots, { '01006': 1, '01007': 1, c01000: 1 })
  assert.equal(builder.dirty, true)
})

test('loadFromDeck resolves alternate_front and carries the saved identity', () => {
  const builder = freshStore()
  builder.loadFromDeck({
    id: 'deck-1',
    name: 'Roland draft',
    url: 'https://arkhamdb.com/decklist/view/1',
    list: {
      investigator_code: '01001',
      slots: { '01016': 2, '01006': 1, '01007': 1, c01000: 1 },
      meta: JSON.stringify({ alternate_front: '90024' }),
    },
  })
  assert.equal(builder.investigatorCode, '90024')
  assert.equal(builder.deckId, 'deck-1')
  assert.equal(builder.deckName, 'Roland draft')
  assert.equal(builder.deckUrl, 'https://arkhamdb.com/decklist/view/1')
  assert.equal(builder.dirty, false)
  assert.equal(builder.detachedFromSource, false)
  assert.deepEqual(builder.meta, { alternate_front: '90024' })
})

test('loadDecklist loads a recommended draft with its source url and no deckId', () => {
  const builder = freshStore()
  builder.loadDecklist(
    {
      investigator_code: '01001',
      slots: { '01016': 2, '01006': 1, '01007': 1, c01000: 1 },
      meta: { alternate_front: '90024' },
      name: 'Community Roland',
      url: 'https://arkhamdb.com/decklist/view/2',
    },
    { name: 'Community Roland', url: 'https://arkhamdb.com/decklist/view/2' },
  )
  assert.equal(builder.investigatorCode, '90024')
  assert.equal(builder.deckId, null)
  assert.equal(builder.deckName, 'Community Roland')
  assert.equal(builder.deckUrl, 'https://arkhamdb.com/decklist/view/2')
  assert.deepEqual(builder.meta, { alternate_front: '90024' })
})

test('counts exclude signatures/weaknesses and weigh exceptional cards double', () => {
  const builder = freshStore()
  builder.startBuild('01003') // Skids: rogue 0-5, guardian 0-2
  assert.deepEqual(builder.slots, { '01010': 1, '01011': 1, c01000: 1 })
  assert.equal(builder.counts.total, 0, 'signatures and weaknesses never count')
  builder.addCard('01016', 2) // guardian 0, legal for Skids
  builder.addCard('02305') // The Gold Pocket Watch: rogue 4, exceptional
  assert.equal(builder.slots['02305'], 1)
  assert.equal(builder.counts.total, 4, '2 copies + exceptional weighs 2')
  assert.equal(builder.counts.xp, 4, 'exceptional XP is level x 1 copy here')
})

// ── WP8-A/D: the store is the enforcement point, not the presentation ──

test('WP8-A addCard/setCount refuse other-investigator signatures and weaknesses', () => {
  const builder = freshStore()
  builder.startBuild('02001') // Zoey
  builder.addCard('01006')
  assert.equal(builder.slots['01006'], undefined)
  builder.setCount('01008', 1)
  assert.equal(builder.slots['01008'], undefined)
  builder.addCard('01007') // Cover Up, a weakness
  assert.equal(builder.slots['01007'], undefined)
  builder.addCard('02006') // her own signature is locked content
  assert.equal(builder.slots['02006'], 1, 'auto-added signature stays at 1')
})

test('WP8-A removeCard/setCount(0) cannot delete locked signatures or weaknesses', () => {
  const builder = freshStore()
  builder.startBuild('02001')
  builder.removeCard('02006')
  assert.equal(builder.slots['02006'], 1)
  builder.setCount('02007', 0)
  assert.equal(builder.slots['02007'], 1)
  builder.removeCard('c01000')
  assert.equal(builder.slots['c01000'], 1)
})

test('WP8-D the copy ceiling aggregates printed versions of one title', () => {
  const builder = freshStore()
  builder.startBuild('01001') // auto 01006 x1 (deck_limit 1)
  builder.addCard('01506')
  assert.equal(builder.slots['01506'], undefined)
  builder.setCount('01506', 1)
  assert.equal(builder.slots['01506'], undefined)
  const err = builder.legality.errors.find(
    (e) => e.messageKey === 'deckBuilder.legality.tooManyCopies',
  )
  assert.equal(err, undefined, 'nothing over the ceiling could enter')
})

/* --- WP9 selects / claim room / meta round-trip --- */

test('WP9 store: Zoey splash room caps the 6th off-class card', async () => {
  const store = await freshStore()
  store.startBuild('02001')
  for (const code of ['01033', '01076', '01080', '01066', '01077']) store.addCard(code)
  store.addCard('01030')
  assert.equal(store.slots['01030'], undefined, '6th splash card refused')
  assert.equal(store.slots['01033'], 1)
})

test('WP9 store: Mandy size select re-instantiates the signature count and persists via meta', async () => {
  const store = await freshStore()
  store.startBuild('06002')
  assert.equal(store.slots['06008'], 1)
  assert.equal(store.targetSize, 30)
  store.applySelections({ ...store.selections, deckSize: 50, factionChoices: ['mystic'] })
  assert.equal(store.slots['06008'], 3)
  assert.equal(store.targetSize, 50)
  const list = store.deckList
  const meta = JSON.parse(list.meta)
  assert.equal(meta.deckBuilderSelections.deckSize, 50)
  const revived = await freshStore()
  revived.loadDecklist({ ...list, id: 'x' })
  assert.equal(revived.selections.deckSize, 50)
  assert.deepEqual(revived.selections.factionChoices, ['mystic'])
})

test('WP9 store: Rex cannot add a Fortune card even at level 0', async () => {
  const store = await freshStore()
  store.startBuild('02002')
  const fortune = (await import('node:fs')).readFileSync('public/cards_en.json', 'utf8')
  const cards = JSON.parse(fortune)
  const f = cards.find(
    (c) => c.faction_code === 'seeker' && (c.real_traits ?? '').includes('Fortune.'),
  )
  store.addCard(f.code)
  assert.equal(store.slots[f.code], undefined)
})
