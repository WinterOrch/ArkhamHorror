/* Investigator version identity (r9 §2.3, WP11 item 1).
 *
 * The picker lists every printed version of an investigator, and 25 groups
 * share name AND subname (Roland x4, Agatha's two classes, Hank's bonded
 * faces...). Parallel portraits are byte-identical to the original, so the
 * face cannot tell them apart -- the version badge, pack tooltip and the
 * ever-present faction shield can. This module is the ONE spelling of the
 * derivation table; the picker and the tests both consume it.
 *
 * Order matters: first match wins, exactly as r9 §2.3 rows are ordered.
 */
import sets from '@/arkham/data/sets.json'
import type { ArkhamDBCard } from '@/stores/dbCards'

export type VersionKind =
  | 'parallel'
  | 'alternate'
  | 'revised'
  | 'starter'
  | 'core2026'
  | 'promo'
  | 'side'
  | 'side-form'
  | 'printed'

type SetRow = { code: string; min: number; max: number; cycle: number }

const setByCode = (code: string): SetRow | undefined => {
  const n = parseInt(code.replace(/^c/, '').replace(/[ab]$/, ''), 10)
  if (Number.isNaN(n)) return undefined
  return (sets as SetRow[]).find((s) => n >= s.min && n <= s.max)
}

/* The cycle a record belongs to (null when no set range covers it). */
export function investigatorCycle(card: Pick<ArkhamDBCard, 'code'>): number | null {
  return setByCode(card.code)?.cycle ?? null
}

export function versionKind(
  card: Pick<ArkhamDBCard, 'code' | 'pack_code' | 'faction_code' | 'real_name' | 'name'>,
): VersionKind {
  const code = card.code.replace(/^c/, '')
  const cycle = investigatorCycle(card)
  const pack = card.pack_code ?? ''
  if (cycle === 90) return 'parallel'
  if (cycle === 80 && /^980\d\d$/.test(code)) return 'alternate'
  if (pack === 'rcore') return 'revised'
  if (cycle === 60 || cycle === 61) return 'starter'
  if (cycle === 12) return 'core2026'
  if (pack === 'promo') return 'promo'
  if (pack === 'blbe') return 'side'
  /* Hank's bonded faces: same name/pack/faction as the owner, a/b suffix. */
  if (/[ab]$/.test(code)) return 'side-form'
  return 'printed'
}

/* Versions whose printed portrait is byte-identical to the original (r9 §3.3
 * P1 interim): the tile must show the version's own CARD FACE instead, which
 * carries distinct art. The thumb pipeline crops the face region for these. */
export function usesCardFaceArt(kind: VersionKind): boolean {
  return kind === 'parallel' || kind === 'alternate'
}

/* Kinds that get a badge (printed stays clean to avoid noise). */
export function hasBadge(kind: VersionKind): boolean {
  return kind !== 'printed'
}
