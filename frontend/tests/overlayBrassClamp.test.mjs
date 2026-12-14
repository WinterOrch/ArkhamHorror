/* WP13 (r12 adjudication + DEVIATION-WP13-CLAMP): the brass hover popup must
 * place against its REAL footprint (card + 300px reading panel + frame) and
 * clamp/flip inside the viewport, while every default (game/legacy) placement
 * path stays byte-for-byte the old behaviour. WP6 four-prop isolation pattern:
 * source-level pins, plus a mirror check between the placement constants and
 * the component's own CSS so the two cannot drift apart. */
/* global URL */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const overlay = readFileSync(
  new URL('../src/arkham/components/CardOverlay.vue', import.meta.url),
  'utf8',
)
const builder = readFileSync(
  new URL('../src/arkham/views/DeckBuilder.vue', import.meta.url),
  'utf8',
)
const baseCss = readFileSync(new URL('../src/styles/base.css', import.meta.url), 'utf8')

const positionFn = () => {
  const start = overlay.indexOf('const getPosition = (el: HTMLElement)')
  const end = overlay.indexOf('let anchoredSide', start)
  assert.ok(start > 0 && end > start, 'getPosition region present')
  return overlay.slice(start, end)
}

test('WP13 clamp is gated on readingPanel === brass', () => {
  const fn = positionFn()
  assert.match(fn, /const brass = props\.readingPanel === 'brass'/)
  /* the panel footprint enters BOTH axes only through the gate */
  assert.match(fn, /\(brass \? BRASS_PANEL_W \+ BRASS_GAP \+ BRASS_FRAME : 0\)/)
  assert.match(fn, /brass \? Math\.max\(cardH, brassPanelH\(\)\) \+ BRASS_FRAME : cardH/)
  assert.match(fn, /brass \? clampTop\(newTop\) : newTop/)
  assert.match(fn, /brass \? clampLeft\(rightSide\) : rightSide/)
  assert.match(fn, /brass \? clampLeft\(left\) : left/)
})

test('WP13 default (game/legacy) placement arithmetic is unchanged', () => {
  const fn = positionFn()
  /* cursor-right branch: verbatim legacy lines */
  for (const line of [
    "if (el.dataset.overlayPosition === 'cursor-right' && lastPointer.value) {",
    'const cursorGap = 18',
    'const desiredTop = lastPointer.value.clientY + window.scrollY - 40',
    'const maxTop = window.scrollY + window.innerHeight - height - viewportPad',
    'const top = Math.max(window.scrollY + viewportPad, Math.min(desiredTop, maxTop))',
    'const desiredLeft = lastPointer.value.clientX + window.scrollX + cursorGap',
    'const maxLeft = window.scrollX + viewW - totalWidth - viewportPad',
    'const left = Math.max(window.scrollX + viewportPad, Math.min(desiredLeft, maxLeft))',
  ]) {
    assert.ok(fn.includes(line), `legacy cursor-right line missing: ${line}`)
  }
  /* anchored branch: card-relative top, the legacy bottom flip, hysteresis */
  for (const line of [
    'const top = rect.top + window.scrollY - 40',
    'const bottom = top + height',
    'bottom > window.innerHeight ? rect.bottom - height + window.scrollY - 40 : top,',
    'const rightSide = rect.left + window.scrollX + rect.width + 10',
    'const leftSide = rect.left - totalWidth - 10',
    'const fitsRight = rightSide + totalWidth < viewW',
    'const fitsLeft = leftSide >= window.scrollX + viewportPad',
    "anchoredSide === 'right' && fitsRight",
    "anchoredSide === 'left' && fitsLeft",
    'const left = Math.max(window.scrollX + viewportPad, leftSide)',
  ]) {
    assert.ok(fn.includes(line), `legacy anchored line missing: ${line}`)
  }
  /* the modifier-panel width logic is untouched */
  assert.ok(
    fn.includes(
      'modifierRows.value.length > 0 && !panelStacked.value ? MODIFIER_PANEL_W + MODIFIER_PANEL_GAP : 0',
    ),
  )
  /* viewW collapses to innerWidth on every default surface */
  assert.match(
    fn,
    /const viewW = brass \? document\.documentElement\.clientWidth : window\.innerWidth/,
  )
})

test('WP13 brass constants mirror the component CSS (single source pin)', () => {
  const constant = (name) => {
    const m = overlay.match(new RegExp(`const ${name} = ([^\\n]+)`))
    assert.ok(m, `${name} declared`)
    return m[1]
  }
  assert.equal(constant('BRASS_PANEL_W'), '300')
  assert.equal(constant('BRASS_GAP'), '8')
  assert.equal(constant('BRASS_FRAME'), '16 + 2 // padding 8*2 + border 1*2')
  assert.equal(constant('BRASS_PANEL_VH_CAP'), '40 // max-height: calc(100vh - 40px)')
  /* the CSS side of the mirror */
  const panel = overlay.match(/\.card-data--brass \{[\s\S]*?\n\}/)[0]
  assert.match(panel, /width: 300px;/)
  assert.match(panel, /max-height: calc\(100vh - 40px\);/)
  const frame = overlay.match(/\.card-overlay--brass \{[\s\S]*?\n\}/)[0]
  assert.match(frame, /padding: 8px;/)
  assert.match(frame, /gap: 8px;/)
  assert.match(frame, /border: 1px solid/)
})

test('WP13 brass panel height is measured, capped, and re-placed on mount', () => {
  const fn = positionFn()
  assert.match(fn, /const cap = window\.innerHeight - BRASS_PANEL_VH_CAP/)
  assert.match(fn, /cardOverlay\.value\?\.querySelector<HTMLElement>\('\.card-data--brass'\)/)
  assert.match(fn, /Math\.min\(panel\.offsetHeight, cap\)/)
  /* no panel yet (or none at all) -> card-only height, never the cap: the cap
     would pin the popup to the top edge and break scroll re-anchoring */
  assert.match(
    fn,
    /return panel && panel\.offsetHeight > 0 \? Math\.min\(panel\.offsetHeight, cap\) : 0/,
  )
  /* the async panel mount re-runs the gated placement (brass only) */
  assert.match(
    overlay,
    /watch\(dbCardData, \(has\) => \{\s*if \(has && props\.readingPanel === 'brass' && hoveredElement\.value\)/,
  )
})

test('WP13 shared overlay default stays absolute; no global html gutter rule', () => {
  const base = overlay.match(/\.card-overlay \{[\s\S]*?\n\}/)[0]
  assert.match(base, /position: absolute;/)
  assert.ok(!overlay.includes('scrollbar-gutter'), 'shared component must not reserve gutters')
  assert.ok(!/html\s*\{[^}]*scrollbar-gutter/.test(baseCss), 'no global html gutter rule')
  assert.ok(!/html\s*\{[^}]*scrollbar-gutter/.test(builder), 'builder gate must use :has()')
  /* the four game defaults are still the game (WP6 contract) */
  const defaults = overlay.match(/withDefaults\(\s*defineProps<\{[\s\S]*?\}>\(\),\s*\{([^}]*)\}/)[1]
  assert.match(defaults, /surface: 'game'/)
  assert.match(defaults, /readingPanel: 'legacy'/)
  assert.match(defaults, /interactive: false/)
  assert.match(defaults, /touchReleaseHides: false/)
})

test('WP13 builder-only fixed gate + gutter fallback (DEVIATION-WP13-SELECTOR)', () => {
  /* Teleport to body means the overlay is not a .deckbuilder descendant, so
     the gate is html:has(.deckbuilder) -- builder-only blast radius. */
  assert.match(
    builder,
    /@media \(min-width: 801px\) \{\s*html:has\(\.deckbuilder\) \.card-overlay--brass \{\s*position: fixed;\s*\}\s*\}/,
  )
  assert.match(builder, /html:has\(\.deckbuilder\) \{\s*overflow-y: scroll;\s*\}/)
  /* DEVIATION-WP13-GUTTER: gutter-only breaks the identity on overlay/thin
     scrollbar platforms; the forced inert scrollbar reserves it instead */
  const gutterRule = builder.match(/html:has\(\.deckbuilder\) \{[^}]*\}/)[0]
  assert.ok(!gutterRule.includes('scrollbar-gutter'))
  /* mobile keeps the absolute popup (its document scrolls): the fixed gate
     exists only inside the min-width: 801px block, exactly once */
  const fixedGates =
    builder.match(/html:has\(\.deckbuilder\) \.card-overlay--brass \{\s*position: fixed;\s*\}/g) ??
    []
  assert.equal(fixedGates.length, 1)
  assert.ok(!/max-width: 800px\) \{[^}]*card-overlay--brass/.test(builder))
})
