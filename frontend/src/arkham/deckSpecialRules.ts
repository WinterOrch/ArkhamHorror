/* Prose-only deckbuilding rules, single source (r11 §5.2).
 *
 * The upstream catalog encodes most rules in deck_options/deck_requirements;
 * a few live only in the investigator's back_text prose. This file is the ONE
 * spelling of those: every entry pins its back_text source, and the rules
 * layer (deckBuilderRules) is the only consumer -- UI never reads it directly.
 *
 * WP9 lands the Mandy size->signature mapping (the select-state acceptance
 * anchor); WP12 extends the table with signatureCount / hunchPrerequisite /
 * spiritDeckInfo / disciplineChoice. Cross-check gate: fixed counts must equal
 * the signature's printed deck_limit (tests/deckBuilderRules.test.mjs).
 */
import type { DeckSelections } from '@/arkham/deckBuilderRules'

/* Mandy Thompson (06002), back_text: "Occult Evidence x1/x2/x3 for a 30/40/50
 * card deck" -- the signature count follows the chosen deck size. */
export const mandySizeMapping: Record<string, Record<number, Record<string, number>>> = {
  '06002': { 30: { '06008': 1 }, 40: { '06008': 2 }, 50: { '06008': 3 } },
}

/* Required copies of a signature for this investigator under the current
 * selections. Defaults to 1 (the upstream shape carries no count). */
export function signatureCount(
  investigatorCode: string,
  signatureCode: string,
  selections?: DeckSelections | null,
): number {
  const bySize = mandySizeMapping[investigatorCode]
  if (bySize) {
    const size = selections?.deckSize ?? 30
    const row = bySize[size] ?? bySize[30]
    if (row && row[signatureCode] !== undefined) return row[signatureCode]
  }
  return 1
}
