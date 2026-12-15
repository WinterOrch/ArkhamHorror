/* Issue 6: single-source view models for the investigator info surfaces
 * (desktop right panel / picker side preview, mobile picker sheet + header
 * expand). Everything here derives from the SAME predicates the legality
 * engine uses (deckBuilderRules / deckSpecialRules) -- no second spelling of
 * a rule. Ability prose comes from the localized db record; a missing zh
 * translation is flagged needs-review, never hard-translated. */
import type { ArkhamDBCard, ArkhamDBDeckOption } from '@/stores/dbCards'
import { effectiveOptions, type DeckSelections } from '@/arkham/deckBuilderRules'
import { signatureCount, disciplineChoice, hunchPrerequisite } from '@/arkham/deckSpecialRules'
import { normalizeCardCode } from '@/arkham/deckRestrictions'

export interface AbilityTexts {
  front: string | null
  back: string | null
  /* zh locale without a translated ability: surface the English prose plus a
     needs-review tag instead of inventing a translation */
  needsReview: boolean
}

export function abilityTexts(card: ArkhamDBCard | null, locale: string): AbilityTexts {
  const front = card?.text ?? null
  const back = card?.back_text ?? null
  const zh = locale.toLowerCase().startsWith('zh')
  return { front, back, needsReview: zh && !!card && !front }
}

export type RuleClause = {
  id: string
  key: string
  params: Record<string, unknown>
}

function optionLabel(o: ArkhamDBDeckOption): string {
  const parts: string[] = []
  if (o.faction?.length) parts.push(o.faction.join('/'))
  if (o.slot?.length) parts.push(o.slot.join('/'))
  if (o.level) parts.push(`${o.level.min ?? 0}-${o.level.max ?? 5}`)
  if (o.traits?.length) parts.push(o.traits.join('/'))
  return parts.join(' · ')
}

/* The full clause list: size, class/slot/level grants, exclusions, required
 * signatures, and the special families (selects / Discipline / Hunch). */
export function ruleClauses(
  investigator: ArkhamDBCard | null,
  selections: DeckSelections | null | undefined,
  targetSize: number,
  nameOf: (code: string) => string,
): RuleClause[] {
  const out: RuleClause[] = []
  if (!investigator) return out
  out.push({ id: 'size', key: 'deckBuilder.info.ruleSize', params: { target: targetSize } })
  const { grants, exclusions, hasSelects } = effectiveOptions(investigator, selections)
  grants.forEach((g, i) => {
    if (g.not) return
    out.push({
      id: `grant-${i}`,
      key: g.slot?.length ? 'deckBuilder.info.ruleSlot' : 'deckBuilder.info.ruleClass',
      params: { label: optionLabel(g) },
    })
  })
  exclusions.forEach((g, i) => {
    out.push({
      id: `not-${i}`,
      key: 'deckBuilder.info.ruleForbidden',
      params: { label: optionLabel(g) },
    })
  })
  const required = investigator.deck_requirements?.card ?? {}
  const invCode = normalizeCardCode(investigator.code)
  for (const [code, alternates] of Object.entries(required)) {
    const bare = normalizeCardCode(code)
    out.push({
      id: `req-${bare}`,
      key: 'deckBuilder.info.ruleRequired',
      params: {
        name: nameOf(bare),
        count: signatureCount(invCode, bare, selections),
        alternates: Object.keys(alternates ?? {}).map((a) => nameOf(normalizeCardCode(a))),
      },
    })
  }
  if (hasSelects) out.push({ id: 'selects', key: 'deckBuilder.info.ruleSelects', params: {} })
  if (disciplineChoice[invCode])
    out.push({ id: 'discipline', key: 'deckBuilder.info.ruleDiscipline', params: {} })
  const hunch = hunchPrerequisite[invCode]
  if (hunch)
    out.push({
      id: 'hunch',
      key: 'deckBuilder.info.ruleHunch',
      params: { need: hunch.min },
    })
  return out
}

export interface ComplianceBadge {
  total: number
  target: number
  ok: boolean
  issues: number
  /* first violation, already localized by the caller via t(messageKey) */
  first: string | null
}

export function complianceBadge(
  counts: { total: number },
  target: number,
  legality: { ok: boolean; errors: { messageKey: string; params: Record<string, unknown> }[] },
  translate: (key: string, params: Record<string, unknown>) => string,
): ComplianceBadge {
  const first = legality.errors[0]
  return {
    total: counts.total,
    target,
    ok: legality.ok,
    issues: legality.errors.length,
    first: first ? translate(first.messageKey, first.params) : null,
  }
}
