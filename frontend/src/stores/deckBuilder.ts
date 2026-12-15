/* Builder editing state (technical-feasibility §1.4). This store holds only the
 * deck being edited -- the card catalog stays read-only in the `cards`/`dbCards`
 * stores so building a deck never pollutes the global cache.
 *
 * Save semantics (D1): editing a saved deck PUTs name+list in place; the server
 * clears its url with the same write, and the client drops deckUrl and raises
 * the detached-from-source badge. A fresh build POSTs a new deck with no url.
 * Illegal decks may still be saved as drafts (D2); legality is feedback, not a
 * save gate. */
import { defineStore } from 'pinia'
import * as Api from '@/arkham/api'
import { normalizeCardCode, deckInvestigatorCode } from '@/arkham/deckRestrictions'
import {
  canManuallyAdd,
  claimRoom,
  effectiveOptions,
  emptySelections,
  generalDeckLegality,
  isBonded,
  isLockedCard,
  maxCopies,
  signatureCodes,
  sizeCost,
  startingSlots,
  titleCopyRoom,
  type CardLookup,
  type DeckSelections,
  type LegalityReport,
} from '@/arkham/deckBuilderRules'
import { useDbCardStore, type ArkhamDBCard } from '@/stores/dbCards'
import type { ArkhamDbDecklist, Deck } from '@/arkham/types/Deck'

export interface DeckBuilderState {
  investigatorCode: string | null
  slots: Record<string, number>
  sideSlots: Record<string, number>
  meta: Record<string, unknown>
  tabooId: number | null
  deckId: string | null
  deckName: string
  deckUrl: string | null
  /* WP9 S5: the select-family choices (Mandy size/secondary, Tony secondary,
   * parallel Wendy trait, parallel Lola two classes). Persisted inside meta so
   * a saved deck reloads with the same instantiated rules. */
  selections: DeckSelections
  dirty: boolean
  /* True once an imported deck has been edited and saved, detaching it from its
   * source url (D1). Drives the "detached from source" badge. */
  detachedFromSource: boolean
}

function parseMeta(meta: string | undefined): Record<string, unknown> {
  if (!meta) return {}
  try {
    const parsed: unknown = JSON.parse(meta)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export const useDeckBuilderStore = defineStore('deckBuilder', {
  state: (): DeckBuilderState => ({
    investigatorCode: null,
    slots: {},
    sideSlots: {},
    meta: {},
    tabooId: null,
    deckId: null,
    deckName: '',
    deckUrl: null,
    selections: emptySelections(),
    dirty: false,
    detachedFromSource: false,
  }),

  getters: {
    /* The editing state assembled into the server's ArkhamDB decklist shape.
     * meta is serialized to a JSON string because the backend stores it as Text. */
    deckList(state): ArkhamDbDecklist {
      const investigator = state.investigatorCode
        ? useDbCardStore().getDbCard(state.investigatorCode)
        : null
      const code = state.investigatorCode ?? ''
      return {
        id: state.deckId ?? '',
        url: state.deckUrl,
        name: state.deckName,
        investigator_code: code,
        investigator_name: investigator?.real_name ?? investigator?.name ?? code,
        slots: { ...state.slots },
        sideSlots: Object.keys(state.sideSlots).length > 0 ? { ...state.sideSlots } : undefined,
        meta: JSON.stringify({ ...state.meta, deckBuilderSelections: state.selections }),
        taboo_id: state.tabooId,
      }
    },

    legality(state): LegalityReport {
      const db = useDbCardStore()
      const lookup: CardLookup = (code) => db.getDbCard(normalizeCardCode(code))
      return generalDeckLegality(
        {
          investigator_code: state.investigatorCode ?? '',
          slots: state.slots,
          meta: JSON.stringify(state.meta),
          taboo_id: state.tabooId,
        },
        lookup,
        state.selections,
      )
    },

    /* WP9: the deck-size target after select instantiation (Mandy 30/40/50,
     * parallel Wendy +5). */
    targetSize(state): number {
      const investigator = state.investigatorCode
        ? useDbCardStore().getDbCard(state.investigatorCode)
        : null
      const { sizeOverride, sizeBonus } = effectiveOptions(investigator, state.selections)
      return (sizeOverride ?? investigator?.deck_requirements?.size ?? 30) + sizeBonus
    },

    /* Display counters over the countable main deck (signatures, weaknesses and
     * bonded cards excluded, matching the size rule). `total` is the deck-size
     * contribution; xp is the total level invested. */
    counts(state): {
      total: number
      byClass: Record<string, number>
      byLevel: Record<number, number>
      xp: number
    } {
      const db = useDbCardStore()
      const investigator = state.investigatorCode ? db.getDbCard(state.investigatorCode) : null
      const signatures = signatureCodes(investigator, state.selections)
      let total = 0
      let xp = 0
      const byClass: Record<string, number> = {}
      const byLevel: Record<number, number> = {}
      for (const [rawCode, count] of Object.entries(state.slots)) {
        if (count <= 0) continue
        const code = normalizeCardCode(rawCode)
        const card = db.getDbCard(code)
        if (!card || card.type_code === 'investigator' || isBonded(card)) continue
        if (signatures.has(code) || card.subtype_code) continue
        total += sizeCost(card) * count
        const faction = card.faction_code ?? 'neutral'
        byClass[faction] = (byClass[faction] ?? 0) + count
        const level = card.xp ?? 0
        byLevel[level] = (byLevel[level] ?? 0) + count
        xp += level * count
      }
      return { total, byClass, byLevel, xp }
    },
  },

  actions: {
    lookupCard(code: string): ArkhamDBCard | null {
      return useDbCardStore().getDbCard(normalizeCardCode(code))
    },

    /* Manual add (interaction-analysis §3.3): the WP8-A single-source gate
     * (ownership / weakness / locked / bonded / access) plus the per-title copy
     * ceiling (WP8-D). Size overflow is allowed (legality flags it, D2). */
    addCard(code: string, count = 1) {
      const bare = normalizeCardCode(code)
      const card = this.lookupCard(bare)
      const investigator = this.investigatorCode ? this.lookupCard(this.investigatorCode) : null
      if (!canManuallyAdd(card, investigator, this.lookupCard, this.selections)) return
      const current = this.slots[bare] ?? 0
      const room = Math.min(
        titleCopyRoom(this.slots, bare, card!, this.lookupCard),
        claimRoom(this.slots, card!, investigator, this.lookupCard, this.selections),
      )
      const next = Math.min(current + count, current + room, maxCopies(card!))
      if (next <= current) return
      this.slots[bare] = next
      this.dirty = true
    },

    removeCard(code: string, count = 1) {
      const bare = normalizeCardCode(code)
      const current = this.slots[bare] ?? 0
      if (current <= 0) return
      // WP8-A: locked signatures / weaknesses cannot be manually removed.
      const card = this.lookupCard(bare)
      const investigator = this.investigatorCode ? this.lookupCard(this.investigatorCode) : null
      if (card && isLockedCard(card, investigator, this.lookupCard, this.selections)) return
      const next = Math.max(current - count, 0)
      if (next === 0) delete this.slots[bare]
      else this.slots[bare] = next
      this.dirty = true
    },

    setCount(code: string, count: number) {
      const bare = normalizeCardCode(code)
      const card = this.lookupCard(bare)
      const investigator = this.investigatorCode ? this.lookupCard(this.investigatorCode) : null
      if (count <= 0) {
        if (card && isLockedCard(card, investigator, this.lookupCard, this.selections)) return
        if (this.slots[bare] !== undefined) {
          delete this.slots[bare]
          this.dirty = true
        }
        return
      }
      if (!canManuallyAdd(card, investigator, this.lookupCard, this.selections)) return
      const current = this.slots[bare] ?? 0
      const room = Math.min(
        titleCopyRoom(this.slots, bare, card!, this.lookupCard),
        claimRoom(this.slots, card!, investigator, this.lookupCard, this.selections),
      )
      const next = Math.min(count, current + room, maxCopies(card!))
      if (next <= 0) return
      this.slots[bare] = next
      this.dirty = true
    },

    /* Begin a fresh build for an investigator: the locked signatures and
     * random-basic-weakness placeholders are auto-added (interaction-analysis
     * §3.3); everything else starts empty. */
    startBuild(investigatorCode: string, selections?: DeckSelections | null) {
      performance.mark('wp17:startBuild:start')
      const code = normalizeCardCode(investigatorCode)
      this.investigatorCode = code
      this.selections = selections ? { ...emptySelections(), ...selections } : emptySelections()
      this.slots = startingSlots(this.lookupCard(code), this.selections)
      this.sideSlots = {}
      this.meta = {}
      this.tabooId = null
      this.deckId = null
      this.deckName = ''
      this.deckUrl = null
      this.detachedFromSource = false
      this.dirty = false
      performance.mark('wp17:startBuild:end')
      performance.measure('wp17:startBuild', 'wp17:startBuild:start', 'wp17:startBuild:end')
    },

    /* WP9 S5: change a select choice and re-instantiate the locked signature
     * counts (Mandy size -> Occult Evidence x1/x2/x3). Main-deck cards stay. */
    applySelections(next: DeckSelections) {
      const investigator = this.investigatorCode ? this.lookupCard(this.investigatorCode) : null
      /* WP12: a deselected Discipline (or a smaller Mandy size) leaves locked
       * rows behind; drop exactly the codes the OLD selections locked and the
       * new ones no longer require. */
      const oldLocked = startingSlots(investigator, this.selections)
      this.selections = { ...emptySelections(), ...next }
      const locked = startingSlots(investigator, this.selections)
      for (const code of Object.keys(oldLocked)) {
        if (code === 'c01000' || locked[code] !== undefined) continue
        delete this.slots[code]
      }
      for (const [code, count] of Object.entries(locked)) {
        if (code === 'c01000') continue
        this.slots[code] = count
      }
      this.dirty = true
    },

    /* Clear the main deck only: the locked signatures and weaknesses stay
     * (interaction-analysis §3.6). */
    clearMainDeck() {
      const investigator = this.investigatorCode ? this.lookupCard(this.investigatorCode) : null
      let changed = false
      for (const rawCode of Object.keys(this.slots)) {
        const card = this.lookupCard(rawCode)
        if (card && isLockedCard(card, investigator, this.lookupCard, this.selections)) continue
        delete this.slots[rawCode]
        changed = true
      }
      if (changed) this.dirty = true
    },

    /* Load a raw decklist (a saved deck's list, a fetched recommended list, an
     * imported draft) into the editing state. The investigator resolves through
     * alternate_front when present; meta may arrive as a JSON string or an
     * already-parsed object. */
    loadDecklist(
      list: {
        investigator_code: string
        slots: Record<string, number>
        sideSlots?: Record<string, number>
        meta?: string | Record<string, unknown>
        taboo_id?: number | null
      },
      opts: { deckId?: string | null; name?: string; url?: string | null } = {},
    ) {
      this.investigatorCode = deckInvestigatorCode({
        investigator_code: list.investigator_code,
        slots: list.slots,
        meta: typeof list.meta === 'string' ? list.meta : JSON.stringify(list.meta ?? {}),
      })
      this.slots = { ...list.slots }
      this.sideSlots = { ...(list.sideSlots ?? {}) }
      const meta = typeof list.meta === 'string' ? parseMeta(list.meta) : { ...(list.meta ?? {}) }
      const savedSelections = meta.deckBuilderSelections as DeckSelections | undefined
      this.selections = { ...emptySelections(), ...(savedSelections ?? {}) }
      delete meta.deckBuilderSelections
      this.meta = meta
      this.tabooId = list.taboo_id ?? null
      this.deckId = opts.deckId ?? null
      this.deckName = opts.name ?? ''
      this.deckUrl = opts.url ?? null
      this.detachedFromSource = false
      this.dirty = false
    },

    /* Load a saved deck for editing. The base list (not the overlay-applied
     * playList) is what the builder edits. */
    loadFromDeck(deck: Deck) {
      this.loadDecklist(deck.list, { deckId: deck.id, name: deck.name, url: deck.url })
    },

    /* deckId ? PUT (edit in place) : POST (new deck). D1: an edit-save clears the
     * source url server-side; the client mirrors that and raises the detached
     * badge. A fresh build is saved with no url (D3 seeded drafts detach too). */
    async save(): Promise<Deck> {
      const list = this.deckList
      if (this.deckId) {
        const hadUrl = !!this.deckUrl
        const updated = await Api.updateDeck(this.deckId, { name: this.deckName, list })
        this.deckId = updated.id
        this.deckName = updated.name
        this.deckUrl = updated.url
        if (hadUrl) this.detachedFromSource = true
        this.dirty = false
        return updated
      }
      const created = await Api.newDeck(`local-${Date.now()}`, this.deckName, null, list, null)
      this.deckId = created.id
      this.deckName = created.name
      this.deckUrl = created.url
      this.dirty = false
      return created
    },

    /* Server-side "is every card implemented" check (validateDeck). Throws on
     * rejection; the caller surfaces the error. */
    async validateRemote(): Promise<void> {
      await Api.validateDeck(this.deckList)
    },
  },
})
