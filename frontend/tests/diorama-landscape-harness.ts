/* WP25-6 dev/test-only harness — landscape shell orientation gate + hand drawer
 * fan + comic cut-in. Mounts LandscapeShell (portrait gate), a presentational
 * HandDrawer (sample CardDefs + engine Playable whitelist) and ComicCutIn
 * (seq-gated). No live backend required for the gate / fan / cut-in anchors.
 */
import { createApp, h, ref } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import { createI18n } from 'vue-i18n'
import { setI18n } from '@/locales/i18n'
import LandscapeShell from '@/arkham/components/3d/LandscapeShell.vue'
import HandDrawer from '@/arkham/components/3d/HandDrawer.vue'
import ComicCutIn from '@/arkham/components/3d/ComicCutIn.vue'
import type { CardDef } from '@/arkham/types/CardDef'
import type { CutIn } from '@/arkham/components/3d/cutInContract'
import { installDioramaMessages } from '@/arkham/components/2d/dioramaMessages'
import { adjudicatePlay } from '@/arkham/components/3d/raycastPlay'
import '@/styles/tokens.css'
import { ROOM_BY_KEY } from '@/arkham/components/3d/houseLayout'
import type { PaperDoll } from '@/arkham/components/3d/PaperDoll3D'
import {
  STAGING,
  insertLitaStagingDoll,
  litaStagingInfo,
  setStagingBg,
} from './diorama-staging-lita'

const i18n = createI18n({ legacy: false, locale: 'zh-cn', fallbackLocale: 'en', messages: {} })
setI18n(i18n)
installDioramaMessages()
const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
})

function sampleDef(code: string): CardDef {
  return {
    cardCode: code,
    art: code.replace(/^c/, ''),
    cardType: 'AssetType',
    name: { title: code, subtitle: '' },
  } as unknown as CardDef
}

const handCards = [sampleDef('c01001'), sampleDef('c01002'), sampleDef('c01003')]
const playableIds = ['01002'] /* engine Playable whitelist: only the middle card */

/* WP25-8 addendum GAMEFIX: a PublicGame fixture so the shell-level
 * ndc->resolvedTarget->choiceIndexForTarget->answer path is verifiable without a
 * live backend. study+hallway revealed; attic unrevealed BUT holds a spawned
 * enemy (enemy target via the spawned union); parlor unrevealed, no enemy
 * (null + bounce). The engine question publishes TARGET_LABEL choices indexed
 * by room cardCode. */
const fixtureGame = {
  scenarioSteps: 5,
  locations: {
    s: { id: 's', cardCode: '01111', label: 'Study', revealed: true }, // study revealed
    h: { id: 'h', cardCode: '01112', label: 'Hallway', revealed: true }, // hallway revealed
    a: { id: 'a', cardCode: '01113', label: 'Attic', revealed: false }, // attic unrevealed + spawned enemy
    p: { id: 'p', cardCode: '01115', label: 'Parlor', revealed: false }, // parlor unrevealed, no enemy
  },
  investigators: {
    inv1: {
      id: 'inv1',
      playerId: 'p1',
      /* publicInvestigatorView (DirectorQueue, zero-change) reads name.title —
       * a complete investigator shape keeps the BeatPresenter watch from throwing
       * and aborting the reactive flush (which froze the building locations prop). */
      name: { title: 'Roland Banks', subtitle: '' },
      placement: { tag: 'AtLocation', contents: 's' },
      tokens: {},
      hand: [
        { tag: 'PlayerCard', contents: { cardCode: '01002' } },
        { tag: 'PlayerCard', contents: { cardCode: '01001' } },
      ],
    },
  },
  enemies: {
    e1: {
      id: 'e1',
      cardCode: '01003',
      placement: { tag: 'AtLocation', contents: 'a' },
      flipped: false,
      engagedInvestigators: [],
      healthDamage: 0,
      sanityDamage: 0,
      exhausted: false,
    },
  },
  question: {
    p1: {
      tag: 'ChooseOne',
      cardCodes: ['01002'],
      choices: [
        { tag: 'TargetLabel', target: { tag: 'LocationTarget', contents: '01111' } }, // idx0 study
        { tag: 'TargetLabel', target: { tag: 'LocationTarget', contents: '01112' } }, // idx1 hallway
        { tag: 'TargetLabel', target: { tag: 'LocationTarget', contents: '01113' } }, // idx2 attic enemy
      ],
    },
  },
}
const cutIns: CutIn[] = [
  { seq: 3, trigger: 'result-beat' },
  { seq: 5, trigger: 'own-play' },
]
const currentSeq = ref(4)
const shellRef = ref<InstanceType<typeof LandscapeShell> | null>(null)
const plays: { cardCode: string; ndc: { x: number; y: number } }[] = []
const longPresses: { cardCode: string; face: string }[] = []

const app = createApp({
  setup() {
    return () =>
      h('div', { style: 'position:relative;width:100vw;height:100vh' }, [
        h(LandscapeShell, { ref: shellRef, gameId: 'harness-test', spectate: false }),
        h('div', { style: 'position:absolute;inset:0;z-index:10', 'data-hand-mount': '' }, [
          h(HandDrawer, {
            cards: handCards,
            playableIds,
            stageWidth: 844,
            baseY: 330,
            onPlay: (code: string, ndc: { x: number; y: number }) =>
              plays.push({ cardCode: code, ndc }),
            onLongpress: (code: string, face: 'back') => longPresses.push({ cardCode: code, face }),
          }),
        ]),
        h(ComicCutIn, { cutIns, currentSeq: currentSeq.value, label: 'Result' }),
      ])
  },
})
app.use(createPinia())
app.use(router)
app.use(i18n)
app.mount('#app')

/* TEST-ONLY (SC-14①): ?staging=lita-lane inserts the pinned lita PaperDoll at the
 * study seat for the landscape-composition re-shoot. Production unchanged. */
let stagingDoll: PaperDoll | null = null
async function bootStaging(): Promise<void> {
  if (STAGING !== 'lita-lane') return
  let engine = null
  for (let i = 0; i < 600; i++) {
    engine = shellRef.value?.stagingScene() ?? null
    if (engine) break
    await new Promise((r) => setTimeout(r, 50))
  }
  if (!engine) return
  const study = ROOM_BY_KEY['study']
  stagingDoll = await insertLitaStagingDoll({
    scene: engine.scene,
    registerTexture: (t) => engine.registerTexture(t),
    position: [study.cx - 0.6, study.floorY, 0.7],
  })
  engine.invalidate()
}
void bootStaging()

function q(sel: string): HTMLElement | null {
  return document.querySelector(sel)
}

window.__dioramaLandscape = {
  ready: () => true,
  error: () => null,
  orientation: () => q('[data-landscape-shell]')?.getAttribute('data-orientation') ?? null,
  mountScene: () => !!q('[data-scene-stage]'),
  rotatePromptPresent: () => !!q('[data-rotate-prompt]'),
  sceneStagePresent: () => !!q('[data-scene-stage]'),
  handCardCount: () => document.querySelectorAll('[data-hand-drawer] [data-card-code]').length,
  handPlayableCodes: () =>
    [...document.querySelectorAll('[data-hand-drawer] [data-card-code]')]
      .filter((el) => el.getAttribute('data-playable') === 'true')
      .map((el) => el.getAttribute('data-card-code')),
  handCardRects: () =>
    [...document.querySelectorAll('[data-hand-drawer] [data-card-code]')].map((el) => {
      const r = el.getBoundingClientRect()
      return { code: el.getAttribute('data-card-code'), x: r.x, y: r.y, w: r.width, h: r.height }
    }),
  cutInActiveSeq: () => q('[data-comic-cutin]')?.getAttribute('data-cutin-seq') ?? null,
  setSeq: (n: number) => {
    currentSeq.value = n
  },
  plays: () => plays,
  longPresses: () => longPresses,
  touchTargetMin: () => {
    const rects = [...document.querySelectorAll('[data-hand-drawer] [data-card-code]')].map(
      (el) => el.getBoundingClientRect().width,
    )
    return rects.length ? Math.min(...rects) : 0
  },
  stageRect: () => {
    const r = q('[data-hand-drawer]')?.getBoundingClientRect()
    return r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null
  },
  adjudicate: (code: string) => adjudicatePlay(code.replace(/^c/, ''), ['01002']),
  sceneMode: () => q('[data-scene-stage]')?.getAttribute('data-scene-mode') ?? null,
  resolvedTarget: () => shellRef.value?.resolvedTarget() ?? null,
  raycastAt: (ndc: { x: number; y: number }) => shellRef.value?.raycastAt(ndc) ?? null,
  playAt: (code: string, ndc: { x: number; y: number }) => shellRef.value?.playAt(code, ndc),
  setFixture: () => shellRef.value?.setGame(fixtureGame, 'p1'),
  focusRoom: (room: string) => shellRef.value?.focusRoom(room),
  states: () => shellRef.value?.states() ?? null,
  raycastHits: (ndc: { x: number; y: number }) => shellRef.value?.raycastHits(ndc) ?? [],
  lastAnswerChoice: () => shellRef.value?.lastAnswerChoice() ?? null,
  bouncingCard: () => shellRef.value?.bouncingCard() ?? null,
  stagingMode: () => STAGING,
  litaStagingInfo: () => litaStagingInfo(),
  stagingDollHeightM: () => stagingDoll?.heightM ?? 0,
  setStagingBg: (hex: string) => setStagingBg(shellRef.value?.stagingScene() ?? null, hex),
}

declare global {
  interface Window {
    __dioramaLandscape?: Record<string, (...a: never[]) => unknown>
  }
}
