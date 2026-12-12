/* WP6 (r6 §4.4) game-surface contract: every new CardOverlay prop defaults to
 * the current game behaviour, and the legacy art rules survive byte-for-byte
 * inside the scoped style block. The brass/interactive overrides must stay
 * scoped to their modifier classes so the game (and every other mount) keeps
 * pointer-events:none, the light-grey body and the 0.5s fadeIn until P3. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const src = readFileSync(
  new URL('../src/arkham/components/CardOverlay.vue', import.meta.url),
  'utf8',
)

test('prop defaults equal the current game behaviour', () => {
  const m = src.match(/withDefaults\(\s*defineProps<\{[\s\S]*?\}>\(\),\s*\{([^}]*)\}/)
  assert.ok(m, 'withDefaults block present')
  const defaults = m[1]
  assert.match(defaults, /surface:\s*'game'/)
  assert.match(defaults, /readingPanel:\s*'legacy'/)
  assert.match(defaults, /interactive:\s*false/)
  assert.match(defaults, /touchReleaseHides:\s*false/)
})

test('legacy art rules are preserved verbatim', () => {
  for (const rule of [
    'pointer-events: none;',
    'animation: fadeIn 0.5s;',
    'background-color: rgba(212, 212, 212, 0.96);',
    'font-family: Arial;',
    'border-radius: 12px;',
  ]) {
    assert.ok(src.includes(rule), `legacy rule missing: ${rule}`)
  }
})

test('interactive and brass overrides are scoped to modifier classes', () => {
  assert.ok(src.includes('.card-overlay--interactive {\n  pointer-events: auto;\n}'))
  assert.ok(src.includes('.card-overlay--brass {'))
  /* the base .card-overlay rule itself must not gain pointer-events:auto */
  const base = src.match(/\.card-overlay \{[\s\S]*?\n\}/)[0]
  assert.ok(base.includes('pointer-events: none;'))
  assert.ok(!base.includes('pointer-events: auto;'))
  /* legacy panel markup stays the v-else branch of the brass panel */
  assert.ok(src.includes('v-else-if="dbCardData"'))
})

test('builder is the only mount opting into the new props', () => {
  const mounts = [
    'src/arkham/views/DeckBuilder.vue',
    'src/arkham/views/Game.vue',
    'src/arkham/views/ReplayGame.vue',
    'src/arkham/views/CardBuilder.vue',
    'src/arkham/views/CardMarketplace.vue',
    'src/arkham/views/MyListings.vue',
    'src/arkham/views/MarketplaceSet.vue',
    'src/arkham/views/SharedSet.vue',
    'src/views/AdminSubmissions.vue',
  ]
  for (const rel of mounts) {
    let text
    try {
      text = readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')
    } catch {
      continue /* mount path moved; the smoke suite covers live surfaces */
    }
    const tag = text.match(/<CardOverlay[^>]*>/)?.[0] ?? ''
    if (rel.endsWith('DeckBuilder.vue')) {
      assert.match(tag, /surface="builder"/)
      assert.match(tag, /reading-panel="brass"/)
      assert.match(tag, /interactive/)
      assert.match(tag, /touch-release-hides/)
    } else {
      assert.ok(
        !/surface=|reading-panel=|interactive|touch-release-hides/.test(tag),
        `${rel} opts in`,
      )
    }
  }
})
