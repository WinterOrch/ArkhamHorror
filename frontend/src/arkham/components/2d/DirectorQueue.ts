/* WP19 S0 — the 2D diorama Director.
 *
 * A PURE function from one public-game transition to the beats the presentation
 * layer may animate. No Vue, no DOM, no timers, no randomness: the same inputs
 * always produce the same beats, which is what lets live play and replay share
 * one Director (A7) and what makes the leak assertions testable in node.
 *
 * Contract sources (work-order-2d-s0s1.md §2, decisions-round1.md):
 *  C1  PublicGame carries the WHOLE Game -- there is no server-side redaction
 *      (Arkham/Game.hs:897, Api/Arkham/Helpers.hs:211-214, Location/Base.hs:164
 *      deriveToJSON). Disclosure is therefore a RENDER discipline: this module
 *      only ever emits whitelisted public values (see publicRoomView /
 *      publicEnemyView), and never revealClues, revealedConnectedMatchers,
 *      printed shroud, or another seat's hand.
 *  C2  Field names are the decoded ones: location.tokens.Clue (not .clues),
 *      enemy.engagedInvestigators (not .engagedWith), enemy.placement (not
 *      .location). hunter/aloof are NOT on the wire at all, so nothing here
 *      predicts a hunter path; movement beats follow published placement only.
 *  C9  The total-order key is the log `seq`. A retraction leaves gaps and an
 *      undo moves a row's step, so seq is the only monotonic thing
 *      (Api/Arkham/Helpers.hs:203-206). Array position is never a key.
 *  C10 scenarioSteps DECREASING means history was rewritten (Game.vue:918-923,
 *      Undo.hs:109/132/612): drop pending beats and roll back to the snapshot.
 *  C5  The in-process broker drops frames when a subscriber queue overflows
 *      (Foundation.hs:285-290). A seq gap means the stream is untrustworthy:
 *      rebuild from the snapshot instead of animating a half-seen transition.
 *  C11 Replay snapshots are choice-patched (Api/Handler/Arkham/Replay.hs), so
 *      their log tail can differ from live and discrete messages may be absent.
 *      `mode: 'replay'` runs on snapshots + log alone.
 *  C13 A fast window must not be pre-empted: clue discovery is held until the
 *      skill test / reaction window has resolved (skillTest presence + the
 *      WindowChooseOne tag, types/Question.ts:51-53).
 */
import type { Game } from '@/arkham/types/Game'
import type { Location } from '@/arkham/types/Location'
import type { Enemy } from '@/arkham/types/Enemy'
import type { Investigator } from '@/arkham/types/Investigator'
import type { Placement } from '@/arkham/types/Placement'
import type { LogEntry, LogPart, LogRow } from '@/arkham/types/GameLog'
import { QuestionType } from '@/arkham/types/Question'

/* ---------------------------------------------------------------- vocabulary */

/* Beat names are anchored to the engine's own vocabulary (Arkham/Message/*,
 * Arkham/Helpers/Window.hs) rather than invented presentation verbs, so a beat
 * can always be traced back to the rule that produced it. */
export type BeatKind =
  | 'PanTo'
  | 'DoorGlow'
  | 'RoomRevealed'
  | 'CluePips'
  | 'InvestigatePose'
  | 'ChaosTokenFly'
  | 'SkillResultBadge'
  | 'ClueTransfer'
  | 'FastWindowHalo'
  | 'PhaseBanner'
  | 'EnemySpawn'
  | 'EnemyMove'
  | 'EngageTether'
  | 'Resync'
  | 'Rollback'

export interface Beat {
  kind: BeatKind
  /* Total-order key: the seq of the log row that witnessed this beat, or a
   * synthetic seq past the last witnessed one for a pure state diff. */
  seq: number
  step: number | null
  /* Deterministic tie-break inside one seq. Derived from content (kind rank +
   * target id), never from the position of an input row. */
  order: number
  target: string | null
  /* Whitelisted public values only. Particle seeds / jitter live in the
   * renderer and are deliberately absent, so they cannot enter beatHash. */
  payload: Record<string, unknown>
}

/* The spike's minimal discrete subset. Everything else (GameUI / GameAudio /
 * GameTarot / GameShowDiscard / GameShowUnder / SharedStateUpdate / EventChanged)
 * passes through to the existing DOM UI and is NOT a Director input. */
export const DIRECTOR_DISCRETE_TAGS = [
  'GameUpdate',
  'PhaseChanged',
  'GameMessage',
  'GameError',
  'RedoAvailable',
  'GameCardOnly',
  'GameAchievement',
] as const

export interface DiscreteMsg {
  tag: string
  contents?: unknown
}

export interface DirectorOptions {
  mode?: 'live' | 'replay'
  /* The seat being rendered. Another seat's hand is never exposed, even to
   * itself, through a beat payload (A10). */
  viewerInvestigatorId?: string | null
  /* Beats a previous call held back (fast window still open). */
  pending?: readonly Beat[]
  /* Last seq the caller has already consumed; null on a cold start. */
  lastSeq?: number | null
}

export interface DirectorResult {
  beats: Beat[]
  /* Held back because an interrupt is still open; feed back via opts.pending. */
  pending: Beat[]
  /* The authoritative snapshot to render after this transition. */
  snapshot: Game
  lastSeq: number
  /* True when the incremental stream cannot be trusted (undo or seq gap):
   * rebuild from `snapshot`, do not animate the half-seen transition. */
  resync: boolean
  rolledBack: boolean
  /* Diagnostics for the leak/behaviour assertions; never rendered. */
  ignoredPrivateRows: number
  droppedDiscrete: string[]
}

/* ------------------------------------------------------------ small predicates */

/* The single revealed predicate, shared with the card view's back-face rule
 * (Location.vue:83-85 `cardImage(cardCode, revealed ? '' : 'b')`). Fog, the back
 * plate and the clue pips all read THIS, so there is no second heuristic (A3). */
export function isRevealed(location: Pick<Location, 'revealed'>): boolean {
  return location.revealed === true
}

/* A3: fog opacity is a pure function of `revealed`. Nothing else -- not clue
 * count, not proximity, not a heuristic -- may move it. */
export function fogOpacity(location: Pick<Location, 'revealed'>): number {
  return isRevealed(location) ? 0 : 1
}

/* C2: the engine's spawned predicate is `enemyPlacement /= Unplaced`
 * (Arkham/Helpers/Enemy.hs:56-57). On the wire Unplaced arrives through the
 * decoder's catch-all as { tag: 'OtherPlacement', contents: 'Unplaced' }
 * (types/Placement.ts:75), so "in play at a room" is exactly AtLocation. */
export function isSpawned(enemy: Pick<Enemy, 'placement'>): boolean {
  return enemy.placement?.tag === 'AtLocation'
}

export function enemyRoomId(enemy: Pick<Enemy, 'placement'>): string | null {
  return enemy.placement?.tag === 'AtLocation' ? enemy.placement.contents : null
}

/* C13③: every hidden placement maps to fog. Concealed cards, cards in the
 * shadows and facedown threat-area cards are never drawn as themselves. */
export function isFoggedPlacement(placement: Placement | null | undefined): boolean {
  if (!placement) return true
  switch (placement.tag) {
    case 'InTheShadows':
    case 'FacedownInThreatArea':
    case 'HiddenInHand':
    case 'StillInHand':
    case 'StillInDiscard':
    case 'OnTopOfDeck':
    case 'OutOfPlay':
    case 'Limbo':
      return true
    case 'OtherPlacement':
      return placement.contents === 'Unplaced'
    default:
      return false
  }
}

export function locationHasConcealed(location: Pick<Location, 'concealedCards'>): boolean {
  return (location.concealedCards?.length ?? 0) > 0
}

/* C13①: an interrupt is open while a skill test is running or a reaction /
 * forced window is asking. `WindowChooseOne` is exactly that ask
 * (types/Question.ts:51-53: "A reaction/forced window ask"). */
export function hasOpenInterrupt(game: Pick<Game, 'skillTest' | 'question'>): boolean {
  if (game.skillTest != null) return true
  /* C4: the decoder NORMALISES WindowChooseOne / PlayerWindowChooseOne to
   * tag ChooseOne and keeps the distinction in `isWindow` / `isPlayerWindow`
   * (Question.ts:580-597), so comparing tags would never match. */
  return Object.values(game.question ?? {}).some(
    (q) => q?.tag === QuestionType.CHOOSE_ONE && (q.isWindow === true || q.isPlayerWindow === true),
  )
}

/* ------------------------------------------------------- public projections */

/* A1/A6/A10: what the diorama is allowed to know about a room. An unrevealed
 * room contributes geometry and nothing else -- no name, no art key, no clue
 * count, no revealed-side traits, no revealClues formula, no revealed-side
 * connections. cardCode is withheld until reveal so it can only ever be used
 * for byte prefetch, never inserted into the render (A1). */
export interface PublicRoomView {
  id: string
  revealed: boolean
  name: string | null
  cardCode: string | null
  clueCount: number
  shroud: number | null
  investigatorIds: string[]
  enemyIds: string[]
  connections: string[]
  fogged: boolean
  enemyLocation: boolean
  fog: number
}

export function publicRoomView(location: Location): PublicRoomView {
  const revealed = isRevealed(location)
  return {
    id: location.id,
    revealed,
    name: revealed ? location.label : null,
    cardCode: revealed ? location.cardCode : null,
    /* Clues are placed on reveal by the rules, so an unrevealed room has none;
     * reading tokens.Clue unconditionally would still be a leak if that ever
     * changed, so it is gated on the same predicate. */
    clueCount: revealed ? (location.tokens?.Clue ?? 0) : 0,
    /* C2/A10: only the server-resolved modifiedShroud, which is null while
     * unrevealed (types/Location.ts:33-36). Never the printed value, never the
     * slim card table. */
    shroud: revealed ? (location.modifiedShroud ?? null) : null,
    investigatorIds: [...(location.investigators ?? [])],
    enemyIds: [...(location.enemies ?? [])],
    /* Public geometry only: the connections the engine has published for the
     * side we are on. revealedConnectedMatchers is never read (A10). */
    connections: [...(location.connectedLocations ?? [])],
    fogged: locationHasConcealed(location),
    enemyLocation: location.enemyLocation === true,
    fog: fogOpacity(location),
  }
}

export interface PublicEnemyView {
  id: string
  roomId: string | null
  spawned: boolean
  faceUp: boolean
  cardCode: string | null
  engagedInvestigatorIds: string[]
  damage: number
  horror: number
  fight: number | null
  evade: number | null
  health: number | null
  exhausted: boolean
}

/* A2/C2: an enemy is drawable only once its placement is published, and only
 * with the numbers the server resolved (modified*), never the slim card table.
 * A flipped or facedown enemy keeps a generic back. */
export function publicEnemyView(enemy: Enemy): PublicEnemyView {
  const spawned = isSpawned(enemy)
  const faceUp = spawned && enemy.flipped !== true && !isFoggedPlacement(enemy.placement)
  return {
    id: enemy.id,
    roomId: enemyRoomId(enemy),
    spawned,
    faceUp,
    cardCode: faceUp ? enemy.cardCode : null,
    engagedInvestigatorIds: [...(enemy.engagedInvestigators ?? [])],
    damage: enemy.healthDamage ?? 0,
    horror: enemy.sanityDamage ?? 0,
    fight: enemy.modifiedFight ?? null,
    evade: enemy.modifiedEvade ?? null,
    health: enemy.modifiedHealth ?? null,
    exhausted: enemy.exhausted === true,
  }
}

export interface PublicInvestigatorView {
  id: string
  name: string
  roomId: string | null
  damage: number
  horror: number
  clues: number
  resources: number
  isViewer: boolean
}

/* A10: another seat's hand is on the wire (Investigator/Types.hs:741
 * deriveToJSON) and must never be rendered. The diorama only ever shows a
 * seat's public counters; hand cards stay in the existing DOM UI. */
export function publicInvestigatorView(
  investigator: Investigator,
  viewerInvestigatorId: string | null | undefined,
): PublicInvestigatorView {
  const placement = investigator.placement
  return {
    id: investigator.id,
    name: investigator.name.title,
    roomId: placement?.tag === 'AtLocation' ? placement.contents : null,
    damage: investigator.tokens?.Damage ?? 0,
    horror: investigator.tokens?.Horror ?? 0,
    clues: investigator.tokens?.Clue ?? 0,
    resources: investigator.tokens?.Resource ?? 0,
    isViewer: investigator.id === viewerInvestigatorId,
  }
}

/* ------------------------------------------------------------------- log rows */

export interface PublicLogLine {
  seq: number
  step: number | null
  key: string | null
  entityIds: string[]
  legacy: boolean
}

function partEntityIds(part: LogPart, out: string[]): void {
  if (part.tag === 'LogRefPart') {
    if (part.contents.entityId) out.push(part.contents.entityId)
    return
  }
  if (part.tag === 'LogI18n') {
    for (const value of Object.values(part.contents[1] ?? {})) partEntityIds(value, out)
    return
  }
  if (part.tag === 'LogList') {
    for (const child of part.contents) partEntityIds(child, out)
  }
}

/* A4: only public-audience rows feed beats. A private row (OnlyPlayer) is
 * counted for the assertions and then dropped -- it never becomes a beat. */
export function publicLogLines(rows: readonly LogRow[]): {
  lines: PublicLogLine[]
  ignoredPrivateRows: number
} {
  const lines: PublicLogLine[] = []
  let ignoredPrivateRows = 0
  for (const row of rows) {
    if (row.tag === 'LogRowLegacy') {
      /* Legacy flat rows carry no audience; the client normalises them to
       * Everyone (legacyLogParse.ts:162). They have no seq, so they cannot
       * order beats -- they are kept as a witness of last resort only. */
      lines.push({ seq: -1, step: row.contents[1] ?? null, key: null, entityIds: [], legacy: true })
      continue
    }
    const entry: LogEntry = row.contents
    if (entry.audience?.tag !== 'Everyone') {
      ignoredPrivateRows += 1
      continue
    }
    const entityIds: string[] = []
    let key: string | null = null
    for (const part of entry.body ?? []) {
      if (part.tag === 'LogI18n' && key === null) key = part.contents[0]
      partEntityIds(part, entityIds)
    }
    lines.push({ seq: entry.seq, step: entry.step, key, entityIds, legacy: false })
  }
  /* seq is the only monotonic key (C9). Legacy rows sort last and never
   * displace a structured row. */
  lines.sort((a, b) => a.seq - b.seq)
  return { lines, ignoredPrivateRows }
}

function maxSeqOf(game: Game | null): number {
  if (!game) return 0
  let max = 0
  for (const row of game.log ?? []) {
    if (row.tag === 'LogRowStructured' && row.contents.seq > max) max = row.contents.seq
  }
  return max
}

/* A9: the long-press detail face. An unrevealed room gets the generic back and
 * generic rules only -- no clue count, no revealed-side traits, no name. Traits
 * are never read from the slim card table for an unrevealed face (A6,
 * Arkham/Helpers/Source.hs:372-373: a card def only carries the unrevealed
 * side's traits). */
export interface RoomDetail {
  face: 'front' | 'back'
  name: string | null
  cardCode: string | null
  clueCount: number | null
  shroud: number | null
  traits: string[]
}

export function roomDetailFace(room: PublicRoomView): RoomDetail {
  if (!room.revealed) {
    return { face: 'back', name: null, cardCode: null, clueCount: null, shroud: null, traits: [] }
  }
  return {
    face: 'front',
    name: room.name,
    cardCode: room.cardCode,
    clueCount: room.clueCount,
    shroud: room.shroud,
    traits: [],
  }
}

/* C12: at most two rooms stay resident (the focused one plus the pan target /
 * a neighbour); everything else is evicted so five rooms x six layers never
 * all decode at once. Selection is by public geometry only. */
export function selectResidentRooms(
  rooms: readonly PublicRoomView[],
  focusRoomId: string | null,
  limit = 2,
): PublicRoomView[] {
  if (rooms.length <= limit) return [...rooms]
  const focus = rooms.find((r) => r.id === focusRoomId) ?? rooms[0]
  const picked: PublicRoomView[] = [focus]
  const neighbours = rooms.filter((r) => r.id !== focus.id && focus.connections.includes(r.id))
  for (const room of [...neighbours, ...rooms]) {
    if (picked.length >= limit) break
    if (!picked.some((p) => p.id === room.id)) picked.push(room)
  }
  return picked
}

/* ------------------------------------------------------------------- hashing */

/* A7: a stable hash of the beat LOGIC. Particle seeds are not part of a beat at
 * all, and any `seed`/`jitter` key is stripped defensively so a renderer cannot
 * smuggle randomness into the comparison. */
export function beatHash(beats: readonly Beat[]): string {
  const normalized = beats.map((b) => ({
    kind: b.kind,
    seq: b.seq,
    step: b.step,
    order: b.order,
    target: b.target,
    payload: stripVolatile(b.payload),
  }))
  return stableStringify(normalized)
}

function stripVolatile(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripVolatile)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      if (key === 'seed' || key === 'jitter') continue
      out[key] = stripVolatile((value as Record<string, unknown>)[key])
    }
    return out
  }
  return value
}

function stableStringify(value: unknown): string {
  /* A small deterministic stringifier: object keys sorted, no whitespace. Used
   * for hashing only, never for display. */
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`
}

/* A7 (DEVIATION-WP19-A7-SPLIT, approved): the equality is asserted in two
 * parts, never weakened into one vague check.
 *   A7a  same mode, same inputs => identical beats (transport beats included).
 *   A7b  cross mode => identical PRESENTATION beats. Resync is a transport
 *        reliability artefact (C5), not presentation semantics: replay snapshots are
 *        authoritative (C11) so they never infer a gap, while live does. It is
 *        therefore excluded from the cross-mode comparison -- and only it.
 *        Rollback stays in: an undo is a semantic history event. */
export const TRANSPORT_BEAT_KINDS: ReadonlySet<BeatKind> = new Set<BeatKind>(['Resync'])

export function presentationBeats(beats: readonly Beat[]): Beat[] {
  /* `order` is a positional tie-break, not semantics: re-index after the
   * transport beats are removed so the comparison is about the presentation
   * sequence itself. */
  return beats
    .filter((b) => !TRANSPORT_BEAT_KINDS.has(b.kind))
    .map((b, index) => ({ ...b, order: index }))
}

export function presentationHash(beats: readonly Beat[]): string {
  return beatHash(presentationBeats(beats))
}

/* ------------------------------------------------------------------- director */

const KIND_RANK: Record<BeatKind, number> = {
  Rollback: 0,
  Resync: 1,
  PhaseBanner: 2,
  PanTo: 3,
  DoorGlow: 4,
  RoomRevealed: 5,
  CluePips: 6,
  EnemySpawn: 7,
  EnemyMove: 8,
  EngageTether: 9,
  InvestigatePose: 10,
  FastWindowHalo: 11,
  ChaosTokenFly: 12,
  SkillResultBadge: 13,
  ClueTransfer: 14,
}

/* Beats that must wait for an interrupt to resolve (C13①). Discovering a clue
 * is the outcome of a test, not something to animate while the test -- or a
 * reaction window opened during it -- is still asking. */
const INTERRUPT_GATED: ReadonlySet<BeatKind> = new Set<BeatKind>([
  'ClueTransfer',
  'SkillResultBadge',
])

interface Draft {
  kind: BeatKind
  target: string | null
  payload: Record<string, unknown>
  /* seq of the witnessing log line, when one exists. */
  witnessSeq?: number
  witnessStep?: number | null
}

function witnessFor(
  lines: readonly PublicLogLine[],
  keys: readonly string[],
  entityId: string | null,
): PublicLogLine | null {
  /* Prefer a line that names both the key and the entity; fall back to the key
   * alone. Searching by content, never by position. */
  for (const line of lines) {
    if (line.key && keys.includes(line.key) && entityId && line.entityIds.includes(entityId))
      return line
  }
  for (const line of lines) {
    if (line.key && keys.includes(line.key)) return line
  }
  return null
}

export function deriveBeats(
  prev: Game | null,
  next: Game,
  discreteMsgs: readonly DiscreteMsg[] = [],
  newLogRows: readonly LogRow[] = [],
  opts: DirectorOptions = {},
): DirectorResult {
  const mode = opts.mode ?? 'live'
  const { lines, ignoredPrivateRows } = publicLogLines(newLogRows)
  const structured = lines.filter((l) => !l.legacy)

  /* Only the spike's discrete subset is a Director input; anything else is
   * passthrough for the existing DOM UI and is reported, not consumed. */
  const droppedDiscrete: string[] = []
  const accepted: DiscreteMsg[] = []
  for (const msg of discreteMsgs) {
    if ((DIRECTOR_DISCRETE_TAGS as readonly string[]).includes(msg.tag)) accepted.push(msg)
    else droppedDiscrete.push(msg.tag)
  }

  const prevMaxSeq = prev ? maxSeqOf(prev) : 0
  const lastSeq = opts.lastSeq ?? prevMaxSeq
  const nextMaxSeq = maxSeqOf(next)
  const incomingMaxSeq = structured.length ? structured[structured.length - 1].seq : 0

  /* C10: history rewritten. Drop everything pending and roll back. */
  const rolledBack = prev != null && next.scenarioSteps < prev.scenarioSteps
  if (rolledBack) {
    const beat: Beat = {
      kind: 'Rollback',
      seq: nextMaxSeq,
      step: null,
      order: 0,
      target: null,
      payload: { fromSteps: prev!.scenarioSteps, toSteps: next.scenarioSteps },
    }
    return {
      beats: [beat],
      pending: [],
      snapshot: next,
      lastSeq: nextMaxSeq,
      resync: true,
      rolledBack: true,
      ignoredPrivateRows,
      droppedDiscrete,
    }
  }

  /* C5: a seq gap means frames were dropped (subscriber overflow, or a publish
   * with no subscriber). Rebuild from the snapshot rather than animating a
   * transition we only half saw.
   * C11: in replay the log tail is filtered by step and choice-patched, so a
   * jump is normal there -- the snapshot is authoritative and no gap is
   * inferred. */
  const gap =
    mode === 'replay'
      ? false
      : lastSeq > 0 &&
        ((structured.length > 0 && structured[0].seq > lastSeq + 1) ||
          (structured.length === 0 && nextMaxSeq > lastSeq + 1))
  const resync = gap

  const drafts: Draft[] = []
  const baseSeq = Math.max(lastSeq, incomingMaxSeq, nextMaxSeq)
  let synthetic = 0
  const push = (d: Draft, transport = false): void => {
    if (d.witnessSeq === undefined) {
      if (transport) {
        /* A transport artefact must not consume a synthetic seq slot: doing so
         * would shift every later presentation beat's seq and break A7b. */
        d.witnessSeq = baseSeq
      } else {
        synthetic += 1
        d.witnessSeq = baseSeq + synthetic
      }
      d.witnessStep = null
    }
    drafts.push(d)
  }

  if (resync) {
    push({ kind: 'Resync', target: null, payload: { fromSeq: lastSeq, toSeq: nextMaxSeq } }, true)
  }

  const prevLocations = prev?.locations ?? {}
  const prevEnemies = prev?.enemies ?? {}
  const prevInvestigators = prev?.investigators ?? {}
  const interruptOpen = hasOpenInterrupt(next)
  const wasTesting = prev?.skillTest != null

  /* --- phase ------------------------------------------------------------- */
  if (prev && prev.phase !== next.phase) {
    const w = witnessFor(
      structured,
      ['log.phase.investigation', 'log.phase.enemy', 'log.phase.upkeep', 'log.phase.mythos'],
      null,
    )
    push({
      kind: 'PhaseBanner',
      target: null,
      payload: { phase: next.phase },
      witnessSeq: w?.seq,
      witnessStep: w?.step ?? null,
    })
  }

  /* --- rooms ------------------------------------------------------------- */
  for (const [id, location] of Object.entries(next.locations ?? {})) {
    const before = prevLocations[id]
    const view = publicRoomView(location)
    const revealedNow = isRevealed(location)
    const wasRevealed = before ? isRevealed(before) : false

    if (revealedNow && !wasRevealed) {
      const w = witnessFor(structured, ['log.locationRevealed'], id)
      push({
        kind: 'RoomRevealed',
        target: id,
        payload: { name: view.name, cardCode: view.cardCode, shroud: view.shroud },
        witnessSeq: w?.seq,
        witnessStep: w?.step ?? null,
      })
      if (view.clueCount > 0) {
        const wc = witnessFor(structured, ['log.placesClues'], id)
        push({
          kind: 'CluePips',
          target: id,
          payload: { count: view.clueCount },
          witnessSeq: wc?.seq,
          witnessStep: wc?.step ?? null,
        })
      }
    } else if (revealedNow && before) {
      const beforeClues = before.tokens?.Clue ?? 0
      if (view.clueCount > beforeClues) {
        const w = witnessFor(structured, ['log.placesClues'], id)
        push({
          kind: 'CluePips',
          target: id,
          payload: { count: view.clueCount, delta: view.clueCount - beforeClues },
          witnessSeq: w?.seq,
          witnessStep: w?.step ?? null,
        })
      }
    }

    /* A1: an unrevealed room only ever contributes a door affordance. No name,
     * no art, no clue count crosses into the payload. */
    if (!revealedNow && before && !isRevealed(before)) {
      const beforeIds = before.investigators ?? []
      const nowIds = location.investigators ?? []
      const arrived = nowIds.some((iid) => !beforeIds.includes(iid))
      if (arrived) {
        push({ kind: 'DoorGlow', target: id, payload: { revealed: false }, witnessSeq: undefined })
      }
    }
  }

  /* --- investigators ----------------------------------------------------- */
  for (const [id, investigator] of Object.entries(next.investigators ?? {})) {
    const before = prevInvestigators[id]
    const view = publicInvestigatorView(investigator, opts.viewerInvestigatorId)
    const fromRoom = before?.placement?.tag === 'AtLocation' ? before.placement.contents : null
    if (view.roomId && view.roomId !== fromRoom) {
      const w = witnessFor(structured, ['log.movesTo'], id)
      push({
        kind: 'PanTo',
        target: view.roomId,
        payload: { investigatorId: id },
        witnessSeq: w?.seq,
        witnessStep: w?.step ?? null,
      })
      const destination = next.locations?.[view.roomId]
      if (destination && !isRevealed(destination)) {
        push({ kind: 'DoorGlow', target: view.roomId, payload: { revealed: false } })
      }
    }
    /* Clue discovery: the room lost clues and this seat gained them. Held while
     * an interrupt is open (C13①). */
    const beforeClues = before?.tokens?.Clue ?? 0
    if (view.clues > beforeClues) {
      const w = witnessFor(structured, ['log.discoveredClues', 'log.discoveredCluesAt'], id)
      push({
        kind: 'ClueTransfer',
        target: id,
        payload: { count: view.clues - beforeClues, roomId: view.roomId },
        witnessSeq: w?.seq,
        witnessStep: w?.step ?? null,
      })
    }
  }

  /* --- skill test -------------------------------------------------------- */
  if (next.skillTest != null && prev?.skillTest == null) {
    const w = witnessFor(
      structured,
      ['log.testOpensAgainst', 'log.testOpens', 'log.testOpensVs'],
      null,
    )
    push({
      kind: 'InvestigatePose',
      target: next.activeInvestigatorId ?? null,
      payload: { action: next.skillTest.action ?? null },
      witnessSeq: w?.seq,
      witnessStep: w?.step ?? null,
    })
  }
  if (interruptOpen && next.skillTest != null) {
    push({ kind: 'FastWindowHalo', target: null, payload: { open: true } })
  }
  const tokens = next.skillTestChaosTokens ?? []
  const prevTokens = prev?.skillTestChaosTokens ?? []
  if (tokens.length > prevTokens.length) {
    const w = witnessFor(structured, ['log.drawsChaosTokens', 'log.testRevealed'], null)
    push({
      kind: 'ChaosTokenFly',
      target: null,
      /* Token faces are public once drawn. */
      payload: { count: tokens.length - prevTokens.length },
      witnessSeq: w?.seq,
      witnessStep: w?.step ?? null,
    })
  }
  if (wasTesting && next.skillTest == null) {
    const w = witnessFor(
      structured,
      [
        'log.skillTestPassedAgainst',
        'log.skillTestPassed',
        'log.skillTestPassedVs',
        'log.skillTestFailedAgainst',
        'log.skillTestFailed',
        'log.skillTestFailedVs',
      ],
      null,
    )
    const passed = w?.key?.startsWith('log.skillTestPassed') ?? false
    push({
      kind: 'SkillResultBadge',
      target: next.activeInvestigatorId ?? null,
      payload: { passed },
      witnessSeq: w?.seq,
      witnessStep: w?.step ?? null,
    })
  }

  /* --- enemies (A2/A5: published placement only, never a prediction) ------ */
  for (const [id, enemy] of Object.entries(next.enemies ?? {})) {
    const view = publicEnemyView(enemy)
    if (!view.spawned) continue
    const before = prevEnemies[id]
    const beforeView = before ? publicEnemyView(before) : null
    if (!beforeView?.spawned) {
      push({
        kind: 'EnemySpawn',
        target: id,
        payload: { roomId: view.roomId, faceUp: view.faceUp },
      })
      continue
    }
    if (beforeView.roomId !== view.roomId) {
      /* A5: the destination is the published one. No hunter keyword is read
       * (it is not on the wire) and no path is precomputed here. */
      push({ kind: 'EnemyMove', target: id, payload: { from: beforeView.roomId, to: view.roomId } })
    }
    const beforeEngaged = beforeView.engagedInvestigatorIds.join(',')
    const nowEngaged = view.engagedInvestigatorIds.join(',')
    if (beforeEngaged !== nowEngaged) {
      const w = witnessFor(structured, ['log.engages'], id)
      push({
        kind: 'EngageTether',
        target: id,
        payload: { investigatorIds: view.engagedInvestigatorIds },
        witnessSeq: w?.seq,
        witnessStep: w?.step ?? null,
      })
    }
  }

  /* --- order + interrupt gating ------------------------------------------ */
  const toBeat = (d: Draft): Beat => ({
    kind: d.kind,
    seq: d.witnessSeq ?? baseSeq,
    step: d.witnessStep ?? null,
    order: 0,
    target: d.target,
    payload: d.payload,
  })

  const all = drafts.map(toBeat)
  /* Total order by seq (C9); ties broken by content, never by input position. */
  all.sort(
    (a, b) =>
      a.seq - b.seq ||
      KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
      (a.target ?? '').localeCompare(b.target ?? ''),
  )
  all.forEach((b, i) => {
    b.order = i
  })

  const beats: Beat[] = []
  const pending: Beat[] = [...(opts.pending ?? [])]
  for (const beat of all) {
    if (interruptOpen && INTERRUPT_GATED.has(beat.kind)) pending.push(beat)
    else beats.push(beat)
  }

  /* A held beat is released once the interrupt has resolved. Replay mode runs
   * without discrete messages, so release is decided on state alone (C11). */
  const released: Beat[] = []
  const stillPending: Beat[] = []
  for (const beat of pending) {
    if (interruptOpen) stillPending.push(beat)
    else released.push(beat)
  }
  if (released.length) {
    released.sort((a, b) => a.seq - b.seq || KIND_RANK[a.kind] - KIND_RANK[b.kind])
    released.forEach((b, i) => {
      b.order = i
    })
    beats.push(...released)
  }

  /* In replay mode a missing discrete message is normal, not a gap: the
   * snapshot is authoritative (C11), and gap detection above is already off. */
  const effectiveResync = resync

  return {
    beats,
    pending: stillPending,
    snapshot: next,
    lastSeq: Math.max(nextMaxSeq, incomingMaxSeq, lastSeq),
    resync: effectiveResync,
    rolledBack: false,
    ignoredPrivateRows,
    droppedDiscrete,
  }
}
