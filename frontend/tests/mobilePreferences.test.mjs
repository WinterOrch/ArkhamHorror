import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { fileURLToPath, URL } from 'node:url'
import { createServer } from 'vite'

// Vite SSR loader (as in cardActions.test.mjs): mobilePreferences.ts imports
// touchGestures extensionless, which plain node --test cannot resolve.
const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  appType: 'custom',
  logLevel: 'silent',
  server: { middlewareMode: true, hmr: false },
})
const {
  readMobileBoardZoom,
  readMobileCardDensity,
  readMobileGestureEnabled,
  resolveInitialBoardZoom,
} = await server.ssrLoadModule('/src/arkham/mobilePreferences.ts')
const { BOARD_ZOOM_MAX, BOARD_ZOOM_MIN } = await server.ssrLoadModule('/src/arkham/touchGestures.ts')
after(() => server.close())

test('board zoom preference defaults to 1 and stays inside the slider range', () => {
  assert.equal(readMobileBoardZoom(null), 1)
  assert.equal(readMobileBoardZoom('2.5'), 2.5)
  assert.equal(readMobileBoardZoom('99'), BOARD_ZOOM_MAX)
  assert.equal(readMobileBoardZoom('0.01'), BOARD_ZOOM_MIN)
  assert.equal(readMobileBoardZoom('garbage'), 1, 'unparseable storage falls back to 1')
})

test('card density only understands compact; anything else is standard', () => {
  assert.equal(readMobileCardDensity(null), 'standard')
  assert.equal(readMobileCardDensity('compact'), 'compact')
  assert.equal(readMobileCardDensity('standard'), 'standard')
  assert.equal(readMobileCardDensity('cozy'), 'standard', 'a stale value must not gate the root class')
})

test('gesture switches are on unless explicitly turned off', () => {
  assert.equal(readMobileGestureEnabled(null), true)
  assert.equal(readMobileGestureEnabled('true'), true)
  assert.equal(readMobileGestureEnabled('false'), false)
  assert.equal(readMobileGestureEnabled('garbage'), true)
})

test('initial board zoom: the game\'s own saved zoom always wins', () => {
  assert.equal(resolveInitialBoardZoom('2', 3, true), 2)
  assert.equal(resolveInitialBoardZoom('2', 3, false), 2)
})

test('initial board zoom: the mobile default only fills in on a phone', () => {
  assert.equal(resolveInitialBoardZoom(null, 2.5, true), 2.5)
  assert.equal(resolveInitialBoardZoom(null, 2.5, false), 1, 'desktop keeps its implicit 1')
  assert.equal(resolveInitialBoardZoom(null, 99, true), BOARD_ZOOM_MAX)
  assert.equal(resolveInitialBoardZoom(null, Number.NaN, true), 1)
})