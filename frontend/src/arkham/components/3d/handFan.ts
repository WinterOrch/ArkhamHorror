/* WP25-6 — hand drawer fan layout (pure, node --test direct).
 *
 * The hand is a bottom drawer fan: N cards spread across a shallow arc, each
 * with a screen position + rotation. Dragging a card lifts it; the release point
 * is the raycast screen coordinate. Layout is deterministic (no DOM) so the fan
 * geometry + drag mapping are unit-testable. CardImage / CardDetailsModal bodies
 * are wrapped UNCHANGED (shared-component zero-diff red line).
 */

export interface FanCard {
  index: number
  /** centre x in px (stage coords). */
  x: number
  /** centre y in px. */
  y: number
  /** rotation in degrees (fan tilt). */
  rotationDeg: number
  /** z-order (left-to-right stacking). */
  z: number
}

export interface FanLayoutArgs {
  count: number
  stageWidth: number
  /** vertical centre of the fan arc (px from top). */
  baseY: number
  /** total fan spread in degrees. */
  spreadDeg?: number
  /** horizontal spacing between card centres (px). */
  spacingPx?: number
  /** card width (px) — used to clamp overlap. */
  cardWidth?: number
}

/* Deterministic fan: cards centred horizontally, tilted across spreadDeg. */
export function fanLayout(args: FanLayoutArgs): FanCard[] {
  const { count, stageWidth, baseY } = args
  const spread = args.spreadDeg ?? 24
  const cardW = args.cardWidth ?? 96
  const spacing = args.spacingPx ?? Math.min(cardW * 0.72, (stageWidth * 0.8) / Math.max(1, count))
  const cards: FanCard[] = []
  const mid = (count - 1) / 2
  const totalW = spacing * (count - 1)
  const startX = stageWidth / 2 - totalW / 2
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0 : (i - mid) / mid /* -1..1 */
    cards.push({
      index: i,
      x: startX + i * spacing,
      /* shallow arc: edges dip slightly (cosine), centre raised. */
      y: baseY + Math.abs(t) * 10,
      rotationDeg: t * (spread / 2),
      z: i,
    })
  }
  return cards
}

/* A drag release point becomes the raycast screen coordinate (normalised -1..1
 * for THREE.Raycaster.setFromCamera). */
export function dragToNdc(
  releaseX: number,
  releaseY: number,
  stageWidth: number,
  stageHeight: number,
): { x: number; y: number } {
  return { x: (releaseX / stageWidth) * 2 - 1, y: -(releaseY / stageHeight) * 2 + 1 }
}

/* The lifted card during drag rises above the fan (visual feedback). */
export function liftedY(baseY: number, liftPx = 120): number {
  return baseY - liftPx
}
