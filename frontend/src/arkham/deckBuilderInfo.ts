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
import zhTranslationGaps from '@/arkham/data/zhTranslationGaps.json'

/* WP18 P3: the needs-review queue for printed English that has no zh corpus
   entry. Kept separate from deckDataGaps.json (upstream *deckbuilding* data
   gaps, pinned by tests/deckDataSupplements.test.mjs) -- a translation gap
   never changes buildability. DEVIATION-WP18-GAPS. */
export const ZH_TRANSLATION_GAPS = zhTranslationGaps as Record<
  string,
  { kind: string; locale: string; source: string; status: string }
>
export function zhTranslationGap(code: string) {
  return ZH_TRANSLATION_GAPS[normalizeCardCode(code)] ?? null
}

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
  /* WP18 P3: zh locale with an untranslated name/label -- surfaced as a
     needs-review marker and registered in the deckDataGaps queue. */
  review?: boolean
}

/* WP18 P3: monolingual clause labels. Faction/slot/trait codes resolve through
   the SAME single sources the collection facets use (classNames.* / slot.* /
   traits.*); a code without a locale entry is reported as a gap, never left
   as a silent English fallback. */
export type LabelOf = (kind: 'class' | 'slot' | 'trait', code: string) => string | null

function optionLabel(o: ArkhamDBDeckOption, labelOf: LabelOf): { label: string; gaps: string[] } {
  const parts: string[] = []
  const gaps: string[] = []
  const push = (kind: 'class' | 'slot' | 'trait', codes: string[]) => {
    const names = codes.map((c) => {
      const v = labelOf(kind, c)
      if (!v) gaps.push(`${kind}:${c}`)
      return v ?? c
    })
    parts.push(names.join('/'))
  }
  if (o.faction?.length) push('class', o.faction)
  if (o.slot?.length) push('slot', o.slot)
  /* WP18 P3: the data spells traits `trait` (singular); type/tag/uses/name
     carry their own printed text. Never render an empty label. */
  const traits = o.traits ?? o.trait
  if (traits?.length) push('trait', traits)
  if (o.type?.length) parts.push(o.type.join('/'))
  if (o.tag?.length) parts.push(o.tag.join('/'))
  if (o.uses?.length) parts.push(o.uses.join('/'))
  if (o.name) parts.push(o.name)
  if (o.level) parts.push(`${o.level.min ?? 0}-${o.level.max ?? 5}`)
  if (o.atleast) parts.push(`>=${o.atleast.min}x${o.atleast.factions}`)
  return { label: parts.join(' · '), gaps }
}

/* The full clause list: size, class/slot/level grants, exclusions, required
 * signatures, and the special families (selects / Discipline / Hunch). */
export function ruleClauses(
  investigator: ArkhamDBCard | null,
  selections: DeckSelections | null | undefined,
  targetSize: number,
  nameOf: (code: string) => string,
  labelOf: LabelOf = () => null,
  locale = 'en',
  englishOf?: (code: string) => string | null,
): RuleClause[] {
  const zh = locale.toLowerCase().startsWith('zh')
  /* a name that equals the English real_name under zh is untranslated */
  const untranslated = (code: string) => zh && !!englishOf && nameOf(code) === englishOf(code)
  const out: RuleClause[] = []
  if (!investigator) return out
  out.push({ id: 'size', key: 'deckBuilder.info.ruleSize', params: { target: targetSize } })
  const { grants, exclusions, hasSelects } = effectiveOptions(investigator, selections)
  grants.forEach((g, i) => {
    if (g.not) return
    /* WP18 P3: a limit option is a clause of its own (the printed error is
       English data -- under zh it is marked needs-review, never silent). */
    if (g.limit) {
      out.push({
        id: `limit-${i}`,
        key: 'deckBuilder.info.ruleLimit',
        params: { limit: g.limit, error: g.error ?? '' },
        review: zh && !!g.error,
      })
    }
    const ol = optionLabel(g, labelOf)
    /* a limit-only option is fully expressed by its ruleLimit clause -- do
       not also emit a bare "Allowed: 0-0" line */
    const bareLevel =
      g.limit &&
      !g.faction?.length &&
      !g.slot?.length &&
      !(g.traits ?? g.trait)?.length &&
      !g.type?.length &&
      !g.tag?.length &&
      !g.uses?.length &&
      !g.name
    if (!bareLevel) {
      out.push({
        id: `grant-${i}`,
        key: g.slot?.length ? 'deckBuilder.info.ruleSlot' : 'deckBuilder.info.ruleClass',
        params: { label: ol.label },
        review: ol.gaps.length > 0,
      })
    }
  })
  exclusions.forEach((g, i) => {
    out.push({
      id: `not-${i}`,
      key: 'deckBuilder.info.ruleForbidden',
      params: { label: optionLabel(g, labelOf).label },
      review: optionLabel(g, labelOf).gaps.length > 0,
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
        /* WP18 P3: drop alternates identical to the primary name -- the
           en/en duplicate parenthesis is gone; only genuinely different
           alternates survive, once. */
        alternates: [
          ...new Set(
            Object.keys(alternates ?? {})
              .map((a) => nameOf(normalizeCardCode(a)))
              .filter((n) => n !== nameOf(bare)),
          ),
        ],
      },
      review:
        untranslated(bare) ||
        Object.keys(alternates ?? {}).some((a) => untranslated(normalizeCardCode(a))),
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
