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
  isBonded,
  isCardAccessible,
  isDeckOnlyLocked,
  isSignatureCard,
  maxCopies,
  signatureCodes,
  sizeCost,
  type CardLookup,
} from '@/arkham/deckBuilderRules'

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
export function availableClasses(investigator: ArkhamDBCard | null): string[] {
  const options = investigator?.deck_options
  if (!options || options.length === 0) return [...CLASS_ORDER]
  const factions = new Set<string>(['neutral'])
  for (const option of options) {
    if (option.not) continue
    for (const faction of option.faction ?? []) factions.add(faction)
  }
  return CLASS_ORDER.filter((faction) => factions.has(faction))
}

/* The left panel's access text, expanded per faction (Roland: guardian 0-5,
 * neutral 0-5, seeker 0-2). Only the mainstream faction+level entries; the
 * deferred edge variants grant nothing here, matching deckBuilderRules. */
export function accessOptions(
  investigator: ArkhamDBCard | null,
): { faction: string; min: number; max: number }[] {
  const byFaction = new Map<string, { min: number; max: number }>()
  for (const option of investigator?.deck_options ?? []) {
    if (option.not || !option.faction || !option.level) continue
    for (const faction of option.faction) {
      if (!byFaction.has(faction))
        byFaction.set(faction, { min: option.level.min, max: option.level.max })
    }
  }
  return CLASS_ORDER.filter((faction) => byFaction.has(faction)).map((faction) => ({
    faction,
    ...byFaction.get(faction)!,
  }))
}

export function buildCatalog(
  cards: CardDef[],
  investigator: ArkhamDBCard | null,
  lookup: CardLookup,
): CatalogCard[] {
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
    const signature = db ? isSignatureCard(db, investigator, lookup) : false
    const accessible = db ? isCardAccessible(db, investigator) : false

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
      buildable: db ? canManuallyAdd(db, investigator, lookup) : false,
      maxCopies: db ? maxCopies(db) : 0,
      sizeCost: db ? sizeCost(db) : 1,
    })
  }

  return entries
}

export type CatalogSort = 'code' | 'name' | 'level' | 'cost'

export interface CatalogFilters {
  query: string
  cycle: number | null
  type: 'all' | CatalogType
  /* 'all', a SlotToken, or 'none' (assets that occupy no slot). Only meaningful
   * while type === 'asset'; the page resets it otherwise. */
  slot: string
  /* 'all' (the investigator's available classes) or one faction (+ neutral). */
  classFilter: string
  buildableOnly: boolean
  sort: CatalogSort
}

export const defaultCatalogFilters = (): CatalogFilters => ({
  query: '',
  cycle: null,
  type: 'all',
  slot: 'all',
  classFilter: 'all',
  buildableOnly: true,
  sort: 'code',
})

const byCode = (a: CatalogCard, b: CatalogCard) =>
  parseInt(a.art, 10) - parseInt(b.art, 10) || a.art.localeCompare(b.art)

function sortCatalog(cards: CatalogCard[], sort: CatalogSort): CatalogCard[] {
  const sorted = [...cards]
  switch (sort) {
    case 'name':
      return sorted.sort((a, b) => a.name.localeCompare(b.name) || byCode(a, b))
    case 'level':
      return sorted.sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || byCode(a, b))
    case 'cost':
      return sorted.sort(
        (a, b) => (cardCost(a.def) ?? Infinity) - (cardCost(b.def) ?? Infinity) || byCode(a, b),
      )
    default:
      return sorted.sort(byCode)
  }
}

/* Conjunctive structural filters, then the shared query semantics. The sort is
 * applied before filterCardChoices with sort:'original' so the chosen order
 * survives the query pass. */
export function filterCatalog(
  cards: CatalogCard[],
  filters: CatalogFilters,
  investigator: ArkhamDBCard | null,
): CatalogCard[] {
  const classes = availableClasses(investigator)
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
    } else if (!card.classes.includes(filters.classFilter) && !card.classes.includes('neutral')) {
      return false
    }
    if (filters.buildableOnly && !card.buildable) return false
    return true
  })

  return filterCardChoices(sortCatalog(structural, filters.sort), {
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

const TYPE_ORDER: (CatalogType | 'other')[] = ['asset', 'event', 'skill', 'other']

/* Group the main deck by type then slot, split off the locked signatures and
 * weaknesses, and collect the bonded cards the engine will auto-generate from
 * the sources in the deck (D6 display-only). */
export function groupDeckSlots(
  slots: Record<string, number>,
  investigator: ArkhamDBCard | null,
  lookup: CardLookup,
  defByCode: Map<string, CardDef>,
): DeckGrouping {
  const signatures = signatureCodes(investigator)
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
    const isSignature = db ? isSignatureCard(db, investigator, lookup) : signatures.has(code)
    const isWeakness = !!db?.subtype_code
    const row: DeckRowEntry = { code, count, name, def, db, locked: isSignature || isWeakness }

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
