/* WP10 items 2/3/5: the upstream-gap supplement layer, the portrait alias it
 * feeds, and StatPip's official-symbol + em-dash contract. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath, URL } from 'node:url'
import { createServer } from 'vite'
import { createPinia, setActivePinia } from 'pinia'

let server
let supplements
let cardImages

test.before(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    appType: 'custom',
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false },
  })
  setActivePinia(createPinia())
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  supplements = await server.ssrLoadModule('/src/arkham/deckDataSupplements.ts')
  cardImages = await server.ssrLoadModule('/src/arkham/cardImages.ts')
})
test.after(async () => {
  await server?.close()
})

test('gap verdicts: bonded faces and printed-unbuildable records are not buildable', () => {
  for (const code of ['10016a', '10016b', '11068b', '04244', '05046', '10661']) {
    assert.equal(supplements.isBuildableInvestigator(code), false, code)
    assert.equal(supplements.hasDeckDataGap(code), true, code)
  }
  assert.equal(supplements.isBuildableInvestigator('02001'), true)
  assert.equal(supplements.hasDeckDataGap('c02001'), false)
  assert.equal(supplements.deckDataGap('11068b').kind, 'unbuildable')
})

test('portrait alias: Hank bonded faces borrow 10015; others keep their own code', () => {
  assert.equal(supplements.portraitAlias('10016a'), '10015')
  assert.equal(supplements.portraitAlias('c10016b'), '10015')
  assert.equal(supplements.portraitAlias('02001'), null)
  assert.match(cardImages.portraitImage('10016a'), /portraits\/10015\.jpg$/)
  assert.match(cardImages.portraitImage('10016b'), /portraits\/10015\.jpg$/)
  assert.match(cardImages.portraitImage('02001'), /portraits\/02001\.jpg$/)
})

test('StatPip uses the official symbol channel, never a self-drawn path', () => {
  const src = readFileSync(new URL('../src/arkham/components/StatPip.vue', import.meta.url), 'utf8')
  assert.ok(!src.includes('glyphPaths'), 'self-drawn glyph paths retired')
  assert.ok(!src.includes('HEART_PATH') && !src.includes('BRAIN_PATH'))
  /* the same icon classes the game surface uses (SkillTest/Investigator) */
  assert.ok(src.includes('`${kind}-icon`'), 'official skill icon class')
  /* official png icons for the vitals, as a mask so the ink stays parchment */
  assert.ok(src.includes('icons/health-icon.png'))
  assert.ok(src.includes('icons/horror-icon.png'))
  assert.ok(src.includes('maskImage'))
  /* WP2 carrier untouched */
  assert.ok(src.includes('background: var(--parchment-card);'))
  assert.ok(src.includes('min-width: 40px;'))
  assert.ok(src.includes('padding: 3px 8px;'))
})

test('StatPip defends a missing value with an em dash, never "undefined"', () => {
  const src = readFileSync(new URL('../src/arkham/components/StatPip.vue', import.meta.url), 'utf8')
  assert.ok(src.includes('value?: number | null'), 'value is optional')
  assert.match(src, /Number\.isFinite\(props\.value\) \? String\(props\.value\) : '—'/)
  assert.ok(src.includes(':aria-label="`${label} ${display}`"'))
  assert.ok(src.includes(':title="`${label} ${display}`"'))
  assert.ok(!src.includes('${value}'), 'no raw value interpolation left')
})
