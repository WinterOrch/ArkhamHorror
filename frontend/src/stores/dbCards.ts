import { defineStore } from 'pinia'

export interface ArkhamDBCard {
  code: string
  name: string
  xp?: number
  subname?: string
  traits?: string
  text?: string
  back_name?: string
  back_traits?: string
  back_text?: string
  customization_text?: string
  flavor?: string
  back_flavor?: string
  faction_name: string
  faction2_name?: string
  faction3_name?: string
  faction_code?: string
  type_name: string
  pack_name: string
  real_name: string
  real_traits: string
  real_text: string
  type_code: string
  // "weakness" | "basicweakness"; absent on non-weakness cards
  subtype_code?: string
  is_unique: boolean
  double_sided: boolean
  encounter_code?: string
  // Investigator cards only: required signature cards keyed by code, each
  // mapping to its alternate versions (also keyed by code).
  deck_requirements?: {
    size?: number
    card?: Record<string, Record<string, string> | null>
    random?: unknown[]
  }
  // Investigator cards only: deckbuilding options. The mainstream shape is
  // faction+level; ArkhamDB also emits trait/tag/not/limit/select variants on
  // some investigators (see the full export public/cards_en.json), so every
  // field is optional.
  deck_options?: ArkhamDBDeckOption[]
  // Max copies per deck; 0 means the card cannot be added manually (bonded).
  deck_limit?: number
  pack_code?: string
  // Copies in the pack (encounter sets repeat cards).
  quantity?: number
  exceptional?: boolean
  myriad?: boolean
  permanent?: boolean
  restrictions?: ArkhamDBRestrictions
  // Printed slot text, e.g. "Hand x2. Arcane"; real_slot is the same without
  // flavor decorations and may be "".
  slot?: string
  real_slot?: string
  // Investigator cards only: printed stats for the builder's investigator
  // panel (skill pips, health, sanity).
  skill_willpower?: number
  skill_intellect?: number
  skill_combat?: number
  skill_agility?: number
  health?: number
  sanity?: number
}

// Level range in deck_options entries (ArkhamDB "level": {min, max}).
export interface ArkhamDBLevelRange {
  min: number
  max: number
}

export interface ArkhamDBDeckOption {
  faction?: string[]
  level?: ArkhamDBLevelRange
  trait?: string[]
  tag?: string[]
  type?: string[]
  slot?: string[]
  uses?: string[]
  text?: string[]
  not?: boolean
  permanent?: boolean
  ignore_match?: boolean
  limit?: number
  error?: string
  name?: string
  id?: string
  atleast?: { factions: number; min: number }
  base_level?: ArkhamDBLevelRange
  faction_select?: string[]
  deck_size_select?: string[]
  option_select?: {
    id: string
    name: string
    trait?: string[]
    type?: string[]
    level?: ArkhamDBLevelRange
    size?: number
  }[]
}

// Per-card deckbuilding restrictions: signature cards locked to their
// investigator (code → code), class locks (faction → min/max level bounds,
// false = unrestricted), and trait locks (allowed traits).
export interface ArkhamDBRestrictions {
  investigator?: Record<string, string>
  faction?: Record<string, { min: boolean; max: boolean }>
  trait?: string[]
}

export interface DbCardsState {
  dbCards: ArkhamDBCard[]
  dbCardsIndex: Map<string, ArkhamDBCard>
  // Ambiguous names map to null; see buildRealNameIndex.
  dbCardsByRealName: Map<string, ArkhamDBCard | null>
  lang: string
  loadingLang: string | null
  // Languages whose fetch failed. Card lookups happen on every hover, so
  // without this a missing or malformed cards_<lang>.json is re-requested for
  // the rest of the session.
  failedLangs: Set<string>
}

/* A card's `b` face has no record of its own unless ArkhamDB stores one, so a record
 * lends the face its own entry -- the overlay then reads the `back_*` fields. Alias in
 * a second pass so that loan never wins over a record filed under the `b` code itself;
 * in one pass the winner was whichever of the two sat later in the file. */
function buildCardIndex(cards: ArkhamDBCard[]): Map<string, ArkhamDBCard> {
  const index = new Map<string, ArkhamDBCard>()
  for (const card of cards) index.set(card.code, card)
  for (const card of cards) {
    const back = `${card.code}b`
    if (!index.has(back)) index.set(back, card)
  }
  return index
}

/* Untranslated names to records, for the faces the engine codes separately from
 * ArkhamDB. A name two or more records answer to maps to null rather than to a guess. */
function buildRealNameIndex(cards: ArkhamDBCard[]): Map<string, ArkhamDBCard | null> {
  const index = new Map<string, ArkhamDBCard | null>()
  for (const card of cards) {
    if (!card.real_name) continue
    index.set(card.real_name, index.has(card.real_name) ? null : card)
  }
  return index
}

/* The load currently in flight, so a second caller awaits the first one's
 * fetch instead of returning while dbCards is still empty: the deckbuilder
 * reads deck_requirements synchronously right after awaiting initDbCards,
 * and getDbCard fires the same init during the first render. */
let inFlightInit: Promise<void> | null = null

export const useDbCardStore = defineStore('dbCards', {
  state: (): DbCardsState =>
    ({
      dbCards: [],
      dbCardsIndex: new Map(),
      dbCardsByRealName: new Map(),
      lang: 'en',
      loadingLang: null,
      failedLangs: new Set<string>(),
    }) as DbCardsState,

  actions: {
    /* S2 (R5): retry entry for a language whose fetch failed once. Clears the
       failed marker and re-runs the normal init path (in-flight dedupe kept). */
    retryLanguage(lang: string) {
      this.failedLangs.delete(lang)
      return this.initDbCards(lang)
    },

    getDbCard(code: string): ArkhamDBCard | null {
      if (this.dbCards.length < 1) {
        void this.initDbCards()
      }

      // ArkhamDB stores some split-card fronts with an "a" suffix, while the
      // game runtime refers to the same front using the unsuffixed code.
      return this.dbCardsIndex.get(code) ?? this.dbCardsIndex.get(`${code}a`) ?? null
    },

    /* The engine codes some faces ArkhamDB does not record separately -- the five
     * Masked Carnevale-Goers are 82017b-82021b, one per enemy they hide, where
     * ArkhamDB stores the shared printed card once. Their own name is the only
     * thing left to find them by, and a name more than one card answers to is no
     * answer at all. */
    getDbCardByRealName(realName: string): ArkhamDBCard | null {
      if (this.dbCards.length < 1) {
        void this.initDbCards()
      }

      return this.dbCardsByRealName.get(realName) ?? null
    },

    getCardName(cardTitle: string, typeCode: string = ''): string {
      if (this.dbCards.length < 1) {
        const language = localStorage.getItem('language') || 'en'
        if (language !== 'en') void this.initDbCards()
      }

      const i = typeCode
        ? this.dbCards.find(
            (c: ArkhamDBCard) => c.type_code === typeCode && c.real_name == cardTitle,
          )
        : this.dbCards.find((c: ArkhamDBCard) => c.real_name == cardTitle)

      return i ? i.name : cardTitle
    },

    async fetchDbCards(lang: string) {
      // Document-relative on purpose: routing is hash-based, so this resolves
      // against the app's own directory and keeps working when the offline
      // package serves it from a subdirectory.
      const path = `/cards/cards_${lang}.json`.replace(/^\//, '')
      /* WP10: versioned query defeats heuristic caching across deploys (the
       * JSON is not content-hashed); nginx also answers it no-cache. */
      const url = `${path}?v=${__CARDS_VERSION__}`
      const response = await fetch(url)

      if (!response.ok) {
        throw new Error(`${url}: ${response.status} ${response.statusText}`)
      }

      // The dev server and the SPA fallback answer a missing file with
      // index.html, which only fails once it hits JSON.parse. Say what is
      // actually wrong instead.
      const contentType = response.headers.get('content-type') ?? ''
      if (!contentType.includes('json')) {
        throw new Error(`${url}: expected JSON, got ${contentType || 'no content type'}`)
      }

      const data = (await response.json()) as ArkhamDBCard[]

      if (this.lang !== lang) return

      this.dbCards = data
      this.dbCardsIndex = buildCardIndex(data)
      this.dbCardsByRealName = buildRealNameIndex(data)
    },

    async initDbCards(lang?: string) {
      const language = lang ?? localStorage.getItem('language') ?? 'en'

      /* D14: the zh (Traditional) locale keeps its chrome, but its card data
         file has a coverage cliff (1205 English names / 1304 missing texts);
         zh / zh-Hant requests therefore load the zh-cn data instead. `lang`
         tracks the DATA language (fetchDbCards guards on it); loadingLang and
         failedLangs stay keyed by the REQUESTED language so retry and the
         in-flight dedupe keep their semantics. */
      const dataLang =
        language === 'zh' || language.toLowerCase() === 'zh-hant' ? 'zh-cn' : language

      if (this.lang === dataLang && this.dbCards.length > 0) return
      if (this.loadingLang === language) return inFlightInit ?? undefined
      if (this.failedLangs.has(language)) return

      this.lang = dataLang
      this.loadingLang = language

      const load = (async () => {
        try {
          await this.fetchDbCards(dataLang)
        } catch (e) {
          // Callers fire this off without awaiting it, so swallow the rejection
          // rather than leaving an unhandled one behind on every card lookup.
          this.failedLangs.add(language)
          console.error('Failed to load card data', e)
        } finally {
          // A language switch starts a newer load under a different
          // loadingLang; only the current load clears the shared handle.
          if (this.loadingLang === language) {
            this.loadingLang = null
            inFlightInit = null
          }
        }
      })()
      inFlightInit = load
      return load
    },
  },
})
