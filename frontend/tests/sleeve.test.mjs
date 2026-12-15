/* WP16 sleeve VC pins: deterministic code-seeded randomness (same algorithm as
 * the approved compare sheet), roman levels, and the visual single-source
 * parameters (light chain / 24px tape / cut!=weld / crease lines / pen label /
 * clearance / zero new hex / frozen-serif fallback in the hand stack). */
/* global URL */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')
const flat = (s) => s.replace(/\s+/g, ' ')

/* independent re-implementation of the compare sheet's JS (single source) */
function cmpSeed(code) {
  let h = 2166136261
  for (const c of code) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
function cmpRng(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const cmpR = (r, a, b) => a + r() * (b - a)
function cmpParams(code, name) {
  const r = cmpRng(cmpSeed(code))
  const ta = cmpR(r, -4, 4).toFixed(1)
  const tx = cmpR(r, 12, 30).toFixed(0)
  const ty = cmpR(r, -8, -2).toFixed(0)
  const tw = cmpR(r, 45, 70).toFixed(0)
  const ta2 = cmpR(r, -12, 12).toFixed(1)
  const tx2 = cmpR(r, 26, 64).toFixed(0)
  const tw2 = cmpR(r, 44, 64).toFixed(0)
  const lr = cmpR(r, -4, 4).toFixed(1)
  const lo = cmpR(r, -8, 8).toFixed(0)
  const ly = cmpR(r, 10, 18).toFixed(0)
  const flap = r() > 0.5 ? 'fr' : 'fl'
  const show2 = r() > 0.45
  const ty2 = show2 ? cmpR(r, 28, 50).toFixed(0) : null
  const chars = [...name].map(() => ({
    cr: `${cmpR(r, -4, 4).toFixed(1)}deg`,
    cy: `${cmpR(r, -1, 1).toFixed(1)}px`,
  }))
  return { ta, tx, ty, tw, ta2, tx2, tw2, ty2, lr, lo, ly, flap, show2, chars }
}

test('WP16: sleeve params are code-seeded deterministic and match the compare sheet', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { sleeveParams, romanLevel, seedOf, mulberry32 } =
      await server.ssrLoadModule('/src/arkham/sleeve.ts')
    for (const [code, name] of [
      ['01016', '.45自动手枪'],
      ['01022', '证据！'],
      ['01023', 'Dodge'],
      ['90001', 'A Very Long Card Name That Wraps On Mobile'],
    ]) {
      const a = sleeveParams(code, name)
      const b = sleeveParams(code, name)
      assert.deepEqual(a, b, 'same code+name must render identically twice')
      const c = cmpParams(code, name)
      assert.equal(a.ta, `${c.ta}deg`)
      assert.equal(a.tx, `${c.tx}%`)
      assert.equal(a.ty, `${c.ty}px`)
      assert.equal(a.tw, `${c.tw}%`)
      assert.equal(a.lr, `${c.lr}deg`)
      assert.equal(a.lo, `${c.lo}px`)
      assert.equal(a.ly, `${c.ly}px`)
      assert.equal(a.flap, c.flap)
      assert.equal(a.tape2 === null, !c.show2)
      if (a.tape2) {
        assert.equal(a.tape2.ta, `${c.ta2}deg`)
        assert.equal(a.tape2.tx, `${c.tx2}%`)
        assert.equal(a.tape2.ty, `${c.ty2}%`)
        assert.equal(a.tape2.tw, `${c.tw2}px`)
      }
      assert.deepEqual(a.chars, c.chars)
      assert.equal(a.chars.length, [...name].length)
      /* ranges from the single source */
      const tw = parseFloat(a.tw)
      assert.ok(tw >= 45 && tw <= 70)
      const tx = parseFloat(a.tx)
      assert.ok(tx >= 12 && tx <= 30)
      const ty = parseFloat(a.ty)
      assert.ok(ty >= -8 && ty <= -2)
      const ly = parseFloat(a.ly)
      assert.ok(ly >= 10 && ly <= 18)
    }
    assert.notDeepEqual(sleeveParams('01016', 'x'), sleeveParams('01017', 'x'))
    assert.equal(seedOf('01016'), cmpSeed('01016'))
    const r1 = mulberry32(123)
    const r2 = cmpRng(123)
    for (let i = 0; i < 8; i++) assert.equal(r1(), r2())
    /* roman: 0=nulla, 1-5=I-V, XP>5 extends */
    assert.equal(romanLevel(0), 'N')
    assert.equal(romanLevel(1), 'I')
    assert.equal(romanLevel(5), 'V')
    assert.equal(romanLevel(6), 'VI')
    assert.equal(romanLevel(10), 'X')
    assert.equal(romanLevel(14), 'XIV')
    const { labelUnits } = await server.ssrLoadModule('/src/arkham/sleeve.ts')
    assert.equal(labelUnits('巡警'), 5)
    assert.equal(labelUnits('.45 Automatic'), 9.5)
  } finally {
    await server.close()
  }
})

test('WP16: sleeve.css holds the single-source geometry, zero hex, frozen fallback', () => {
  const css = flat(read('../src/styles/sleeve.css'))
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'zero new hex')
  /* every rule builder-gated */
  const rules = css.match(/html\.dk-scope[^{]*\{/g) ?? []
  assert.ok(rules.length > 20)
  /* bag padding pinned: 14 top / 6 sides / 10 bottom */
  assert.match(
    css,
    /\.sleeve \{ position: relative; container-type: inline-size; padding: 14px 6px 10px;/,
  )
  /* tape 24px, seeded vars */
  assert.match(css, /\.sleeve--decor \.sleeve-tape \{ position: absolute; height: 24px;/)
  assert.match(
    css,
    /transform: rotate\(var\(--ta\)\); left: var\(--tx\); top: var\(--ty\); width: var\(--tw\);/,
  )
  /* cut edge (clip-path teeth) != weld (repeating seam + base line) */
  const before = css.slice(css.indexOf('.sleeve--decor::before'), css.indexOf('.sleeve--decor::after'))
  const after = css.slice(css.indexOf('.sleeve--decor::after'), css.indexOf('.sleeve-flap'))
  assert.match(before, /clip-path: polygon\(/)
  assert.match(after, /repeating-linear-gradient\(\s*90deg,/)
  assert.match(after, /border-bottom: 1px solid/)
  /* crease = line pair, never a solid triangle */
  const flap = css.slice(css.indexOf('.sleeve--decor .sleeve-flap {'), css.indexOf('.sleeve--decor .sleeve-flap.fr'))
  assert.match(flap, /linear-gradient\(\s*135deg, transparent 0 44%,/)
  assert.ok(!/clip-path/.test(flap))
  /* wear confined to the art half, aging-scaled */
  assert.match(css, /top \/ 100% 50% no-repeat/)
  assert.match(css, /calc\(var\(--aging\) \* 2%\)/)
  /* label: centered, ONE pen line (issue 8), 12-17 desktop / 14-15 mobile */
  assert.match(css, /\.sleeve-lab \{ position: absolute; left: 50%; top: var\(--ly\);/)
  assert.match(css, /width: max-content;[\s\S]*?max-width: calc\(100% - 100px\);/)
  assert.match(css, /--lab-fs: clamp\(12px, calc\(\(200cqw - 248px\) \/ var\(--units\)\), 17px\);/)
  /* WP17: desktop keeps the WP16 two-line pen sign (name - roman); width is
     pure CSS (max-content + cap + inner max-width), no per-tile JS writes */
  assert.match(
    css,
    /html\.dk-scope \.sleeve-lab-text \{ display: block; width: max-content; max-width: 100%; overflow: hidden; max-height: 2\.6em;/,
  )
  assert.match(css, /padding: 4px 12px 5px;/)
  assert.match(css, /\.sleeve-ellipsis \{ position: absolute;/)
  /* WP17 ISSUE-7: mobile full-name wrap in the bag top pad, roman leaves */
  assert.match(css, /html\.dk-scope \.sleeve \{ display: flex; flex-direction: column;/)
  assert.match(css, /html\.dk-scope \.sleeve-lab \{ position: static; order: -1;/)
  assert.match(
    css,
    /width: 100%; max-width: none; max-height: none; overflow: visible; white-space: normal;/,
  )
  assert.match(
    css,
    /html\.dk-scope \.sleeve-sep, html\.dk-scope \.sleeve-lab \.sleeve-rom, html\.dk-scope \.sleeve-ellipsis \{ display: none;/,
  )
  /* WP17 ISSUE-6: offscreen tiles skip style/layout/paint; scope class not :has */
  assert.match(
    css,
    /html\.dk-scope \.tile-cell \{ content-visibility: auto; contain-intrinsic-size: auto 320px;/,
  )
  assert.ok(!css.includes('html:has(.deckbuilder)'), ':has scope replaced by class')
  assert.match(css, /html\.dk-scope \.sleeve--decor \{/)
  /* hand stack keeps the frozen serif fallback (DEVIATION-SLEEVE-HAND) */
  assert.match(
    css,
    /--sleeve-hand: 'Kaiti SC', 'STKaiti', 'KaiTi', '楷体', 'Arkham Serif SC', 'Noto Serif SC', serif;/,
  )
  /* z chain: wear1 tape/flap2 lab3, interactive affordances above at 4 */
  assert.match(css, /\.sleeve-wear \{[^}]*z-index: 1;/)
  assert.match(css, /\.sleeve-tape \{[^}]*z-index: 2;/)
  assert.match(css, /\.sleeve-lab \{[^}]*z-index: 3;/)
  assert.match(css, /\.tile-badge, html\.dk-scope \.tile-menu,[^{]*\{ z-index: 4;/)
  /* WP16 follow-up: desktop min column 190px so the 17px pen label holds two
     lines inside the clearance cap (150px tiles ellipsed half the catalog) */
  const coll = flat(read('../src/arkham/components/DeckBuilderCollection.vue'))
  assert.match(
    coll,
    /grid-template-columns: repeat\(auto-fill, minmax\(min\(190px, 100%\), 1fr\)\); gap: 12px; /,
  )
  assert.match(coll, /overflow-y: scroll;/)
  /* dossier photo surface replaced, geometry-neutral tile box */
  assert.match(css, /\.tile \{ background: none; box-shadow: none; border-radius: 0;/)
  assert.match(css, /\.tile::before, html\.dk-scope \.tile::after \{ content: none; display: none;/)
  /* deck mini bag + roman */
  assert.match(css, /\.sleeve-mini \{ position: relative; flex: 0 0 34px; height: 46px;/)
  assert.match(css, /\.deck-row \.sleeve-rom \{ font-size: 12px;/)
})

test('WP16: tile/deck wiring keeps a11y arabic + absolute seeded layers', () => {
  const tile = flat(read('../src/arkham/components/DeckBuilderCardTile.vue'))
  assert.match(tile, /<div ref="sleeveEl" class="sleeve" :class=/)
  assert.match(tile, /class="sleeve-lab"[\s\S]*?aria-hidden="true"/)
  assert.match(tile, /<span class="sleeve-lab-text">/)
  assert.ok(!tile.includes('class="tile-level"'), 'F1: duplicate arabic tab removed')
  assert.match(tile, /role="group"/)
  assert.match(tile, /sleeveParams\(props\.card\.art, props\.card\.name\)/)
  assert.match(tile, /romanLevel\(props\.card\.level \?\? 0\)/)
  const deck = flat(read('../src/arkham/components/DeckBuilderDeck.vue'))
  assert.match(deck, /<span class="sleeve-mini">/)
  assert.match(deck, /class="sleeve-rom"/)
  assert.match(deck, /romanLevel\(row\.def\?\.level \?\? 0\)/)
  const main = read('../src/main.ts')
  assert.ok(
    main.indexOf("import './styles/sleeve.css'") >
      main.indexOf("import './styles/mobile-builder.css'"),
  )
})
