/* WP19 S1 — the live Director: game updates -> beats -> stage state.
 *
 * State is always read from the authoritative game payload; beats only drive
 * the flourish. That ordering matters: if a beat were allowed to *set* state, a
 * dropped or reordered animation could desync the board from the engine.
 *
 * Timing uses timeouts, never a free-running rAF: the render loop is
 * invalidate-driven and idle costs zero frames (work order §7.7).
 */
import { ref, computed, watch, onScopeDispose, type Ref } from 'vue'
import type { Game } from '@/arkham/types/Game'
import {
  deriveBeats,
  publicRoomView,
  selectResidentRooms,
  hasOpenInterrupt,
  type Beat,
  type BeatKind,
  type PublicRoomView,
} from '@/arkham/components/2d/DirectorQueue'
import { boardNameFor, loadBoard, retainBoards } from '@/arkham/components/2d/roomBoards'
import { BOARD_WIDTH, BOARD_HEIGHT } from '@/arkham/components/2d/sceneBudget'
import type { LogRow } from '@/arkham/types/GameLog'

/* Presentation durations (ms). RevealFlip is the work order's 240ms back->face
 * exchange; the rest are prototype pacing, all short enough that a burst of
 * beats still settles inside a second. */
export const BEAT_DURATION: Record<BeatKind, number> = {
  PanTo: 420,
  DoorGlow: 300,
  RoomRevealed: 240,
  CluePips: 220,
  InvestigatePose: 300,
  ChaosTokenFly: 620,
  SkillResultBadge: 420,
  ClueTransfer: 420,
  FastWindowHalo: 320,
  PhaseBanner: 500,
  EnemySpawn: 360,
  EnemyMove: 420,
  EngageTether: 320,
  Resync: 0,
  Rollback: 0,
}

export interface RoomPlacement {
  x: number
  y: number
}

/* Prototype layout: a BFS strip from the entry room, one board per slot. Real
 * connection geometry (and the derived door_mask) is S4; nothing here reads
 * revealedConnectedMatchers, only the published `connections`. */
export function roomLayout(rooms: readonly PublicRoomView[]): Map<string, RoomPlacement> {
  const placement = new Map<string, RoomPlacement>()
  if (rooms.length === 0) return placement
  const byId = new Map(rooms.map((r) => [r.id, r]))
  const queue: string[] = [rooms[0].id]
  const seen = new Set<string>(queue)
  let slot = 0
  while (queue.length) {
    const id = queue.shift() as string
    placement.set(id, { x: slot * BOARD_WIDTH, y: 0 })
    slot += 1
    const room = byId.get(id)
    for (const next of room?.connections ?? []) {
      if (!seen.has(next) && byId.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  /* Any room the published geometry did not reach still gets a slot, so it can
   * never be silently dropped from the board. */
  for (const room of rooms) {
    if (!placement.has(room.id)) {
      placement.set(room.id, { x: slot * BOARD_WIDTH, y: 0 })
      slot += 1
    }
  }
  return placement
}

export interface DioramaDirector {
  rooms: Ref<PublicRoomView[]>
  resident: Ref<PublicRoomView[]>
  focusRoomId: Ref<string | null>
  layout: Ref<Map<string, RoomPlacement>>
  panX: Ref<number>
  panY: Ref<number>
  activeBeat: Ref<Beat | null>
  beatLog: Ref<Beat[]>
  interruptOpen: Ref<boolean>
  worldWidth: Ref<number>
  setFocus: (roomId: string) => void
  dispose: () => void
}

export function useDioramaDirector(
  game: Ref<Game | null>,
  viewerInvestigatorId: Ref<string | null>,
  takeLogRows: () => LogRow[],
): DioramaDirector {
  const focusRoomId = ref<string | null>(null)
  const activeBeat = ref<Beat | null>(null)
  const beatLog = ref<Beat[]>([])
  const panX = ref(0)
  const panY = ref(0)
  let lastSeq = -1
  let previous: Game | null = null
  /* C13①: beats held back while an interrupt is open come back on the next
   * transition, so a clue transfer is never animated mid-test. */
  let pending: Beat[] = []
  let timer: ReturnType<typeof setTimeout> | null = null
  let queue: Beat[] = []
  let disposed = false

  const rooms = computed<PublicRoomView[]>(() => {
    const g = game.value
    if (!g) return []
    return Object.values(g.locations ?? {}).map(publicRoomView)
  })

  const layout = computed(() => roomLayout(rooms.value))

  const resident = computed(() => selectResidentRooms(rooms.value, focusRoomId.value, 2))

  const worldWidth = computed(() => Math.max(BOARD_WIDTH, layout.value.size * BOARD_WIDTH))

  const interruptOpen = computed(() => (game.value ? hasOpenInterrupt(game.value) : false))

  function panToFocus(): void {
    const id = focusRoomId.value
    if (!id) return
    const spot = layout.value.get(id)
    if (!spot) return
    panX.value = spot.x
    panY.value = spot.y
  }

  /* Boards follow residency, and only revealed rooms ever load one (A1). The
   * incoming board is requested as soon as the pan starts so the decode -- off
   * the main thread -- finishes before the pan lands: no pop-in. */
  function syncBoards(): void {
    const wanted: string[] = []
    for (const room of resident.value) {
      if (!room.revealed) continue
      const name = boardNameFor(room.cardCode)
      if (name) wanted.push(name)
    }
    retainBoards(wanted)
    for (const name of wanted) void loadBoard(name)
  }

  function playNext(): void {
    if (disposed) return
    const beat = queue.shift()
    if (!beat) {
      activeBeat.value = null
      return
    }
    activeBeat.value = beat
    beatLog.value = [...beatLog.value, beat]
    if (beat.kind === 'PanTo' && beat.target) {
      focusRoomId.value = beat.target
      panToFocus()
      syncBoards()
    }
    const duration = BEAT_DURATION[beat.kind] ?? 0
    if (duration <= 0) {
      playNext()
      return
    }
    timer = setTimeout(() => {
      timer = null
      playNext()
    }, duration)
  }

  function setFocus(roomId: string): void {
    focusRoomId.value = roomId
    panToFocus()
    syncBoards()
  }

  watch(
    game,
    (next) => {
      if (!next || disposed) return
      const rows = takeLogRows()
      const result = deriveBeats(previous, next, [], rows, {
        mode: 'live',
        lastSeq,
        pending,
        viewerInvestigatorId: viewerInvestigatorId.value,
      })
      previous = next
      lastSeq = result.lastSeq
      pending = [...result.pending]
      /* A rollback or resync cancels whatever was still pending: the engine has
       * already told us the history we were animating is gone (C10/C5). */
      if (result.beats.some((b) => b.kind === 'Rollback' || b.kind === 'Resync')) {
        queue = []
        pending = []
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
        activeBeat.value = null
      }
      if (result.beats.length) {
        queue = [...queue, ...result.beats]
        if (!activeBeat.value) playNext()
      }
      /* Follow the viewer's seat when the engine moves them and no PanTo beat
       * said otherwise -- the board must never strand the player off-screen. */
      const viewer = viewerInvestigatorId.value
      const seat = viewer
        ? Object.values(next.investigators ?? {}).find((i) => i.id === viewer)
        : null
      const seatRoom = seat?.placement?.tag === 'AtLocation' ? seat.placement.contents : null
      if (seatRoom && seatRoom !== focusRoomId.value && !queue.some((b) => b.kind === 'PanTo')) {
        setFocus(seatRoom)
      } else if (!focusRoomId.value && rooms.value.length) {
        setFocus(rooms.value[0].id)
      }
      syncBoards()
    },
    { immediate: true },
  )

  function dispose(): void {
    disposed = true
    if (timer) clearTimeout(timer)
    timer = null
    queue = []
    activeBeat.value = null
    retainBoards([])
  }

  onScopeDispose(dispose)

  return {
    rooms,
    resident,
    focusRoomId,
    layout,
    panX,
    panY,
    activeBeat,
    beatLog,
    interruptOpen,
    worldWidth,
    setFocus,
    dispose,
  }
}

export { BOARD_WIDTH, BOARD_HEIGHT }
