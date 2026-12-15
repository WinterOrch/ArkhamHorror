/* General deckbuilding legality (gap G2): the rules every investigator deck
 * must satisfy regardless of scenario -- size, signature cards, random basic
 * weaknesses, class/level access, copy limits and "deck only" locks.
 *
 * This is the client-side immediate-feedback layer (technical-feasibility §3.2).
 * It is deliberately pure: card data arrives through a lookup function so the
 * rules are reusable by the builder store and unit-testable without pinia.
 *
 * The scenario/campaign/Ultimatum layer is NOT reimplemented here -- it stays in
 * deckRestrictions.ts and is composed on top via `deckLegality` (compose, don't
 * duplicate). Bonded cards follow D6: the engine auto-generates them from their
 * source card, so they are never manually addable and never counted.
 *
 * Scope note (technical-feasibility §6, "边缘卡迭代补"): access is matched on the
 * mainstream faction+level deck_options entries. The trait/tag/not/limit/select/
 * atleast variants and restrictions.faction/trait locks are deferred edge cases;
 * entries without a faction list never grant access here, so an exclusion
 * (`not`) entry can never be misread as a universal grant. */
import {
  normalizeCardCode,
  deckInvestigatorCode,
  deckRestrictionError,
  type SelectableDeckList,
} from '@/arkham/deckRestrictions'
import type { ArkhamDBCard, ArkhamDBDeckOption } from '@/stores/dbCards'
import { signatureCount, disciplineChoice, hunchPrerequisite } from '@/arkham/deckSpecialRules'

/* A structured, UI-reusable verdict. `messageKey` is an i18n key under
 * deckBuilder.legality.* (the en/zh-cn translations land with the builder UI in
 * gap G7); `params` feeds named interpolation; `code` (when set) is the bare
 * card code the error is about, so the UI can highlight the row. */
export type LegalityError = {
  code?: string
  messageKey: string
  params: Record<string, unknown>
}

export type LegalityReport = {
  ok: boolean
  errors: LegalityError[]
}

/* Resolves a bare card code to its ArkhamDB record, or null when unknown. */
export type CardLookup = (code: string) => ArkhamDBCard | null

/* Bonded cards (D6): deck_limit 0, or the printed "Bonded (X)" keyword. The
 * engine brings them in automatically; the builder must not add or count them. */
export function isBonded(card: ArkhamDBCard): boolean {
  return card.deck_limit === 0 || /\bBonded\s*\(/.test(card.real_text ?? '')
}

/* Copy ceiling (interaction-analysis §3.3): exceptional 1, myriad 3, otherwise
 * the printed deck_limit (default 2). Bonded cards cannot be added at all. */
export function maxCopies(card: ArkhamDBCard): number {
  if (isBonded(card)) return 0
  if (card.exceptional) return 1
  if (card.myriad) return 3
  return card.deck_limit ?? 2
}

/* Size contribution: exceptional cards cost 2 deck slots, everything else 1. */
export function sizeCost(card: ArkhamDBCard): number {
  return card.exceptional ? 2 : 1
}

type SignatureRequirement = { required: string; alternates: string[]; count: number }

/* deck_requirements.card maps each required signature code to its alternate
 * versions (also keyed by code). Either the default or any alternate satisfies
 * the requirement. */
const sigMemo = new Map<string, SignatureRequirement[]>()
function signatureRequirements(
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): SignatureRequirement[] {
  const sigKey = `${investigator?.code ?? ''}|${JSON.stringify(selections ?? null)}`
  const sigHit = sigMemo.get(sigKey)
  if (sigHit) return sigHit
  const required = investigator?.deck_requirements?.card ?? {}
  const investigatorCode = investigator ? normalizeCardCode(investigator.code) : ''
  const rows = Object.entries(required).map(([code, alternates]) => ({
    required: normalizeCardCode(code),
    alternates: Object.keys(alternates ?? {}).map(normalizeCardCode),
    count: signatureCount(investigatorCode, normalizeCardCode(code), selections),
  }))
  /* WP12 (r11 S8): a chosen Discipline "is considered part of your Deckbuilding
   * Requirements" -- it joins the signature set (locked, size-exempt). */
  const discipline = disciplineChoice[investigatorCode]
  if (discipline) {
    for (const chosen of selections?.disciplineChoices ?? []) {
      const code = normalizeCardCode(chosen)
      if (discipline.options.includes(code)) {
        rows.push({ required: code, alternates: [], count: 1 })
      }
    }
  }
  if (sigMemo.size > 16) sigMemo.delete(sigMemo.keys().next().value as string)
  sigMemo.set(sigKey, rows)
  return rows
}

/* Every signature code (defaults + alternates), used to exempt them from the
 * deck size and from class/level access. */
export function signatureCodes(
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): Set<string> {
  const codes = new Set<string>()
  for (const { required, alternates } of signatureRequirements(investigator, selections)) {
    codes.add(required)
    for (const alternate of alternates) codes.add(alternate)
  }
  return codes
}

/* A card's classes. Dual-class cards carry the secondary class as a display
 * name (faction2_name, e.g. "Mystic") rather than a code, so it is lowercased to
 * match the deck_options faction codes. Access matches if any class is allowed. */
function cardFactions(card: ArkhamDBCard): string[] {
  return [
    card.faction_code,
    card.faction2_name?.toLowerCase(),
    card.faction3_name?.toLowerCase(),
  ].filter((faction): faction is string => !!faction)
}

/* ── WP9 option-claim model (r11 §5.3) ───────────────────────────────────────
 * The upstream deck_options vocabulary is wider than faction+level: trait /
 * tag / type / uses / text grants, `not` exclusions, per-option `limit`
 * allowances, `atleast` faction quotas and three select families. All of it is
 * consumed HERE (single source); catalog / store / legality read these
 * predicates and never re-parse deck_options themselves.
 *
 * The upstream slim export carries no `tags`/`uses` columns, so those two
 * matchers derive from the printed text (registered bridging, unit-pinned):
 *   uc = uses (charges/charge), hh = heals horror, st = Spell trait,
 *   se = seal. A future export that carries the columns wins over derivation.
 */

export type DeckSelections = {
  /* Mandy deck_size_select */
  deckSize?: number | null
  /* faction_select occurrences in option order (Mandy/Tony secondary, Lola x2) */
  factionChoices?: (string | null)[]
  /* option_select keyed by option id (or name when id absent): Wendy trait */
  optionChoices?: Record<string, string>
  /* WP12 (r11 S8): Lily's chosen Discipline assets; each is a signature and
   * adds one Burden of Destiny. */
  disciplineChoices?: string[]
}

export const emptySelections = (): DeckSelections => ({
  deckSize: null,
  factionChoices: [],
  optionChoices: {},
  disciplineChoices: [],
})

function cardTraits(card: ArkhamDBCard): string[] {
  return (card.real_traits ?? card.traits ?? '')
    .split('.')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
}

function cardText(card: ArkhamDBCard): string {
  return [card.text, card.real_text].filter((t): t is string => !!t).join('\n')
}

export function derivedTags(card: ArkhamDBCard): string[] {
  const tags = new Set<string>((card as { tags?: string[] }).tags ?? [])
  const text = cardText(card)
  if (/uses\s*\(\s*(charges|charge)\s*\)/i.test(text)) tags.add('uc')
  if (/heal[s]?[^.\n]*horror|horror[^.\n]*heal[s]?/i.test(text)) tags.add('hh')
  if (cardTraits(card).includes('spell')) tags.add('st')
  if (/\bseal\b/i.test(text)) tags.add('se')
  return [...tags]
}

export function derivedUses(card: ArkhamDBCard): string[] {
  const uses = (card as { uses?: { type?: string }[] }).uses
  if (Array.isArray(uses)) return uses.map((u) => u?.type ?? '').filter(Boolean)
  const found = new Set<string>()
  for (const m of cardText(card).matchAll(/uses\s*\(\s*([a-z]+)\s*\)/gi))
    found.add(m[1].toLowerCase())
  return [...found]
}

function inRange(xp: number, range?: { min: number; max: number }): boolean {
  if (!range) return true
  return xp >= range.min && xp <= range.max
}

/* Does the card satisfy every criterion the option carries? Criteria combine
 * with AND (Carolyn: text+tag+level; Mandy secondary: faction+type+level).
 * An option with no criterion besides level/limit is a universal splash
 * allowance at that level (Zoey's "<=5 other-class level 0"). */
export function claimOption(card: ArkhamDBCard, option: ArkhamDBDeckOption): boolean {
  if (option.not || option.ignore_match) return false
  /* WP12 (r11 S10): base_level is a SECOND range, not a fallback -- Subject's
   * "any class level 0" grant carries level 0-5 plus base_level 0-0, and only
   * the intersection is legal. */
  if (!inRange(card.xp ?? 0, option.level)) return false
  if (!inRange(card.xp ?? 0, option.base_level)) return false
  if (option.faction && option.faction.length > 0) {
    if (!cardFactions(card).some((f) => option.faction!.includes(f))) return false
  }
  if (option.trait && option.trait.length > 0) {
    const traits = cardTraits(card)
    if (!option.trait.some((t) => traits.includes(t.toLowerCase()))) return false
  }
  if (option.tag && option.tag.length > 0) {
    const tags = derivedTags(card)
    if (!option.tag.some((t) => tags.includes(t.toLowerCase()))) return false
  }
  if (option.type && option.type.length > 0) {
    if (!option.type.includes(card.type_code)) return false
  }
  if (option.uses && option.uses.length > 0) {
    const uses = derivedUses(card)
    if (!option.uses.some((u) => uses.includes(u.toLowerCase()))) return false
  }
  if (option.slot && option.slot.length > 0) {
    const slot = (card.real_slot ?? card.slot ?? '').toLowerCase()
    if (!option.slot.some((s) => slot.includes(s.toLowerCase()))) return false
  }
  if (option.text && option.text.length > 0) {
    const text = cardText(card)
    if (!option.text.some((pattern) => new RegExp(pattern).test(text))) return false
  }
  if (option.permanent === true && !card.permanent) return false
  if (option.permanent === false && card.permanent) return false
  return true
}

export type EffectiveOptions = {
  grants: ArkhamDBDeckOption[]
  exclusions: ArkhamDBDeckOption[]
  /* deck_size_select choice (Mandy) replaces deck_requirements.size */
  sizeOverride: number | null
  /* option_select "both" adds deck slots (parallel Wendy +5) */
  sizeBonus: number
  /* true when the investigator carries any select family the UI must surface */
  hasSelects: boolean
}

/* Instantiate the select families against the stored choices (first option is
 * the default so a fresh build is legal-by-default and the UI can show it). */
export function effectiveOptions(
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): EffectiveOptions {
  const grants: ArkhamDBDeckOption[] = []
  const exclusions: ArkhamDBDeckOption[] = []
  let sizeOverride: number | null = null
  let sizeBonus = 0
  let hasSelects = false
  let factionSelectIndex = 0
  for (const option of investigator?.deck_options ?? []) {
    if (option.not) {
      exclusions.push(option)
      continue
    }
    if (option.deck_size_select) {
      hasSelects = true
      const sizes = option.deck_size_select.map((s) => parseInt(s, 10))
      const chosen = selections?.deckSize ?? sizes[0]
      sizeOverride = sizes.includes(chosen) ? chosen : sizes[0]
      continue
    }
    if (option.faction_select) {
      hasSelects = true
      const chosen = selections?.factionChoices?.[factionSelectIndex] ?? option.faction_select[0]
      factionSelectIndex += 1
      grants.push({ ...option, faction: [chosen] })
      continue
    }
    if (option.option_select) {
      hasSelects = true
      const key = option.id ?? option.name ?? 'option'
      const chosenId = selections?.optionChoices?.[key] ?? option.option_select[0]?.id
      const chosen = option.option_select.find((o) => o.id === chosenId) ?? option.option_select[0]
      if (chosen) {
        grants.push({ ...option, ...chosen, option_select: undefined })
        sizeBonus += chosen.size ?? 0
      }
      continue
    }
    grants.push(option)
  }
  return { grants, exclusions, sizeOverride, sizeBonus, hasSelects }
}

/* Access = claimed by some grant AND not deducted by a `not` exclusion (S3).
 * With no deck_options data the registered graceful degradation stays. */
export function isCardAccessible(
  card: ArkhamDBCard,
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): boolean {
  /* Fail-closed (r7 D): an unresolvable investigator grants nothing. The
   * graceful true below is only for a KNOWN investigator whose export lacks
   * deck_options (display falls back to the card back). */
  if (!investigator) return false
  const options = investigator.deck_options
  if (!options || options.length === 0) return true
  const { grants, exclusions } = effectiveOptions(investigator, selections)
  if (exclusions.some((option) => claimOption(card, { ...option, not: false }))) return false
  return grants.some((option) => claimOption(card, option))
}

/* First-match claim tally per grant (the limit counters) plus per-faction
 * counts for `atleast`. Signatures/weaknesses/bonded never claim (locked). */
export function claimTally(
  slots: Record<string, number>,
  investigator: ArkhamDBCard | null,
  lookup: CardLookup,
  selections?: DeckSelections | null,
): { perGrant: number[]; perFaction: Record<string, number> } {
  const { grants } = effectiveOptions(investigator, selections)
  const perGrant = grants.map(() => 0)
  const perFaction: Record<string, number> = {}
  const signatures = signatureCodes(investigator, selections)
  for (const [rawCode, count] of Object.entries(slots)) {
    if (count <= 0) continue
    const code = normalizeCardCode(rawCode)
    const card = lookup(code)
    if (!card || card.type_code === 'investigator' || isBonded(card)) continue
    if (signatures.has(code) || card.subtype_code) continue
    const faction = card.faction_code ?? 'neutral'
    perFaction[faction] = (perFaction[faction] ?? 0) + count
    for (let i = 0; i < grants.length; i += 1) {
      if (claimOption(card, grants[i])) {
        perGrant[i] += count
        break
      }
    }
  }
  return { perGrant, perFaction }
}

/* Room left in the grant this card would claim (Infinity when unconstrained). */
export function claimRoom(
  slots: Record<string, number>,
  card: ArkhamDBCard,
  investigator: ArkhamDBCard | null,
  lookup: CardLookup,
  selections?: DeckSelections | null,
): number {
  const { grants } = effectiveOptions(investigator, selections)
  const { perGrant } = claimTally(slots, investigator, lookup, selections)
  for (let i = 0; i < grants.length; i += 1) {
    if (!claimOption(card, grants[i])) continue
    const limit = grants[i].limit
    if (limit === undefined) return Infinity
    return Math.max(0, limit - perGrant[i])
  }
  return Infinity
}
function isBasicWeaknessRequirement(entry: unknown): boolean {
  if (typeof entry !== 'object' || entry === null) return false
  const { target, value } = entry as { target?: unknown; value?: unknown }
  return target === 'subtype' && value === 'basicweakness'
}

function requiredRandomWeaknesses(investigator: ArkhamDBCard | null): number {
  const random = investigator?.deck_requirements?.random ?? []
  return random.filter(isBasicWeaknessRequirement).length
}

/* The locked content a fresh build starts with (interaction-analysis §3.3):
 * each required signature at its default version, plus one `c01000`
 * placeholder per required random basic weakness. The engine draws the real
 * weaknesses at game start; the placeholder keeps the count honest until then. */
export function startingSlots(
  investigator: ArkhamDBCard | null,
  selections?: DeckSelections | null,
): Record<string, number> {
  const slots: Record<string, number> = {}
  for (const { required, count } of signatureRequirements(investigator, selections)) {
    slots[required] = (slots[required] ?? 0) + count
  }
  const random = requiredRandomWeaknesses(investigator)
  if (random > 0) slots['c01000'] = random
  return slots
}

/* WP8-B: the "deck only" ownership lock, single source (r7 §4.1). A card whose
 * restrictions.investigator is non-empty belongs to the keyed investigators
 * ONLY -- but a variant investigator (revised core / parallel / alt-art) owns
 * its own signatures through deck_requirements alternates, so those are exempt
 * (upstream keys restrictions by the original code only; that convention is
 * consumed here, never patched into the data).
 * WP8-C: an unresolvable investigator cannot prove ownership -> fail-CLOSED.
 * This is the only place restrictions.investigator is read (grep gate). */
export function isDeckOnlyLocked(card: ArkhamDBCard, investigator: ArkhamDBCard | null): boolean {
  const owners = card.restrictions?.investigator
  if (!owners || Object.keys(owners).length === 0) return false
  if (!investigator) return true
  const code = normalizeCardCode(investigator.code)
  if (code in owners) return false
  return !signatureCodes(investigator).has(normalizeCardCode(card.code))
}

/* The title key copies are counted by (WP8-D): ArkhamDB clamps deck_limit per
 * card NAME, so 01006 + 01506 (same real_name, deck_limit 1) cannot coexist.
 * Empty real_name falls back to the code (never merges unrelated cards). */
export function titleKey(card: ArkhamDBCard): string {
  return card.real_name?.trim() || normalizeCardCode(card.code)
}

/* WP8-D: a printed version of one of the investigator's own signatures (the
 * revised-core 01506 is absent from deck_requirements alternates upstream, but
 * shares the signature's real_name). Recognized by title so the catalog flags
 * it signature/locked instead of buildable. */
export function isSignatureCard(
  card: ArkhamDBCard,
  investigator: ArkhamDBCard | null,
  lookup?: CardLookup,
  selections?: DeckSelections | null,
): boolean {
  const code = normalizeCardCode(card.code)
  const signatures = signatureCodes(investigator, selections)
  if (signatures.has(code)) return true
  if (!lookup) return false
  const key = titleKey(card)
  for (const signature of signatures) {
    const record = lookup(signature)
    if (record && titleKey(record) === key) return true
  }
  return false
}

/* WP8-A: the single manual-add gate. Every mutation path (store add/setCount,
 * and any future UI entry) goes through this; presentation guards are display
 * only. Weaknesses and own signatures are locked content, bonded is D6, and
 * ownership/access come from the same predicates the catalog and legality use. */
export function canManuallyAdd(
  card: ArkhamDBCard | null,
  investigator: ArkhamDBCard | null,
  lookup?: CardLookup,
  selections?: DeckSelections | null,
): boolean {
  if (!card) return false
  if (isBonded(card) || card.subtype_code) return false
  if (isDeckOnlyLocked(card, investigator)) return false
  if (isSignatureCard(card, investigator, lookup, selections)) return false
  return isCardAccessible(card, investigator, selections)
}

/* WP8-D: how many more copies of `code` fit, counting every printed version of
 * the same title already in the deck. The store clamps with this so a second
 * version can never slip past the per-name ceiling. */
export function titleCopyRoom(
  slots: Record<string, number>,
  code: string,
  card: ArkhamDBCard,
  lookup: CardLookup,
): number {
  const key = titleKey(card)
  let elsewhere = 0
  for (const [rawCode, count] of Object.entries(slots)) {
    if (count <= 0) continue
    const bare = normalizeCardCode(rawCode)
    if (bare === code) continue
    const other = lookup(bare)
    if (other && titleKey(other) === key) elsewhere += count
  }
  return Math.max(0, maxCopies(card) - elsewhere)
}

/* Signatures and weaknesses are required content: auto-added, locked against
 * manual add/remove, and exempt from the deck size (the locked group). With a
 * lookup, printed versions of an own signature lock too (WP8-D). */
export function isLockedCard(
  card: ArkhamDBCard,
  investigator: ArkhamDBCard | null,
  lookup?: CardLookup,
  selections?: DeckSelections | null,
): boolean {
  return !!card.subtype_code || isSignatureCard(card, investigator, lookup, selections)
}

/* WP12 (r11 S7): the hunch-deck prerequisite, single source. Joe's 40-card deck
 * must carry >= 11 Insight events (Unsolved Case included); the hunch deck itself
 * is a setup subset, so the builder only counts and reports. null = no rule. */
export function satisfiesSecondaryPrerequisite(
  slots: Record<string, number>,
  investigator: ArkhamDBCard | null,
  lookup: CardLookup,
): { need: number; have: number } | null {
  const rule = investigator ? hunchPrerequisite[normalizeCardCode(investigator.code)] : undefined
  if (!rule) return null
  let have = 0
  for (const [rawCode, count] of Object.entries(slots)) {
    if (count <= 0) continue
    const code = normalizeCardCode(rawCode)
    const card = lookup(code)
    if (!card) continue
    const traits = (card.real_traits ?? card.traits ?? '').toLowerCase()
    const isInsightEvent =
      card.type_code === rule.type &&
      traits
        .split('.')
        .map((s) => s.trim())
        .includes(rule.trait)
    if (isInsightEvent || code === normalizeCardCode(rule.includeSignature)) have += count
  }
  return { need: rule.min, have }
}

/* The general legality verdict for a deck list. Signatures and weaknesses are
 * required content: exempt from size and access, but still subject to copy
 * limits and "deck only" locks. Bonded cards are skipped entirely (D6). */
export function generalDeckLegality(
  deckList: SelectableDeckList,
  lookup: CardLookup,
  selections?: DeckSelections | null,
): LegalityReport {
  const errors: LegalityError[] = []
  const investigatorCode = deckInvestigatorCode(deckList)
  const investigator = lookup(investigatorCode)
  const signatures = signatureCodes(investigator, selections)
  const requirements = signatureRequirements(investigator, selections)
  const { grants, sizeOverride, sizeBonus } = effectiveOptions(investigator, selections)
  const target = (sizeOverride ?? investigator?.deck_requirements?.size ?? 30) + sizeBonus
  const requiredRandom = requiredRandomWeaknesses(investigator)

  let current = 0
  let actualRandom = 0
  const copyTotals = new Map<string, { count: number; max: number; name: string; code: string }>()

  for (const [rawCode, count] of Object.entries(deckList.slots)) {
    if (count <= 0) continue
    const code = normalizeCardCode(rawCode)
    const card = lookup(code)
    // Unknown cards are the server's "unimplemented" concern (validateDeck).
    if (!card || card.type_code === 'investigator' || isBonded(card)) continue

    const isSignature = signatures.has(code)
    const isWeakness = !!card.subtype_code
    if (card.subtype_code === 'basicweakness') actualRandom += count
    if (!isSignature && !isWeakness) current += sizeCost(card) * count

    if (isDeckOnlyLocked(card, investigator)) {
      errors.push({
        code,
        messageKey: 'deckBuilder.legality.deckOnlyCard',
        params: { name: card.name, code },
      })
    }

    if (!isSignature && !isWeakness && !isCardAccessible(card, investigator, selections)) {
      errors.push({
        code,
        messageKey: 'deckBuilder.legality.cardNotAccessible',
        params: { name: card.name, code },
      })
    }

    // WP8-D: copies accumulate per title, not per printed code.
    const key = titleKey(card)
    const bucket = copyTotals.get(key) ?? { count: 0, max: maxCopies(card), name: card.name, code }
    bucket.count += count
    bucket.max = Math.min(bucket.max, maxCopies(card))
    copyTotals.set(key, bucket)
  }

  for (const { count, max, name, code } of copyTotals.values()) {
    if (count > max) {
      errors.push({
        code,
        messageKey: 'deckBuilder.legality.tooManyCopies',
        params: { name, count, max, code },
      })
    }
  }

  if (current < target) {
    errors.push({
      messageKey: 'deckBuilder.legality.sizeUnder',
      params: { current, target, missing: target - current },
    })
  } else if (current > target) {
    errors.push({
      messageKey: 'deckBuilder.legality.sizeOver',
      params: { current, target, excess: current - target },
    })
  }

  for (const { required, alternates, count } of requirements) {
    const accepted = new Set([required, ...alternates])
    const present = Object.entries(deckList.slots).reduce(
      (sum, [rawCode, n]) => (n > 0 && accepted.has(normalizeCardCode(rawCode)) ? sum + n : sum),
      0,
    )
    if (present < count) {
      errors.push({
        code: required,
        messageKey: 'deckBuilder.legality.missingSignature',
        params: { name: lookup(required)?.name ?? required, code: required, count, present },
      })
    }
  }

  /* WP12 (r11 S7/S8): the hunch prerequisite and Lily's mandatory Discipline
   * choice. Both are prose-only rules; the predicates live above / in the
   * supplement layer, this is the only place they become verdicts. */
  const secondary = satisfiesSecondaryPrerequisite(deckList.slots, investigator, lookup)
  if (secondary && secondary.have < secondary.need) {
    errors.push({
      messageKey: 'deckBuilder.legality.secondaryPrerequisite',
      params: { need: secondary.need, have: secondary.have },
    })
  }
  const disciplineRule = investigator
    ? disciplineChoice[normalizeCardCode(investigator.code)]
    : undefined
  if (disciplineRule && (selections?.disciplineChoices ?? []).length === 0) {
    errors.push({ messageKey: 'deckBuilder.legality.disciplineRequired', params: {} })
  }

  /* WP9: per-option limit allowances and atleast faction quotas (r11 S2/S4). */
  const { perGrant, perFaction } = claimTally(deckList.slots, investigator, lookup, selections)
  grants.forEach((option, i) => {
    if (option.limit !== undefined && perGrant[i] > option.limit) {
      errors.push({
        messageKey: 'deckBuilder.legality.optionLimit',
        params: { count: perGrant[i], max: option.limit, note: option.error ?? '' },
      })
    }
    if (option.atleast) {
      const factions = (option.faction ?? []).filter(
        (f) => (perFaction[f] ?? 0) >= option.atleast!.min,
      )
      if (factions.length < option.atleast.factions) {
        errors.push({
          messageKey: 'deckBuilder.legality.atleastFactions',
          params: {
            min: option.atleast.min,
            factions: option.atleast.factions,
            have: factions.length,
          },
        })
      }
    }
  })

  if (actualRandom < requiredRandom) {
    errors.push({
      messageKey: 'deckBuilder.legality.missingRandomWeakness',
      params: {
        count: actualRandom,
        required: requiredRandom,
        missing: requiredRandom - actualRandom,
      },
    })
  } else if (actualRandom > requiredRandom) {
    errors.push({
      messageKey: 'deckBuilder.legality.tooManyWeaknesses',
      params: { count: actualRandom, required: requiredRandom },
    })
  }

  return { ok: errors.length === 0, errors }
}

/* Optional scenario/campaign/Ultimatum context, forwarded to the existing
 * deckRestrictionError layer rather than duplicated. */
export type ScenarioRestrictionContext = {
  scenarioId?: string | null
  campaignId?: string | null
  campaignLog?: { recordedSets?: Record<string, unknown[]> } | null
  ultimatumsAndBoons?: string[]
  chosenInvestigatorCodes?: string[]
  t?: (key: string, named?: Record<string, unknown>) => string
}

/* General rules plus the scenario/campaign/Ultimatum layer. The scenario layer
 * already produces a localized (or English-fallback) message, so it is carried
 * through as a passthrough error rather than re-keyed. */
export function deckLegality(
  deckList: SelectableDeckList,
  lookup: CardLookup,
  scenario?: ScenarioRestrictionContext,
  selections?: DeckSelections | null,
): LegalityReport {
  const report = generalDeckLegality(deckList, lookup, selections)
  if (!scenario) return report

  const scenarioError = deckRestrictionError(
    scenario.scenarioId,
    deckList,
    scenario.chosenInvestigatorCodes ?? [],
    {
      campaignId: scenario.campaignId,
      campaignLog: scenario.campaignLog,
      ultimatumsAndBoons: scenario.ultimatumsAndBoons,
    },
    scenario.t,
  )
  if (scenarioError) {
    report.errors.push({
      messageKey: 'deckBuilder.legality.scenarioRestriction',
      params: { message: scenarioError },
    })
    report.ok = false
  }
  return report
}
