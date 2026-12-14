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
let supplements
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
  supplements = await server.ssrLoadModule('/src/arkham/deckDataSupplements.ts')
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
  const report = rules.generalDeckLegality(deckWith(lola.code, neutralDeck), lookup)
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

/* ── WP12 (r11 S6/S7/S8): multi-copy signatures, hunch prerequisite, Lily ── */

const invBy = (name) => cards.find((c) => c.type_code === 'investigator' && c.real_name === name)
const slotsOf = (pairs) => Object.fromEntries(pairs)
const listFor = (investigator, slots) => ({
  investigator_code: investigator.code,
  slots,
})
const keysOf = (report) => report.errors.map((e) => e.messageKey)

test('WP12 S6: fixed multi-copy signatures auto-add at their required count', () => {
  for (const [name, sig, count] of [
    ['Sefina Rousseau', '03012', 3],
    ['Tony Morgan', '06011', 2],
    ['Lola Hayes', '03018', 2],
    ['Lola Hayes', '03019', 2],
    ['Subject 5U-21', '89003', 3],
    ['Subject 5U-21', '89004', 3],
  ]) {
    const inv = invBy(name)
    const slots = rules.startingSlots(inv, rules.emptySelections())
    assert.equal(slots[sig], count, `${name} ${sig}`)
  }
})

test('WP12 S6 cross-check gate: every fixed count equals the printed deck_limit', () => {
  for (const [invCode, row] of Object.entries(special.fixedSignatureCounts)) {
    for (const [sig, count] of Object.entries(row)) {
      assert.equal(lookup(sig).deck_limit, count, `${invCode}/${sig}`)
    }
  }
})

test('WP12 S6: dropping a copy below the requirement reports missingSignature with counts', () => {
  const inv = invBy('Sefina Rousseau')
  const slots = rules.startingSlots(inv, rules.emptySelections())
  slots['03012'] = 2
  const report = rules.generalDeckLegality(listFor(inv, slots), lookup, rules.emptySelections())
  const err = report.errors.find((e) => e.messageKey === 'deckBuilder.legality.missingSignature')
  assert.ok(err, 'missingSignature present')
  assert.equal(err.params.count, 3)
  assert.equal(err.params.present, 2)
  assert.equal(report.ok, false)
})

test('WP12 S6: Mandy signature count follows the chosen deck size', () => {
  const inv = invBy('Mandy Thompson')
  for (const [size, count] of [
    [30, 1],
    [40, 2],
    [50, 3],
  ]) {
    const sel = { ...rules.emptySelections(), deckSize: size }
    assert.equal(rules.startingSlots(inv, sel)['06008'], count, `size ${size}`)
  }
})

test('WP12 S7: Joe hunch prerequisite counts Insight events and gates legality', () => {
  const inv = invBy('Joe Diamond')
  const insightEvents = cards.filter(
    (c) =>
      c.type_code === 'event' &&
      (c.traits ?? '').includes('Insight') &&
      ['seeker', 'neutral'].includes(c.faction_code) &&
      c.code !== '05010',
  )
  assert.ok(insightEvents.length >= 6, 'enough Insight events in the export')
  const one = slotsOf([[insightEvents[0].code, 1]])
  const progress = rules.satisfiesSecondaryPrerequisite(one, inv, lookup)
  assert.deepEqual(progress, { need: 11, have: 1 })
  const bad = rules.generalDeckLegality(listFor(inv, one), lookup, rules.emptySelections())
  assert.ok(keysOf(bad).includes('deckBuilder.legality.secondaryPrerequisite'))
  /* 10 copies of five events + Unsolved Case = 11, signature included */
  const good = {}
  insightEvents.slice(0, 5).forEach((c) => (good[c.code] = 2))
  good['05010'] = 1
  const progress2 = rules.satisfiesSecondaryPrerequisite(good, inv, lookup)
  assert.equal(progress2.have, 11)
  const okReport = rules.generalDeckLegality(listFor(inv, good), lookup, rules.emptySelections())
  assert.ok(!keysOf(okReport).includes('deckBuilder.legality.secondaryPrerequisite'))
  /* other investigators carry no hunch rule */
  assert.equal(rules.satisfiesSecondaryPrerequisite(one, invBy('Roland Banks'), lookup), null)
})

test('WP12 S7: parallel Jim surfaces spirit-deck info, others do not', () => {
  const jim = lookup('90049')
  const summary = catalog.accessSummary(jim, rules.emptySelections(), lookup, {})
  assert.deepEqual(summary.spirit, { size: 10, allyCount: 9, allyLevel: [0, 2], fixed: ['90053'] })
  const roland = catalog.accessSummary(invBy('Roland Banks'), rules.emptySelections(), lookup, {})
  assert.equal(roland.spirit, null)
})

test('WP12 S8: Lily Discipline choice drives Burden count and signature semantics', () => {
  const inv = invBy('Lily Chen')
  const none = rules.emptySelections()
  assert.equal(rules.startingSlots(inv, none)['08015'], 0)
  const noChoice = rules.generalDeckLegality(listFor(inv, {}), lookup, none)
  assert.ok(keysOf(noChoice).includes('deckBuilder.legality.disciplineRequired'))
  const one = { ...none, disciplineChoices: ['08011a'] }
  const slots1 = rules.startingSlots(inv, one)
  assert.equal(slots1['08011a'], 1)
  assert.equal(slots1['08015'], 1)
  assert.ok(rules.signatureCodes(inv, one).has('08011a'))
  assert.ok(rules.isLockedCard(lookup('08011a'), inv, lookup, one))
  assert.ok(!rules.canManuallyAdd(lookup('08011a'), inv, lookup, one))
  const two = { ...none, disciplineChoices: ['08011a', '08012a'] }
  assert.equal(rules.startingSlots(inv, two)['08015'], 2)
  const report = rules.generalDeckLegality(listFor(inv, rules.startingSlots(inv, two)), lookup, two)
  assert.ok(!keysOf(report).includes('deckBuilder.legality.disciplineRequired'))
  /* the Discipline descriptor reaches the panel through the catalog */
  const summary = catalog.accessSummary(inv, two, lookup, {})
  const disc = summary.selects.find((s) => s.kind === 'discipline')
  assert.deepEqual(disc.options, ['08011a', '08012a', '08013a', '08014a'])
})

test('WP12 S8: Lily still excludes Firearms (not exclusion, r11 S3 regression)', () => {
  const inv = invBy('Lily Chen')
  const firearm = cards.find((c) => (c.traits ?? '').includes('Firearm') && c.type_code === 'asset')
  assert.ok(firearm)
  assert.equal(rules.isCardAccessible(firearm, inv, rules.emptySelections()), false)
})

/* ── WP12 regression anchors for S1-S5 / S9 / S10 (source-named) ── */

test('WP12 regression S1: trait/tag/uses grants still authorize their cards', () => {
  const cases = [
    ['Mark Harrigan', 'Tactic'],
    ['Ursula Downs', 'Relic'],
    ['Calvin Wright', 'Spirit'],
    ['Father Mateo', 'Blessed'],
    ['Rita Young', 'Trick'],
    ['Amanda Sharpe', 'Practiced'],
    ['Silas Marsh', 'Innate'],
    ['Finn Edwards', 'Illicit'],
    ['Marie Lambeau', 'Spell'],
  ]
  for (const [name, trait] of cases) {
    const inv = invBy(name)
    assert.ok(inv, name)
    const card = cards.find(
      (c) =>
        (c.traits ?? '').includes(trait) &&
        c.type_code !== 'investigator' &&
        !c.faction_code?.includes(inv.faction_code) &&
        (c.xp ?? 0) <= 5,
    )
    if (!card) continue
    assert.equal(
      rules.isCardAccessible(card, inv, rules.emptySelections()),
      true,
      `${name}/${trait}`,
    )
  }
  /* Akachi's uses( charges ) grant */
  const akachi = invBy('Akachi Onyele')
  const chargeCard = lookup('03014')
  assert.equal(rules.isCardAccessible(chargeCard, akachi, rules.emptySelections()), true)
})

test('WP12 regression S2: splash allowances authorize up to limit and no further', () => {
  const zoey = invBy('Zoey Samaras')
  const splash = cards.filter(
    (c) => c.faction_code === 'survivor' && (c.xp ?? 0) === 0 && c.type_code !== 'investigator',
  )
  const five = {}
  splash.slice(0, 5).forEach((c) => (five[c.code] = 1))
  const okReport = rules.generalDeckLegality(listFor(zoey, five), lookup, rules.emptySelections())
  assert.ok(!keysOf(okReport).includes('deckBuilder.legality.optionLimit'))
  const six = { ...five, [splash[5].code]: 1 }
  const badReport = rules.generalDeckLegality(listFor(zoey, six), lookup, rules.emptySelections())
  assert.ok(keysOf(badReport).includes('deckBuilder.legality.optionLimit'))
})

test('WP12 regression S3: not-exclusions stay closed (Rex, Carolyn, Preston)', () => {
  const rex = invBy('Rex Murphy')
  const fortune = cards.find((c) => (c.traits ?? '').includes('Fortune') && c.type_code === 'event')
  assert.equal(rules.isCardAccessible(fortune, rex, rules.emptySelections()), false)
  const carolyn = invBy('Carolyn Fern')
  const weapon = cards.find(
    (c) => (c.traits ?? '').includes('Weapon') && (c.xp ?? 0) >= 1 && c.type_code === 'asset',
  )
  assert.equal(rules.isCardAccessible(weapon, carolyn, rules.emptySelections()), false)
  const preston = invBy('Preston Fairmont')
  const illicit = cards.find((c) => (c.traits ?? '').includes('Illicit') && c.type_code === 'asset')
  assert.equal(rules.isCardAccessible(illicit, preston, rules.emptySelections()), false)
})

test('WP12 regression S4: atleast faction quotas still reported (Lola, Subject)', () => {
  const lola = invBy('Lola Hayes')
  const neutralOnly = {}
  cards
    .filter((c) => c.faction_code === 'neutral' && (c.xp ?? 0) <= 3)
    .slice(0, 10)
    .forEach((c) => (neutralOnly[c.code] = 2))
  const report = rules.generalDeckLegality(
    listFor(lola, neutralOnly),
    lookup,
    rules.emptySelections(),
  )
  assert.ok(keysOf(report).includes('deckBuilder.legality.atleastFactions'))
  const subject = lookup('89001')
  const report2 = rules.generalDeckLegality(
    listFor(subject, neutralOnly),
    lookup,
    rules.emptySelections(),
  )
  assert.ok(keysOf(report2).includes('deckBuilder.legality.atleastFactions'))
})

test('WP12 regression S5: selects still instantiate size/faction/option', () => {
  const mandy = invBy('Mandy Thompson')
  const sel = { ...rules.emptySelections(), deckSize: 50 }
  assert.equal(catalog.accessSummary(mandy, sel, lookup, {}).size, 50)
  const wendy = lookup('90037')
  const both = { ...rules.emptySelections(), optionChoices: { 'Trait Choice': 'both' } }
  const base = catalog.accessSummary(wendy, rules.emptySelections(), lookup, {}).size
  const boosted = catalog.accessSummary(wendy, both, lookup, {}).size
  assert.equal(boosted, base + 5)
})

test('WP12 regression S9: unbuildable investigators stay excluded', () => {
  for (const code of ['04244', '05046', '05047', '05048', '05049', '11068b', '10016a', '10016b']) {
    assert.equal(supplements.isBuildableInvestigator(code), false, code)
  }
})

test('WP12 regression S10: Subject base_level/permanent/2 weaknesses variants hold', () => {
  const subject = lookup('89001')
  assert.equal(rules.startingSlots(subject, rules.emptySelections())['c01000'], 2)
  const permanent = cards.find(
    (c) => c.permanent && c.type_code === 'asset' && !c.code.startsWith('89'),
  )
  assert.ok(permanent)
  assert.equal(rules.isCardAccessible(permanent, subject, rules.emptySelections()), false)
  const lvl1 = cards.find(
    (c) => c.faction_code === 'guardian' && (c.xp ?? 0) === 1 && c.type_code === 'event',
  )
  assert.ok(lvl1)
  assert.equal(rules.isCardAccessible(lvl1, subject, rules.emptySelections()), false)
})
