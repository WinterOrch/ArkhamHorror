/* WP19 S0 — dev/test-only harness for the diorama.
 *
 * S0 registers no route, so the components are exercised here instead: vite's
 * dev server serves this page, it mounts Diorama with the REAL decoded wire
 * fixtures, and it exposes a small control surface for the Playwright spec
 * (fog pixel gate, idle-rAF anchor, DPR cap, disclosure DOM).
 *
 * This file is not part of the production build (vite build's only input is
 * index.html), so S0 changes no shipped bundle.
 */
import { createApp, h, ref, type Ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { gameDecoder } from '@/arkham/types/Game'
import type { Game } from '@/arkham/types/Game'
import { setI18n } from '@/locales/i18n'
import Diorama from '@/arkham/components/2d/Diorama.vue'
import { DIORAMA_MESSAGES, resetDioramaMessages } from '@/arkham/components/2d/dioramaMessages'
import { deriveBeats, publicRoomView, roomDetailFace } from '@/arkham/components/2d/DirectorQueue'
import type { Beat } from '@/arkham/components/2d/DirectorQueue'
import { sceneBudget } from '@/arkham/components/2d/sceneBudget'

interface RawFixtures {
  provenance: Record<string, unknown>
  replay: { replayStep: number; totalSteps: number; game: unknown }[]
  undo: { before: unknown; after: unknown }
}

const game = ref<Game | null>(null)
const focusRoomId = ref<string | null>(null)
const panX = ref(0)
const panY = ref(0)
const beats = ref<Beat[]>([])
const lastDetail = ref<unknown>(null)
const ready = ref(false)
const error = ref<string | null>(null)

let stageRef: Ref<InstanceType<typeof Diorama> | null> = ref(null)

const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  legacy: false,
  messages: DIORAMA_MESSAGES,
})
setI18n(i18n)
resetDioramaMessages()

async function loadFixtures(): Promise<RawFixtures> {
  const res = await fetch('/tests/fixtures/diorama/gathering-replay.json')
  return (await res.json()) as RawFixtures
}

const decoded: { replay: Game[]; undo: { before: Game; after: Game } } = {
  replay: [],
  undo: { before: null as unknown as Game, after: null as unknown as Game },
}

async function boot(): Promise<void> {
  try {
    const raw = await loadFixtures()
    for (const s of raw.replay) decoded.replay.push(await gameDecoder.decodePromise(s.game))
    decoded.undo.before = await gameDecoder.decodePromise(raw.undo.before)
    decoded.undo.after = await gameDecoder.decodePromise(raw.undo.after)
    /* The in-play snapshot whose room is still unrevealed, and the one after. */
    game.value = decoded.replay.find((g) => Object.keys(g.locations).length > 0) ?? null
    focusRoomId.value = game.value ? (Object.keys(game.value.locations)[0] ?? null) : null
    ready.value = true
  } catch (e) {
    error.value = String(e)
    ready.value = true
  }
}

/* A render function, not a template string: the app builds against the
 * runtime-only Vue bundle (no runtime compiler), same as every shipped view. */
const app = createApp({
  setup() {
    return () =>
      h(
        'div',
        { id: 'harness', 'data-ready': ready.value ? 'true' : 'false', 'data-error': error.value || '' },
        game.value
          ? [
              h(Diorama, {
                ref: stageRef,
                game: game.value,
                focusRoomId: focusRoomId.value,
                panX: panX.value,
                panY: panY.value,
                beats: beats.value,
                viewerInvestigatorId: 'c01001',
                onDetail: (detail: unknown, roomId: string) => {
                  lastDetail.value = { detail, roomId }
                },
              }),
            ]
          : [],
      )
  },
})
app.use(i18n)
app.mount('#app')

void boot()

/* The control surface the spec drives. Everything is read-only apart from the
 * explicit setters, so a test cannot accidentally mutate a fixture. */
declare global {
  interface Window {
    __diorama: {
      ready: () => boolean
      error: () => string | null
      setGame: (index: number) => void
      setUnrevealedWithEnemy: () => void
      setPan: (x: number, y: number) => void
      setFocus: (roomId: string | null) => void
      runBeats: (prevIndex: number, nextIndex: number) => Beat[]
      tokenRects: () => { id: string; x: number; y: number; width: number; height: number }[]
      fogColor: () => string
      detail: () => unknown
      clickRoom: (roomId: string) => void
      budget: () => unknown
      roomIds: () => string[]
      canvasSize: () => { width: number; height: number; cssWidth: number; cssHeight: number }
      invalidate: () => void
    }
  }
}

function firstRoomId(g: Game): string | null {
  return Object.keys(g.locations ?? {})[0] ?? null
}

window.__diorama = {
  ready: () => ready.value,
  error: () => error.value,
  setGame: (index: number) => {
    game.value = decoded.replay[index] ?? null
    focusRoomId.value = game.value ? firstRoomId(game.value) : null
  },
  /* An unrevealed room with a published enemy inside it: the token is drawn on
   * the canvas and must be completely hidden by the fog (the pixel gate). */
  setUnrevealedWithEnemy: () => {
    const base = decoded.replay.find((g) => Object.keys(g.locations).length > 0)
    if (!base) return
    const copy = structuredClone(base) as Game
    const roomId = firstRoomId(copy) as string
    const loc = copy.locations[roomId]
    loc.revealed = false
    loc.tokens = {}
    loc.modifiedShroud = null
    loc.printedShroud = null
    copy.enemies = {
      'enemy-probe-1': {
        id: 'enemy-probe-1',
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
        assignedDamage: 0,
        tokens: {},
        exhausted: false,
        engagedInvestigators: [],
        treacheries: [],
        assets: [],
        skills: [],
        events: [],
        stories: [],
        scarletKeys: [],
        asSelfLocation: null,
        sealedChaosTokens: [],
        placement: { tag: 'AtLocation', contents: roomId },
        keys: [],
        modifiers: [],
        meta: null,
        flipped: false,
        cardsUnderneath: [],
        referenceCards: [],
      },
    }
    game.value = copy
    focusRoomId.value = roomId
  },
  setPan: (x: number, y: number) => {
    panX.value = x
    panY.value = y
  },
  setFocus: (roomId: string | null) => {
    focusRoomId.value = roomId
  },
  runBeats: (prevIndex: number, nextIndex: number) => {
    const prev = decoded.replay[prevIndex] ?? null
    const next = decoded.replay[nextIndex]
    if (!next) return []
    const res = deriveBeats(prev, next, [], [])
    beats.value = res.beats
    return res.beats
  },
  tokenRects: () => stageRef.value?.tokenRects() ?? [],
  fogColor: () => {
    const path = document.querySelector('[data-fog] path')
    if (!path) return ''
    return getComputedStyle(path).fill
  },
  detail: () => lastDetail.value,
  clickRoom: (roomId: string) => {
    const el = document.querySelector(`[data-room-id="${roomId}"]`)
    if (el instanceof HTMLElement) el.click()
  },
  budget: () => sceneBudget(2),
  roomIds: () => (game.value ? Object.keys(game.value.locations ?? {}) : []),
  canvasSize: () => {
    const c = document.querySelector<HTMLCanvasElement>('[data-token-overlay]')
    if (!c) return { width: 0, height: 0, cssWidth: 0, cssHeight: 0 }
    return { width: c.width, height: c.height, cssWidth: c.clientWidth, cssHeight: c.clientHeight }
  },
  invalidate: () => stageRef.value?.invalidate(),
}

/* Re-exported for the spec's convenience: the disclosure projections. */
export { publicRoomView, roomDetailFace }