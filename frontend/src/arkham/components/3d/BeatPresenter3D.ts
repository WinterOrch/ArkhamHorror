/* WP25-7 — BeatPresenter3D: drive the 3D diorama from the engine beat stream.
 *
 * Reuses the 2D Director (deriveBeats) ZERO CHANGE — seq total-order, undo
 * rollback, seq-gap resync, replay tolerance, FastWindow hold and the disclosure
 * whitelist all stay in the pure Director. This composable subscribes to the live
 * game, derives beats, and maps them to 3D actions (beatMapping3d): camera truck,
 * room state, enemy doll, engaged ring, comic cut-in, fast highlight. Transport
 * beats (Resync/Rollback) rebuild from the authoritative snapshot instead of
 * animating a half-seen transition (A8/C5). mode = Combat iff spawned@focus.
 *
 * The WS answer choreography (choice index for a played card) is sent through the
 * same Answer channel the classic board uses; the engine stays authoritative.
 */
import { ref, watch, type Ref } from 'vue'
import type { Game } from '@/arkham/types/Game'
import {
  deriveBeats,
  publicEnemyView,
  type Beat,
  type DirectorResult,
} from '@/arkham/components/2d/DirectorQueue'
import {
  sceneMode,
  actionsForBeats,
  isTransport,
  type SceneMode,
  type Action3D,
} from './beatMapping3d'
import type { DioramaGameHandle } from '@/arkham/composables/useDioramaGame'

export interface BeatPresenter3DOptions {
  spectate?: boolean
  mode?: 'live' | 'replay'
  initialFocus?: string | null
}

export interface BeatPresenter3D {
  beats: Ref<Beat[]>
  actions: Ref<Action3D[]>
  sceneMode: Ref<SceneMode>
  focusRoomId: Ref<string | null>
  pending: Ref<Beat[]>
  resync: Ref<boolean>
  rolledBack: Ref<boolean>
  lastSeq: Ref<number>
  setFocus: (roomId: string) => void
  /** Answer channel for a played card (engine adjudicates the choice index). */
  answer: (choice: number) => void
  dispose: () => void
}

export function useBeatPresenter3D(
  handle: DioramaGameHandle,
  opts: BeatPresenter3DOptions = {},
): BeatPresenter3D {
  const beats = ref<Beat[]>([])
  const actions = ref<Action3D[]>([])
  const pending = ref<Beat[]>([])
  const resync = ref(false)
  const rolledBack = ref(false)
  const lastSeq = ref(0)
  const focusRoomId = ref<string | null>(opts.initialFocus ?? null)
  let prev: Game | null = null
  let disposed = false

  const sceneModeRef = ref<SceneMode>('Investigation')

  function apply(next: Game): void {
    if (disposed) return
    const result: DirectorResult = deriveBeats(prev, next, [], handle.newLogRows(), {
      mode: opts.mode ?? 'live',
      viewerInvestigatorId: handle.playerId.value,
      pending: pending.value,
      lastSeq: lastSeq.value || null,
    })
    prev = result.snapshot
    beats.value = result.beats
    actions.value = actionsForBeats(result.beats)
    pending.value = [...result.pending]
    resync.value = result.resync
    rolledBack.value = result.rolledBack
    lastSeq.value = result.lastSeq

    /* mode = Combat iff a spawned enemy sits at the focus room. */
    const enemies = Object.values(next.enemies ?? {}).map(publicEnemyView)
    sceneModeRef.value = sceneMode(enemies, focusRoomId.value)

    /* Transport beats rebuild from the snapshot (the building reads locations
     * directly); presentation beats are consumed by the shell's 3D drivers. */
    if (result.beats.some((b) => isTransport(b.kind))) {
      handle.refetch()
    }
    handle.takeLogRows()
  }

  const stop = watch(
    () => handle.game.value,
    (g) => {
      if (g) apply(g)
    },
    { deep: false },
  )

  function setFocus(roomId: string): void {
    focusRoomId.value = roomId
    const g = handle.game.value
    if (g) {
      const enemies = Object.values(g.enemies ?? {}).map(publicEnemyView)
      sceneModeRef.value = sceneMode(enemies, roomId)
    }
  }

  function dispose(): void {
    disposed = true
    stop()
  }

  return {
    beats,
    actions,
    sceneMode: sceneModeRef,
    focusRoomId,
    pending,
    resync,
    rolledBack,
    lastSeq,
    setFocus,
    answer: handle.answer,
    dispose,
  }
}
