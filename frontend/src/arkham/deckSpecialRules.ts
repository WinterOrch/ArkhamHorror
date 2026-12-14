/* Prose-only deckbuilding rules, single source (r11 §5.2).
 *
 * The upstream catalog encodes most rules in deck_options/deck_requirements;
 * a few live only in the investigator's back_text prose. This file is the ONE
 * spelling of those: every entry pins its back_text source, and the rules
 * layer (deckBuilderRules) is the only consumer -- UI never reads it directly.
 *
 * WP9 landed the Mandy size->signature mapping; WP12 adds the fixed multi-copy
 * signature counts (S6), Joe's hunch prerequisite (S7), parallel Jim's spirit
 * deck info (S7) and Lily's Discipline choice (S8). Cross-check gate: every
 * FIXED count must equal the signature's printed deck_limit
 * (tests/deckBuilderRules.test.mjs); dynamic counts are unit-pinned instead.
 */
import type { DeckSelections } from '@/arkham/deckBuilderRules'

/* Mandy Thompson (06002), back_text: "Occult Evidence x1/x2/x3 for a 30/40/50
 * card deck" -- the signature count follows the chosen deck size. */
export const mandySizeMapping: Record<string, Record<number, Record<string, number>>> = {
  '06002': { 30: { '06008': 1 }, 40: { '06008': 2 }, 50: { '06008': 3 } },
}

/* Fixed multi-copy signatures (r11 S6). back_text pins:
 *   03003 Sefina  "3 copies of The Painted World"
 *   06003 Tony    "2 copies of Tony's .38 Long Colt"
 *   03006 Lola    "2 copies of Improvisation, 2 copies of Crisis of Identity"
 *   89001 Subject "3 copies of Regurgitation, 3 copies of Reality Acid"
 * deck_requirements.card carries no count upstream; the printed deck_limit of
 * each signature happens to equal it, which the cross-check gate pins. */
export const fixedSignatureCounts: Record<string, Record<string, number>> = {
  '03003': { '03012': 3 },
  '06003': { '06011': 2 },
  '03006': { '03018': 2, '03019': 2 },
  '89001': { '89003': 3, '89004': 3 },
}

/* Joe Diamond (05002), back_text: "at least 11 [[Insight]] events (including
 * Unsolved Case)" -- the hunch deck is a SETUP subset of the 40-card deck, not
 * a second build-time deck (approved MVP: enforce + count badge only). */
export const hunchPrerequisite: Record<
  string,
  { trait: string; type: string; min: number; includeSignature: string }
> = {
  '05002': { trait: 'insight', type: 'event', min: 11, includeSignature: '05010' },
}

/* Parallel Jim Culver (90049), back_text: "Spirit Deck Size: 10 … 9 different
 * [[Ally]] assets from any class level 0-2, Vengeful Shade". The spirit deck is
 * built by engine setup; the builder only surfaces the information. */
export const spiritDeckInfo: Record<
  string,
  { size: number; allyCount: number; allyLevel: [number, number]; fixed: string[] }
> = {
  '90049': { size: 10, allyCount: 9, allyLevel: [0, 2], fixed: ['90053'] },
}

/* Lily Chen (08010), back_text: "At deck creation, choose a Discipline asset …
 * It is considered part of your Deckbuilding Requirements … 1 Burden of Destiny
 * for each Discipline asset … For every 15 experience … add another Discipline".
 * Chosen Disciplines are signatures (locked, size-exempt); the Burden count
 * follows the number of chosen Disciplines. */
export const disciplineChoice: Record<
  string,
  { options: string[]; burden: string; xpPerExtra: number }
> = {
  '08010': {
    options: ['08011a', '08012a', '08013a', '08014a'],
    burden: '08015',
    xpPerExtra: 15,
  },
}

/* Required copies of a signature for this investigator under the current
 * selections. Defaults to 1 (the upstream shape carries no count). */
export function signatureCount(
  investigatorCode: string,
  signatureCode: string,
  selections?: DeckSelections | null,
): number {
  const fixed = fixedSignatureCounts[investigatorCode]
  if (fixed && fixed[signatureCode] !== undefined) return fixed[signatureCode]
  const bySize = mandySizeMapping[investigatorCode]
  if (bySize) {
    const size = selections?.deckSize ?? 30
    const row = bySize[size] ?? bySize[30]
    if (row && row[signatureCode] !== undefined) return row[signatureCode]
  }
  const discipline = disciplineChoice[investigatorCode]
  if (discipline && signatureCode === discipline.burden) {
    return (selections?.disciplineChoices ?? []).length
  }
  return 1
}
