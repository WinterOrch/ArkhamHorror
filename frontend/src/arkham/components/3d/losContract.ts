/* WP25-5 — LOS fog + disclosure contract (pure predicates, no three / no DOM /
 * no relative imports so node --test loads it directly).
 *
 * Disclosure DOUBLE GATE: a region is drawn (fog hole) iff revealed AND in line
 * of sight. follow mode = LOS polygon; overview mode = per-room revealed state
 * (NOT LOS) — the whole revealed room is visible, unrevealed rooms stay fog.
 *
 * GPU/raycast whitelist: uploaded textures ⊆ revealed ∪ spawned ∪ generic;
 * raycast targets ⊆ revealed ∪ spawned. mismatched must be 0 (A3/A10).
 *
 * Pixel gate is a COMPOSITE screenshot assertion (hidden ∈ {fog, black volume},
 * never identity; A11 bidirectional non-empty); per-frame readback is FORBIDDEN.
 */

export const LOS_MAX_MS = 0.5
export const REPROJECT_HUD_MAX_MS = 4
export const FOG_HOLE_INSET_PX = 1
export const A21_MIN_CONTRAST = 4.5

export type FogMode = 'follow' | 'overview'

/* Double gate: drawn iff revealed AND LOS-visible (follow). */
export function doubleGateDrawn(revealed: boolean, losVisible: boolean): boolean {
  return revealed && losVisible
}

/* Overview hole presence is per-room revealed state, NOT LOS. */
export function overviewHole(revealed: boolean): boolean {
  return revealed
}

/* Should a hole be cut for this room in this mode? */
export function holeForMode(mode: FogMode, revealed: boolean, losVisible: boolean): boolean {
  return mode === 'overview' ? overviewHole(revealed) : doubleGateDrawn(revealed, losVisible)
}

/* GPU whitelist: every uploaded texture key must be revealed, spawned, or a
 * generic (non-identity) asset. Returns the offending keys (must be empty). */
export function uploadedMismatches(
  uploaded: string[],
  revealed: string[],
  spawned: string[],
  generic: string[],
): string[] {
  const allowed = new Set([...revealed, ...spawned, ...generic])
  return uploaded.filter((k) => !allowed.has(k))
}

/* Raycast whitelist: every interactive target must be revealed or spawned. */
export function raycastMismatches(
  targets: string[],
  revealed: string[],
  spawned: string[],
): string[] {
  const allowed = new Set([...revealed, ...spawned])
  return targets.filter((k) => !allowed.has(k))
}

export function whitelistMismatched(
  uploaded: string[],
  targets: string[],
  revealed: string[],
  spawned: string[],
  generic: string[],
): number {
  return (
    uploadedMismatches(uploaded, revealed, spawned, generic).length +
    raycastMismatches(targets, revealed, spawned).length
  )
}

/* Door-lintel HUD chip projection clamped to the safe area (notch / home bar).
 * Only revealed rooms get chips (A1). Returns clamped screen coords. */
export interface SafeArea {
  top: number
  right: number
  bottom: number
  left: number
}
export function clampToSafeArea(
  x: number,
  y: number,
  w: number,
  h: number,
  safe: SafeArea,
): { x: number; y: number } {
  return {
    x: Math.max(safe.left, Math.min(w - safe.right, x)),
    y: Math.max(safe.top, Math.min(h - safe.bottom, y)),
  }
}

/* WCAG relative luminance + contrast ratio (A21 >= 4.5). Inputs are 0-255 rgb. */
function channel(c: number): number {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}
export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}
export function contrastRatio(fg: [number, number, number], bg: [number, number, number]): number {
  const l1 = luminance(...fg)
  const l2 = luminance(...bg)
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

/* Parse a hex colour (#rrggbb) to 0-255 rgb (for contrast checks on tokens). */
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

/* Door-lintel HUD chip projection (WP25-5): a revealed room's door world point
 * is camera-projected to screen (x,y) by the caller, then clamped to the safe
 * area. UNrevealed rooms get NO chip (null) — A1 no identity leak. The DOM chip
 * rendering mounts with the landscape HUD shell (WP25-6); this is the projection
 * + gating contract. */
export function doorChipProjection(
  screenX: number,
  screenY: number,
  w: number,
  h: number,
  safe: SafeArea,
  revealed: boolean,
): { x: number; y: number } | null {
  if (!revealed) return null
  return clampToSafeArea(screenX, screenY, w, h, safe)
}

/* WP25-8 FOLLOWUP-WP25-OBSERVER-FOG: a standing observer (eye-height ~1.5m) sees
 * a larger floor region than a floor-level observer — the visibility polygon
 * expands radially with eye height (similar-triangle horizon gain), clamped to
 * the room bounds. gain==1 at eyeY==0 reproduces the WP25-5 baseline hole. */
export const EYE_HEIGHT_GAIN = 0.4
export function eyeHeightGain(eyeY: number): number {
  return 1 + Math.max(0, eyeY) * EYE_HEIGHT_GAIN
}
export function expandVisibilityByEyeHeight(
  poly: { x: number; y: number }[],
  observer: { x: number; y: number },
  gain: number,
  bounds: { x: number; y: number; width: number; height: number },
): { x: number; y: number }[] {
  if (gain <= 1) return poly
  const maxX = bounds.x + bounds.width
  const maxY = bounds.y + bounds.height
  return poly.map((p) => ({
    x: Math.min(maxX, Math.max(bounds.x, observer.x + (p.x - observer.x) * gain)),
    y: Math.min(maxY, Math.max(bounds.y, observer.y + (p.y - observer.y) * gain)),
  }))
}

/* DEFECT-WP25-CAMERA-FRAMING: the fog visibility hole must cover the full room
 * HEIGHT in screen space, not just the floor footprint. The floor polygon (a
 * horizontal plane at floorY) reprojects to a thin strip at the frame bottom,
 * leaving opaque fog over the walls/ceiling (upper ~70%). Extruding the visible
 * region vertically (floorY..floorY+ROOM_H) and taking the convex hull of the
 * bottom+top screen projections yields a hole that spans the whole cross-section.
 * Monotone-chain convex hull (pure, no three). */
export function convexHull(points: { x: number; y: number }[]): { x: number; y: number }[] {
  const pts = points.slice().sort((a, b) => a.x - b.x || a.y - b.y)
  if (pts.length <= 2) return pts
  const cross = (
    o: { x: number; y: number },
    a: { x: number; y: number },
    b: { x: number; y: number },
  ) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: { x: number; y: number }[] = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0)
      lower.pop()
    lower.push(p)
  }
  const upper: { x: number; y: number }[] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0)
      upper.pop()
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return lower.concat(upper)
}
