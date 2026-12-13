import assert from 'node:assert/strict'
import fs from 'node:fs'
import { resolve } from 'node:path'
import { before, after, test } from 'node:test'
import { createServer } from 'vite'

// General deckbuilding legality (G2). Card data is the real slim export so the
// rules are exercised against actual deck_requirements / deck_options /
// deck_limit / restrictions shapes (Roland 01001, "Ashcan" Pete 02005, Duke
// 02014, bonded Eyes of Valusia 10035 / Blade of Yoth 10036).

const root = resolve('.')
const cards = JSON.parse(fs.readFileSync(resolve(root, 'public/cards/cards_en.json'), 'utf8'))
const byCode = new Map(cards.map((c) => [c.code, c]))
// Mirrors dbCards.getDbCard: bare code, with the split-front "a" fallback.
const lookup = (code) => byCode.get(code) ?? byCode.get(`${code}a`) ?? null

let server
let rules
let special
let catalog
before(async () => {
  server = await createServer({
    root,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  rules = await server.ssrLoadModule('/src/arkham/deckBuilderRules.ts')
  special = await server.ssrLoadModule('/src/arkham/deckSpecialRules.ts')
  catalog = await server.ssrLoadModule('/src/arkham/deckBuilderCatalog.ts')
})
after(async () => {
  await server?.close()
})

// 15 distinct guardian/neutral level-0 cards at 2 copies each = a 30-card deck.
const eligible = cards.filter(
  (c) =>
    ['guardian', 'neutral'].includes(c.faction_code) &&
    (c.xp ?? 0) === 0 &&
    !c.subtype_code &&
    c.type_code !== 'investigator' &&
    (c.deck_limit ?? 2) >= 2 &&
    c.deck_limit !== 0 &&
    !c.restrictions &&
    !/\bBonded\s*\(/.test(c.real_text || ''),
)
const fillers = eligible.slice(0, 15)

function rolandSlots(extra = {}) {
  const slots = {}
  for (const c of fillers) slots[c.code] = 2
  slots['01006'] = 1 // Roland's .38 Special (signature)
  slots['01007'] = 1 // Cover Up (signature weakness)
  slots['c01000'] = 1 // random basic weakness placeholder
  return { ...slots, ...extra }
}
const rolandDeck = (extra = {}) => ({
  investigator_code: '01001',
  slots: rolandSlots(extra),
  meta: '{}',
})
const deckWith = (investigator_code, slots) => ({ investigator_code, slots, meta: '{}' })
const hasError = (report, key, code) =>
  report.errors.some((e) => e.messageKey === key && (code === undefined || e.code === code))

test('maxCopies / sizeCost / isBonded read the printed fields', () => {
  assert.equal(rules.maxCopies(lookup('06020')), 3) // myriad (Solemn Vow)
  assert.equal(rules.maxCopies(lookup('02305')), 1) // exceptional (Gold Pocket Watch)
  assert.equal(rules.maxCopies(lookup('10036')), 0) // bonded, deck_limit 0
  assert.equal(rules.maxCopies(lookup('01023')), lookup('01023').deck_limit ?? 2)
  assert.equal(rules.sizeCost(lookup('02305')), 2) // exceptional counts 2
  assert.equal(rules.sizeCost(lookup('01023')), 1)
  assert.equal(rules.isBonded(lookup('10036')), true) // deck_limit 0
  assert.equal(rules.isBonded(lookup('10134')), true) // "Bonded (X)" keyword, deck_limit 1
  assert.equal(rules.isBonded(lookup('10035')), false) // Eyes of Valusia, the source card
})

test('a complete legal Roland deck passes', () => {
  const report = rules.generalDeckLegality(rolandDeck(), lookup)
  assert.deepEqual(report.errors, [])
  assert.equal(report.ok, true)
})

test('deck size under target reports the missing cards', () => {
  const slots = rolandSlots()
  delete slots[fillers[0].code] // -2
  const report = rules.generalDeckLegality(deckWith('01001', slots), lookup)
  const err = report.errors.find((e) => e.messageKey === 'deckBuilder.legality.sizeUnder')
  assert.ok(err, 'expected sizeUnder')
  assert.equal(err.params.current, 28)
  assert.equal(err.params.target, 30)
  assert.equal(err.params.missing, 2)
})

test('deck size over target reports the excess cards', () => {
  const report = rules.generalDeckLegality(rolandDeck({ [eligible[15].code]: 2 }), lookup)
  const err = report.errors.find((e) => e.messageKey === 'deckBuilder.legality.sizeOver')
  assert.ok(err, 'expected sizeOver')
  assert.equal(err.params.current, 32)
  assert.equal(err.params.excess, 2)
})

test('an exceptional card counts 2 toward deck size', () => {
  const slots = rolandSlots()
  delete slots[fillers[0].code] // -2 normal
  slots['03264'] = 1 // Stick to the Plan: guardian xp3, exceptional (+2)
  const report = rules.generalDeckLegality(deckWith('01001', slots), lookup)
  assert.equal(rules.sizeCost(lookup('03264')), 2)
  assert.ok(!hasError(report, 'deckBuilder.legality.sizeUnder'))
  assert.ok(!hasError(report, 'deckBuilder.legality.sizeOver'))
})

test('a missing signature card is reported', () => {
  const slots = rolandSlots()
  delete slots['01006']
  const report = rules.generalDeckLegality(deckWith('01001', slots), lookup)
  assert.ok(hasError(report, 'deckBuilder.legality.missingSignature', '01006'))
})

test('an alternate signature version satisfies the requirement', () => {
  const slots = rolandSlots()
  delete slots['01006']
  slots['90030'] = 1 // alternate version of Roland's .38 Special
  const report = rules.generalDeckLegality(deckWith('01001', slots), lookup)
  assert.ok(!hasError(report, 'deckBuilder.legality.missingSignature', '01006'))
})

test('the c01000 placeholder counts as the random basic weakness', () => {
  const report = rules.generalDeckLegality(rolandDeck(), lookup)
  assert.ok(!hasError(report, 'deckBuilder.legality.missingRandomWeakness'))
})

test('a missing random basic weakness is reported', () => {
  const slots = rolandSlots()
  delete slots['c01000']
  const report = rules.generalDeckLegality(deckWith('01001', slots), lookup)
  const err = report.errors.find(
    (e) => e.messageKey === 'deckBuilder.legality.missingRandomWeakness',
  )
  assert.ok(err)
  assert.equal(err.params.required, 1)
  assert.equal(err.params.count, 0)
})

test('extra basic weaknesses are reported', () => {
  const report = rules.generalDeckLegality(rolandDeck({ c01000: 2 }), lookup)
  const err = report.errors.find((e) => e.messageKey === 'deckBuilder.legality.tooManyWeaknesses')
  assert.ok(err)
  assert.equal(err.params.count, 2)
  assert.equal(err.params.required, 1)
})

test('class/level access follows deck_options', () => {
  const mk = (code) => rules.generalDeckLegality(deckWith('01001', { [code]: 1 }), lookup)
  // Roland: guardian/neutral 0-5, seeker 0-2.
  assert.ok(!hasError(mk('01042'), 'deckBuilder.legality.cardNotAccessible', '01042')) // seeker xp2
  assert.ok(hasError(mk('02187'), 'deckBuilder.legality.cardNotAccessible', '02187')) // seeker xp3
  assert.ok(hasError(mk('01066'), 'deckBuilder.legality.cardNotAccessible', '01066')) // mystic
})

test('a dual-class card is accessible via its secondary class', () => {
  // Scroll of Secrets is seeker/Mystic; Agnes (mystic) reaches it via Mystic.
  assert.equal(rules.isCardAccessible(lookup('05116'), lookup('01004')), true)
})

test('copy limits enforce normal, myriad and exceptional ceilings', () => {
  const mk = (slots) => rules.generalDeckLegality(deckWith('01001', slots), lookup)
  assert.ok(hasError(mk({ '01023': 3 }), 'deckBuilder.legality.tooManyCopies', '01023')) // 3 > 2
  assert.ok(!hasError(mk({ '06020': 3 }), 'deckBuilder.legality.tooManyCopies', '06020')) // myriad 3
  assert.ok(hasError(mk({ '06020': 4 }), 'deckBuilder.legality.tooManyCopies', '06020')) // 4 > 3
  assert.ok(hasError(mk({ '02305': 2 }), 'deckBuilder.legality.tooManyCopies', '02305')) // exceptional 2 > 1
})

test('deck-only restrictions.investigator locks a card to its investigator', () => {
  // Duke (02014) belongs to "Ashcan" Pete (02005), not Roland.
  const roland = rules.generalDeckLegality(deckWith('01001', { '02014': 1 }), lookup)
  assert.ok(hasError(roland, 'deckBuilder.legality.deckOnlyCard', '02014'))
  const pete = rules.generalDeckLegality(deckWith('02005', { '02014': 1 }), lookup)
  assert.ok(!hasError(pete, 'deckBuilder.legality.deckOnlyCard', '02014'))
})

test('bonded cards are neither counted nor flagged (D6)', () => {
  const report = rules.generalDeckLegality(rolandDeck({ 10036: 1 }), lookup)
  assert.deepEqual(report.errors, [])
  assert.equal(report.ok, true)
})

test('WP9 Pete splash: the faction-less limit entry grants level-0 access and caps at 5', () => {
  // r7 P5 anchor flips: the splash allowance is now claimed (was: hidden/over-strict).
  assert.equal(rules.isCardAccessible(lookup('06020'), lookup('02005')), true)
  const offClass = ['01016', '01017', '01018', '01020', '01022', '01023']
  const five = rules.generalDeckLegality(
    deckWith('02005', Object.fromEntries(offClass.slice(0, 5).map((c) => [c, 1]))),
    lookup,
  )
  assert.ok(!hasError(five, 'deckBuilder.legality.optionLimit'))
  const six = rules.generalDeckLegality(
    deckWith('02005', Object.fromEntries(offClass.map((c) => [c, 1]))),
    lookup,
  )
  assert.ok(hasError(six, 'deckBuilder.legality.optionLimit'))
})

test('deckLegality composes the scenario/campaign layer without duplicating it', () => {
  const deck = rolandDeck({ '02310': 1 }) // The Red-Gloved Man, forbidden in Scarlet Keys
  const general = rules.generalDeckLegality(deck, lookup)
  assert.ok(!hasError(general, 'deckBuilder.legality.scenarioRestriction'))

  const composed = rules.deckLegality(deck, lookup, { campaignId: '09' })
  const err = composed.errors.find(
    (e) => e.messageKey === 'deckBuilder.legality.scenarioRestriction',
  )
  assert.ok(err, 'expected the composed scenario restriction')
  assert.equal(composed.ok, false)
  assert.match(err.params.message, /Red-Gloved Man/)
})

test('deckLegality without scenario context equals the general report', () => {
  const deck = rolandDeck()
  assert.deepEqual(rules.deckLegality(deck, lookup), rules.generalDeckLegality(deck, lookup))
})

// ── WP8 (r7 A/B/C/D): single-source ownership / fail-closed / title copies ──

test('WP8-B variant investigators own their signatures (no deckOnlyCard false positive)', () => {
  for (const code of ['01501', '90024', '98004']) {
    const report = rules.generalDeckLegality(deckWith(code, { '01006': 1, '01007': 1 }), lookup)
    assert.ok(!hasError(report, 'deckBuilder.legality.deckOnlyCard', '01006'), code)
    assert.ok(!hasError(report, 'deckBuilder.legality.deckOnlyCard', '01007'), code)
  }
  const parallelZoey = rules.generalDeckLegality(
    deckWith('90059', { '02006': 1, '02007': 1 }),
    lookup,
  )
  assert.ok(!hasError(parallelZoey, 'deckBuilder.legality.deckOnlyCard', '02006'))
  assert.ok(!hasError(parallelZoey, 'deckBuilder.legality.deckOnlyCard', '02007'))
})

test('WP8-B ownership still locks for everyone else (Zoey + Roland signature)', () => {
  const report = rules.generalDeckLegality(deckWith('02001', { '01006': 1 }), lookup)
  assert.ok(hasError(report, 'deckBuilder.legality.deckOnlyCard', '01006'))
})

test('WP8-C unresolvable investigator fail-closes the ownership lock', () => {
  const card = lookup('01006')
  assert.equal(rules.isDeckOnlyLocked(card, null), true)
  assert.equal(rules.isDeckOnlyLocked(card, lookup('01001')), false)
  assert.equal(rules.isDeckOnlyLocked(card, lookup('02001')), true)
  // Non-ownership cards keep the registered graceful degradation.
  assert.equal(rules.isDeckOnlyLocked(lookup('01016'), null), false)
})

test('WP8-A canManuallyAdd is the single gate (ownership/weakness/signature/bonded/access)', () => {
  const zoey = lookup('02001')
  assert.equal(rules.canManuallyAdd(lookup('01006'), zoey, lookup), false) // other's signature
  assert.equal(rules.canManuallyAdd(lookup('01007'), zoey, lookup), false) // weakness
  assert.equal(rules.canManuallyAdd(lookup('02006'), zoey, lookup), false) // own signature
  assert.equal(rules.canManuallyAdd(lookup('05317'), zoey, lookup), false) // bonded
  assert.equal(rules.canManuallyAdd(lookup('02305'), zoey, lookup), false) // off-class
  assert.equal(rules.canManuallyAdd(lookup('01016'), lookup('01001'), lookup), true)
  assert.equal(rules.canManuallyAdd(lookup('01506'), lookup('01001'), lookup), false) // WP8-D title
  assert.equal(rules.canManuallyAdd(null, zoey, lookup), false)
})

test('WP8-D copies clamp per title: Roland 01006 + 01506 reports tooManyCopies', () => {
  const report = rules.generalDeckLegality(rolandDeck({ '01506': 1 }), lookup)
  const err = report.errors.find((e) => e.messageKey === 'deckBuilder.legality.tooManyCopies')
  assert.ok(err, 'expected a title-level copy error')
  assert.equal(err.params.count, 2)
  assert.equal(err.params.max, 1)
  // Same-title room: with 01006 already in, 01506 has zero room.
  assert.equal(rules.titleCopyRoom({ '01006': 1 }, '01506', lookup('01506'), lookup), 0)
  assert.equal(rules.titleCopyRoom({}, '01506', lookup('01506'), lookup), 1)
})

test('WP8-D isSignatureCard recognizes printed versions of an own signature', () => {
  assert.equal(rules.isSignatureCard(lookup('01506'), lookup('01001'), lookup), true)
  assert.equal(rules.isSignatureCard(lookup('01506'), lookup('02001'), lookup), false)
  assert.equal(rules.isLockedCard(lookup('01506'), lookup('01001'), lookup), true)
})

/* --- WP9 claim model / selects / special rules (r10/r11 anchors) --- */

test('WP9 Zoey splash is claimable and capped: 5 off-class level-0 ok, 6th over', () => {
  const zoey = lookup('02001')
  assert.equal(rules.isCardAccessible(lookup('02006'), zoey), true)
  const off = ['01033', '01076', '01080', '01066', '01077']
  const five = rules.generalDeckLegality(
    deckWith('02001', Object.fromEntries(off.map((c) => [c, 1]))),
    lookup,
  )
  assert.ok(!hasError(five, 'deckBuilder.legality.optionLimit'))
  const six = rules.generalDeckLegality(
    deckWith('02001', Object.fromEntries([...off, '01030'].map((c) => [c, 1]))),
    lookup,
  )
  assert.ok(hasError(six, 'deckBuilder.legality.optionLimit'))
})

test('WP9 Rex: Fortune is excluded by `not` even though seeker 0-5 claims it', () => {
  const rex = lookup('02002')
  const fortune = cards.find(
    (c) => c.faction_code === 'seeker' && (c.real_traits ?? '').includes('Fortune.'),
  )
  assert.ok(fortune, 'fixture needs a seeker Fortune card')
  assert.equal(rules.isCardAccessible(fortune, rex), false)
  assert.ok(
    hasError(
      rules.generalDeckLegality(deckWith('02002', { [fortune.code]: 1 }), lookup),
      'deckBuilder.legality.cardNotAccessible',
    ),
  )
})

test('WP9 Mark Harrigan: Backstab (tactic) is claimed by the tactic grant', () => {
  assert.equal(rules.isCardAccessible(lookup('01016'), lookup('03001')), true)
})

test('WP9 Akachi: uses(charges) cards are claimed via the derived uses bridge', () => {
  const akachi = lookup('03004')
  const charges = lookup('03014')
  assert.ok(charges, 'fixture needs a uses(charges) card')
  assert.deepEqual(rules.derivedUses(charges).length > 0, true)
  assert.equal(rules.isCardAccessible(charges, akachi), true)
})

test('WP9 Lola: atleast {factions:3,min:7} fails on an all-neutral deck', () => {
  const lola = lookup('03006')
  const neutralDeck = {
    '01088': 2,
    '01089': 2,
    '01090': 2,
    '01091': 2,
    '01092': 2,
    '01093': 2,
    '01094': 2,
    '01095': 2,
    '01096': 2,
    '01097': 2,
    '01098': 2,
    '01099': 2,
    '01100': 2,
    '01101': 2,
    '01102': 1,
  }
  const report = rules.generalDeckLegality(deckWith('03006', neutralDeck), lookup)
  assert.ok(hasError(report, 'deckBuilder.legality.atleastFactions'))
})

test('WP9 Mandy: size select instantiates 30/40/50 and the signature count follows', () => {
  const mandy = lookup('06002')
  for (const size of [30, 40, 50]) {
    const sel = { ...rules.emptySelections(), deckSize: size }
    assert.equal(rules.startingSlots(mandy, sel)['06008'], size === 30 ? 1 : size === 40 ? 2 : 3)
    const { sizeOverride } = rules.effectiveOptions(mandy, sel)
    assert.equal(sizeOverride, size)
  }
  // secondary class select instantiates only the chosen faction
  const sel = { ...rules.emptySelections(), factionChoices: ['mystic'] }
  const { grants } = rules.effectiveOptions(mandy, sel)
  const splash = grants.find((g) => g.limit === 10)
  assert.deepEqual(splash.faction, ['mystic'])
  assert.equal(rules.isCardAccessible(lookup('01088'), mandy, sel), true) // neutral event/skill 0-1
})

test('WP9 parallel Wendy: trait option_select gates Blessed/Cursed and both adds +5', () => {
  const wendy = lookup('90037')
  const key = catalog.selectDescriptors(wendy).find((d) => d.kind === 'option').key
  const blessed = { ...rules.emptySelections(), optionChoices: { [key]: 'blessed' } }
  const both = { ...rules.emptySelections(), optionChoices: { [key]: 'both' } }
  const blessCard = lookup('04031') /* mystic Blessed: outside the base survivor/neutral grant */
  assert.ok(blessCard)
  assert.equal(rules.isCardAccessible(blessCard, wendy, blessed), true)
  /* default = first option (blessed); choosing cursed removes Blessed access */
  assert.equal(rules.isCardAccessible(blessCard, wendy, rules.emptySelections()), true)
  assert.equal(
    rules.isCardAccessible(blessCard, wendy, {
      ...rules.emptySelections(),
      optionChoices: { [key]: 'cursed' },
    }),
    false,
  )
  const { sizeBonus } = rules.effectiveOptions(wendy, both)
  assert.equal(sizeBonus, 5)
})

test('WP9 parallel Lola: two faction selects instantiate exactly two classes', () => {
  const lola = lookup('90087')
  const sel = { ...rules.emptySelections(), factionChoices: ['guardian', 'seeker'] }
  const { grants } = rules.effectiveOptions(lola, sel)
  const classGrants = grants.filter((g) => g.faction_select)
  assert.equal(classGrants.length, 2)
  assert.deepEqual(classGrants.map((g) => g.faction[0]).sort(), ['guardian', 'seeker'])
  /* the ignore_match entry keeps the 5-faction x6 quota: two classes cannot meet it */
  const report = rules.generalDeckLegality(
    deckWith('90087', { '01016': 7, '01039': 7, '01006': 6 }),
    lookup,
    sel,
  )
  assert.ok(hasError(report, 'deckBuilder.legality.atleastFactions'))
})

test('WP9 special-rules cross-check: fixed signature counts equal printed deck_limit', () => {
  assert.equal(
    special.signatureCount('06002', '06008', { ...rules.emptySelections(), deckSize: 50 }),
    3,
  )
  assert.equal(lookup('06008').deck_limit, 3)
})

test('WP9 fix: isCardAccessible is fail-closed on a null investigator', () => {
  assert.equal(rules.isCardAccessible(lookup('01016'), null), false)
  assert.equal(rules.canManuallyAdd(lookup('01016'), null, lookup), false)
})
