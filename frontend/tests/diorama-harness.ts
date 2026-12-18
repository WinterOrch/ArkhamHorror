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
/* The frozen design tokens: the diorama's colours are all color-mix() of these,
 * so without them every mix is invalid and the stage paints transparent/black.
 * The real app gets them from styles/index.css via main.ts. */
import '@/styles/tokens.css'
import { createApp, h, ref, computed, watch, type Ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { gameDecoder } from '@/arkham/types/Game'
import type { Game } from '@/arkham/types/Game'
import { setI18n } from '@/locales/i18n'
import Diorama from '@/arkham/components/2d/Diorama.vue'
import { DIORAMA_MESSAGES, resetDioramaMessages } from '@/arkham/components/2d/dioramaMessages'
import { deriveBeats, publicRoomView, roomDetailFace } from '@/arkham/components/2d/DirectorQueue'
import { boardNameFor, loadBoard, retainBoards } from '@/arkham/components/2d/roomBoards'
import type { Beat } from '@/arkham/components/2d/DirectorQueue'
import {
  sceneBudget,
  SPRITE_DECODED_BYTES,
  COMPOSITE_LAYERS_PER_ROOM,
} from '@/arkham/components/2d/sceneBudget'
import { BOARD_SCALE } from '@/arkham/components/2d/dioramaManifest'
import { boardScaleCheck } from '@/arkham/components/2d/scaleContract'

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
const bootIndex = ref(0)
const stepIndex = ref(0)
const activeBeat = ref<Beat | null>(null)
const revealedOverride = ref<boolean | null>(null)
/* S1-B dev-only calibration overlay toggle (never in a production build). */
const rulerOn = ref(false)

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
    /* F1: land on the real rules start state, not a pre-setup snapshot. The
     * Gathering starts in the Study (01111) ALREADY REVEALED, so the first
     * usable step is the first one whose entry room is revealed. A pre-setup
     * step has every room unrevealed and would open on an empty board. */
    const startIndex = decoded.replay.findIndex((g) => {
      const first = Object.values(g.locations ?? {})[0]
      return first != null && first.revealed === true
    })
    const index = startIndex >= 0 ? startIndex : 0
    game.value = decoded.replay[index] ?? null
    bootIndex.value = index
    focusRoomId.value = game.value ? (Object.keys(game.value.locations)[0] ?? null) : null
    ready.value = true
  } catch (e) {
    error.value = String(e)
    ready.value = true
  }
}

/* A render function, not a template string: the app builds against the
 * runtime-only Vue bundle (no runtime compiler), same as every shipped view. */
/* F1: a visible control panel. The console surface stays for the spec, but a
 * person opening this page can drive every state without devtools. */
function setStep(index: number): void {
  const clamped = Math.max(0, Math.min(decoded.replay.length - 1, index))
  stepIndex.value = clamped
  game.value = decoded.replay[clamped] ?? null
  revealedOverride.value = null
  focusRoomId.value = game.value ? firstRoomId(game.value) : null
}

function panBy(dx: number): void {
  panX.value = Math.max(0, panX.value + dx)
}

/* F1b: the reveal probe acts on the CURRENT FOCUS room (the room the user is
 * looking at), not blindly on Object.values(locations)[0], which need not be
 * the focused/entry room. Two clicks must genuinely toggle. */
function focusLocation(g: Game | null) {
  if (!g) return null
  const locs = Object.values(g.locations ?? {})
  return locs.find((l) => l.id === focusRoomId.value) ?? locs[0] ?? null
}

function toggleReveal(): void {
  const target = focusLocation(displayGame.value)
  if (!target) return
  revealedOverride.value = !(target.revealed === true)
}

function stepBeat(): void {
  const list = beats.value.length
    ? beats.value
    : deriveBeats(decoded.replay[0] ?? null, decoded.replay[1] ?? decoded.replay[0], [], []).beats
  beats.value = list
  const next = list[beatCursor % Math.max(1, list.length)]
  beatCursor += 1
  activeBeat.value = next ?? null
  if (next?.kind === 'PanTo' && next.target) focusRoomId.value = next.target
}
let beatCursor = 0

/* The reveal toggle is a presentation probe, not a game mutation: it clones the
 * snapshot and flips only the entry room's revealed flag. */
const displayGame = computed<Game | null>(() => {
  const base = game.value
  if (!base || revealedOverride.value === null) return base
  /* The snapshot is plain decoded wire JSON; a JSON deep clone avoids
   * structuredClone choking on Vue's reactive proxy (which silently left the
   * computed on its cached value -- the F1b no-op). */
  const copy = JSON.parse(JSON.stringify(base)) as Game
  const target = focusLocation(copy)
  if (target) target.revealed = revealedOverride.value
  return copy
})

function controlButton(label: string, onClick: () => void, id: string): ReturnType<typeof h> {
  return h('button', { type: 'button', id, onClick, class: 'harness-btn' }, label)
}

/* Boards follow the revealed rooms, exactly as the live Director does. */
watch(
  displayGame,
  (g) => {
    if (!g) return
    const wanted: string[] = []
    for (const loc of Object.values(g.locations ?? {})) {
      if (!loc.revealed) continue
      const name = boardNameFor(loc.cardCode)
      if (name) wanted.push(name)
    }
    retainBoards(wanted)
    for (const name of wanted) void loadBoard(name)
  },
  { immediate: true },
)

const app = createApp({
  setup() {
    return () =>
      h(
        'div',
        {
          id: 'harness',
          'data-ready': ready.value ? 'true' : 'false',
          'data-error': error.value || '',
        },
        [
          h('div', { class: 'harness-controls', 'data-harness-controls': true }, [
            h(
              'span',
              { class: 'harness-label' },
              `step ${stepIndex.value}/${decoded.replay.length - 1}`,
            ),
            controlButton('◀ prev step', () => setStep(stepIndex.value - 1), 'harness-prev'),
            controlButton('next step ▶', () => setStep(stepIndex.value + 1), 'harness-next'),
            controlButton('pan ◀', () => panBy(-700), 'harness-pan-left'),
            controlButton('pan ▶', () => panBy(700), 'harness-pan-right'),
            controlButton('reveal / unreveal', () => toggleReveal(), 'harness-reveal'),
            controlButton('next beat', () => stepBeat(), 'harness-beat'),
            controlButton(
              'scale ruler',
              () => {
                rulerOn.value = !rulerOn.value
              },
              'harness-ruler',
            ),
            h(
              'select',
              {
                id: 'harness-focus',
                class: 'harness-select',
                value: focusRoomId.value ?? '',
                onChange: (e: Event) => {
                  focusRoomId.value = (e.target as HTMLSelectElement).value || null
                },
              },
              Object.keys(game.value?.locations ?? {}).map((id) =>
                h('option', { value: id }, id.slice(0, 8)),
              ),
            ),
          ]),
          displayGame.value
            ? h(Diorama, {
                ref: stageRef,
                game: displayGame.value,
                focusRoomId: focusRoomId.value,
                panX: panX.value,
                panY: panY.value,
                beats: beats.value,
                activeBeat: activeBeat.value,
                viewerInvestigatorId: 'c01001',
                showRuler: rulerOn.value,
                onDetail: (detail: unknown, roomId: string) => {
                  lastDetail.value = { detail, roomId }
                },
                onFocus: (roomId: string) => {
                  focusRoomId.value = roomId
                },
              })
            : h('div', { class: 'harness-empty' }, 'loading fixtures…'),
        ],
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
      setStep: (index: number) => void
      panBy: (dx: number) => void
      toggleReveal: () => void
      stepBeat: () => void
      bootIndex: () => number
      displayedRevealed: () => boolean | null
      setUnrevealedWithEnemy: () => void
      setPan: (x: number, y: number) => void
      setFocus: (roomId: string | null) => void
      runBeats: (prevIndex: number, nextIndex: number) => Beat[]
      tokenRects: () => { id: string; x: number; y: number; width: number; height: number }[]
      fogColor: () => string
      detail: () => unknown
      clickRoom: (roomId: string) => void
      budget: () => unknown
      focusRoomId: () => string | null
      scaleMatrix: () => unknown
      worldScale: () => number
      spriteFeet: () => unknown
      calibration: () => unknown
      budgetPolicy: () => unknown
      objectMatrix: () => unknown
      objectBudget: () => unknown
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
    stepIndex.value = index
    revealedOverride.value = null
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
  setStep: (index: number) => setStep(index),
  panBy: (dx: number) => panBy(dx),
  toggleReveal: () => toggleReveal(),
  stepBeat: () => stepBeat(),
  bootIndex: () => bootIndex.value,
  displayedRevealed: () => {
    const first = Object.values(displayGame.value?.locations ?? {})[0]
    return first ? first.revealed === true : null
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
  budget: () => sceneBudget(2, 2 * SPRITE_DECODED_BYTES, COMPOSITE_LAYERS_PER_ROOM),
  focusRoomId: () => focusRoomId.value,
  /* S1-B/A13: the measured scale matrix, single-sourced from the generated
   * manifest + the contract check. */
  scaleMatrix: () =>
    Object.entries(BOARD_SCALE)
      .filter(([name]) => name.startsWith('room-'))
      .map(([name, r]) => ({ name, ...r, ...boardScaleCheck(r) })),
  /* A24: the sprite's design-space feet line + the focus room calibration. */
  spriteFeet: () => {
    const el = document.querySelector('[data-investigator-sprite]') as HTMLElement | null
    if (!el) return null
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform)
    return {
      x: m.e,
      y: m.f,
      width: el.offsetWidth,
      height: el.offsetHeight,
      feetY: m.f + el.offsetHeight,
    }
  },
  calibration: () => {
    const g = displayGame.value
    const loc =
      Object.values(g?.locations ?? {}).find((l) => l.id === focusRoomId.value) ??
      Object.values(g?.locations ?? {})[0]
    const name = loc ? boardNameFor(loc.cardCode) : null
    return name ? (BOARD_SCALE[name] ?? null) : null
  },
  worldScale: () => {
    const stage = document.querySelector('[data-diorama-stage]')
    return stage ? stage.getBoundingClientRect().width / 1400 : 0
  },
  /* The approved BUDGET-2ROOM six-layer policy, kept assertable alongside the
   * composite model S1 actually ships. */
  budgetPolicy: () => sceneBudget(2),
  /* Object-layer decoded ledger: focused room = L0 bg + object cutouts; the
   * neighbour stays a flat poster (0 decoded); atlas pinned. <= 32MB cap. */
  objectBudget: () => {
    const g = displayGame.value
    const loc =
      Object.values(g?.locations ?? {}).find((l) => l.id === focusRoomId.value) ??
      Object.values(g?.locations ?? {})[0]
    const name = loc ? boardNameFor(loc.cardCode) : null
    const rec = name ? BOARD_SCALE[name] : null
    const objs = (rec?.objectLayers ?? []).reduce(
      (s: number, o: { decodedBytes?: number }) => s + (o.decodedBytes ?? 0),
      0,
    )
    const bg = rec?.objectBgDecodedBytes ?? 0
    const focused = objs + bg
    const atlas = 3356160
    const total = focused + atlas
    return {
      focused,
      atlas,
      total,
      withinCap: total <= 32122880,
      layers: 1 + (rec?.objectLayers?.length ?? 0),
    }
  },
  /* A25 by-construction matrix: measured rendered height vs targetPx, implied
   * px/m per object, sprite/foreground match, person/object ratios (design px). */
  objectMatrix: () => {
    const a = document.querySelector('[data-object-assembly]')
    if (!a) return null
    const stage = document.querySelector('[data-diorama-stage]')
    const ws = stage ? stage.getBoundingClientRect().width / 1400 : 0
    const g = displayGame.value
    const loc =
      Object.values(g?.locations ?? {}).find((l) => l.id === focusRoomId.value) ??
      Object.values(g?.locations ?? {})[0]
    const name = loc ? boardNameFor(loc.cardCode) : null
    const rec = name ? BOARD_SCALE[name] : null
    const objs = [...a.querySelectorAll('[data-object]')].map((el) => {
      const on = el.getAttribute('data-object') ?? ''
      const def = (rec?.objectLayers ?? []).find((o: { name: string }) => o.name === on)
      const renderedHeight = el.getBoundingClientRect().height / ws
      const physicalM = def?.physicalM ?? 0
      return {
        name: on,
        band: el.getAttribute('data-band'),
        targetPx: def?.targetPx ?? 0,
        renderedHeight,
        pxPerMeter: physicalM > 0 ? renderedHeight / physicalM : 0,
        heightOk: def ? Math.abs(renderedHeight - def.targetPx) / def.targetPx <= 0.02 : false,
      }
    })
    const spritePx = 340
    const ratio = (on: string) => {
      const o = objs.find((x) => x.name === on)
      return o && o.renderedHeight > 0 ? spritePx / o.renderedHeight : 0
    }
    return {
      layerCount: Number(a.getAttribute('data-layer-count')),
      withinCap: a.getAttribute('data-within-cap') === 'true',
      objects: objs,
      spritePxPerMeter: spritePx / 1.7,
      personChair: ratio('chair'),
      personDesk: ratio('desk'),
    }
  },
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
