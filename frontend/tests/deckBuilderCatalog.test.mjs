import assert from 'node:assert/strict'
import fs from 'node:fs'
import { resolve } from 'node:path'
import { before, after, test } from 'node:test'
import { createServer } from 'vite'

// The builder catalog (Phase 3): joins engine CardDefs with the real slim
// ArkhamDB export and exercises the collection filters, slot subtabs,
// buildable flags and right-panel grouping against actual card shapes.

const root = resolve('.')
const cards = JSON.parse(fs.readFileSync(resolve(root, 'public/cards/cards_en.json'), 'utf8'))
const byCode = new Map(cards.map((c) => [c.code, c]))
const lookup = (code) => byCode.get(code) ?? byCode.get(`${code}a`) ?? null

let server
let catalog
before(async () => {
  server = await createServer({
    root,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  catalog = await server.ssrLoadModule('/src/arkham/deckBuilderCatalog.ts')
})
after(async () => {
  await server?.close()
})

// Minimal engine defs for the cards under test; fields mirror what the server
// sends (CardDef.hs): classSymbols capitalized, slots as SlotType names.
const def = (art, cardType, classSymbols, extra = {}) => ({
  cardCode: `c${art}`,
  art,
  cardType,
  classSymbols,
  level: extra.level ?? 0,
  name: { title: lookup(art)?.real_name ?? art, subtitle: null },
  cardTraits: [],
  skills: [],
  cost: extra.cost ?? null,
  otherSide: null,
  doubleSided: false,
  meta: {},
  errata: null,
  slots: extra.slots ?? [],
  bondedWith: extra.bondedWith ?? [],
  encounterSet: extra.encounterSet ?? null,
})

const roland = lookup('01001')

const defs = [
  def('01016', 'AssetType', ['Guardian'], { slots: ['HandSlot'] }),
  def('01017', 'AssetType', ['Guardian']),
  def('01039', 'SkillType', ['Seeker']),
  def('01006', 'AssetType', ['Neutral'], { slots: ['HandSlot'] }),
  def('02014', 'AssetType', ['Neutral']),
  def('02305', 'AssetType', ['Rogue'], { level: 4, slots: ['AccessorySlot'] }),
  def('05316', 'AssetType', ['Mystic'], { slots: ['ArcaneSlot'], bondedWith: [[3, 'c05317']] }),
  def('05317', 'AssetType', ['Mystic'], { slots: ['ArcaneSlot'] }),
  def('06020', 'AssetType', ['Guardian']),
  def('02310', 'AssetType', ['Neutral'], { level: 5, slots: ['AllySlot'] }),
  // A two-slot asset: appears under both hand and arcane subtabs.
  def('10035', 'AssetType', ['Guardian'], {
    level: 4,
    slots: ['HandSlot', 'ArcaneSlot', 'HandSlot'],
  }),
  // Campaign card (encounter set) and investigator: never in the collection.
  def('01000', 'AssetType', ['Neutral'], { encounterSet: 'core' }),
  def('01001', 'InvestigatorType', ['Guardian', 'Seeker']),
]

const build = (investigator = roland) => catalog.buildCatalog(defs, investigator, lookup)
const entry = (list, art) => list.find((c) => c.art === art)

test('buildCatalog excludes investigators, weaknesses, campaign and homebrew cards', () => {
  const list = build()
  assert.ok(!entry(list, '01001'), 'investigator excluded')
  assert.ok(!entry(list, '01000'), 'campaign card excluded')
  assert.ok(!list.some((c) => c.art === '01007'), 'signature weakness excluded')
  const homebrew = def(':test-box:001', 'AssetType', ['Guardian'])
  const custom = def('*custom1', 'AssetType', ['Guardian'])
  const joined = catalog.buildCatalog([...defs, homebrew, custom], roland, lookup)
  assert.ok(!joined.some((c) => c.art.startsWith(':') || c.art.startsWith('*')))
  assert.ok(entry(list, '01016'))
  assert.ok(entry(list, '01039'))
})

test('slotTokens dedupes Hand x2 and keeps combined slots', () => {
  assert.deepEqual(catalog.slotTokens({ slots: ['HandSlot', 'HandSlot'] }), ['hand'])
  assert.deepEqual(catalog.slotTokens({ slots: ['HandSlot', 'ArcaneSlot'] }), ['hand', 'arcane'])
  assert.deepEqual(catalog.slotTokens({ slots: [] }), [])
  assert.deepEqual(catalog.slotTokens({ slots: ['TarotSlot', 'HeadSlot'] }), ['tarot', 'head'])
  assert.deepEqual(entry(build(), '10035').slots, ['hand', 'arcane'])
})

test('buildable flags: access, deck-only, bonded, signature', () => {
  const list = build()
  assert.equal(entry(list, '01016').buildable, true, 'guardian 0 accessible to Roland')
  assert.equal(entry(list, '01039').buildable, true, 'seeker 0 accessible to Roland')
  assert.equal(entry(list, '02305').buildable, false, 'rogue 4 not accessible to Roland')
  assert.equal(entry(list, '02014').buildable, false, 'Duke is deck-only for Pete')
  assert.equal(entry(list, '05317').buildable, false, 'Blood-Rite is bonded')
  assert.equal(entry(list, '05317').bonded, true)
  assert.equal(entry(list, '01006').buildable, false, 'signature is locked, not manually addable')
  assert.equal(entry(list, '01006').signature, true)
  // Duke is Pete's signature: auto-added and locked for him, deck-only-locked
  // for everyone else (Roland above).
  const peteList = build(lookup('02005'))
  assert.equal(entry(peteList, '02014').signature, true)
  assert.equal(entry(peteList, '02014').buildable, false)
})

test('copy ceilings and size costs come from the printed fields', () => {
  const list = build()
  assert.equal(entry(list, '01016').maxCopies, 2)
  assert.equal(entry(list, '06020').maxCopies, 3, 'myriad')
  assert.equal(entry(list, '02305').maxCopies, 1, 'exceptional')
  assert.equal(entry(list, '02305').sizeCost, 2, 'exceptional costs two deck slots')
  assert.equal(entry(list, '05317').maxCopies, 0, 'bonded never addable')
})

test('availableClasses and accessOptions expand the deck_options union', () => {
  assert.deepEqual(catalog.availableClasses(roland), ['guardian', 'seeker', 'neutral'])
  assert.deepEqual(catalog.accessOptions(roland), [
    { faction: 'guardian', min: 0, max: 5 },
    { faction: 'seeker', min: 0, max: 2 },
    { faction: 'neutral', min: 0, max: 5 },
  ])
  // No deck_options data: the class filter degrades to every class.
  assert.deepEqual(catalog.availableClasses(null), [...catalog.CLASS_ORDER])
})

test('filterCatalog is conjunctive across cycle/type/slot/class/buildable', () => {
  const list = build()
  const filters = { ...catalog.defaultCatalogFilters(), buildableOnly: false }
  const withFilters = (over) => catalog.filterCatalog(list, { ...filters, ...over }, roland)

  assert.ok(withFilters({ type: 'skill' }).every((c) => c.type === 'skill'))
  assert.ok(withFilters({ type: 'asset', slot: 'hand' }).some((c) => c.art === '10035'))
  assert.ok(!withFilters({ type: 'asset', slot: 'hand' }).some((c) => c.art === '01017'))
  assert.ok(withFilters({ type: 'asset', slot: 'arcane' }).some((c) => c.art === '10035'))
  assert.ok(withFilters({ type: 'asset', slot: 'none' }).some((c) => c.art === '01017'))
  assert.ok(withFilters({ cycle: 1 }).every((c) => c.cycle === 1))
  assert.ok(!withFilters({ cycle: 2 }).some((c) => c.art === '01016'))

  // WP9: a concrete class tab is EXACT; neutral rides only in 'all'/neutral.
  const guardian = withFilters({ classFilter: 'guardian' })
  assert.ok(guardian.some((c) => c.art === '01016'))
  assert.ok(!guardian.some((c) => c.art === '01006'), 'neutral no longer leaks in')
  assert.ok(!guardian.some((c) => c.art === '01039'), 'seeker excluded')
  const neutral = withFilters({ classFilter: 'neutral' })
  assert.ok(neutral.some((c) => c.art === '01006'))
  assert.ok(!neutral.some((c) => c.art === '01016'))
  const all = withFilters({ classFilter: 'all' })
  assert.ok(!all.some((c) => c.art === '02305'), 'rogue outside the available union')

  // buildableOnly hides the off-class, deck-only and bonded cards.
  const buildable = withFilters({ buildableOnly: true })
  assert.ok(!buildable.some((c) => ['02305', '02014', '05317', '01006'].includes(c.art)))
})

test('search is multi-word AND and hits localized aliases and codes', () => {
  const list = build()
  const filters = { ...catalog.defaultCatalogFilters(), buildableOnly: false }
  const search = (query) => catalog.filterCatalog(list, { ...filters, query }, roland)
  assert.deepEqual(
    search('physical training').map((c) => c.art),
    ['01017'],
  )
  assert.deepEqual(
    search('01017').map((c) => c.art),
    ['01017'],
  )
  assert.deepEqual(
    search('training physical').map((c) => c.art),
    ['01017'],
  )
  assert.equal(search('physical nonexistent').length, 0)
  // The displayed name plus the untranslated real_name both answer.
  const zhLookup = (code) => {
    const card = lookup(code)
    return card ? { ...card, name: `中文名${code}` } : null
  }
  const zhList = catalog.buildCatalog(defs, roland, zhLookup)
  const zhFilters = { ...catalog.defaultCatalogFilters(), buildableOnly: false }
  assert.deepEqual(
    catalog.filterCatalog(zhList, { ...zhFilters, query: `中文名01017` }, roland).map((c) => c.art),
    ['01017'],
  )
  assert.deepEqual(
    catalog
      .filterCatalog(zhList, { ...zhFilters, query: 'physical training' }, roland)
      .map((c) => c.art),
    ['01017'],
  )
})

test('sorts: code default, name, level, cost', () => {
  const list = build()
  const filters = { ...catalog.defaultCatalogFilters(), buildableOnly: false }
  const sorted = (sort) =>
    catalog.filterCatalog(list, { ...filters, sort }, roland).map((c) => c.art)
  const byCode = sorted('code')
  assert.deepEqual(
    byCode,
    [...byCode].sort((a, b) => parseInt(a) - parseInt(b)),
  )
  const byLevel = sorted('level')
  const levels = byLevel.map((art) => entry(list, art).level)
  assert.deepEqual(
    levels,
    [...levels].sort((a, b) => a - b),
  )
  const byName = sorted('name')
  const names = byName.map((art) => entry(list, art).name)
  assert.deepEqual(
    names,
    [...names].sort((a, b) => a.localeCompare(b)),
  )
})

test('groupDeckSlots splits main/locked and reports bonded auto-imports', () => {
  const defByCode = new Map(defs.map((d) => [d.art, d]))
  const slots = {
    '01016': 2, // hand asset
    '01017': 1, // slotless asset
    '01039': 2, // skill
    '05316': 1, // bonded source
    '01006': 1, // signature (locked)
    '01007': 1, // signature weakness (locked)
    c01000: 1, // random basic weakness placeholder (locked)
  }
  const grouping = catalog.groupDeckSlots(slots, roland, lookup, defByCode)
  const keys = grouping.sections.map((s) => s.key)
  assert.deepEqual(keys, ['asset:hand', 'asset:arcane', 'asset:none', 'skill'])
  const hand = grouping.sections[0]
  assert.equal(hand.count, 2)
  assert.deepEqual(
    hand.rows.map((r) => r.code),
    ['01016'],
  )
  // Signatures first, then weaknesses (Cover Up before the random placeholder).
  assert.deepEqual(
    grouping.locked.map((r) => r.code),
    ['01006', '01007', '01000'],
  )
  assert.ok(grouping.locked.every((r) => r.locked))
  // D6: Occult Lexicon brings 3 Blood-Rites per copy, display-only.
  assert.deepEqual(grouping.bonded, [
    { code: '05317', name: lookup('05317').name, count: 3, sourceName: lookup('05316').name },
  ])
})

// ── WP8 (r7): catalog consumes the single-source predicates ──

test('WP8 Zoey buildable pool excludes every printed version of other signatures', () => {
  const versions = [
    '01006',
    '01008',
    '01010',
    '01012',
    '01014',
    '01506',
    '01508',
    '01510',
    '01512',
    '01514',
    '90002',
    '90009',
    '90018',
    '90030',
    '90039',
  ]
  const extraDefs = versions.map((art) =>
    def(art, 'AssetType', ['Neutral'], { slots: ['HandSlot'] }),
  )
  const list = catalog.buildCatalog([...defs, ...extraDefs], lookup('02001'), lookup)
  for (const art of versions) {
    const card = entry(list, art)
    assert.ok(card, `${art} present in the unfiltered catalog`)
    assert.equal(card.deckOnly, true, art)
    assert.equal(card.buildable, false, art)
  }
  const shown = catalog.filterCatalog(list, catalog.defaultCatalogFilters(), lookup('02001'))
  for (const art of versions) assert.ok(!entry(shown, art), `${art} hidden under buildableOnly`)
})

test('WP8 variant Roland owns his signatures; 01506 is signature, not buildable', () => {
  const extraDefs = [def('01506', 'AssetType', ['Neutral'], { slots: ['HandSlot'] })]
  for (const code of ['01001', '01501', '90024', '98004']) {
    const list = catalog.buildCatalog([...defs, ...extraDefs], lookup(code), lookup)
    const own = entry(list, '01006')
    assert.equal(own.signature, true, code)
    assert.equal(own.deckOnly, false, code)
    assert.equal(own.buildable, false, code)
    const revised = entry(list, '01506')
    assert.equal(revised.signature, true, `${code} 01506 signature by title`)
    assert.equal(revised.buildable, false, code)
  }
})

test('WP8-C unresolvable investigator yields an empty pool (fail-closed)', () => {
  assert.deepEqual(catalog.buildCatalog(defs, null, lookup), [])
})

/* --- WP9 level filter / sort direction / summary --- */

test('WP9 level filter is conjunctive and sortDir reverses every comparator', () => {
  const list = build()
  const base = { ...catalog.defaultCatalogFilters(), buildableOnly: false }
  const lvl0 = catalog.filterCatalog(list, { ...base, level: 0 }, roland)
  assert.ok(lvl0.length > 0)
  assert.ok(lvl0.every((c) => (c.level ?? 0) === 0))
  assert.ok(
    !catalog.filterCatalog(list, { ...base, level: 5 }, roland).some((c) => (c.level ?? 0) !== 5),
  )
  for (const sort of ['code', 'name', 'level', 'cost']) {
    const asc = catalog.filterCatalog(list, { ...base, sort, sortDir: 'asc' }, roland)
    const desc = catalog.filterCatalog(list, { ...base, sort, sortDir: 'desc' }, roland)
    assert.deepEqual(
      desc.map((c) => c.art),
      [...asc.map((c) => c.art)].reverse(),
    )
  }
})

test('WP9 accessSummary surfaces splash edges, selects and the data-missing flag', () => {
  const zoey = lookup('02001')
  const s = catalog.accessSummary(zoey)
  assert.ok(s.edges.some((e) => e.kind === 'splash' && e.limit === 5))
  assert.equal(s.size, 30)
  assert.equal(s.dataMissing, false)
  const mandy = lookup('06002')
  const ms = catalog.accessSummary(mandy, {
    deckSize: 40,
    factionChoices: ['rogue'],
    optionChoices: {},
  })
  assert.equal(ms.size, 40)
  assert.ok(ms.selects.some((d) => d.kind === 'size' && d.sizes.includes(50)))
  const rows = ms.rows.map((r) => r.faction)
  assert.ok(rows.includes('rogue') && !rows.includes('mystic'))
  const missing = catalog.accessSummary({ code: 'x' })
  assert.equal(missing.dataMissing, true)
  /* WP10 (r8 B2): no upstream deck size -> null, the panel shows an em dash. */
  assert.equal(missing.size, null)
})

/* --- G-WP9-SORT8: eight comparators, direction, null-last XP, stable ties --- */

test('WP9 sort8: all eight modes order correctly and reverse with direction', () => {
  const list = build()
  const base = { ...catalog.defaultCatalogFilters(), buildableOnly: false }
  const modes = ['code', 'name', 'level', 'cost', 'class', 'type', 'xp', 'slot']
  const classRank = (c) => {
    const idx = c.classes.map((f) => catalog.CLASS_ORDER.indexOf(f)).filter((i) => i >= 0)
    return idx.length ? Math.min(...idx) : catalog.CLASS_ORDER.length
  }
  const typeRank = (c) => {
    const i = catalog.TYPE_ORDER.indexOf(c.type)
    return i >= 0 ? i : catalog.TYPE_ORDER.length
  }
  const slotRank = (c) => {
    const idx = c.slots.map((s) => catalog.SLOT_ORDER.indexOf(s)).filter((i) => i >= 0)
    return idx.length ? Math.min(...idx) : catalog.SLOT_ORDER.length
  }
  const ranks = { class: classRank, type: typeRank, slot: slotRank }
  for (const mode of modes) {
    const asc = catalog.filterCatalog(list, { ...base, sort: mode, sortDir: 'asc' }, roland)
    const desc = catalog.filterCatalog(list, { ...base, sort: mode, sortDir: 'desc' }, roland)
    assert.equal(asc.length, desc.length)
    assert.ok(asc.length > 0)
    if (mode === 'xp') {
      /* null XP stays last in BOTH directions; the numeric head reverses */
      for (const dir of [asc, desc]) {
        const nulls = dir.filter((c) => (c.db?.xp ?? null) === null)
        const nums = dir.filter((c) => (c.db?.xp ?? null) !== null)
        assert.deepEqual(dir.slice(nums.length), nulls)
      }
      const an = asc.filter((c) => (c.db?.xp ?? null) !== null).map((c) => c.db.xp)
      const dn = desc.filter((c) => (c.db?.xp ?? null) !== null).map((c) => c.db.xp)
      assert.deepEqual(dn, [...an].reverse())
      continue
    }
    assert.deepEqual(
      desc.map((c) => c.art),
      [...asc.map((c) => c.art)].reverse(),
      mode,
    )
    if (ranks[mode]) {
      const seq = asc.map(ranks[mode])
      assert.deepEqual(
        seq,
        [...seq].sort((a, b) => a - b),
        `${mode} asc ranks`,
      )
      /* stable tiebreak: equal ranks keep code order */
      for (let i = 1; i < asc.length; i++) {
        if (ranks[mode](asc[i]) === ranks[mode](asc[i - 1])) {
          assert.ok(parseInt(asc[i - 1].art, 10) <= parseInt(asc[i].art, 10), `${mode} tie`)
        }
      }
    }
  }
})
