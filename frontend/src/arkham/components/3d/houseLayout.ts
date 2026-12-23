/* WP25-2 — public house geometry + A23 disclosure whitelist (sign-off module).
 *
 * The Gathering (01104) house cross-section, This War of Mine style:
 *   attic (top) / study | hallway | parlor (ground) / cellar (basement).
 * Grid coordinates are PUBLIC house geometry constants (art may re-calibrate
 * in S4, but the topology + connection whitelist are engine-authoritative).
 *
 * Wire verification (first-hand, fixture gathering-replay.json + backend
 * Location/CardDefs/NightOfTheZealot/TheGathering.hs):
 *  - WIRE-FINDING-1: `placement == null` is NOT the set-aside discriminator
 *    (the revealed Study still carries placement=null). The faithful rule is
 *    locations-map MEMBERSHIP: present+revealed => revealed; present+!revealed
 *    => unrevealed-in-play; absent from the map => set-aside (out of play).
 *  - WIRE-FINDING-2: connections are printed symbol matches. Study(Circle) has
 *    NO printed connection ("the study door has disappeared" premise); Hallway
 *    (Square) is the hub to Attic(Triangle)/Cellar(Plus)/Parlor(Diamond). The
 *    static A23 whitelist is therefore {hallway-attic, hallway-cellar,
 *    hallway-parlor}; any study-hallway edge is a dynamic grantedConnection
 *    (act/modifier) and must come from the wire, never the static whitelist.
 */

export type RoomKey = 'study' | 'hallway' | 'attic' | 'cellar' | 'parlor'
export type RoomState = 'revealed' | 'unrevealed-in-play' | 'set-aside'

export interface HouseRoom {
  key: RoomKey
  cardCode: string
  label: string
  /* printed connection symbol (engine-authoritative). */
  symbol: 'Circle' | 'Square' | 'Triangle' | 'Plus' | 'Diamond'
  /* cross-section centre x (m) and floor y (m); depth into screen = z. */
  cx: number
  floorY: number
  w: number
  h: number
  d: number
}

export const ROOM_W = 6
export const ROOM_H = 2.8
export const ROOM_D = 4
export const SLAB_T = 0.25 /* floor slab thickness (m), SPEC v1.1 R4 */

/* WP25-10 ② shell geometry upgrade v2 (t6 registration, single source; ±2%):
 * pitched gable roof over the attic, clapboard facade + corner boards + water
 * table, cornice + slab trim, baseboard + picture rail, the hallway stair, the
 * chimney, public window openings, and the boarded seal + wax ring (replaces
 * the diagonal red-X stripes). Clear height 2.80m; cellar clear height 2.20m. */
export const SHELL = {
  roofAngleDeg: 35,
  /* SPEC v1.2 R1': half-span is an INDEPENDENT constant = (ROOM_D 4.0 + 2x cornice
   * 0.15)/2 = 2.15 (FORBIDDEN to derive from facadeW; 3.00/9.00 void). rise =
   * 2.15xtan35 = 1.5054; slope = 2.15/cos35 = 2.6246 (3.66/4.03 void); ridge =
   * eave 4.25 + rise = 5.7554 (6.35 void). UV divisor = slope 2.6246 / per-bay 6.00. */
  roofHalfSpan: 2.15 /* (ROOM_D + 2x cornice)/2, independent of facadeW (R1') */,
  roofRise: 1.5054 /* ridge rise above the eave = 2.15xtan35 (R1') */,
  ridgeDatum: 5.7554 /* ridge height = eave 4.25 + rise 1.5054 (R1'; 6.35 void) */,
  roofSlope: 2.6246 /* rafter slope = 2.15/cos35 (R1'; 3.66/4.03 void) */,
  facadeW: 18.0 /* facade width = 3 bay x ROOM_W 6.00 (SPEC v1.1 R2); roof plan = +2x0.15 = 18.30 */,
  cornice: 0.15 /* cornice projection (m) */,
  slabTrim: 0.25 /* floor-slab trim thickness (m) */,
  baseboard: 0.12 /* baseboard height (m) */,
  railH: 0.9 /* picture rail height (m) */,
  stairRun: 4.0 /* stair total run (m), single source */,
  stairSteps: 16,
  stairRise: 2.8 /* stair total rise (m) = one storey */,
  chimneyBase: 2.1 /* chimney base height (m), SPEC v1 §12.3 */,
  chimneyTop: 6.0554 /* chimney cap = ridge 5.7554 + 0.30 (R5'; 6.65 void), H 3.9554 */,
  clearH: 2.8 /* room clear height (m) */,
  cellarH: 2.2 /* cellar clear height (m) */,
} as const

/* WP25-10 D2 FRAME-PLACEMENT single source (t14 supplies, t1g registers): door
 * and window openings sit ON the back-wall plane (z = -ROOM_D/2), never floating
 * in the room volume. Offsets are public setup geometry (x from room cx, y from
 * floorY). The back wall is the solid wall of the cross-section (front open). */
/* SPEC v1.3 T8: four-layer Z orbit (22deg micro-perspective carried; ROOM_D 4.0
 * adapted). back wall -> wall-attached furniture -> character walk -> section
 * cut / fog. Prevents character / back-furniture clipping and gives the cutaway
 * depth layering. The room interior spans backWall..sectionCut (3.52m); the
 * nominal ROOM_D 4.0 is carried for the roof span / camera bounds. */
export const Z_ORBIT = {
  backWall: -1.8 /* back-wall layer (was -ROOM_D/2 = -2.0) */,
  wallFurniture: -1.05 /* wall-attached furniture layer */,
  character: 0.72 /* investigator walk layer (paperdoll feet/pivot re-measure +-2%) */,
  sectionCut: 1.72 /* comic panel frame / section-cut plane (mid of 1.62..1.81) */,
  fog: 1.81 /* fog overlay front layer */,
} as const

export const WALL_PLACEMENTS = {
  wallZ: Z_ORBIT.backWall /* back-wall plane (SPEC v1.3 T8: -1.80) */,
  stripDepth: 0.025 /* wall-attached trim depth (D3: 0.02-0.03m) */,
  window: { w: 0.9, h: 1.2, y: 1.5 /* centre height above floor */ },
  door: { w: 0.9, h: 2.0, y: 1.0 /* SPEC v1.1 R6: door W 0.90 */ },
  /* per-room window x offsets from room cx (public setup). */
  windowX: { study: -1.6, hallway: 1.6, parlor: 1.6, attic: 0 } as Record<string, number>,
  /* hallway door on the back wall (hub). */
  doorX: { hallway: -1.6 } as Record<string, number>,
} as const

const GROUND = 0
const UPPER = ROOM_H + SLAB_T /* attic floor 3.05 (SPEC v1.1 R4) */
/* SPEC v1.1 R4: cellar clear 2.20 / floor -2.45 (ceiling at slab bottom -0.25);
 * attic kneewall 1.20 (3.05..4.25 eave) / centre clear 2.7054 (kneewall + rise
 * 1.5054, SPEC v1.2 R4'; 3.30 void). */
const CELLAR_FLOOR = -2.45
const ATTIC_KNEEWALL = 1.2

export const HOUSE_ROOMS: HouseRoom[] = [
  {
    key: 'study',
    cardCode: '01111',
    label: 'Study',
    symbol: 'Circle',
    cx: -ROOM_W,
    floorY: GROUND,
    w: ROOM_W,
    h: ROOM_H,
    d: ROOM_D,
  },
  {
    key: 'hallway',
    cardCode: '01112',
    label: 'Hallway',
    symbol: 'Square',
    cx: 0,
    floorY: GROUND,
    w: ROOM_W,
    h: ROOM_H,
    d: ROOM_D,
  },
  {
    key: 'parlor',
    cardCode: '01115',
    label: 'Parlor',
    symbol: 'Diamond',
    cx: ROOM_W,
    floorY: GROUND,
    w: ROOM_W,
    h: ROOM_H,
    d: ROOM_D,
  },
  {
    key: 'attic',
    cardCode: '01113',
    label: 'Attic',
    symbol: 'Triangle',
    cx: 0,
    floorY: UPPER,
    w: ROOM_W,
    h: ATTIC_KNEEWALL,
    d: ROOM_D,
  },
  {
    key: 'cellar',
    cardCode: '01114',
    label: 'Cellar',
    symbol: 'Plus',
    cx: 0,
    floorY: CELLAR_FLOOR,
    w: ROOM_W,
    h: SHELL.cellarH,
    d: ROOM_D,
  },
]

export const ROOM_BY_CODE: Record<string, HouseRoom> = Object.fromEntries(
  HOUSE_ROOMS.map((r) => [r.cardCode, r]),
)

export const ROOM_BY_KEY: Record<RoomKey, HouseRoom> = Object.fromEntries(
  HOUSE_ROOMS.map((r) => [r.key, r]),
) as Record<RoomKey, HouseRoom>

/* Setup set-aside (engine TheGathering.hs): only the Study is placed at start. */
export const SET_ASIDE_SETUP: RoomKey[] = ['attic', 'cellar', 'parlor', 'hallway']

/* A23 static public-connection whitelist (printed symbol matches, both ends
 * public). Study is isolated by design; study-hallway is dynamic only. */
export const PUBLIC_EDGES: ReadonlyArray<readonly [RoomKey, RoomKey]> = [
  ['hallway', 'attic'],
  ['hallway', 'cellar'],
  ['hallway', 'parlor'],
]

/* Minimal wire shape needed for disclosure (subset of types/Location). */
export interface WireLocation {
  cardCode: string
  revealed: boolean
  connectedLocations?: string[]
  grantedConnections?: string[]
}

export function normalizeCode(code: string): string {
  return code.replace(/^c/, '')
}

/* Three-state classification by locations-map membership (WIRE-FINDING-1). */
export function classifyRoomState(
  cardCode: string,
  locations: Record<string, WireLocation> | WireLocation[],
): RoomState {
  const code = normalizeCode(cardCode)
  const list = Array.isArray(locations) ? locations : Object.values(locations)
  const loc = list.find((l) => normalizeCode(l.cardCode) === code)
  if (!loc) return 'set-aside'
  return loc.revealed ? 'revealed' : 'unrevealed-in-play'
}

export function houseStates(
  locations: Record<string, WireLocation> | WireLocation[],
): Record<RoomKey, RoomState> {
  const out = {} as Record<RoomKey, RoomState>
  for (const r of HOUSE_ROOMS) out[r.key] = classifyRoomState(r.cardCode, locations)
  return out
}

/* A23 edge set: static whitelist edges drawn solid ONLY when both endpoints are
 * in play (revealed or unrevealed-in-play), PLUS the wire's public
 * connectedLocations for in-play rooms. Set-aside nodes contribute no edges.
 * Secret/revealedConnectedMatchers are never read here (C1/A10). */
export function publicEdges(
  locations: Record<string, WireLocation> | WireLocation[],
): Array<[RoomKey, RoomKey]> {
  const states = houseStates(locations)
  const inPlay = (k: RoomKey) => states[k] !== 'set-aside'
  const list = Array.isArray(locations) ? locations : Object.values(locations)
  const byCode = new Map(list.map((l) => [normalizeCode(l.cardCode), l]))
  const edges: Array<[RoomKey, RoomKey]> = []
  const seen = new Set<string>()
  const add = (a: RoomKey, b: RoomKey) => {
    const id = [a, b].sort().join('|')
    if (seen.has(id)) return
    seen.add(id)
    edges.push([a, b])
  }
  for (const [a, b] of PUBLIC_EDGES) {
    if (inPlay(a) && inPlay(b)) add(a, b)
  }
  /* dynamic public connections from the wire (in-play rooms only). */
  for (const r of HOUSE_ROOMS) {
    if (!inPlay(r.key)) continue
    const loc = byCode.get(r.cardCode)
    if (!loc) continue
    for (const target of loc.connectedLocations ?? []) {
      const t = ROOM_BY_CODE[normalizeCode(target)]
      if (t && inPlay(t.key)) add(r.key, t.key)
    }
  }
  return edges
}

/* A23 assertion helper: every rendered edge must be in the public whitelist or
 * the wire's public connectedLocations; never a secret edge. */
export function edgesWithinPublic(
  edges: Array<[RoomKey, RoomKey]>,
  locations: Record<string, WireLocation> | WireLocation[],
): boolean {
  const allowed = new Set(publicEdges(locations).map(([a, b]) => [a, b].sort().join('|')))
  return edges.every(([a, b]) => allowed.has([a, b].sort().join('|')))
}
