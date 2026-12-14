/* Mobile builder height relief pins (user report: collection scroll panel
 * collapsed to ~1 row on phones). Source contracts, not vibes. */
/* global URL */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')
const css = read('../src/styles/mobile-builder.css')
const main = read('../src/main.ts')
const view = read('../src/arkham/views/DeckBuilder.vue')
const collection = read('../src/arkham/components/DeckBuilderCollection.vue')

test('mobile relief is phone-only and builder-gated', () => {
  assert.match(css, /@media \(max-width: 800px\) \{/)
  const rules = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('}')
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('@'))
  for (const rule of rules) {
    const sel = rule.slice(0, rule.indexOf('{'))
    assert.ok(sel.includes('html:has(.deckbuilder)'), `ungated: ${sel}`)
  }
  /* no desktop rule leaks: the whole file lives in the one media block */
  assert.equal((css.match(/@media/g) ?? []).length, 1)
})

test('the nested fixed heights are released and the document may scroll', () => {
  assert.match(
    css,
    /html:has\(\.deckbuilder\) #app \{\n {4}height: auto;\n {4}min-height: 100vh;\n {4}overflow: visible;/,
  )
  assert.match(css, /html:has\(\.deckbuilder\) \.columns \{\n {4}flex: none;\n {4}height: auto;/)
  assert.match(css, /html:has\(\.deckbuilder\) \.card-grid \{\n {4}flex: none;\n {4}height: auto;/)
  assert.match(css, /min-height: 60dvh;/)
  assert.match(css, /overflow-y: visible;/)
  assert.match(main, /import '\.\/styles\/mobile-builder\.css'/)
})

test('desktop height arithmetic is untouched', () => {
  /* the view keeps its fixed desktop columns and inner-scroll grid */
  assert.match(view, /height: calc\(100vh - var\(--nav-height\) - 28px\);/)
  assert.match(view, /\.col-middle \{\n {4}min-height: 60vh;\n {2}\}/)
  assert.match(collection, /\.card-grid \{[\s\S]*?overflow-y: auto;/)
  /* base #app stays a capped flex column for every other route */
  const base = read('../src/styles/base.css')
  assert.match(base, /#app \{[\s\S]*?height: 100vh;\n {2}overflow: hidden;/)
})
