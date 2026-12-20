/* WP25-7 — beat -> 3D mapping anchors (pure, node --test direct). The Director
 * (deriveBeats) is reused zero change; these cover the 3D-specific scene rules:
 * mode=Combat iff spawned@focus, enemy-as-location, one-shot flash>=1s (A15),
 * spectate neutrality (A14), transport rebuild (A8/C5). */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sceneMode,
  beatTo3DAction,
  isOneShot,
  oneShotFlashOk,
  ONE_SHOT_FLASH_MIN_MS,
  enemyAsTarget,
  roomAsTarget,
  spectateNeutral,
  isTransport,
  actionsForBeats,
} from '../src/arkham/components/3d/beatMapping3d.ts'

function enemy(id, roomId, spawned) {
  return {
    id,
    roomId,
    spawned,
    faceUp: spawned,
    cardCode: null,
    engagedInvestigatorIds: [],
    damage: 0,
    horror: 0,
    fight: null,
    evade: null,
    health: null,
    exhausted: false,
  }
}

test('mode = Combat IFF a spawned enemy at the focus room', () => {
  const enemies = [enemy('e1', 'study', true), enemy('e2', 'hallway', true)]
  assert.equal(sceneMode(enemies, 'study'), 'Combat')
  assert.equal(sceneMode(enemies, 'hallway'), 'Combat')
  assert.equal(sceneMode(enemies, 'parlor'), 'Investigation')
  /* unspawned enemy at focus does NOT trigger Combat. */
  assert.equal(sceneMode([enemy('e3', 'study', false)], 'study'), 'Investigation')
  assert.equal(sceneMode([], 'study'), 'Investigation')
  assert.equal(sceneMode(enemies, null), 'Investigation')
})

test('beat -> 3D action mapping (engine vocabulary)', () => {
  assert.equal(beatTo3DAction('PanTo'), 'camera-truck')
  assert.equal(beatTo3DAction('RoomRevealed'), 'room-state')
  assert.equal(beatTo3DAction('EnemySpawn'), 'enemy-doll')
  assert.equal(beatTo3DAction('EngageTether'), 'engaged-ring')
  assert.equal(beatTo3DAction('SkillResultBadge'), 'cut-in')
  assert.equal(beatTo3DAction('FastWindowHalo'), 'fast-highlight')
  assert.equal(beatTo3DAction('Resync'), 'resync')
  assert.equal(beatTo3DAction('Rollback'), 'rollback')
})

test('enemy-as-location switch: spawned+published room becomes a target', () => {
  const t = enemyAsTarget(enemy('e1', 'study', true))
  assert.deepEqual(t, { kind: 'enemy', id: 'e1', roomId: 'study' })
  assert.equal(enemyAsTarget(enemy('e2', null, true)), null)
  assert.equal(enemyAsTarget(enemy('e3', 'study', false)), null)
  assert.deepEqual(roomAsTarget({ id: 'study' }), { kind: 'room', id: 'study', roomId: 'study' })
})

test('A15 one-shot flash >= 1s; defer-or-complete kinds', () => {
  assert.equal(ONE_SHOT_FLASH_MIN_MS, 1000)
  assert.equal(oneShotFlashOk(1000), true)
  assert.equal(oneShotFlashOk(999), false)
  assert.equal(isOneShot('SkillResultBadge'), true)
  assert.equal(isOneShot('ChaosTokenFly'), true)
  assert.equal(isOneShot('RoomRevealed'), false)
})

test('A14 spectate neutral: no hand / no private payload', () => {
  assert.deepEqual(spectateNeutral(true), { handVisible: false, privatePayload: false })
  assert.deepEqual(spectateNeutral(false), { handVisible: true, privatePayload: false })
})

test('transport beats rebuild (A8/C5); ordered actions', () => {
  assert.equal(isTransport('Resync'), true)
  assert.equal(isTransport('Rollback'), true)
  assert.equal(isTransport('PanTo'), false)
  const beats = [
    { kind: 'PanTo', seq: 1, step: null, order: 0, target: null, payload: {} },
    { kind: 'EnemySpawn', seq: 2, step: null, order: 0, target: null, payload: {} },
  ]
  assert.deepEqual(actionsForBeats(beats), ['camera-truck', 'enemy-doll'])
})
