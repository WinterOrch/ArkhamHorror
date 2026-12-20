/* WP25-2 — house geometry + A23 disclosure whitelist (sign-off module).
 * Pure TS, imported directly (node strips types). Wire assertions use the REAL
 * gathering-replay.json fixture (study-focused) + the engine printed-symbol
 * model verified first-hand against Location/CardDefs/NightOfTheZealot. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  HOUSE_ROOMS,
  ROOM_BY_CODE,
  PUBLIC_EDGES,
  SET_ASIDE_SETUP,
  classifyRoomState,
  houseStates,
  publicEdges,
  edgesWithinPublic,
  normalizeCode,
} from '../src/arkham/components/3d/houseLayout.ts'

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/diorama/gathering-replay.json', import.meta.url), 'utf8'),
)
const stepRevealed = fixture.replay.find((s) => s.replayStep === 10).game.locations
const stepUnrevealed = fixture.replay.find((s) => s.replayStep === 6).game.locations

test('house geometry: five rooms, codes verified against ROOM_BOARDS', () => {
  assert.equal(HOUSE_ROOMS.length, 5)
  assert.equal(ROOM_BY_CODE['01111'].key, 'study')
  assert.equal(ROOM_BY_CODE['01112'].key, 'hallway')
  assert.equal(ROOM_BY_CODE['01113'].key, 'attic')
  assert.equal(ROOM_BY_CODE['01114'].key, 'cellar')
  assert.equal(ROOM_BY_CODE['01115'].key, 'parlor')
})

test('A23 whitelist == printed symbol matches (hallway hub; study isolated)', () => {
  /* engine symbols: study Circle[], hallway Square[Triangle,Plus,Diamond],
   * attic Triangle[Square], cellar Plus[Square], parlor Diamond[Square]. */
  const sym = {
    study: 'Circle',
    hallway: 'Square',
    attic: 'Triangle',
    cellar: 'Plus',
    parlor: 'Diamond',
  }
  const lists = {
    study: [],
    hallway: ['Triangle', 'Plus', 'Diamond'],
    attic: ['Square'],
    cellar: ['Square'],
    parlor: ['Square'],
  }
  const matches = (a, b) => lists[a].includes(sym[b]) || lists[b].includes(sym[a])
  const derived = []
  const keys = Object.keys(sym)
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++)
      if (matches(keys[i], keys[j])) derived.push([keys[i], keys[j]].sort().join('|'))
  const whitelist = PUBLIC_EDGES.map(([a, b]) => [a, b].sort().join('|')).sort()
  assert.deepEqual(whitelist, derived.sort())
  /* study has no printed edge (door-disappeared premise). */
  assert.ok(!whitelist.some((e) => e.includes('study')))
})

test('WIRE-FINDING-1: revealed study with placement=null is revealed, not set-aside', () => {
  const study = Object.values(stepRevealed).find((l) => normalizeCode(l.cardCode) === '01111')
  assert.equal(study.revealed, true)
  assert.equal(study.placement, null) /* the assumption that fails */
  assert.equal(classifyRoomState('01111', stepRevealed), 'revealed')
})

test('three-state by locations-map membership (real wire)', () => {
  /* step 6: study placed but not revealed; other four absent => set-aside. */
  const s6 = houseStates(stepUnrevealed)
  assert.equal(s6.study, 'unrevealed-in-play')
  for (const k of SET_ASIDE_SETUP) assert.equal(s6[k], 'set-aside')
  /* step 10: study revealed. */
  const s10 = houseStates(stepRevealed)
  assert.equal(s10.study, 'revealed')
  for (const k of SET_ASIDE_SETUP) assert.equal(s10[k], 'set-aside')
})

test('set-aside classification: absent from map => set-aside', () => {
  assert.equal(classifyRoomState('01112', stepRevealed), 'set-aside')
  assert.equal(classifyRoomState('c01113', {}), 'set-aside')
})

test('A23 edges: only when both endpoints in play; study isolated', () => {
  /* opening: only study in play => no public edge (study isolated, rest aside). */
  assert.deepEqual(publicEdges(stepUnrevealed), [])
  assert.deepEqual(publicEdges(stepRevealed), [])
})

test('A23 edges: hallway+attic in play => hallway-attic solid; set-aside excluded', () => {
  const locs = {
    a: { cardCode: 'c01112', revealed: true, connectedLocations: ['c01113'] },
    b: { cardCode: 'c01113', revealed: false, connectedLocations: ['c01112'] },
  }
  const edges = publicEdges(locs).map(([a, b]) => [a, b].sort().join('|'))
  assert.ok(edges.includes('attic|hallway'))
  /* cellar/parlor set-aside => no edge to them even though whitelist lists them. */
  assert.ok(!edges.some((e) => e.includes('cellar') || e.includes('parlor')))
  assert.ok(edgesWithinPublic(publicEdges(locs), locs))
})

test('A23: secret/unknown edge rejected by edgesWithinPublic', () => {
  const locs = { a: { cardCode: 'c01111', revealed: true, connectedLocations: [] } }
  /* a fabricated study-cellar edge is NOT public => rejected. */
  assert.equal(edgesWithinPublic([['study', 'cellar']], locs), false)
})

test('A23: dynamic wire connection (study-hallway granted) is public when in play', () => {
  const locs = {
    a: { cardCode: 'c01111', revealed: true, connectedLocations: ['c01112'] },
    b: { cardCode: 'c01112', revealed: true, connectedLocations: ['c01111'] },
  }
  const edges = publicEdges(locs).map(([a, b]) => [a, b].sort().join('|'))
  assert.ok(edges.includes('hallway|study')) /* dynamic, from wire not whitelist */
  assert.ok(edgesWithinPublic(publicEdges(locs), locs))
})
