/* WP16 F1 (ego acceptance): the duplicate arabic index tab is GONE from the
 * sleeve tile -- the level is carried once, as the roman signature inside the
 * pen label; assistive tech still gets the arabic digit via the tile group's
 * aria-label. Supersedes the issue-3 tab pins (the tab itself was the defect
 * ego flagged: level shown twice on desktop and mobile). */
/* global URL */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')
const flat = (s) => s.replace(/\s+/g, ' ')

test('F1: no arabic tab renders; aria-label keeps the digit; roman carries the level', () => {
  const tile = flat(read('../src/arkham/components/DeckBuilderCardTile.vue'))
  assert.ok(!tile.includes('class="tile-level"'), 'tab element removed')
  assert.ok(!tile.includes('.tile-level {'), 'dead scoped rule removed')
  assert.match(tile, /role="group" :aria-label="`\$\{card\.name\} – \$\{card\.level \?\? 0\}`"/)
  assert.match(tile, /class="sleeve-rom" :class="\{ xp: \(card\.level \?\? 0\) > 0 \}"/)
  /* the label renders in loading/error too (no CLS), roman included */
  assert.match(tile, /\{\{ roman \}\}/)
  const sleeve = flat(read('../src/styles/sleeve.css'))
  assert.ok(!sleeve.includes('.tile-level'), 'sleeve tab styling removed')
  const dossier = flat(read('../src/styles/dossier.css'))
  assert.ok(!dossier.includes('.tile-level'), 'dossier tab styling removed')
})

test('F2: mobile pen floor 14px, three-line clamp, ellipsis + title beyond', () => {
  const css = flat(read('../src/styles/sleeve.css'))
  assert.match(css, /font-size: clamp\(14px, calc\(10\.8cqw - 1.5px\), 15px\);/)
  assert.match(
    css,
    /\.sleeve-lab-text \{ display: block; overflow: hidden;[\s\S]*?max-height: 3\.9em;/,
  )
  assert.match(
    css,
    /html:has\(\.deckbuilder\) \.sleeve-lab-text \{ max-height: calc\(30\.8cqw - 4\.3px\);/,
  )
  assert.match(css, /\.sleeve-ellipsis \{ position: absolute;/)
  const tile = flat(read('../src/arkham/components/DeckBuilderCardTile.vue'))
  assert.match(tile, /:title="`\$\{card\.name\} – \$\{roman\}`"/)
  assert.match(tile, /v-if="labClamped" class="sleeve-ellipsis"/)
  assert.match(tile, /t\.scrollHeight > t\.clientHeight \+ 3/)
})
