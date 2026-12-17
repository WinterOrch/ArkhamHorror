/* WP19 S1 — angular-sweep visibility polygon for the fog.
 *
 * Pure geometry: no DOM, no canvas, no timers. The fog is ONE even-odd fill
 * (outer rect + visibility hole), hard-edged, with the hole inset by 1px so a
 * token sitting exactly on the boundary can never peek through (C12).
 *
 * Disclosure is a double gate: game state (revealed) AND line of sight. An
 * unrevealed room has no hole at all -- the whole board is fog -- so nothing
 * about its contents can be inferred from the shape of the fog (A1).
 *
 * S1 rooms carry no semantic occluders yet (furniture masks are S4), so the
 * polygon is the room interior; the sweep itself is exercised with real
 * occluders in the unit tests and is what S4 will feed.
 */

export interface Point {
  x: number
  y: number
}
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}
interface Segment {
  ax: number
  ay: number
  bx: number
  by: number
}

export const FOG_HOLE_INSET = 1
export const MIN_RAYS = 20
export const MAX_RAYS = 80

function rectSegments(r: Rect): Segment[] {
  const { x, y, width: w, height: h } = r
  return [
    { ax: x, ay: y, bx: x + w, by: y },
    { ax: x + w, ay: y, bx: x + w, by: y + h },
    { ax: x + w, ay: y + h, bx: x, by: y + h },
    { ax: x, ay: y + h, bx: x, by: y },
  ]
}

/* Ray/segment intersection, returning the distance along the unit ray or null. */
function rayHit(ox: number, oy: number, dx: number, dy: number, s: Segment): number | null {
  const sx = s.bx - s.ax
  const sy = s.by - s.ay
  const denom = dx * sy - dy * sx
  if (Math.abs(denom) < 1e-9) return null
  const t = ((s.ax - ox) * sy - (s.ay - oy) * sx) / denom
  const u = ((s.ax - ox) * dy - (s.ay - oy) * dx) / denom
  if (t < 0 || u < 0 || u > 1) return null
  return t
}

function march(ox: number, oy: number, angle: number, segments: Segment[]): Point {
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  let best = Infinity
  for (const s of segments) {
    const t = rayHit(ox, oy, dx, dy, s)
    if (t !== null && t < best) best = t
  }
  if (!Number.isFinite(best)) best = 0
  return { x: ox + dx * best, y: oy + dy * best }
}

/* The angular sweep: cast toward every occluder corner (both sides of each
 * corner, so the silhouette is captured exactly) plus a bounded set of evenly
 * spaced rays. n stays inside [MIN_RAYS, MAX_RAYS] for the <0.1ms budget. */
export function visibilityPolygon(
  observer: Point,
  bounds: Rect,
  occluders: Rect[] = [],
  rayCount = 48,
): Point[] {
  const segments = [...rectSegments(bounds)]
  const corners: Point[] = []
  for (const o of occluders) {
    segments.push(...rectSegments(o))
    corners.push(
      { x: o.x, y: o.y },
      { x: o.x + o.width, y: o.y },
      { x: o.x + o.width, y: o.y + o.height },
      { x: o.x, y: o.y + o.height },
    )
  }
  const angles: number[] = []
  const EPS = 1e-4
  for (const c of corners) {
    const base = Math.atan2(c.y - observer.y, c.x - observer.x)
    angles.push(base - EPS, base, base + EPS)
  }
  const n = Math.max(MIN_RAYS, Math.min(MAX_RAYS, rayCount))
  for (let i = 0; i < n; i++) angles.push((i / n) * Math.PI * 2)
  angles.sort((a, b) => a - b)
  const polygon: Point[] = []
  let previous: Point | null = null
  for (const angle of angles) {
    const p = march(observer.x, observer.y, angle, segments)
    /* Drop duplicates: consecutive rays that hit the same wall point would
     * otherwise bloat the path without changing the shape. */
    if (previous && Math.abs(previous.x - p.x) < 1e-6 && Math.abs(previous.y - p.y) < 1e-6) continue
    polygon.push(p)
    previous = p
  }
  return polygon
}

/* Inset a polygon toward its centroid by `inset` px. Used for the fog hole so
 * the hard edge never reveals a boundary pixel. */
export function insetPolygon(polygon: Point[], inset: number): Point[] {
  if (polygon.length < 3 || inset <= 0) return polygon
  let cx = 0
  let cy = 0
  for (const p of polygon) {
    cx += p.x
    cy += p.y
  }
  cx /= polygon.length
  cy /= polygon.length
  return polygon.map((p) => {
    const dx = p.x - cx
    const dy = p.y - cy
    const len = Math.hypot(dx, dy)
    if (len < 1e-6) return p
    const k = Math.max(0, (len - inset) / len)
    return { x: cx + dx * k, y: cy + dy * k }
  })
}

/* Even-odd path data: the outer rect plus the (inset) visibility hole. A single
 * fill with fill-rule="evenodd" paints everything outside the hole. */
export function fogPathData(bounds: Rect, hole: Point[] | null, inset = FOG_HOLE_INSET): string {
  const outer = `M ${bounds.x} ${bounds.y} H ${bounds.x + bounds.width} V ${bounds.y + bounds.height} H ${bounds.x} Z`
  if (!hole || hole.length < 3) return outer
  const pts = insetPolygon(hole, inset)
  const inner =
    `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} ` +
    pts
      .slice(1)
      .map((p) => `L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ') +
    ' Z'
  return `${outer} ${inner}`
}
