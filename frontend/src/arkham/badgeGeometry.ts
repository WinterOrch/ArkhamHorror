/* FactionBadge geometry contract (component layer, single source).
 *
 * Two distinct intents, registered so future reviews do not "fix" one into
 * the other (supervisor adjudication, package 3):
 *  - INK CENTERING is the component contract: the symbol's ink bbox center
 *    sits on the shield axis at viewBox (12, 14) for every size. Consumers
 *    (nameplate lg, class-row sm, summary sm, any future chip) inherit it;
 *    per-consumer CSS patches are forbidden.
 *  - TOP-LEFT CARRIER is the design: on the nameplate the badge straddles
 *    the portrait/nameplate seam at the printed card's top-left position
 *    (R2 §4.1). It is deliberately NOT vertically centered against the
 *    name; that placement is pinned by smoke, not a defect.
 */
export type BadgeSize = 'lg' | 'sm' | 'chip'

export const BADGE_VIEWBOX = { w: 24, h: 28 } as const

/* Shield body spans y 1.5..26.5 -> optical center y=14; axis x=12. */
export const BADGE_INK_CENTER = { x: 12, y: 14 } as const

export const BADGE_DIMS: Record<BadgeSize, { w: number; h: number }> = {
  lg: { w: 28, h: 32 },
  sm: { w: 20, h: 23 },
  chip: { w: 16, h: 18 },
}

const SYMBOL_SIZE: Record<BadgeSize, number> = { lg: 14, sm: 10, chip: 8 }

export function badgeSymbolBox(size: BadgeSize): { x: number; y: number; s: number } {
  const s = SYMBOL_SIZE[size]
  return { x: (BADGE_VIEWBOX.w - s) / 2, y: BADGE_INK_CENTER.y - s / 2, s }
}
