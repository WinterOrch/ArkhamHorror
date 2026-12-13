/* WP11 item 3: the committed thumbnail tree is a factory gate, not a hope.
 * Every buildable investigator has a 240w/480w pair within the r9 §3.4 byte
 * budget; parallel/alt-art codes crop the card face (distinct art); unbuildable
 * records never get a thumb (they never appear in the picker). */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath, URL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const manifest = JSON.parse(readFileSync(join(root, 'src/arkham/data/portraitThumbs.json'), 'utf8'))
const gaps = JSON.parse(readFileSync(join(root, 'src/arkham/data/deckDataGaps.json'), 'utf8'))
const cards = JSON.parse(readFileSync(join(root, 'public/cards_en.json'), 'utf8'))
const list = (Array.isArray(cards) ? cards : cards.cards).filter(
  (c) => c.type_code === 'investigator' && !gaps[c.code],
)
const thumbsDir = join(root, 'public/img/arkham/portraits/thumbs')
const size = (code, w) => statSync(join(thumbsDir, `${code}-${w}.avif`)).size

test('thumb manifest covers exactly the buildable investigators', () => {
  assert.deepEqual(Object.keys(manifest).sort(), list.map((c) => c.code).sort())
})

test('every manifest code has both widths on disk', () => {
  for (const code of Object.keys(manifest)) {
    assert.ok(existsSync(join(thumbsDir, `${code}-240.avif`)), `${code} 240w`)
    assert.ok(existsSync(join(thumbsDir, `${code}-480.avif`)), `${code} 480w`)
  }
})

test('thumbs stay inside the r9 §3.4 byte budget (240w <=18KB, 480w <=28KB each)', () => {
  for (const code of Object.keys(manifest)) {
    assert.ok(size(code, 240) <= 18 * 1024, `${code} 240w ${size(code, 240)}B`)
    assert.ok(size(code, 480) <= 28 * 1024, `${code} 480w ${size(code, 480)}B`)
  }
})

test('parallel/alt art crop the card face, everything else the portrait', () => {
  for (const [code, kind] of Object.entries(manifest)) {
    const n = parseInt(code, 10)
    const face = (n >= 90001 && n <= 90999) || (n >= 98001 && n <= 98021)
    assert.equal(kind, face ? 'face' : 'portrait', code)
  }
})
