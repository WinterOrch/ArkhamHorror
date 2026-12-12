import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import test from 'node:test'
import { createServer } from 'vite'

// Wire shapes mirror backend/arkham-api/library/Arkham/Card/CardDef.hs
// (aeson defaultOptions tagged encoding): single-field constructors carry the
// value in `contents`, two-field constructors an array, nullary constructors
// only the tag. The server omits empty/default fields entirely.

const minimalCardDef = {
  cardCode: 'c01006',
  name: { title: "Roland's .38 Special", subtitle: null },
  cardType: 'Asset',
  art: '01006',
}

const deckRestrictions = [
  { tag: 'Signature', contents: 'c01001' },
  { tag: 'CampaignModeOnly' },
  { tag: 'PerDeckLimit', contents: 2 },
  { tag: 'PerDeckLimitByTitle', contents: 1 },
  { tag: 'TraitPerDeckLimit', contents: ['Ally', 1] },
  { tag: 'MultiplayerOnly' },
  { tag: 'PurchaseAtDeckCreation' },
  { tag: 'OnlyClass', contents: 'Guardian' },
  { tag: 'OnlyInvestigatorWithTraits', contents: ['Detective', 'Police'] },
]

const limits = [
  { tag: 'LimitPerInvestigator', contents: 1 },
  { tag: 'LimitInPlay', contents: 1 },
  { tag: 'LimitPerTrait', contents: ['Ally', 1] },
  { tag: 'LimitPerLocation', contents: 1 },
  { tag: 'MaxPerGame', contents: 2 },
  { tag: 'MaxPerGamePerInvestigator', contents: 1 },
  { tag: 'MaxPerRound', contents: 1 },
  { tag: 'LimitPerRound', contents: 1 },
  { tag: 'MaxPerTurn', contents: 1 },
  { tag: 'MaxPerAttack', contents: 1 },
  { tag: 'MaxPerTraitPerRound', contents: ['Spell', 1] },
  { tag: 'LimitPerTraitPerLocation', contents: ['Trap', 1] },
]

async function withCardDefDecoder(t, run) {
  const server = await createServer({
    root: resolve('.'),
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  t.after(() => server.close())
  const { cardDefDecoder } = await server.ssrLoadModule('/src/arkham/types/CardDef.ts')
  await run(cardDefDecoder)
}

test('cardDefDecoder defaults the deckbuilding fields on legacy payloads', async (t) => {
  await withCardDefDecoder(t, async (cardDefDecoder) => {
    const decoded = await cardDefDecoder.decodePromise(minimalCardDef)
    assert.deepEqual(decoded.deckRestrictions, [])
    assert.deepEqual(decoded.slots, [])
    assert.equal(decoded.exceptional, false)
    assert.equal(decoded.permanent, false)
    assert.deepEqual(decoded.limits, [])
    assert.deepEqual(decoded.bondedWith, [])
  })
})

test('cardDefDecoder decodes every DeckRestriction and CardLimit variant', async (t) => {
  await withCardDefDecoder(t, async (cardDefDecoder) => {
    const decoded = await cardDefDecoder.decodePromise({
      ...minimalCardDef,
      deckRestrictions,
      slots: ['HandSlot', 'ArcaneSlot'],
      exceptional: true,
      permanent: true,
      limits,
      bondedWith: [[3, 'c10036']],
    })
    assert.deepEqual(decoded.deckRestrictions, deckRestrictions)
    assert.deepEqual(decoded.slots, ['HandSlot', 'ArcaneSlot'])
    assert.equal(decoded.exceptional, true)
    assert.equal(decoded.permanent, true)
    assert.deepEqual(decoded.limits, limits)
    assert.deepEqual(decoded.bondedWith, [[3, 'c10036']])
  })
})
