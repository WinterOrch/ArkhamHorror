/* Issue-3 source pins: the printed-level tab lives OUTSIDE the face so it can
 * never cover the printed resource-cost banner, the left skill-icon column,
 * the top-right badge/flip seat or the bottom-right menu. */
/* global URL */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const src = readFileSync(
  fileURLToPath(new URL('../src/arkham/components/DeckBuilderCardTile.vue', import.meta.url)),
  'utf8',
)
const flat = src.replace(/\s+/g, ' ')

test('Issue-3: level tab is a sibling ABOVE the face, not an absolute overlay', () => {
  const chipAt = src.indexOf('class="tile-level"')
  const faceAt = src.indexOf('class="tile-face"')
  assert.ok(chipAt >= 0 && faceAt >= 0)
  assert.ok(chipAt < faceAt, 'level tab must precede the face in the template')
  /* the .tile-level rule is static (in flow), not absolute on the face */
  const rule = flat.slice(
    flat.indexOf('.tile-level {'),
    flat.indexOf('}', flat.indexOf('.tile-level {')),
  )
  assert.match(rule, /position: static;/)
  assert.match(rule, /align-self: flex-start;/)
  assert.ok(!/position: absolute;/.test(rule))
  assert.ok(!/top: 5px;/.test(rule))
})

test('Issue-3: WP9 semantics and the flip seat survive', () => {
  /* 0 shown + >0 highlight class still bound */
  assert.match(src, /'tile-level--xp': \(card\.level \?\? 0\) > 0/)
  assert.match(src, /\{\{ card\.level \?\? 0 \}\}/)
  /* flip stays one chip-width right so it never lands on the cost banner */
  assert.match(flat, /\.tile-face :deep\(\.card-container \.front button\)[\s\S]*?left: 34px;/)
})
