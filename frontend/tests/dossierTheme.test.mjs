/* WP15 unit pins: the A+ material grammar, the aging clearance contract and
 * the layer budgets are source contracts (r14 §1/§4), not vibes.
 * Matching runs on whitespace-normalized source so prettier wrapping cannot
 * break a pin. */
/* global URL */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')
const flat = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')
const dossier = flat(read('../src/styles/dossier.css'))
const tokens = read('../src/styles/tokens.css')
const components = flat(read('../src/styles/components.css'))
const collection = flat(read('../src/arkham/components/DeckBuilderCollection.vue'))
const view = flat(read('../src/arkham/views/DeckBuilder.vue'))
const en = read('../src/locales/en/deckBuilder.ts')
const zh = read('../src/locales/zh-cn/deckBuilder.ts')

const gradientCount = (block) => (block.match(/gradient\(/g) ?? []).length
const blockOf = (selector) => {
  const i = dossier.indexOf(selector)
  assert.ok(i >= 0, `missing rule ${selector}`)
  return dossier.slice(i, dossier.indexOf('}', dossier.indexOf('background-repeat', i)))
}

test('WP15 token delta: one new hex, everything else derived (r14 §2 option 2)', () => {
  assert.match(tokens, /--stamp-oxide: #8a3324;/)
  assert.match(
    tokens,
    /--paper-2: color-mix\(in srgb, var\(--parchment-card\) 55%, var\(--parchment-dim\)\);/,
  )
  assert.match(tokens, /--ink-2: color-mix\(in srgb, var\(--ink\) 82%, var\(--paper-2\)\);/)
  assert.match(tokens, /--paper-bright: var\(--parchment-bright\);/)
  /* the dossier stylesheet and the aging family carry ZERO hex literals */
  assert.equal((dossier.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).length, 0)
  const agingBlock = components.slice(components.indexOf('.brass-paper {'))
  assert.equal((agingBlock.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).length, 0)
  /* crease highlight reuses the frozen parchment-bright, never a new cream */
  assert.ok(dossier.includes('var(--paper-bright)'))
  assert.ok(!dossier.includes('var(--button-1)'), 'legacy green must not leak back')
})

test('WP15 blast radius: every dossier rule is builder-gated', () => {
  const rules = dossier
    .split('}')
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('@media') && !s.startsWith('@'))
  for (const rule of rules) {
    const selector = rule.slice(0, rule.indexOf('{'))
    assert.ok(selector.includes('html:has(.deckbuilder'), `ungated rule: ${selector.slice(0, 60)}`)
  }
})

test('WP15 aging control: three levels, clamp wins, per-user key', () => {
  assert.match(dossier, /--aging: 0\.6;/)
  assert.match(dossier, /data-aging='subtle'\]\) \{ --aging: 0\.32;/)
  assert.match(dossier, /data-aging='heavy'\]\) \{ --aging: 1;/)
  assert.match(
    dossier,
    /@media \(prefers-contrast: more\) \{ html:has\(\.deckbuilder\) \{ --aging: 0\.2 !important;/,
  )
  assert.match(
    view,
    /deckBuilder\.aging\.\$\{useUserStore\(\)\.currentUser\?\.username \?\? 'anon'\}/,
  )
  for (const key of ['subtle', 'medium', 'heavy']) {
    assert.ok(en.includes(`${key}:`) && zh.includes(`${key}:`), `aging label ${key}`)
  }
})

test('WP15 clearance contract: stain geometry lives in padding/gutters (r14 §1)', () => {
  /* coffee ring centre sits in the bottom-right gutter, never mid-text */
  assert.match(dossier, /circle 46px at calc\(100% - 30px\) calc\(100% - 26px\)/)
  /* foxing only at the left/right padding edges */
  const fox = [...dossier.matchAll(/circle \dpx at ([\d.]+)% ([\d.]+)%/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ])
  assert.ok(fox.length >= 9)
  for (const [x] of fox) assert.ok(x <= 2 || x >= 97, `foxing x=${x} intrudes on text`)
  /* under-text fields stay at their frozen alphas */
  assert.match(
    dossier,
    /var\(--ink\) calc\(var\(--aging\) \* 7%\), transparent\) calc\(58% - 1px\)/,
  )
  assert.match(
    dossier,
    /var\(--ink\) calc\(var\(--aging\) \* 7%\), transparent\) calc\(30% - 1px\)/,
  )
  assert.match(
    dossier,
    /var\(--ink\) calc\(var\(--aging\) \* 3\.5%\), transparent\) 0 1px, transparent 1px 4px/,
  )
  /* smudge stays outside the chip frame */
  assert.match(dossier, /\.sort-chip::after \{[\s\S]*?inset: -6px -8px -5px -4px;/)
  /* tape multiplies only on light paper; portrait tape stays normal */
  assert.match(dossier, /\.tile::before \{[\s\S]*?mix-blend-mode: multiply;/)
  const portraitTape = dossier.slice(
    dossier.indexOf('.portrait::before'),
    dossier.indexOf('.stat-row'),
  )
  assert.ok(!portraitTape.includes('multiply'))
})

test('WP15 layer budgets per surface (r14 §4.2)', () => {
  assert.equal(gradientCount(blockOf('.collection.brass-panel {')), 10)
  assert.equal(gradientCount(blockOf('.investigator.brass-panel {')), 7)
  assert.equal(gradientCount(blockOf('.deck.brass-panel {')), 6)
  assert.equal(gradientCount(blockOf('.picker.brass-panel {')), 3)
  assert.equal(gradientCount(blockOf('.card-overlay--brass {')), 3)
  const mobile = dossier.slice(dossier.indexOf('@media (max-width: 800px)'))
  assert.equal(
    gradientCount(
      mobile.slice(
        mobile.indexOf('.investigator.brass-panel'),
        mobile.indexOf('html:has(.deckbuilder) .tile {'),
      ),
    ),
    3,
  )
  /* tile = paper bg + tape + curl = 3; mobile drops the curl and the stack */
  assert.match(dossier, /\.tile::before \{/)
  assert.match(dossier, /\.tile::after \{/)
  assert.match(mobile, /\.tile::after \{ display: none;/)
  assert.match(mobile, /\.tile \{ background-image: none;/)
  /* static: no animation/will-change/filter anywhere in the theme */
  assert.ok(!/animation|will-change|filter:/.test(dossier))
})

test('WP15 typed index: radiogroup, eight modes, roving tabindex, marginalia', () => {
  assert.match(collection, /class="sort-index" role="radiogroup"/)
  assert.match(collection, /role="radio"/)
  assert.match(collection, /:tabindex="filters\.sort === option\.value \? 0 : -1"/)
  assert.match(collection, /function onSortKey\(e: KeyboardEvent, index: number\)/)
  assert.match(collection, /ArrowRight|ArrowLeft/)
  assert.match(collection, /class="sort-persist"/)
  assert.ok(en.includes("sortPersist: 'Saved to this account'"))
  assert.ok(zh.includes("sortPersist: '已存于本账号'"))
  /* the shared segmented keeps its body; the builder only sets the accent */
  assert.match(dossier, /--segmented-accent: var\(--stamp-oxide\);/)
})

test('WP15 red line: shared card component bodies carry no WP15 edits', () => {
  const changed = execFileSync('git', ['diff', 'HEAD', '--name-only'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)
  for (const shared of [
    'src/arkham/components/CardImage.vue',
    'src/arkham/components/CardOverlay.vue',
    'src/arkham/components/MobileCardSheet.vue',
    'src/arkham/components/CardDetailsModal.vue',
  ]) {
    assert.ok(!changed.includes(shared), `${shared} must stay byte-identical`)
  }
})
