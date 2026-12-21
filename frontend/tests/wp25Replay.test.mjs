/* WP25-9 ③ — 3D replay hash live==replay + spectate neutral (Director ZERO change).
 * The 3D BeatPresenter3D consumes deriveBeats unchanged; this asserts the 3D
 * action mapping (beatMapping3d) is identical live vs replay, and spectate is
 * neutral (no seat hand / no private payload ever drives a 3D action). */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import {
  loadGatheringFixtures,
  rawInPlaySequence,
  inPlaySequence,
  firstLocation,
  publicLogRow,
  stubEnemy,
} from './fixtures/diorama/load.mjs'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
const fixtures = await loadGatheringFixtures(server)
const D = await server.ssrLoadModule('/src/arkham/components/2d/DirectorQueue.ts')
const M = await server.ssrLoadModule('/src/arkham/components/3d/beatMapping3d.ts')
const { deriveBeats, beatHash, presentationHash, publicEnemyView } = D
const { actionsForBeats, spectateNeutral, sceneMode, isTransport } = M

const raws = rawInPlaySequence(fixtures)
const games = inPlaySequence(fixtures)
const gameUnrevealed = games[0]
const gameRevealed = games[1]
const roomId = firstLocation(gameRevealed).id
const rows = [publicLogRow(9, 6, 'log.locationRevealed', roomId)]

test('3D replay: beatHash + presentationHash live == replay (Director zero change)', () => {
  const live = deriveBeats(gameUnrevealed, gameRevealed, [{ tag: 'GameUpdate' }], rows, {
    mode: 'live',
    lastSeq: 8,
  })
  const replay = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'replay', lastSeq: 8 })
  assert.equal(beatHash(live.beats), beatHash(replay.beats))
  assert.equal(presentationHash(live.beats), presentationHash(replay.beats))
  assert.equal(replay.resync, false) /* replay tolerates the jump, no resync */
})

test('3D replay: actionsForBeats(live) === actionsForBeats(replay) (3D mapping parity)', () => {
  const live = deriveBeats(gameUnrevealed, gameRevealed, [{ tag: 'GameUpdate' }], rows, {
    mode: 'live',
    lastSeq: 8,
  })
  const replay = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { mode: 'replay', lastSeq: 8 })
  assert.deepEqual(actionsForBeats(live.beats), actionsForBeats(replay.beats))
})

test('spectate neutral: no seat hand / no private payload drives a 3D action', () => {
  assert.deepEqual(spectateNeutral(true), { handVisible: false, privatePayload: false })
  assert.deepEqual(spectateNeutral(false), { handVisible: true, privatePayload: false })
})

test('transport beats rebuild from snapshot (never animate half-seen transition)', () => {
  assert.equal(isTransport('Resync'), true)
  assert.equal(isTransport('Rollback'), true)
  assert.equal(isTransport('RoomRevealed'), false)
})

test('sceneMode: Combat iff spawned enemy at focus, else Investigation', async () => {
  const rawRevealed = raws[1]
  const spawned = await fixtures.decode(stubEnemy(rawRevealed, { roomId }))
  const views = Object.values(spawned.enemies).map(publicEnemyView)
  assert.equal(sceneMode(views, roomId), 'Combat')
  assert.equal(sceneMode([], roomId), 'Investigation')
})

await server.close()
