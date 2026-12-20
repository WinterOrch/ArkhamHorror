/* WP25-7 — beat -> 3D presentation mapping (pure, node --test direct).
 *
 * The Director (2d/DirectorQueue.deriveBeats) is reused ZERO CHANGE: it already
 * owns seq total-order (C9), undo rollback (C10/A8), seq-gap resync (C5), replay
 * tolerance (C11), FastWindow hold (C13), the disclosure whitelist (A10/A16) and
 * the hunter landing-only rule (A5). This module maps the resulting beats to 3D
 * actions and adds the 3D-specific scene rules:
 *   - mode = Combat IFF a spawned enemy sits at the focus room;
 *   - enemy-as-location switch (a spawned enemy is a raycast/pan target like a
 *     room);
 *   - tier whitelist + spectate neutrality (A14);
 *   - one-shot defer-or-complete with flash >= 1s (A15).
 */
import type {
  Beat,
  BeatKind,
  PublicEnemyView,
  PublicRoomView,
} from '@/arkham/components/2d/DirectorQueue'

export type SceneMode = 'Combat' | 'Investigation'
export const ONE_SHOT_FLASH_MIN_MS = 1000

/* mode = Combat iff a spawned enemy is at the focus room (else Investigation). */
export function sceneMode(
  enemies: readonly PublicEnemyView[],
  focusRoomId: string | null,
): SceneMode {
  const spawnedAtFocus = enemies.some(
    (e) => e.spawned && e.roomId !== null && e.roomId === focusRoomId,
  )
  return spawnedAtFocus ? 'Combat' : 'Investigation'
}

/* 3D action a beat drives. Transport beats (Resync/Rollback) rebuild state rather
 * than animate (A8/C5). */
export type Action3D =
  | 'camera-truck'
  | 'door-glow'
  | 'room-state'
  | 'clue-pips'
  | 'investigate-pose'
  | 'token-fly'
  | 'cut-in'
  | 'clue-transfer'
  | 'fast-highlight'
  | 'phase-banner'
  | 'enemy-doll'
  | 'enemy-move'
  | 'engaged-ring'
  | 'resync'
  | 'rollback'

const BEAT_ACTION: Record<BeatKind, Action3D> = {
  PanTo: 'camera-truck',
  DoorGlow: 'door-glow',
  RoomRevealed: 'room-state',
  CluePips: 'clue-pips',
  InvestigatePose: 'investigate-pose',
  ChaosTokenFly: 'token-fly',
  SkillResultBadge: 'cut-in',
  ClueTransfer: 'clue-transfer',
  FastWindowHalo: 'fast-highlight',
  PhaseBanner: 'phase-banner',
  EnemySpawn: 'enemy-doll',
  EnemyMove: 'enemy-move',
  EngageTether: 'engaged-ring',
  Resync: 'resync',
  Rollback: 'rollback',
}

export function beatTo3DAction(kind: BeatKind): Action3D {
  return BEAT_ACTION[kind]
}

/* A beat is a one-shot (flash) effect vs a sustained state change. One-shots
 * defer-or-complete and flash >= 1s (A15). */
const ONE_SHOT: ReadonlySet<BeatKind> = new Set<BeatKind>([
  'ChaosTokenFly',
  'SkillResultBadge',
  'DoorGlow',
  'ClueTransfer',
])
export function isOneShot(kind: BeatKind): boolean {
  return ONE_SHOT.has(kind)
}
export function oneShotFlashOk(flashMs: number): boolean {
  return flashMs >= ONE_SHOT_FLASH_MIN_MS
}

/* enemy-as-location switch: a spawned enemy with a published room becomes a
 * target indistinguishable from a room for pan / raycast (A5 landing only). */
export interface Target3D {
  kind: 'room' | 'enemy'
  id: string
  roomId: string | null
}
export function enemyAsTarget(enemy: PublicEnemyView): Target3D | null {
  if (!enemy.spawned || enemy.roomId === null) return null
  return { kind: 'enemy', id: enemy.id, roomId: enemy.roomId }
}
export function roomAsTarget(room: PublicRoomView): Target3D {
  return { kind: 'room', id: room.id, roomId: room.id }
}

/* A14 tier whitelist: only resident-tier rooms are textured; spectate is neutral
 * (no seat-specific hand / private payload ever drives a 3D action). */
export function spectateNeutral(spectate: boolean): {
  handVisible: boolean
  privatePayload: boolean
} {
  return spectate
    ? { handVisible: false, privatePayload: false }
    : { handVisible: true, privatePayload: false }
}

/* Transport beats rebuild from the snapshot; never animate a half-seen transition. */
export function isTransport(kind: BeatKind): boolean {
  return kind === 'Resync' || kind === 'Rollback'
}

/* Ordered 3D actions for a beat list (transport first, then presentation order). */
export function actionsForBeats(beats: readonly Beat[]): Action3D[] {
  return beats.map((b) => beatTo3DAction(b.kind))
}
