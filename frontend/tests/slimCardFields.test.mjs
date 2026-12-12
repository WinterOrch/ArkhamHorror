import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

// The slim export is the builder's only ArkhamDB source: deckbuilding fields
// (G3) and investigator stats (Phase 3 left panel) must survive KEEP_FIELDS.
const require = createRequire(import.meta.url)
const { KEEP_FIELDS, slimCards } = require('../scripts/slim-cards.cjs')

test('KEEP_FIELDS keeps the deckbuilding and investigator-stat fields', () => {
  for (const field of [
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
    'skill_willpower',
    'skill_intellect',
    'skill_combat',
    'skill_agility',
    'health',
    'sanity',
  ]) {
    assert.ok(KEEP_FIELDS.includes(field), `KEEP_FIELDS missing ${field}`)
  }
})

test('slimCards keeps investigator stats and drops unlisted fields', () => {
  const [slim] = slimCards([
    {
      code: '01001',
      name: 'Roland Banks',
      type_code: 'investigator',
      skill_willpower: 3,
      skill_intellect: 3,
      skill_combat: 4,
      skill_agility: 2,
      health: 9,
      sanity: 5,
      deck_options: [{ faction: ['guardian', 'neutral'], level: { min: 0, max: 5 } }],
      deck_requirements: { size: 30 },
      // Not a kept field: must not survive.
      illustrator: 'Some Artist',
    },
  ])
  assert.equal(slim.skill_willpower, 3)
  assert.equal(slim.skill_intellect, 3)
  assert.equal(slim.skill_combat, 4)
  assert.equal(slim.skill_agility, 2)
  assert.equal(slim.health, 9)
  assert.equal(slim.sanity, 5)
  assert.deepEqual(slim.deck_options, [{ faction: ['guardian', 'neutral'], level: { min: 0, max: 5 } }])
  assert.equal(slim.illustrator, undefined)
})
