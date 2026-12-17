/* WP19 S0 — the anti-leak matrix A1-A10.
 *
 * C1 is the reason this file exists: PublicGame carries the WHOLE Game with no
 * server-side redaction (Arkham/Game.hs:897, Location/Base.hs:164 deriveToJSON,
 * Investigator/Types.hs:741). The unrevealed side's revealClues formula,
 * revealed-side connections, printed shroud and even other seats' hands are ON
 * THE WIRE. Disclosure is therefore a render discipline, and these assertions
 * pin it: the fixtures deliberately KEEP those fields present, and the renderer
 * must ignore them.
 *
 * Render-level assertions use vue SSR (renderToString) against the real
 * components; the fog PIXEL gate lives in tests/mobile-smoke/diorama-s0.spec.mjs
 * because it needs a real rasterised screenshot (C6: no sharp/magick/PIL here).
 *
 * A7 is split per DEVIATION-WP19-A7-SPLIT (approved): A7a same-mode determinism,
 * A7b cross-mode presentation equivalence excluding transport beats.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createI18n } from 'vue-i18n'
import {
  loadGatheringFixtures,
  inPlaySequence,
  rawInPlaySequence,
  firstLocation,
  firstInvestigator,
  stubUnrevealed,
  stubEnemy,
  privateLogRow,
  publicLogRow,
} from './fixtures/diorama/load.mjs'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
const fixtures = await loadGatheringFixtures(server)
const D = await server.ssrLoadModule('/src/arkham/components/2d/DirectorQueue.ts')
const RoomLayer = (await server.ssrLoadModule('/src/arkham/components/2d/RoomLayer.vue')).default
const Diorama = (await server.ssrLoadModule('/src/arkham/components/2d/Diorama.vue')).default
const RoomHud = (await server.ssrLoadModule('/src/arkham/components/2d/RoomHud.vue')).default
const FogMask = (await server.ssrLoadModule('/src/arkham/components/2d/FogMask.vue')).default
const B = await server.ssrLoadModule('/src/arkham/components/2d/sceneBudget.ts')
const { setI18n } = await server.ssrLoadModule('/src/locales/i18n.ts')
const { DIORAMA_MESSAGES, resetDioramaMessages } = await server.ssrLoadModule('/src/arkham/components/2d/dioramaMessages.ts')

const {
  deriveBeats,
  beatHash,
  presentationHash,
  publicRoomView,
  publicEnemyView,
  publicInvestigatorView,
  roomDetailFace,
  fogOpacity,
  isSpawned,
  selectResidentRooms,
} = D

const games = inPlaySequence(fixtures)
const raws = rawInPlaySequence(fixtures)
const gameUnrevealed = games[0]
const gameRevealed = games[1]
const roomId = firstLocation(gameRevealed).id
const investigatorId = firstInvestigator(gameRevealed).id

/* One i18n instance for the whole file, wired the way main.ts wires it. */
const i18n = createI18n({ locale: 'en', fallbackLocale: 'en', legacy: false, messages: DIORAMA_MESSAGES })
setI18n(i18n)
resetDioramaMessages()

async function render(component, props, locale = 'en') {
  i18n.global.locale.value = locale
  const app = createSSRApp({ render: () => h(component, props) })
  app.use(i18n)
  return renderToString(app)
}

/* ---------------------------------------------------------------- A1 */

test('A1: an unrevealed room renders a generic flat back plate and nothing identifying', async () => {
  const room = publicRoomView(firstLocation(gameUnrevealed))
  const html = await render(RoomLayer, { room })
  assert.ok(html.includes('data-back-plate="generic"'))
  assert.ok(html.includes('data-revealed="false"'))
  /* The wire label ("study"), the c-prefixed code, the clue count and any
   * per-card art URL must all be absent from the render. */
  assert.equal(html.includes('study'), false)
  assert.equal(html.includes('c01111'), false)
  assert.equal(html.includes('01111'), false)
  assert.equal(html.includes('data-clue-pips'), false)
  assert.equal(html.includes('data-shroud'), false)
  assert.equal(html.includes('<img'), false)
  /* No silhouette: the back is one flat plate, not a shaped cutout. */
  assert.equal(html.includes('clip-path'), false)
  /* S1/A21: the name and pips live in the HUD safe-area layer, above the fog,
   * so the revealed control renders that layer (the room layer still carries
   * the face). Both are asserted, neither dropped. */
  const revealedRoom = publicRoomView(firstLocation(gameRevealed))
  const revealedHtml = await render(RoomLayer, { room: revealedRoom })
  assert.ok(revealedHtml.includes('data-revealed="true"'))
  const hudHtml = await render(RoomHud, { room: revealedRoom, cluePips: revealedRoom.clueCount, width: 1400, height: 800 })
  assert.ok(hudHtml.includes('data-room-name'))
  assert.ok(hudHtml.includes('data-clue-pips'))
})

test('A1: the stage renders no identity for an unrevealed room either', async () => {
  const html = await render(Diorama, { game: gameUnrevealed, focusRoomId: roomId })
  assert.ok(html.includes('data-diorama-stage'))
  assert.equal(html.includes('c01111'), false)
  assert.equal(html.includes('data-clue-pips'), false)
})

/* ---------------------------------------------------------------- A2 */

test('A2: drawable enemies are a subset of published AtLocation enemies, never preloaded', async () => {
  const unplaced = await fixtures.decode(stubEnemy(raws[1], { roomId, placement: { tag: 'Unplaced' } }))
  const enemy = Object.values(unplaced.enemies)[0]
  assert.equal(isSpawned(enemy), false)
  assert.equal(publicEnemyView(enemy).spawned, false)
  assert.equal(publicEnemyView(enemy).cardCode, null)

  const spawned = await fixtures.decode(stubEnemy(raws[1], { roomId, engaged: [investigatorId] }))
  const view = publicEnemyView(Object.values(spawned.enemies)[0])
  assert.equal(view.spawned, true)
  assert.ok(Object.keys(spawned.enemies).includes(view.id))
  assert.deepEqual(view.engagedInvestigatorIds, [investigatorId])
  /* No encounter-deck or scenario-definition preload: the encounter deck size
   * is a number on the wire and nothing in the view reads it. */
  assert.equal(JSON.stringify(view).includes('encounterDeck'), false)
})

/* ---------------------------------------------------------------- A3 */

test('A3: fog opacity is a pure function of revealed, with no second heuristic', async () => {
  const base = firstLocation(gameRevealed)
  assert.equal(fogOpacity({ revealed: true }), 0)
  assert.equal(fogOpacity({ revealed: false }), 1)
  /* Vary everything else: fog must not move. */
  for (const clues of [0, 1, 5]) {
    for (const shroud of [null, 2, 6]) {
      const view = publicRoomView({ ...base, revealed: false, tokens: { Clue: clues }, modifiedShroud: shroud })
      assert.equal(view.fog, 1)
      const revealedView = publicRoomView({ ...base, revealed: true, tokens: { Clue: clues }, modifiedShroud: shroud })
      assert.equal(revealedView.fog, 0)
    }
  }
  const html = await render(FogMask, { revealed: false })
  assert.ok(html.includes('data-fog-opacity="1"'))
  const clear = await render(FogMask, { revealed: true })
  assert.ok(clear.includes('data-fog-opacity="0"'))
})

/* ---------------------------------------------------------------- A4 */

test('A4: private-audience log rows never reach the presentation', () => {
  const rows = [privateLogRow(40, 9, 'someone-else'), publicLogRow(41, 9, 'log.locationRevealed', roomId)]
  const res = deriveBeats(gameUnrevealed, gameRevealed, [], rows)
  assert.equal(res.ignoredPrivateRows, 1)
  assert.equal(res.beats.some((b) => b.seq === 40), false)
  assert.equal(JSON.stringify(res.beats).includes('someone-else'), false)
})

/* ---------------------------------------------------------------- A5 */

test('A5: no hunter path is predicted; movement follows published placement only', async () => {
  const spawned = await fixtures.decode(stubEnemy(raws[1], { roomId }))
  /* Same enemy, still at the same room: no movement beat, and no path payload. */
  const same = deriveBeats(spawned, spawned, [], [])
  assert.equal(same.beats.some((b) => b.kind === 'EnemyMove'), false)
  const moved = await fixtures.decode(stubEnemy(raws[1], { roomId: 'room-2' }))
  const res = deriveBeats(spawned, moved, [], [])
  const move = res.beats.find((b) => b.kind === 'EnemyMove')
  assert.ok(move)
  assert.deepEqual(Object.keys(move.payload).sort(), ['from', 'to'])
  /* hunter/aloof are not on the wire (C2) and must not appear in any payload. */
  assert.equal(JSON.stringify(res.beats).includes('hunter'), false)
  assert.equal(JSON.stringify(res.beats).includes('aloof'), false)
})

/* ---------------------------------------------------------------- A6 */

test('A6: an unrevealed face never uses revealed-side traits or identity', () => {
  const detail = roomDetailFace(publicRoomView(firstLocation(gameUnrevealed)))
  assert.equal(detail.face, 'back')
  assert.equal(detail.name, null)
  assert.equal(detail.cardCode, null)
  assert.equal(detail.clueCount, null)
  assert.equal(detail.shroud, null)
  assert.deepEqual(detail.traits, [])
  const front = roomDetailFace(publicRoomView(firstLocation(gameRevealed)))
  assert.equal(front.face, 'front')
  assert.deepEqual(front.traits, [])
})

/* ---------------------------------------------------------------- A7 */

test('A7a/A7b: determinism per mode, presentation equivalence across modes', () => {
  const rows = [publicLogRow(9, 6, 'log.locationRevealed', roomId)]
  const opts = { lastSeq: 2 }
  const liveA = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { ...opts, mode: 'live' })
  const liveB = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { ...opts, mode: 'live' })
  const replayA = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { ...opts, mode: 'replay' })
  const replayB = deriveBeats(gameUnrevealed, gameRevealed, [], rows, { ...opts, mode: 'replay' })
  assert.equal(beatHash(liveA.beats), beatHash(liveB.beats))
  assert.equal(beatHash(replayA.beats), beatHash(replayB.beats))
  assert.equal(presentationHash(liveA.beats), presentationHash(replayA.beats))
})

/* ---------------------------------------------------------------- A8 */

test('A8: a real undo clears pending beats and rolls the snapshot back', () => {
  const pending = [{ kind: 'ClueTransfer', seq: 50, step: null, order: 0, target: investigatorId, payload: { count: 2 } }]
  const res = deriveBeats(fixtures.undo.before, fixtures.undo.after, [], [], { pending })
  assert.equal(res.rolledBack, true)
  assert.deepEqual(res.pending, [])
  assert.equal(res.snapshot.scenarioSteps, 11)
  assert.equal(res.beats.every((b) => b.kind === 'Rollback'), true)
})

/* ---------------------------------------------------------------- A9 */

test('A9: long-press detail on an unrevealed room is back-only, in both locales', async () => {
  const room = publicRoomView(firstLocation(gameUnrevealed))
  assert.equal(roomDetailFace(room).face, 'back')
  const en = await render(RoomLayer, { room }, 'en')
  assert.ok(en.includes('Unrevealed'))
  const zh = await render(RoomLayer, { room }, 'zh-cn')
  /* Terminology follows the corpus: 未翻开, not a new spelling. */
  assert.ok(zh.includes('未翻开'))
  assert.equal(zh.includes('study'), false)
  assert.equal(zh.includes('data-clue-pips'), false)
})

/* ---------------------------------------------------------------- A10 */

test('A10: revealClues / revealedConnectedMatchers / other seats hands are never exposed', async () => {
  /* The fixture really carries them (C1). */
  const rawLoc = raws[0].locations[roomId]
  assert.ok(rawLoc.revealClues)
  assert.ok(Array.isArray(rawLoc.revealedConnectedMatchers))

  const view = publicRoomView(firstLocation(gameUnrevealed))
  const serialized = JSON.stringify(view)
  for (const forbidden of ['revealClues', 'revealedConnectedMatchers', 'connectedMatchers', 'printedShroud', 'cardsUnderneath', 'concealedCards']) {
    assert.equal(serialized.includes(forbidden), false, `${forbidden} must not be exposed`)
  }

  /* Another seat's hand is on the wire and must never be rendered. */
  const twoSeats = structuredClone(gameRevealed)
  const otherId = 'c01002'
  twoSeats.investigators[otherId] = {
    ...twoSeats.investigators[investigatorId],
    id: otherId,
    playerId: 'p2',
    hand: [{ id: 'secret-card', cardCode: 'c01029', owner: otherId }],
  }
  const otherView = publicInvestigatorView(twoSeats.investigators[otherId], investigatorId)
  assert.equal(otherView.isViewer, false)
  assert.equal(JSON.stringify(otherView).includes('hand'), false)
  assert.equal(JSON.stringify(otherView).includes('secret-card'), false)
  const res = deriveBeats(gameRevealed, twoSeats, [], [])
  assert.equal(JSON.stringify(res.beats).includes('secret-card'), false)
  assert.equal(JSON.stringify(res.beats).includes('revealClues'), false)
})

test('A10/C2: numbers come from PublicGame modified*, never the slim card table', async () => {
  const loc = firstLocation(gameRevealed)
  /* The wire carries both; only the resolved one may be shown. */
  const view = publicRoomView({ ...loc, modifiedShroud: 5, printedShroud: 2 })
  assert.equal(view.shroud, 5)
  const enemy = Object.values(await fixtures.decode(stubEnemy(raws[1], { roomId }))).length
  assert.ok(enemy > 0)
  const spawned = await fixtures.decode(stubEnemy(raws[1], { roomId }))
  const e = Object.values(spawned.enemies)[0]
  const ev = publicEnemyView({ ...e, modifiedFight: 7, printedFight: 4 })
  assert.equal(ev.fight, 7)
  /* The public slim card table has no shroud/clues/fight at all, so a renderer
   * reading it would show nothing -- the assertion is that we do not. */
  const { readFileSync } = await import('node:fs')
  const cards = JSON.parse(readFileSync(new URL('../public/cards/cards_en.json', import.meta.url), 'utf8'))
  const study = cards.find((c) => c.code === '01111')
  assert.equal(study.shroud ?? null, null)
  assert.equal(study.clues ?? null, null)
})

/* ---------------------------------------------------------------- budget */

test('C12: at most two rooms stay resident, chosen by public geometry', () => {
  const rooms = ['r1', 'r2', 'r3', 'r4', 'r5'].map((id, i) => ({
    ...publicRoomView(firstLocation(gameRevealed)),
    id,
    connections: i === 0 ? ['r2'] : [],
  }))
  const resident = selectResidentRooms(rooms, 'r1', 2)
  assert.equal(resident.length, 2)
  assert.deepEqual(resident.map((r) => r.id), ['r1', 'r2'])
})

test('C12/U5: the scene budget enforces the 32MB cap (DEVIATION-WP19-BUDGET-2ROOM)', async () => {
  /* The naive reading of the contract really does break the cap -- this is the
   * arithmetic the deviation exists to resolve, asserted so it cannot be
   * forgotten when S4's AVIF boards land. */
  assert.equal(B.naiveTwoRoomBytes(), 2 * 6 * 1400 * 800 * 4)
  assert.ok(B.naiveTwoRoomBytes() > B.DECODED_CAP_BYTES)
  /* The implemented policy: focus owns six layers, the resident neighbour is a
   * zero-image poster, and the atlas allowance still fits. */
  const one = B.sceneBudget(1)
  const two = B.sceneBudget(2)
  assert.equal(one.focusedLayers, 6)
  assert.equal(two.neighbourLayers, 0)
  assert.equal(two.imageBytes, one.imageBytes)
  assert.equal(two.totalBytes, 6 * 1400 * 800 * 4 + B.ATLAS_ALLOWANCE_BYTES)
  assert.ok(two.withinCap)
  assert.ok(two.totalBytes <= B.DECODED_CAP_BYTES)
  /* And the renderer really demotes the neighbour. */
  const html = await render(Diorama, { game: gameRevealed, focusRoomId: roomId })
  assert.ok(html.includes('data-poster="false"'))
})

await server.close()