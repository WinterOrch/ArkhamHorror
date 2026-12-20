/* WP25-6 — comic cut-in sequencing (pure, node --test direct).
 *
 * The comic cut-in is a DOM skewed black-frame / white-edge panel (NOT WebGL)
 * that fires on a RESULT beat (skill-test resolution) and on the local player's
 * own card play. Cut-ins are SEQ-GATED: each carries the beat sequence number;
 * once the engine advances past that sequence the cut-in AUTO-COLLAPSES. This
 * keeps cut-ins tied to engine beats, never free-running animation.
 */

export type CutInTrigger = 'result-beat' | 'own-play'

export interface CutIn {
  seq: number
  trigger: CutInTrigger
  /** local player id that owns the play (for own-play gating). */
  playerId?: string
}

/* Show a cut-in on a result beat, or on the local player's own card play. */
export function shouldShowCutIn(trigger: CutInTrigger, isOwnPlay: boolean): boolean {
  return trigger === 'result-beat' || (trigger === 'own-play' && isOwnPlay)
}

/* Seq-gated auto-collapse: a cut-in collapses once the engine sequence advances
 * strictly past the cut-in's sequence. */
export function autoCollapsed(currentSeq: number, cutInSeq: number): boolean {
  return currentSeq > cutInSeq
}

/* The active cut-in is the highest-seq one not yet collapsed. */
export function activeCutIn(cutIns: CutIn[], currentSeq: number): CutIn | null {
  const live = cutIns.filter((c) => !autoCollapsed(currentSeq, c.seq))
  if (live.length === 0) return null
  return live.reduce((a, b) => (b.seq > a.seq ? b : a))
}

/* Own-play gating: a play by another player never triggers the local cut-in. */
export function isOwnPlay(playPlayerId: string, localPlayerId: string | null): boolean {
  return localPlayerId !== null && playPlayerId === localPlayerId
}
