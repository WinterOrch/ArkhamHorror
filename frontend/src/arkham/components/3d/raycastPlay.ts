/* WP25-6 — raycast card play + engine adjudication (pure, node --test direct).
 *
 * The ENGINE stays authoritative (U1-REV): the client never decides playability.
 * Drag release -> Raycaster; the hit target must be in the whitelist
 * (revealed rooms union spawned enemies). The engine adjudicates the play via
 * the Answer channel; a rejected play BOUNCES BACK to the hand. Fast highlight
 * is gated to the engine-published Playable whitelist ONLY (unit-tested).
 */

export type PlayOutcome = 'accepted' | 'rejected-bounce'

/* Raycast whitelist: every interactive target must be revealed or spawned.
 * Returns offending targets (must be empty). */
export function raycastWhitelistMismatches(
  targets: string[],
  revealed: string[],
  spawned: string[],
): string[] {
  const allowed = new Set([...revealed, ...spawned])
  return targets.filter((t) => !allowed.has(t))
}

export function raycastTargetAllowed(
  target: string,
  revealed: string[],
  spawned: string[],
): boolean {
  return revealed.includes(target) || spawned.includes(target)
}

/* Fast highlight: ONLY cards the engine publishes as Playable are highlighted.
 * The client hand is intersected with the engine Playable whitelist — never the
 * full hand, never a client-side guess. */
export function fastHighlightSet(handCardIds: string[], enginePlayableIds: string[]): string[] {
  const playable = new Set(enginePlayableIds)
  return handCardIds.filter((id) => playable.has(id))
}

/* Engine adjudication: a play is accepted iff the engine lists the card as
 * Playable. Otherwise it is rejected and the card bounces back to the hand. */
export function adjudicatePlay(cardId: string, enginePlayableIds: string[]): PlayOutcome {
  return enginePlayableIds.includes(cardId) ? 'accepted' : 'rejected-bounce'
}

/* A rejected play animates back to its fan slot (bounce-back). The card returns
 * to its original index; the hand is unchanged (engine authoritative). */
export function bounceBackSlot(originalIndex: number): number {
  return originalIndex
}

/* WP25-8 FOLLOWUP-WP25-RAYCAST-TARGET: consume the drag-release NDC raycast hits
 * (nearest-first target ids from the 3D scene) and resolve the FIRST target that
 * is in the whitelist (revealed rooms union spawned enemies). An unrevealed /
 * unspawned hit is rejected (null) — the play bounces back. Pure: the scene
 * supplies hit ids; the whitelist gate stays here (node --test). */
export function resolveRaycastTarget(
  hitTargets: string[],
  revealed: string[],
  spawned: string[],
): string | null {
  const allowed = new Set([...revealed, ...spawned])
  for (const t of hitTargets) {
    if (allowed.has(t)) return t
  }
  return null
}

/* WP25-8 A10 disclosure hardening (three-place audit: doll / room / hand).
 * Concealed states render the GENERIC back (no identity, A1); only face-up /
 * revealed states render identity. */
const CONCEALED_STATES = new Set(['facedown', 'Unplaced', 'concealed', 'InTheShadows'])
export function disclosureFace(state: string): 'back' | 'front' {
  return CONCEALED_STATES.has(state) ? 'back' : 'front'
}
export function rendersIdentity(state: string): boolean {
  return disclosureFace(state) === 'front'
}

/* A10: a hand is visible ONLY to its own seat — other-seat hands never render.
 * revealClues (the engine's private clue-reveal payload) is NEVER rendered in the
 * 3D scene (it is an engine-internal resolution detail, not public state). */
export function handVisibleToSeat(viewerId: string | null, ownerId: string): boolean {
  return viewerId !== null && viewerId === ownerId
}
export function rendersRevealClues(): boolean {
  return false
}
