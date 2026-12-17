/* WP19 S0 — fixture loader for the diorama tests.
 *
 * The fixtures are RAW WIRE snapshots harvested from a real The Gathering game
 * (see gathering-replay.json provenance). They are decoded here with the repo's
 * OWN gameDecoder, so the tests exercise exactly the shape the live client sees
 * -- c-prefixed cardCodes, [kind,count] token pairs, placement catch-alls and
 * all. Nothing is hand-shaped into a convenient fiction.
 *
 * Stub variants are DERIVED from those decoded real objects (flip `revealed`,
 * move a placement, add an enemy) rather than invented, and every stub is
 * re-decoded through the same decoder so it cannot drift from the wire contract.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))

export function rawFixtures() {
  return JSON.parse(readFileSync(join(here, 'gathering-replay.json'), 'utf8'))
}

/* Decode every snapshot with the production decoder. `decodePromise` is the
 * same entry point api.ts uses, so a fixture that would not survive the live
 * client's ingest fails here instead of silently shaping the tests. */
export async function loadGatheringFixtures(server) {
  const { gameDecoder } = await server.ssrLoadModule('/src/arkham/types/Game.ts')
  const raw = rawFixtures()
  const decode = (g) => gameDecoder.decodePromise(g)
  const replay = []
  for (const s of raw.replay) {
    replay.push({ replayStep: s.replayStep, totalSteps: s.totalSteps, game: await decode(s.game) })
  }
  return {
    provenance: raw.provenance,
    replay,
    undo: { before: await decode(raw.undo.before), after: await decode(raw.undo.after) },
    raw,
    decode,
  }
}

/* The in-play snapshots, ordered by the replay cursor. */
export function inPlaySequence(fixtures) {
  return fixtures.replay.filter((s) => Object.keys(s.game.locations ?? {}).length > 0).map((s) => s.game)
}

export function firstLocation(game) {
  return Object.values(game.locations ?? {})[0] ?? null
}

export function firstInvestigator(game) {
  return Object.values(game.investigators ?? {})[0] ?? null
}

/* ------------------------------------------------------------------- stubs */

/* Stubs operate on the RAW WIRE shape (token pair-lists, c-prefixed codes), not
 * on a decoded object, so every stub can be re-decoded through the production
 * decoder. Re-decoding a decoded game would fail on the token encoding -- which
 * is exactly why the stubs stay on the wire side of the boundary. */

function rawTokens(entries) {
  return Object.entries(entries).map(([kind, count]) => [kind, count])
}

/* A real location object with the revealed side hidden. Everything the server
 * still puts on the wire for an unrevealed room (revealClues,
 * revealedConnectedMatchers, printed shroud) is LEFT IN PLACE on purpose: the
 * point of the leak assertions is that the renderer ignores them even though
 * they are present (C1). */
export function stubUnrevealed(rawGame, { clues = 0 } = {}) {
  const copy = structuredClone(rawGame)
  const loc = firstLocation(copy)
  if (!loc) throw new Error('fixture has no location')
  loc.revealed = false
  loc.tokens = rawTokens(clues > 0 ? { Clue: clues } : {})
  loc.modifiedShroud = null
  loc.printedShroud = null
  /* The wire keeps these even when unrevealed; the renderer must not read them. */
  loc.revealClues = { tag: 'PerPlayer', contents: 2 }
  loc.revealedConnectedMatchers = [{ tag: 'LocationWithId', contents: 'hidden-neighbour' }]
  return copy
}

/* The reveal transition: same room, revealed, clues placed by the rules. */
export function stubRevealed(rawGame, { clues = 2 } = {}) {
  const copy = structuredClone(rawGame)
  const loc = firstLocation(copy)
  loc.revealed = true
  loc.tokens = rawTokens({ Clue: clues })
  loc.modifiedShroud = 2
  loc.printedShroud = 2
  return copy
}

/* Clue discovery: the room loses a clue, the seat gains it, the test is over. */
export function stubClueDiscovered(rawGame, { count = 1 } = {}) {
  const copy = structuredClone(rawGame)
  const loc = firstLocation(copy)
  const inv = firstInvestigator(copy)
  const roomClues = tokenCount(loc.tokens, 'Clue')
  const seatClues = tokenCount(inv.tokens, 'Clue')
  loc.tokens = rawTokens({ Clue: Math.max(0, roomClues - count) })
  inv.tokens = rawTokens({ ...tokensObject(inv.tokens), Clue: seatClues + count })
  copy.skillTest = null
  copy.question = {}
  return copy
}

export function tokenCount(tokens, kind) {
  if (Array.isArray(tokens)) return tokens.find(([k]) => k === kind)?.[1] ?? 0
  return tokens?.[kind] ?? 0
}

export function tokensObject(tokens) {
  if (Array.isArray(tokens)) return Object.fromEntries(tokens)
  return { ...(tokens ?? {}) }
}

/* A fast window opened mid-test: discovery must be held, not animated.
 * `skillTest` is the RAW skillTest object from a real test-open snapshot (the
 * decoder requires its full shape); omit it to exercise the window-only case. */
export function stubFastWindowOpen(rawGame, skillTest = null) {
  const copy = structuredClone(rawGame)
  const inv = firstInvestigator(copy)
  if (skillTest) copy.skillTest = structuredClone(skillTest)
  copy.question = { [inv.playerId ?? 'p1']: { tag: 'WindowChooseOne', choices: [] } }
  return copy
}

/* An enemy published at a room. Built from the decoder's required fields and
 * re-decoded by the caller, so it is a wire-valid object, not a guess. */
export function stubEnemy(rawGame, { roomId, engaged = [], placement = null } = {}) {
  const copy = structuredClone(rawGame)
  const id = 'enemy-probe-1'
  copy.enemies = {
    ...(copy.enemies ?? {}),
    [id]: {
      id,
      cardId: 'card-probe-1',
      cardCode: 'c01116',
      fight: null,
      evade: null,
      health: null,
      modifiedFight: 4,
      modifiedEvade: 2,
      modifiedHealth: 5,
      printedFight: 4,
      printedEvade: 2,
      printedHealth: 5,
      healthDamage: 0,
      sanityDamage: 0,
      assignedDamage: [],
      tokens: [],
      exhausted: false,
      engagedInvestigators: engaged,
      treacheries: [],
      assets: [],
      skills: [],
      events: [],
      stories: [],
      scarletKeys: [],
      asSelfLocation: null,
      sealedChaosTokens: [],
      placement: placement ?? { tag: 'AtLocation', contents: roomId },
      keys: [],
      modifiers: [],
      meta: null,
      flipped: false,
      cardsUnderneath: [],
      referenceCards: [],
    },
  }
  return copy
}

/* A private-audience log row: must never become a beat (A4). */
export function privateLogRow(seq, step, playerId = 'p1') {
  return {
    tag: 'LogRowStructured',
    contents: {
      seq,
      step,
      kind: 'Notice',
      body: [{ tag: 'LogI18n', contents: ['log.discoveredClues', {}] }],
      source: null,
      children: [],
      audience: { tag: 'OnlyPlayer', contents: playerId },
      context: { round: null, phase: null, turn: null },
      tone: null,
      group: null,
    },
  }
}

export function publicLogRow(seq, step, key, entityId = null) {
  const vars = entityId
    ? { location: { tag: 'LogRefPart', contents: { kind: 'RefLocation', name: 'Study', cardCode: 'c01111', cardId: null, entityId, faceDown: false } } }
    : {}
  return {
    tag: 'LogRowStructured',
    contents: {
      seq,
      step,
      kind: 'Mechanic',
      body: [{ tag: 'LogI18n', contents: [key, vars] }],
      source: null,
      children: [],
      audience: { tag: 'Everyone' },
      context: { round: null, phase: null, turn: null },
      tone: null,
      group: null,
    },
  }
}
/* The raw in-play snapshots, for building stubs that stay wire-shaped. */
export function rawInPlaySequence(fixtures) {
  return fixtures.raw.replay.filter((s) => Object.keys(s.game.locations ?? {}).length > 0).map((s) => s.game)
}
