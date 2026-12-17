/* WP19 S1 — live game subscription for the 2D diorama.
 *
 * Deliberately NOT a refactor of Game.vue (5741 lines, frozen by the work
 * order): this is a second, independent subscriber to the same room, speaking
 * the same protocol. The engine stays authoritative -- the client only renders
 * what the server publishes and sends answers back over the same socket.
 *
 * Protocol anchors (read from views/Game.vue, unchanged):
 *   - URL   buildWebsocketUrl(`/api/v1/arkham/games/:id`[`/spectate`], token)
 *   - inbound {tag:'GameUpdate', contents:<raw game JSON string>} plus
 *     GameMessage / GameError / RoomClosed / GameWatcherCount
 *   - outbound {tag:'Answer', contents:{choice, playerId, questionVersion}}
 *     where questionVersion is the game's scenarioSteps
 *
 * The render loop reads `snapshot()` -- a plain, NON-reactive reference -- so no
 * per-frame work ever touches Vue reactivity (work order §7.7).
 */
import { ref, shallowRef, onScopeDispose, type Ref } from 'vue'
import { useWebSocket } from '@vueuse/core'
import * as Api from '@/arkham/api'
import { buildWebsocketUrl } from '@/arkham/api'
import { gameDecoder, type Game } from '@/arkham/types/Game'
import type { LogRow } from '@/arkham/types/GameLog'
import { useUserStore } from '@/stores/user'

export interface DioramaGameHandle {
  game: Ref<Game | null>
  playerId: Ref<string | null>
  ready: Ref<boolean>
  error: Ref<string | null>
  closed: Ref<boolean>
  watcherCount: Ref<number>
  socketStatus: Ref<string>
  /* Non-reactive reads for the render loop. */
  snapshot: () => Game | null
  newLogRows: () => LogRow[]
  takeLogRows: () => LogRow[]
  answer: (choice: number) => void
  undoAction: () => Promise<void>
  refetch: () => Promise<void>
  dispose: () => void
}

export function useDioramaGame(gameId: string, spectate = false): DioramaGameHandle {
  const userStore = useUserStore()
  const game = shallowRef<Game | null>(null)
  const playerId = ref<string | null>(null)
  const ready = ref(false)
  const error = ref<string | null>(null)
  const closed = ref(false)
  const watcherCount = ref(0)

  /* Plain mirrors: the loop reads these, never the refs. */
  let plainGame: Game | null = null
  let pendingRows: LogRow[] = []
  let lastSeq = -1
  let disposed = false

  const snapshot = () => plainGame
  const newLogRows = () => pendingRows
  const takeLogRows = () => {
    const rows = pendingRows
    pendingRows = []
    return rows
  }

  function collectRows(next: Game): void {
    const rows = (next.log ?? []) as LogRow[]
    /* Only the tail we have not seen: the payload carries the whole scrollback,
     * and re-feeding it would replay every beat on every update. */
    const fresh: LogRow[] = []
    for (const row of rows) {
      const seq = row.tag === 'LogRowStructured' ? row.contents.seq : null
      if (seq !== null && seq <= lastSeq) continue
      fresh.push(row)
      if (seq !== null && seq > lastSeq) lastSeq = seq
    }
    if (fresh.length) pendingRows = [...pendingRows, ...fresh]
  }

  function apply(next: Game): void {
    plainGame = next
    collectRows(next)
    game.value = next
  }

  async function refetch(): Promise<void> {
    try {
      const data = await Api.fetchGame(gameId, spectate)
      if (disposed) return
      playerId.value = data.playerId
      apply(data.game)
      ready.value = true
    } catch (e) {
      error.value = String(e)
      ready.value = true
    }
  }

  const url = buildWebsocketUrl(
    `/api/v1/arkham/games/${gameId}${spectate ? '/spectate' : ''}`,
    userStore.token,
  )

  let decoding = false
  let queuedPayload: string | null = null

  async function decodeAndApply(payload: string): Promise<void> {
    if (decoding) {
      /* Keep only the newest: an intermediate state is never worth a beat. */
      queuedPayload = payload
      return
    }
    decoding = true
    try {
      const decoded = await gameDecoder.decodePromise(JSON.parse(payload))
      if (!disposed) apply(decoded)
    } catch (e) {
      error.value = String(e)
    } finally {
      decoding = false
      const next = queuedPayload
      queuedPayload = null
      if (next && !disposed) void decodeAndApply(next)
    }
  }

  const { send, close, status } = useWebSocket(url, {
    autoReconnect: { retries: 5, delay: 1000 },
    onMessage: (_ws, event) => {
      let result: { tag?: string; contents?: unknown }
      try {
        result = JSON.parse(event.data as string)
      } catch {
        return
      }
      switch (result.tag) {
        case 'GameUpdate':
          void decodeAndApply(String(result.contents))
          return
        case 'GameMessage':
          pendingRows = [
            ...pendingRows,
            { tag: 'LogRowLegacy', contents: [String(result.contents), null] },
          ]
          return
        case 'GameWatcherCount':
          watcherCount.value = Number(result.contents) || 0
          return
        case 'GameError':
          if (!spectate) error.value = String(result.contents)
          return
        case 'RoomClosed':
          closed.value = true
          return
        default:
          /* GameUI / GameAudio / tarot / achievements are the classic view's
           * effects. The diorama replaces them (C14) rather than stacking a
           * second confetti on top, so they are intentionally not handled. */
          return
      }
    },
  })

  function answer(choice: number): void {
    /* C15: spectate is read-only. No answer, no undo, no mutation. */
    if (spectate || !plainGame || !playerId.value) return
    send(
      JSON.stringify({
        tag: 'Answer',
        contents: {
          choice,
          playerId: playerId.value,
          questionVersion: plainGame.scenarioSteps,
        },
      }),
    )
  }

  async function undoAction(): Promise<void> {
    if (spectate) return
    await Api.undoAction(gameId)
    await refetch()
  }

  function dispose(): void {
    disposed = true
    close()
    plainGame = null
    pendingRows = []
    game.value = null
  }

  onScopeDispose(dispose)
  void refetch()

  return {
    game,
    playerId,
    ready,
    error,
    closed,
    watcherCount,
    socketStatus: status as unknown as Ref<string>,
    snapshot,
    newLogRows,
    takeLogRows,
    answer,
    undoAction,
    refetch,
    dispose,
  }
}
