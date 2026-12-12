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

/* Signatures and weaknesses are required content: auto-added, locked against
 * manual add/remove, and exempt from the deck size (the locked group). */
export function isLockedCard(card: ArkhamDBCard, investigator: ArkhamDBCard | null): boolean {
  return !!card.subtype_code || signatureCodes(investigator).has(normalizeCardCode(card.code))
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

    const deckOnly = card.restrictions?.investigator
    if (deckOnly && Object.keys(deckOnly).length > 0 && !(investigatorCode in deckOnly)) {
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

    const max = maxCopies(card)
    if (count > max) {
      errors.push({
        code,
        messageKey: 'deckBuilder.legality.tooManyCopies',
        params: { name: card.name, count, max, code },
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
