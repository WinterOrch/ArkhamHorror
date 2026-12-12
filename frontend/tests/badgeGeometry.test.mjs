/* Package 3 regression: the badge ink-centering contract (component layer).
 * All three sizes must center the symbol on the shield axis (12, 14); the
 * nameplate's top-left carrier placement is design, asserted in smoke. */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BADGE_DIMS,
  BADGE_INK_CENTER,
  BADGE_VIEWBOX,
  badgeSymbolBox,
} from '../src/arkham/badgeGeometry.ts'

for (const size of ['lg', 'sm', 'chip']) {
  test(`badge ${size}: symbol ink center on the shield axis (12,14)`, () => {
    const { x, y, s } = badgeSymbolBox(size)
    assert.equal(x + s / 2, BADGE_INK_CENTER.x)
    assert.equal(y + s / 2, BADGE_INK_CENTER.y)
    assert.ok(x >= 0 && y >= 0 && x + s <= BADGE_VIEWBOX.w && y + s <= BADGE_VIEWBOX.h)
  })
  test(`badge ${size}: carrier aspect follows the 24:28 viewBox`, () => {
    const { w, h } = BADGE_DIMS[size]
    /* integer-px rounding of the carrier: 16x18 vs 24:28 deviates 0.031 */
    assert.ok(Math.abs(w / h - BADGE_VIEWBOX.w / BADGE_VIEWBOX.h) < 0.04)
  })
}
