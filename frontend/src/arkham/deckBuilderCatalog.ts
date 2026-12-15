/* The deckbuilder's collection catalog and deck grouping (gap G7 UI support).
 *
 * Pure and lookup-injected like deckBuilderRules: the page joins the engine
 * CardDef catalog (cards store, read-only) with the localized ArkhamDB records
 * (dbCards store) once, then filters/sorts/groups the joined entries. Search
 * reuses filterCardChoices (multi-word AND over name/subtitle/code/text/traits,
 * plus `aliases` for the localized and untranslated names -- the Cards.vue
 * search-index pattern); structural filters (cycle/type/slot/class/buildable)
 * are conjunctive and order-independent (interaction-analysis §3.2).
 *
 * Slot membership reads CardDef.slots (the engine's decoded SlotType list,
 * G4) rather than parsing the printed slot text: "Hand x2" is two HandSlot
 * entries and a combined "Hand. Arcane" is both, so one card appears under
 * every slot it occupies. Bonded cards follow D6: never buildable, and their
 * source cards' bondedWith pairs drive the display-only info rows. */
import sets from '@/arkham/data/sets.json'
import type { CardDef } from '@/arkham/types/CardDef'
import type { ArkhamDBCard } from '@/stores/dbCards'
import { isCampaignCard } from '@/arkham/earnableCards'
import { isCustomCardCode } from '@/arkham/customCards'
import { normalizeCardCode } from '@/arkham/deckRestrictions'
import { cardCost } from '@/arkham/cardDetails'
import { filterCardChoices, type CardChoiceCandidate } from '@/arkham/cardChoiceFilter'
import {
  canManuallyAdd,
  effectiveOptions,
  isBonded,
  isCardAccessible,
  isDeckOnlyLocked,
  isSignatureCard,
  maxCopies,
  satisfiesSecondaryPrerequisite,
  signatureCodes,
  sizeCost,
  type CardLookup,
  type DeckSelections,
} from '@/arkham/deckBuilderRules'
import { disciplineChoice, signatureCount, spiritDeckInfo } from '@/arkham/deckSpecialRules'

export const CLASS_ORDER = ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral'] as const

/* The type tabs (interaction-analysis §3.2.2): asset/event/skill only --
 * weaknesses and campaign cards never enter the manual-add collection. */
export type CatalogType = 'asset' | 'event' | 'skill'

const TYPE_BY_CARDTYPE: Record<string, CatalogType> = {
  AssetType: 'asset',
  EventType: 'event',
  SkillType: 'skill',
}

/* Slot subtabs (§3.2.3, Tarot/Head included per the README default). Tokens
 * are the SlotType constructor names lowercased without the suffix. */
export const SLOT_ORDER = ['hand', 'ally', 'arcane', 'body', 'accessory', 'tarot', 'head'] as const
export type SlotToken = (typeof SLOT_ORDER)[number]

const SLOT_TOKENS: Record<string, SlotToken> = {
  HandSlot: 'hand',
  AllySlot: 'ally',
  ArcaneSlot: 'arcane',
  BodySlot: 'body',
  AccessorySlot: 'accessory',
  TarotSlot: 'tarot',
  HeadSlot: 'head',
}

export function slotTokens(def: CardDef): SlotToken[] {
  const tokens = new Set<SlotToken>()
  for (const slot of def.slots ?? []) {
    const token = SLOT_TOKENS[slot]
    if (token) tokens.add(token)
  }
  return SLOT_ORDER.filter((token) => tokens.has(token))
}

export interface CatalogCard extends CardChoiceCandidate {
  def: CardDef
  db: ArkhamDBCard | null
  art: string
  type: CatalogType
  slots: SlotToken[]
  cycle: number | null
  bonded: boolean
  signature: boolean
  /* Locked to another investigator (restrictions.investigator excludes this one). */
  deckOnly: boolean
  /* Within the investigator's faction+level access. */
  accessible: boolean
  /* May be manually added: accessible, not bonded, not deck-only-locked, not
   * an already-locked signature, and known to the card data. */
  buildable: boolean
  maxCopies: number
  sizeCost: number
}

const setByArt = (art: string) => {
  const number = parseInt(art, 10)
  if (Number.isNaN(number)) return undefined
  return (sets as { code: string; min: number; max: number; cycle: number }[]).find(
    (set) => number >= set.min && number <= set.max,
  )
}

/* The factions the investigator may build from: the union of the deck_options
 * faction lists plus neutral. With no deck_options data the filter degrades to
 * every class (access itself is not enforced either -- deckBuilderRules). */
export function availableClasses(
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): string[] {
  const options = investigator?.deck_options
  if (!options || options.length === 0) return [...CLASS_ORDER]
  const factions = new Set<string>(['neutral'])
  for (const option of effectiveOptions(investigator, selections).grants) {
    for (const faction of option.faction ?? []) factions.add(faction)
  }
  return CLASS_ORDER.filter((faction) => factions.has(faction))
}

/* The left panel's access text, expanded per faction (Roland: guardian 0-5,
 * neutral 0-5, seeker 0-2). Only the mainstream faction+level entries; the
 * deferred edge variants grant nothing here, matching deckBuilderRules. */
/* WP9/r10: aggregate the union of every grant's range per faction (first-entry
 * wins used to hide wider splashes), and surface the faction-less allowance /
 * trait grants as summary edges so the splash rule is visible, not card-back
 * only. Display only -- authorization stays in deckBuilderRules. */
export function accessOptions(
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): { faction: string; min: number; max: number }[] {
  const byFaction = new Map<string, { min: number; max: number }>()
  for (const option of effectiveOptions(investigator, selections).grants) {
    if (!option.faction || !option.level) continue
    for (const faction of option.faction) {
      const cur = byFaction.get(faction)
      if (!cur) byFaction.set(faction, { min: option.level.min, max: option.level.max })
      else {
        cur.min = Math.min(cur.min, option.level.min)
        cur.max = Math.max(cur.max, option.level.max)
      }
    }
  }
  return CLASS_ORDER.filter((faction) => byFaction.has(faction)).map((faction) => ({
    faction,
    ...byFaction.get(faction)!,
  }))
}

export type AccessEdge = {
  kind: 'splash' | 'trait' | 'limit'
  min: number
  max: number
  limit?: number
  traits?: string[]
  factions?: string[]
}

/* The faction-less / trait grants the faction rows cannot express (Zoey's
 * "<=5 other-class level 0", parallel Zoey's Blessed/Charm 0-4). */
export function accessEdges(
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): AccessEdge[] {
  const edges: AccessEdge[] = []
  for (const option of effectiveOptions(investigator, selections).grants) {
    if (option.faction && option.faction.length > 0) continue
    if (!option.level) continue
    const kind: AccessEdge['kind'] = option.trait
      ? 'trait'
      : option.limit !== undefined
        ? 'splash'
        : 'limit'
    edges.push({
      kind,
      min: option.level.min,
      max: option.level.max,
      limit: option.limit,
      traits: option.trait,
      factions: option.faction,
    })
  }
  return edges
}

/* Select families the left panel must surface (WP9 S5). Keys match the store's
 * DeckSelections shape: faction selects by occurrence index, option selects by
 * id/name. */
export type SelectDescriptor =
  | { kind: 'size'; name: string; sizes: number[] }
  | { kind: 'faction'; index: number; name: string; options: string[] }
  | { kind: 'option'; key: string; name: string; options: { id: string; name: string }[] }
  /* WP12 (r11 S8): Lily's Discipline multi-choice; names resolve via lookup. */
  | { kind: 'discipline'; name: string; options: string[] }

export function selectDescriptors(investigator: ArkhamDBCard | null): SelectDescriptor[] {
  const out: SelectDescriptor[] = []
  let factionIndex = 0
  for (const option of investigator?.deck_options ?? []) {
    if (option.deck_size_select) {
      out.push({
        kind: 'size',
        name: option.name ?? 'Deck Size',
        sizes: option.deck_size_select.map((s) => parseInt(s, 10)),
      })
    } else if (option.faction_select) {
      out.push({
        kind: 'faction',
        index: factionIndex,
        name: option.name ?? 'Class Choice',
        options: option.faction_select,
      })
      factionIndex += 1
    } else if (option.option_select) {
      out.push({
        kind: 'option',
        key: option.id ?? option.name ?? 'option',
        name: option.name ?? 'Choice',
        options: option.option_select.map((o) => ({ id: o.id, name: o.name })),
      })
    }
  }
  /* WP12 (r11 S8): the Discipline choice is prose-only, so its descriptor comes
   * from the supplement layer, not deck_options. */
  const discipline = investigator
    ? disciplineChoice[normalizeCardCode(investigator.code)]
    : undefined
  if (discipline) {
    out.push({ kind: 'discipline', name: 'Discipline Choice', options: discipline.options })
  }
  return out
}

/* One renderable summary for the left panel and (WP10) the investigator
 * details: faction ranges + splash/trait edges + target size + selects. */
export function accessSummary(
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
  lookup?: CardLookup,
  slots?: Record<string, number>,
): {
  rows: { faction: string; min: number; max: number }[]
  edges: AccessEdge[]
  /* WP10 (r8 B2): null when the record carries no deck size upstream -- the
   * panel shows an em dash instead of silently claiming 30. The store keeps a
   * numeric fallback for legality arithmetic only. */
  size: number | null
  selects: SelectDescriptor[]
  dataMissing: boolean
  /* WP12 (r11 S7): hunch progress badge + parallel Jim spirit-deck info. */
  secondary: { need: number; have: number } | null
  spirit: { size: number; allyCount: number; allyLevel: [number, number]; fixed: string[] } | null
} {
  const { sizeOverride, sizeBonus } = effectiveOptions(investigator, selections)
  const printed = investigator?.deck_requirements?.size
  const code = investigator ? normalizeCardCode(investigator.code) : ''
  return {
    rows: accessOptions(investigator, selections),
    edges: accessEdges(investigator, selections),
    size:
      sizeOverride !== null
        ? sizeOverride + sizeBonus
        : printed !== undefined
          ? printed + sizeBonus
          : null,
    selects: selectDescriptors(investigator),
    dataMissing: !investigator?.deck_options || investigator.deck_options.length === 0,
    secondary: lookup && slots ? satisfiesSecondaryPrerequisite(slots, investigator, lookup) : null,
    spirit: spiritDeckInfo[code] ?? null,
  }
}

/* WP17 ISSUE-6: memo so the confirm task never rebuilds the pool. The picker
   preview warms the entry while the user reads the dossier sheet. */
const catalogMemo = new Map<string, CatalogCard[]>()
export function buildCatalog(
  cards: CardDef[],
  investigator: ArkhamDBCard | null,
  lookup: CardLookup,
  selections?: DeckSelections | null,
): CatalogCard[] {
  const memoKey = `${investigator?.code ?? ''}|${cards.length}|${JSON.stringify(selections ?? null)}`
  const hit = catalogMemo.get(memoKey)
  if (hit) return hit
  performance.mark('wp17:catalog:start')
  // WP8-C fail-closed: an unresolvable investigator cannot prove ownership or
  // access, so the pool is empty (the page shows an explicit empty state) --
  // never the full 1655-card fail-open pool.
  if (!investigator) return []
  const entries: CatalogCard[] = []

  for (const def of cards) {
    const type = TYPE_BY_CARDTYPE[def.cardType]
    if (!type) continue
    if (isCampaignCard(def)) continue
    // MVP is official printed cards only (interaction-analysis §4): no custom
    // library cards and no homebrew boxes (`:box:NNN` art).
    if (isCustomCardCode(def.art) || def.art.startsWith(':')) continue

    const db = lookup(def.art)
    if (db?.subtype_code || db?.type_code === 'investigator') continue

    const art = def.art
    const set = setByArt(art)
    const title = db?.name ?? def.name.title
    const subtitle = db?.subname ?? def.name.subtitle ?? ''
    // WP8 single source: ownership / signature / buildable all come from the
    // rules predicates (no inline restrictions reading here).
    const deckOnly = db ? isDeckOnlyLocked(db, investigator) : false
    const bonded = db ? isBonded(db) : false
    const signature = db ? isSignatureCard(db, investigator, lookup, selections) : false
    const accessible = db ? isCardAccessible(db, investigator, selections) : false

    entries.push({
      index: entries.length,
      def,
      db,
      art,
      code: art,
      name: title,
      subtitle,
      aliases: [
        ...new Set([db?.name, db?.real_name, def.name.title].filter((n): n is string => !!n)),
      ],
      classes: def.classSymbols.map((symbol) => symbol.toLowerCase()),
      type,
      level: def.level ?? 0,
      traits: [...def.cardTraits, ...(db?.traits?.split('.') ?? [])]
        .map((trait) => trait.trim().toLowerCase())
        .filter(Boolean),
      text: [db?.text, db?.real_text].filter((t): t is string => !!t).join(' '),
      pack: set?.code ?? '',
      custom: false,
      slots: slotTokens(def),
      cycle: set?.cycle ?? null,
      bonded,
      signature,
      deckOnly,
      accessible,
      buildable: db ? canManuallyAdd(db, investigator, lookup, selections) : false,
      maxCopies: db ? maxCopies(db) : 0,
      sizeCost: db ? sizeCost(db) : 1,
    })
  }

  return entries
  if (catalogMemo.size > 8) catalogMemo.delete(catalogMemo.keys().next().value as string)
  catalogMemo.set(memoKey, entries)
  performance.mark('wp17:catalog:end')
  performance.measure('wp17:catalog', 'wp17:catalog:start', 'wp17:catalog:end')
}

export type CatalogSort = 'code' | 'name' | 'level' | 'cost' | 'class' | 'type' | 'xp' | 'slot'
export type SortDir = 'asc' | 'desc'

export interface CatalogFilters {
  query: string
  cycle: number | null
  type: 'all' | CatalogType
  /* 'all', a SlotToken, or 'none' (assets that occupy no slot). Only meaningful
   * while type === 'asset'; the page resets it otherwise. */
  slot: string
  /* 'all' (the investigator's available classes) or ONE faction, exactly:
   * neutral cards belong to the neutral tab / 'all' only (WP9 semantics). */
  classFilter: string
  /* WP9/r10: 'all' or one printed level, conjunctive with buildableOnly. */
  level: 'all' | number
  buildableOnly: boolean
  /* Issue-4: multi-select facet filters, AND-combined with every other
   * dimension. Empty array = no constraint. factions/slots are OR within the
   * facet, AND across facets; costs are resource-cost buckets. */
  factions: string[]
  slots: string[]
  costs: string[]
  sort: CatalogSort
  sortDir: SortDir
}

export const defaultCatalogFilters = (): CatalogFilters => ({
  query: '',
  cycle: null,
  type: 'all',
  slot: 'all',
  classFilter: 'all',
  level: 'all',
  buildableOnly: true,
  factions: [],
  slots: [],
  costs: [],
  sort: 'code',
  sortDir: 'asc',
})

/* Issue-4: resource-cost buckets. A null cost (skills, some events) has no
 * bucket and therefore never matches a cost filter. */
export const COST_BUCKETS = ['0', '1', '2', '3', '4+'] as const
export function costBucket(cost: number | null | undefined): string | null {
  if (cost === null || cost === undefined) return null
  return cost >= 4 ? '4+' : String(cost)
}

/* Issue-4: the facet predicate, pure so it can be unit-tested without an
 * investigator. OR inside a facet, AND across facets and with the caller. */
export function matchesFacets(
  card: { classes: string[]; slots: SlotToken[]; cost: number | null },
  f: { factions: string[]; slots: string[]; costs: string[] },
): boolean {
  if (f.factions.length > 0 && !card.classes.some((c) => f.factions.includes(c))) return false
  if (f.slots.length > 0) {
    const hit =
      (f.slots.includes('none') && card.slots.length === 0) ||
      card.slots.some((s) => f.slots.includes(s))
    if (!hit) return false
  }
  if (f.costs.length > 0) {
    const bucket = costBucket(card.cost)
    if (bucket === null || !f.costs.includes(bucket)) return false
  }
  return true
}

const byCode = (a: CatalogCard, b: CatalogCard) =>
  parseInt(a.art, 10) - parseInt(b.art, 10) || a.art.localeCompare(b.art)

function sortCatalog(cards: CatalogCard[], sort: CatalogSort, dir: SortDir = 'asc'): CatalogCard[] {
  const sorted = [...cards]
  const sign = dir === 'desc' ? -1 : 1
  const tie = (a: CatalogCard, b: CatalogCard) => sign * byCode(a, b)
  switch (sort) {
    case 'name':
      return sorted.sort((a, b) => sign * a.name.localeCompare(b.name) || tie(a, b))
    case 'level':
      return sorted.sort((a, b) => sign * ((a.level ?? 0) - (b.level ?? 0)) || tie(a, b))
    case 'cost':
      return sorted.sort(
        (a, b) =>
          sign * ((cardCost(a.def) ?? Infinity) - (cardCost(b.def) ?? Infinity)) || tie(a, b),
      )
    case 'class': {
      const rank = (c: CatalogCard) => {
        const idx = c.classes
          .map((cls) => CLASS_ORDER.indexOf(cls as (typeof CLASS_ORDER)[number]))
          .filter((i) => i >= 0)
        return idx.length ? Math.min(...idx) : CLASS_ORDER.length
      }
      return sorted.sort((a, b) => sign * (rank(a) - rank(b)) || tie(a, b))
    }
    case 'type': {
      const rank = (c: CatalogCard) => {
        const i = TYPE_ORDER.indexOf(c.type)
        return i >= 0 ? i : TYPE_ORDER.length
      }
      return sorted.sort((a, b) => sign * (rank(a) - rank(b)) || tie(a, b))
    }
    case 'xp': {
      /* Printed XP; cards without a level (null) stay LAST in both directions. */
      const xp = (c: CatalogCard) => c.db?.xp ?? null
      return sorted.sort((a, b) => {
        const xa = xp(a)
        const xb = xp(b)
        if (xa === null && xb === null) return tie(a, b)
        if (xa === null) return 1
        if (xb === null) return -1
        return sign * (xa - xb) || tie(a, b)
      })
    }
    case 'slot': {
      const rank = (c: CatalogCard) => {
        const idx = c.slots.map((sl) => SLOT_ORDER.indexOf(sl)).filter((i) => i >= 0)
        return idx.length ? Math.min(...idx) : SLOT_ORDER.length
      }
      return sorted.sort((a, b) => sign * (rank(a) - rank(b)) || tie(a, b))
    }
    default:
      return sorted.sort(tie)
  }
}

/* Conjunctive structural filters, then the shared query semantics. The sort is
 * applied before filterCardChoices with sort:'original' so the chosen order
 * survives the query pass. */
/* WP18 P0: memo the filter+sort pass too -- the picker preview warms it while
   the dossier sheet is open, so the confirm task never sorts 622 entries. */
const filterMemo = new WeakMap<CatalogCard[], Map<string, CatalogCard[]>>()
export function filterCatalog(
  cards: CatalogCard[],
  filters: CatalogFilters,
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): CatalogCard[] {
  const key = `${JSON.stringify(filters)}|${investigator?.code ?? ''}|${JSON.stringify(selections ?? null)}`
  let per = filterMemo.get(cards)
  if (!per) {
    per = new Map()
    filterMemo.set(cards, per)
  }
  const hit = per.get(key)
  if (hit) return hit
  const out = filterCatalogUncached(cards, filters, investigator, selections)
  if (per.size > 12) per.delete(per.keys().next().value as string)
  per.set(key, out)
  return out
}

function filterCatalogUncached(
  cards: CatalogCard[],
  filters: CatalogFilters,
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): CatalogCard[] {
  const classes = availableClasses(investigator, selections)
  const structural = cards.filter((card) => {
    if (filters.cycle !== null && card.cycle !== filters.cycle) return false
    if (filters.type !== 'all' && card.type !== filters.type) return false
    if (filters.slot !== 'all') {
      if (filters.slot === 'none') {
        if (card.slots.length > 0) return false
      } else if (!card.slots.includes(filters.slot as SlotToken)) {
        return false
      }
    }
    if (filters.classFilter === 'all') {
      if (!card.classes.some((cls) => classes.includes(cls))) return false
    } else if (!card.classes.includes(filters.classFilter)) {
      /* WP9: a concrete class tab is exact -- neutral no longer leaks in. */
      return false
    }
    if (filters.level !== 'all' && (card.level ?? 0) !== filters.level) return false
    if (filters.buildableOnly && !card.buildable) return false
    if (
      !matchesFacets(
        { classes: card.classes, slots: card.slots, cost: cardCost(card.def) ?? null },
        filters,
      )
    )
      return false
    return true
  })

  return filterCardChoices(sortCatalog(structural, filters.sort, filters.sortDir), {
    query: filters.query,
    className: '',
    type: '',
    level: '',
    trait: '',
    pack: '',
    includeCustom: true,
    sort: 'original',
  })
}

/* ── Right-panel grouping (interaction-analysis §3.5) ─────────────────────── */

export interface DeckRowEntry {
  code: string
  count: number
  name: string
  def: CardDef | null
  db: ArkhamDBCard | null
  locked: boolean
  /* WP12 (r11 S6): required copies when the row is a multi-copy signature. */
  need?: number
}

export interface DeckSection {
  key: string
  type: CatalogType | 'other'
  /* Assets sub-group by their first slot; other types carry null. */
  slot: SlotToken | 'none' | null
  rows: DeckRowEntry[]
  count: number
}

export interface BondedInfo {
  code: string
  name: string
  count: number
  sourceName: string
}

export interface DeckGrouping {
  sections: DeckSection[]
  locked: DeckRowEntry[]
  bonded: BondedInfo[]
}

/* G-WP9-SORT8: the type comparator reuses the deck-grouping order (single
 * spelling); unknown tokens sort last. */
export const TYPE_ORDER: (CatalogType | 'other')[] = ['asset', 'event', 'skill', 'other']

/* Group the main deck by type then slot, split off the locked signatures and
 * weaknesses, and collect the bonded cards the engine will auto-generate from
 * the sources in the deck (D6 display-only). */
export function groupDeckSlots(
  slots: Record<string, number>,
  investigator: ArkhamDBCard | null,
  lookup: CardLookup,
  defByCode: Map<string, CardDef>,
  selections?: DeckSelections | null,
): DeckGrouping {
  const signatures = signatureCodes(investigator, selections)
  const investigatorCode = investigator ? normalizeCardCode(investigator.code) : ''
  const sections = new Map<string, DeckSection>()
  const locked: DeckRowEntry[] = []
  const bonded = new Map<string, BondedInfo>()

  for (const [rawCode, count] of Object.entries(slots)) {
    if (count <= 0) continue
    const code = normalizeCardCode(rawCode)
    const db = lookup(code)
    if (db?.type_code === 'investigator' || (db && isBonded(db))) continue
    const def = defByCode.get(code) ?? null
    const name = db?.name ?? def?.name.title ?? code
    const isSignature = db
      ? isSignatureCard(db, investigator, lookup, selections)
      : signatures.has(code)
    const isWeakness = !!db?.subtype_code
    const need = isSignature ? signatureCount(investigatorCode, code, selections) : undefined
    const row: DeckRowEntry = {
      code,
      count,
      name,
      def,
      db,
      locked: isSignature || isWeakness,
      need: need !== undefined && need > 1 ? need : undefined,
    }

    if (row.locked) {
      locked.push(row)
      continue
    }

    const dbType = db?.type_code
    const type: CatalogType | 'other' =
      dbType === 'asset' || dbType === 'event' || dbType === 'skill'
        ? dbType
        : ((def ? TYPE_BY_CARDTYPE[def.cardType] : undefined) ?? 'other')
    const slot: SlotToken | 'none' | null =
      type === 'asset' ? (def ? (slotTokens(def)[0] ?? 'none') : 'none') : null
    const key = slot ? `${type}:${slot}` : type
    const section = sections.get(key) ?? { key, type, slot, rows: [], count: 0 }
    section.rows.push(row)
    section.count += count
    sections.set(key, section)

    for (const [n, bondedCode] of def?.bondedWith ?? []) {
      const bare = normalizeCardCode(bondedCode)
      const existing = bonded.get(bare)
      const info: BondedInfo = existing ?? {
        code: bare,
        name: lookup(bare)?.name ?? bare,
        count: 0,
        sourceName: name,
      }
      info.count += n * count
      bonded.set(bare, info)
    }
  }

  const ordered = [...sections.values()].sort((a, b) => {
    const byType = TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type)
    if (byType) return byType
    const slotRank = (slot: DeckSection['slot']) =>
      slot === null ? -1 : slot === 'none' ? SLOT_ORDER.length : SLOT_ORDER.indexOf(slot)
    return slotRank(a.slot) - slotRank(b.slot)
  })
  for (const section of ordered) section.rows.sort((a, b) => a.name.localeCompare(b.name))
  // Signatures first, weaknesses after them.
  locked.sort(
    (a, b) =>
      Number(!!a.db?.subtype_code) - Number(!!b.db?.subtype_code) || a.name.localeCompare(b.name),
  )

  return { sections: ordered, locked, bonded: [...bonded.values()] }
}
