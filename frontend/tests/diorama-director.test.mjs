/* WP19 S0 — Director behaviour.
 *
 * The Director is a pure function, so these run in node against REAL wire
 * snapshots (tests/fixtures/diorama/gathering-replay.json, harvested from a live
 * The Gathering game) decoded with the production gameDecoder. Stub transitions
 * are derived from those same raw snapshots and re-decoded, so nothing here is
 * shaped into a convenient fiction.
 *
 * Covers: seq total order (C9), undo rollback (C10/A8), overflow resync (C5),
 * replay tolerance (C11), fast-window gating (C13①), audience filter (A4),
 * enemy publication (A2/A5), determinism + hash (A7).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import {
  loadGatheringFixtures,
  inPlaySequence,
  rawInPlaySequence,
  firstLocation,
  firstInvestigator,
  stubUnrevealed,
  stubRevealed,
  stubClueDiscovered,
  stubFastWindowOpen,
  stubEnemy,
  privateLogRow,
  publicLogRow,
} from './fixtures/diorama/load.mjs'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
const fixtures = await loadGatheringFixtures(server)
const D = await server.ssrLoadModule('/src/arkham/components/2d/DirectorQueue.ts')
const { deriveBeats, beatHash, presentationHash, presentationBeats, publicRoomView, publicEnemyView, isSpawned, hasOpenInterrupt } = D

const raws = rawInPlaySequence(fixtures)
const games = inPlaySequence(fixtures)
/* The snapshot where the Study is still unrevealed, and the one after reveal. */
const rawUnrevealed = raws[0]
const rawRevealed = raws[1]
const gameUnrevealed = games[0]
const gameRevealed = games[1]
const roomId = firstLocation(gameRevealed).id
const investigatorId = firstInvestigator(gameRevealed).id

test('fixtures are real wire snapshots and decode with the production decoder', () => {
  assert.ok(fixtures.replay.length >= 5)
  assert.equal(fixtures.undo.before.scenarioSteps, 14)
  assert.equal(fixtures.undo.after.scenarioSteps, 11)
  assert.equal(firstLocation(gameUnrevealed).revealed, false)
  assert.equal(firstLocation(gameRevealed).revealed, true)
  assert.equal(firstLocation(gameRevealed).tokens.Clue, 2)
  /* C2: the wire really does carry the unrevealed side's hidden fields. */
  assert.ok(rawUnrevealed.locations[roomId].revealClues)
  assert.ok('revealedConnectedMatchers' in rawUnrevealed.locations[roomId])
})

test('determinism: identical inputs produce identical beats and hash', () => {
  const rows = [publicLogRow(9, 6, 'log.locationRevealed', roomId)]
  const a = deriveBeats(gameUnrevealed, gameRevealed, [], rows)
  const b = deriveBeats(gameUnrevealed, gameRevealed, [], rows)
  assert.deepEqual(a.beats, b.beats)
  assert.equal(beatHash(a.beats), beatHash(b.beats))
})

test('C9: beats are totally ordered by seq, and input row position is not a key', () => {
  const rows = [
    publicLogRow(11, 7, 'log.placesClues', roomId),
    publicLogRow(9, 6, 'log.locationRevealed', roomId),
    publicLogRow(10, 6, 'log.movesTo', investigatorId),
  ]
  const forward = deriveBeats(gameUnrevealed, gameRevealed, [], rows)
  const reversed = deriveBeats(gameUnrevealed, gameRevealed, [], [...rows].reverse())
  assert.equal(beatHash(forward.beats), beatHash(reversed.beats))
  const seqs = forward.beats.map((b) => b.seq)
  assert.deepEqual(seqs, [...seqs].sort((x, y) => x - y))
  const revealedBeat = forward.beats.find((b) => b.kind === 'RoomRevealed')
  assert.equal(revealedBeat.seq, 9)
})

test('C10/A8: a real undo (scenarioSteps 14 -> 11) rolls back and clears pending', () => {
  const held = [{ kind: 'ClueTransfer', seq: 99, step: null, order: 0, target: investigatorId, payload: { count: 1 } }]
  const res = deriveBeats(fixtures.undo.before, fixtures.undo.after, [], [], { pending: held })
  assert.equal(res.rolledBack, true)
  assert.equal(res.resync, true)
  assert.deepEqual(res.pending, [])
  assert.equal(res.beats.length, 1)
  assert.equal(res.beats[0].kind === 'Rollback', true)
  assert.equal(res.beats[0].payload.fromSteps, 14)
  assert.equal(res.beats[0].payload.toSteps, 11)
  assert.equal(res.snapshot, fixtures.undo.after)
})

test('C5: a seq gap forces a resync from the snapshot', () => {
  const rows = [publicLogRow(20, 9, 'log.placesClues', roomId)]
  const res = deriveBeats(gameRevealed, gameRevealed, [], rows, { lastSeq: 5 })
  assert.equal(res.resync, true)
  assert.ok(res.beats.some((b) => b.kind === 'Resync'))
  const contiguous = deriveBeats(gameRevealed, gameRevealed, [], [publicLogRow(6, 6, 'log.placesClues', roomId)], { lastSeq: 5 })
  assert.equal(contiguous.resync, false)
})

test('C11: replay mode runs without discrete messages and tolerates a patched log', () => {
  const rows = [publicLogRow(9, 6, 'log.locationRevealed', roomId)]
  const live = deriveBeats(gameUnrevealed, gameRevealed, [{ tag: 'GameUpdate' }], rows, { mode: 'live', lastSeq: 8 })
  const replay = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'replay', lastSeq: 8 })
  assert.ok(replay.beats.some((b) => b.kind === 'RoomRevealed'))
  assert.equal(beatHash(live.beats), beatHash(replay.beats))
  assert.equal(replay.resync, false)
  /* The same jump IS a gap in live play, where every answer publishes. */
  const jumped = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'live', lastSeq: 2 })
  assert.equal(jumped.resync, true)
  const replayJump = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'replay', lastSeq: 2 })
  assert.equal(replayJump.resync, false)
})

test('C13①: clue discovery is held while a fast window is open, released after', async () => {
  const skillTest = raws[2].skillTest
  assert.ok(skillTest, 'fixture should contain a real open skill test')
  const discoveredRaw = stubClueDiscovered(rawRevealed)
  const openRaw = stubFastWindowOpen(discoveredRaw, skillTest)
  const open = await fixtures.decode(openRaw)
  assert.equal(hasOpenInterrupt(open), true)
  const held = deriveBeats(gameRevealed, open, [], [])
  assert.ok(held.pending.some((b) => b.kind === 'ClueTransfer'))
  assert.equal(held.beats.some((b) => b.kind === 'ClueTransfer'), false)

  const resolved = await fixtures.decode(stubClueDiscovered(rawRevealed))
  const released = deriveBeats(open, resolved, [], [], { pending: held.pending })
  assert.ok(released.beats.some((b) => b.kind === 'ClueTransfer'))
  assert.deepEqual(released.pending, [])
})

test('A4: private-audience rows never become beats', () => {
  const rows = [privateLogRow(30, 9), publicLogRow(31, 9, 'log.locationRevealed', roomId)]
  const res = deriveBeats(gameUnrevealed, gameRevealed, [], rows)
  assert.equal(res.ignoredPrivateRows, 1)
  assert.equal(res.beats.some((b) => b.seq === 30), false)
})

test('only the spike discrete subset is consumed; the rest is passthrough', () => {
  const res = deriveBeats(gameUnrevealed, gameRevealed, [
    { tag: 'GameUpdate' },
    { tag: 'GameUI', contents: 'confetti' },
    { tag: 'GameAudio' },
    { tag: 'GameTarot' },
  ], [])
  assert.deepEqual(res.droppedDiscrete.sort(), ['GameAudio', 'GameTarot', 'GameUI'])
})

test('A2/A5: enemies only beat once placement is published, and move only to a published room', async () => {
  const unplacedRaw = stubEnemy(rawRevealed, { roomId, placement: { tag: 'Unplaced' } })
  const unplaced = await fixtures.decode(unplacedRaw)
  /* C2: Unplaced arrives through the catch-all as OtherPlacement. */
  assert.equal(Object.values(unplaced.enemies)[0].placement.tag, 'OtherPlacement')
  assert.equal(isSpawned(Object.values(unplaced.enemies)[0]), false)
  const noBeat = deriveBeats(gameRevealed, unplaced, [], [])
  assert.equal(noBeat.beats.some((b) => b.kind === 'EnemySpawn'), false)

  const spawned = await fixtures.decode(stubEnemy(rawRevealed, { roomId }))
  const spawnBeat = deriveBeats(gameRevealed, spawned, [], [])
  assert.ok(spawnBeat.beats.some((b) => b.kind === 'EnemySpawn' && b.target === 'enemy-probe-1'))

  const moved = await fixtures.decode(stubEnemy(rawRevealed, { roomId: 'room-2' }))
  const moveBeat = deriveBeats(spawned, moved, [], [])
  const move = moveBeat.beats.find((b) => b.kind === 'EnemyMove')
  assert.ok(move)
  assert.equal(move.payload.to, 'room-2')
})

test('A7a: same mode + same inputs is deterministic, transport beats included', () => {
  const rows = [publicLogRow(9, 6, 'log.locationRevealed', roomId)]
  /* lastSeq 2 vs a row at seq 9 is a real live gap, so both runs carry Resync. */
  const liveA = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'live', lastSeq: 2 })
  const liveB = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'live', lastSeq: 2 })
  assert.ok(liveA.beats.some((b) => b.kind === 'Resync'))
  assert.equal(beatHash(liveA.beats), beatHash(liveB.beats))
  const replayA = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'replay', lastSeq: 2 })
  const replayB = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'replay', lastSeq: 2 })
  assert.equal(beatHash(replayA.beats), beatHash(replayB.beats))
})

test('A7b: cross mode presentation sequences are equal once transport beats are excluded', () => {
  const rows = [publicLogRow(9, 6, 'log.locationRevealed', roomId), publicLogRow(10, 6, 'log.placesClues', roomId)]
  const live = deriveBeats(gameUnrevealed, gameRevealed, [{ tag: 'GameUpdate' }], rows, { mode: 'live', lastSeq: 2 })
  const replay = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'replay', lastSeq: 2 })
  /* The raw sequences differ by exactly the transport artefact. */
  assert.notEqual(beatHash(live.beats), beatHash(replay.beats))
  assert.equal(live.beats.filter((b) => b.kind === 'Resync').length, 1)
  assert.equal(replay.beats.filter((b) => b.kind === 'Resync').length, 0)
  assert.equal(presentationHash(live.beats), presentationHash(replay.beats))
  assert.deepEqual(presentationBeats(live.beats), presentationBeats(replay.beats))
  /* Only Resync is excluded; a semantic history beat is not. */
  const undo = deriveBeats(fixtures.undo.before, fixtures.undo.after, [], [])
  assert.ok(presentationBeats(undo.beats).some((b) => b.kind === 'Rollback'))
})

test('A7: particle seeds cannot enter the beat hash', () => {
  const rows = [publicLogRow(9, 6, 'log.locationRevealed', roomId)]
  const base = deriveBeats(gameUnrevealed, gameRevealed, [], rows).beats
  const withSeed = base.map((b) => ({ ...b, payload: { ...b.payload, seed: 12345, jitter: 0.5 } }))
  assert.equal(beatHash(base), beatHash(withSeed))
})

test('reveal transition emits RoomRevealed then CluePips, both witnessed by log seq', () => {
  const rows = [publicLogRow(9, 6, 'log.locationRevealed', roomId), publicLogRow(10, 6, 'log.placesClues', roomId)]
  const res = deriveBeats(gameUnrevealed, gameRevealed, [], rows)
  const kinds = res.beats.map((b) => b.kind)
  assert.ok(kinds.includes('RoomRevealed'))
  assert.ok(kinds.includes('CluePips'))
  assert.ok(kinds.indexOf('RoomRevealed') < kinds.indexOf('CluePips'))
  const pips = res.beats.find((b) => b.kind === 'CluePips')
  assert.equal(pips.payload.count, 2)
  assert.equal(pips.seq, 10)
})

test('PanTo follows a published investigator placement change', async () => {
  const movedRaw = structuredClone(rawRevealed)
  const inv = firstInvestigator(movedRaw)
  inv.placement = { tag: 'AtLocation', contents: 'room-2' }
  movedRaw.locations['room-2'] = { ...movedRaw.locations[roomId], id: 'room-2', revealed: false, tokens: [] }
  const moved = await fixtures.decode(movedRaw)
  const res = deriveBeats(gameRevealed, moved, [], [publicLogRow(12, 8, 'log.movesTo', investigatorId)])
  const pan = res.beats.find((b) => b.kind === 'PanTo')
  assert.ok(pan)
  assert.equal(pan.target, 'room-2')
  assert.ok(res.beats.some((b) => b.kind === 'DoorGlow' && b.target === 'room-2'))
})

test('A1/A10: the public room view withholds identity and hidden fields while unrevealed', () => {
  const view = publicRoomView(firstLocation(gameUnrevealed))
  assert.equal(view.revealed, false)
  assert.equal(view.name, null)
  assert.equal(view.cardCode, null)
  assert.equal(view.clueCount, 0)
  assert.equal(view.shroud, null)
  assert.equal(view.fog, 1)
  const serialized = JSON.stringify(view)
  assert.equal(serialized.includes('revealClues'), false)
  assert.equal(serialized.includes('revealedConnectedMatchers'), false)
  assert.equal(serialized.includes('study'), false)
  const revealedView = publicRoomView(firstLocation(gameRevealed))
  assert.equal(revealedView.name, 'study')
  assert.equal(revealedView.clueCount, 2)
  assert.equal(revealedView.shroud, 2)
  assert.equal(revealedView.fog, 0)
})

test('A2: publicEnemyView only exposes a spawned enemy identity', async () => {
  const spawned = await fixtures.decode(stubEnemy(rawRevealed, { roomId }))
  const view = publicEnemyView(Object.values(spawned.enemies)[0])
  assert.equal(view.spawned, true)
  assert.equal(view.roomId, roomId)
  assert.equal(view.cardCode, 'c01116')
  assert.equal(view.fight, 4)
  const flippedRaw = stubEnemy(rawRevealed, { roomId })
  Object.values(flippedRaw.enemies)[0].flipped = true
  const flipped = await fixtures.decode(flippedRaw)
  const flippedView = publicEnemyView(Object.values(flipped.enemies)[0])
  assert.equal(flippedView.faceUp, false)
  assert.equal(flippedView.cardCode, null)
})

await server.close()