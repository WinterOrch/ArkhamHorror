/* WP11 item 1: the version derivation table (r9 §2.3), source-named rows.
 * Loaded through vite ssrLoadModule so the '@/…' alias resolves exactly as
 * the app sees it (same pattern as deckBuilderCatalog.test.mjs). */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { fileURLToPath, URL } from 'node:url'
import { createServer } from 'vite'

let server
let mod
before(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  })
  mod = await server.ssrLoadModule('/src/arkham/investigatorVersion.ts')
})
after(async () => {
  await server?.close()
})

const card = (code, pack_code = 'x', faction_code = 'guardian') => ({
  code,
  pack_code,
  faction_code,
  real_name: 'Roland Banks',
  name: 'Roland Banks',
})

test('versionKind marks all 13 parallel printings', () => {
  for (const code of [
    '90001',
    '90008',
    '90017',
    '90024',
    '90037',
    '90046',
    '90049',
    '90059',
    '90062',
    '90078',
    '90081',
    '90084',
    '90087',
  ]) {
    assert.equal(mod.versionKind(card(code, 'btb')), 'parallel', code)
  }
})

test('versionKind marks the 7 alt-art printings (98001-98019)', () => {
  for (const code of ['98001', '98004', '98007', '98010', '98013', '98016', '98019']) {
    assert.equal(mod.versionKind(card(code, 'core')), 'alternate', code)
  }
})

test('versionKind marks the 5 revised-core printings by pack_code', () => {
  for (const code of ['01501', '01502', '01503', '01504', '01505']) {
    assert.equal(mod.versionKind(card(code, 'rcore')), 'revised', code)
  }
})

test('versionKind marks the 10 starter printings (cycles 60/61)', () => {
  for (const code of [
    '60101',
    '60201',
    '60301',
    '60401',
    '60501',
    '60151',
    '60251',
    '60351',
    '60451',
    '60551',
  ]) {
    assert.equal(mod.versionKind(card(code, 'nat')), 'starter', code)
  }
})

test('versionKind marks the 5 core-2026 printings', () => {
  for (const code of ['12001', '12004', '12007', '12010', '12013']) {
    assert.equal(mod.versionKind(card(code, 'core_2026')), 'core2026', code)
  }
})

test('versionKind marks promo and side story', () => {
  assert.equal(mod.versionKind(card('99001', 'promo', 'mystic')), 'promo')
  assert.equal(mod.versionKind(card('89001', 'blbe', 'neutral')), 'side')
})

test('versionKind marks bonded faces (a/b suffix) as side-form', () => {
  assert.equal(mod.versionKind(card('10016a', 'fhvp', 'survivor')), 'side-form')
  assert.equal(mod.versionKind(card('10016b', 'fhvp', 'survivor')), 'side-form')
})

test('the original printing stays unbadged', () => {
  assert.equal(mod.versionKind(card('01001', 'core')), 'printed')
  assert.equal(mod.hasBadge('printed'), false)
  assert.equal(mod.hasBadge('parallel'), true)
})

test('parallel wins over pack hints (first match in table order)', () => {
  assert.equal(mod.versionKind(card('90024', 'core')), 'parallel')
})

test('parallel and alt art use the version card face, others the portrait', () => {
  assert.equal(mod.usesCardFaceArt('parallel'), true)
  assert.equal(mod.usesCardFaceArt('alternate'), true)
  assert.equal(mod.usesCardFaceArt('revised'), false)
  assert.equal(mod.usesCardFaceArt('starter'), false)
  assert.equal(mod.usesCardFaceArt('printed'), false)
})

test('investigatorCycle reads the cycle from sets.json ranges', () => {
  assert.equal(mod.investigatorCycle(card('90024')), 90)
  assert.equal(mod.investigatorCycle(card('01501')), 1)
  assert.equal(mod.investigatorCycle(card('60151')), 61)
  assert.equal(mod.investigatorCycle(card('12001')), 12)
})

test('Agatha’s two classes stay distinguishable by faction, not name', () => {
  const a = { ...card('11007', 'tdcp', 'seeker'), real_name: 'Agatha Crane' }
  const b = { ...card('11008', 'tdcp', 'mystic'), real_name: 'Agatha Crane' }
  assert.equal(mod.versionKind(a), 'printed')
  assert.equal(mod.versionKind(b), 'printed')
  assert.notEqual(a.faction_code, b.faction_code)
})
