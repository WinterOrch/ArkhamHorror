/* WP19 · object-layer assembly math (A25 by construction). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})
const ol = await server.ssrLoadModule('/src/arkham/components/2d/objectLayers.ts')
const sc = await server.ssrLoadModule('/src/arkham/components/2d/scaleContract.ts')
await server.close()

test('targetPx = physicalM * 200 * k_band (by construction)', () => {
  assert.equal(ol.targetPxFor(1.0, 'mid'), 1.0 * 200 * 0.92) // chair 184
  assert.equal(ol.targetPxFor(0.75, 'mid'), 138) // desk
  assert.ok(Math.abs(ol.targetPxFor(2.2, 'mid') - 404.8) < 1e-6) // bookcase
  assert.equal(ol.targetPxFor(2.0, 'background'), 340) // door in L0 -> k_bg
  assert.equal(ol.targetPxFor(1.7, 'foreground'), 340) // sprite matches k_fore
})

test('band ordering: bg <= mid <= fore and bg >= 0.8*fore', () => {
  assert.equal(ol.bandOrderingOk(), true)
  assert.equal(ol.K_BAND.background, 0.85)
  assert.equal(ol.K_BAND.mid, 0.92)
  assert.equal(ol.K_BAND.foreground, 1.0)
})

test('A25 same-band spread <= 8%', () => {
  // two mid objects with implied px/m within 8%
  assert.equal(
    ol.sameBandSpreadOk([
      { band: 'mid', pxPerMeter: 184 },
      { band: 'mid', pxPerMeter: 190 },
    ]),
    true,
  )
  // > 8% spread fails
  assert.equal(
    ol.sameBandSpreadOk([
      { band: 'mid', pxPerMeter: 184 },
      { band: 'mid', pxPerMeter: 220 },
    ]),
    false,
  )
})

test('A25 sprite matches foreground px/m within 8%', () => {
  assert.equal(ol.spriteMatchesForeground(340), true) // 340/1.7 = 200 = k_fore*200
  assert.equal(ol.spriteMatchesForeground(300), false) // 176 vs 200 -> 12% off
})

test('A25 person/object ratios (same layer)', () => {
  // person 340 / chair 184 = 1.85 (in [1.55,1.85]); / desk 138 = 2.46 (in [2.0,2.5])
  assert.equal(ol.personObjectRatioOk(340, 184, 1.55, 1.85), true)
  assert.equal(ol.personObjectRatioOk(340, 138, 2.0, 2.5), true)
  // the v2 baked board's oversized chair (315px) gives 1.08 -> fails
  assert.equal(ol.personObjectRatioOk(340, 315, 1.55, 1.85), false)
})

test('C12 board-layer cap <= 6 and decoded budget', () => {
  assert.equal(ol.withinBoardLayerCap(5), true) // L0 + 4 objects
  assert.equal(ol.withinBoardLayerCap(6), true) // + occluder
  assert.equal(ol.withinBoardLayerCap(7), false)
  const layers = [{ decodedBytes: 4480000 }, { decodedBytes: 1970000 }, { decodedBytes: 540000 }]
  assert.equal(ol.objectLayersDecodedBytes(layers), 6990000)
})

test('A13-BAND: object-model door/ceiling bands revised for k_bg', () => {
  // door 2.0m at k_bg -> 340px / 800 = 0.425 in [0.40,0.46]
  const doorRatio = ol.targetPxFor(2.0, 'background') / sc.BOARD_HEIGHT
  assert.ok(doorRatio >= sc.OBJECT_DOOR_RATIO_BAND[0] && doorRatio <= sc.OBJECT_DOOR_RATIO_BAND[1])
  // ceiling 2.8m at k_bg -> 476px / 800 = 0.595 in [0.57,0.63]
  const ceilRatio = (2.8 * 200 * 0.85) / sc.BOARD_HEIGHT
  assert.ok(
    ceilRatio >= sc.OBJECT_CEILING_RATIO_BAND[0] && ceilRatio <= sc.OBJECT_CEILING_RATIO_BAND[1],
  )
})
