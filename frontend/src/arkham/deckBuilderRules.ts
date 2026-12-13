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

type SignatureRequirement = { required: string; alternates: string[] }

/* deck_requirements.card maps each required signature code to its alternate
 * versions (also keyed by code). Either the default or any alternate satisfies
 * the requirement. */
function signatureRequirements(investigator: ArkhamDBCard | null): SignatureRequirement[] {
  const required = investigator?.deck_requirements?.card ?? {}
  return Object.entries(required).map(([code, alternates]) => ({
    required: normalizeCardCode(code),
    alternates: Object.keys(alternates ?? {}).map(normalizeCardCode),
  }))
}

/* Every signature code (defaults + alternates), used to exempt them from the
 * deck size and from class/level access. */
export function signatureCodes(investigator: ArkhamDBCard | null): Set<string> {
  const codes = new Set<string>()
  for (const { required, alternates } of signatureRequirements(investigator)) {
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

/* A faction+level deck_options entry grants access when the card shares one of
 * the entry's factions and its level falls in the entry's range. Entries that
 * only carry trait/tag/text/uses/select filters (no faction) are deferred edge
 * cases and grant nothing here; `not` entries are exclusions, never grants. */
function matchesOption(card: ArkhamDBCard, option: ArkhamDBDeckOption): boolean {
  if (option.not) return false
  const optionFactions = option.faction
  if (!optionFactions) return false
  if (!cardFactions(card).some((faction) => optionFactions.includes(faction))) return false
  const level = option.level
  if (level) {
    const xp = card.xp ?? 0
    if (xp < level.min || xp > level.max) return false
  }
  return true
}

/* Whether the investigator may include the card at all. With no deck_options
 * data the check degrades gracefully (interaction-analysis §4): access cannot
 * be validated, so it is not enforced. */
export function isCardAccessible(card: ArkhamDBCard, investigator: ArkhamDBCard | null): boolean {
  const options = investigator?.deck_options
  if (!options || options.length === 0) return true
  return options.some((option) => matchesOption(card, option))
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
export function startingSlots(investigator: ArkhamDBCard | null): Record<string, number> {
  const slots: Record<string, number> = {}
  for (const { required } of signatureRequirements(investigator)) {
    slots[required] = (slots[required] ?? 0) + 1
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
): boolean {
  const code = normalizeCardCode(card.code)
  const signatures = signatureCodes(investigator)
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
): boolean {
  if (!card) return false
  if (isBonded(card) || card.subtype_code) return false
  if (isDeckOnlyLocked(card, investigator)) return false
  if (isSignatureCard(card, investigator, lookup)) return false
  return isCardAccessible(card, investigator)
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
): boolean {
  return !!card.subtype_code || isSignatureCard(card, investigator, lookup)
}

/* The general legality verdict for a deck list. Signatures and weaknesses are
 * required content: exempt from size and access, but still subject to copy
 * limits and "deck only" locks. Bonded cards are skipped entirely (D6). */
export function generalDeckLegality(
  deckList: SelectableDeckList,
  lookup: CardLookup,
): LegalityReport {
  const errors: LegalityError[] = []
  const investigatorCode = deckInvestigatorCode(deckList)
  const investigator = lookup(investigatorCode)
  const signatures = signatureCodes(investigator)
  const requirements = signatureRequirements(investigator)
  const target = investigator?.deck_requirements?.size ?? 30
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

    if (!isSignature && !isWeakness && !isCardAccessible(card, investigator)) {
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

  for (const { required, alternates } of requirements) {
    const accepted = new Set([required, ...alternates])
    const present = Object.entries(deckList.slots).some(
      ([rawCode, count]) => count > 0 && accepted.has(normalizeCardCode(rawCode)),
    )
    if (!present) {
      errors.push({
        code: required,
        messageKey: 'deckBuilder.legality.missingSignature',
        params: { name: lookup(required)?.name ?? required, code: required },
      })
    }
  }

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
): LegalityReport {
  const report = generalDeckLegality(deckList, lookup)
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
