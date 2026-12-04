import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { fileURLToPath, URL } from 'node:url'
import { createServer } from 'vite'

// Vite SSR loader (as in artVariants.test.mjs) for the @/ alias, but with
// configFile:false: this module graph needs no plugins, and the repo's
// vite.config.js requires build scripts that a source-only checkout lacks.
const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  appType: 'custom',
  logLevel: 'silent',
  server: { middlewareMode: true, hmr: false },
})
const {
  isAssetAbility,
  isAssetCardAction,
  isEnemyAbilityForId,
  isEnemyCardActionForId,
  isLocationAbility,
  isLocationCardAction,
} = await server.ssrLoadModule('/src/arkham/cardActions.ts')
after(() => server.close())

const abilityLabel = (source, extra = {}) => ({
  tag: 'AbilityLabel',
  ability: { source, index: 0, type: { tag: 'ActionAbility', actions: { tag: 'SingleAction', contents: 'Investigate' } }, ...extra },
})
const moveSource = (id) => ({ sourceTag: 'OtherSource', tag: 'LocationSource', contents: id })
const proxy = (inner, originalSource = inner) => ({ sourceTag: 'ProxySource', tag: 'ProxySource', source: inner, originalSource })

test('location abilities match direct, proxied and fight/evade labels', () => {
  assert.equal(isLocationAbility(abilityLabel(moveSource('loc1')), 'loc1'), true)
  assert.equal(isLocationAbility(abilityLabel(moveSource('loc2')), 'loc1'), false)
  assert.equal(isLocationAbility(abilityLabel(proxy(moveSource('loc1'))), 'loc1'), true)
  assert.equal(isLocationAbility({ tag: 'FightLabel', enemyId: 'loc1' }, 'loc1'), true)
  assert.equal(isLocationAbility({ tag: 'EvadeLabelWithSkill', enemyId: 'loc1' }, 'loc1'), true)
  assert.equal(isLocationAbility({ tag: 'EngageLabel', enemyId: 'loc1' }, 'loc1'), false, 'locations do not engage')
  assert.equal(isLocationAbility({ tag: 'Done' }, 'loc1'), false)
})

test('location card action: target, grid label, and the lone move ability', () => {
  const target = { tag: 'TargetLabel', target: { tag: 'LocationTarget', contents: 'loc1' } }
  assert.equal(isLocationCardAction(target, 'loc1', 'A', 0), true)
  assert.equal(isLocationCardAction({ tag: 'GridLabel', gridLabel: 'A' }, 'loc1', 'A', 0), true)
  assert.equal(isLocationCardAction({ tag: 'GridLabel', gridLabel: 'B' }, 'loc1', 'A', 0), false)

  const move = abilityLabel(moveSource('loc1'), { index: 104 })
  move.ability.type = { tag: 'ActionAbility', actions: { tag: 'SingleAction', contents: 'Move' } }
  assert.equal(isLocationCardAction(move, 'loc1', 'A', 1), true)
  assert.equal(isLocationCardAction(move, 'loc1', 'A', 2), false, 'move only stands in when it is the sole ability')
  assert.equal(isLocationCardAction({ ...move, ability: { ...move.ability, index: 7 } }, 'loc1', 'A', 1), false)
})

test('enemy abilities include engage; enemy card action is a target label', () => {
  const enemySource = { sourceTag: 'OtherSource', tag: 'EnemySource', contents: 'e1' }
  assert.equal(isEnemyAbilityForId(abilityLabel(enemySource), 'e1'), true)
  assert.equal(isEnemyAbilityForId({ tag: 'EngageLabel', enemyId: 'e1' }, 'e1'), true)
  assert.equal(isEnemyAbilityForId(abilityLabel(proxy(enemySource)), 'e1'), true)
  assert.equal(isEnemyAbilityForId(abilityLabel(enemySource), 'e2'), false)
  assert.equal(isEnemyCardActionForId({ tag: 'TargetLabel', target: { contents: 'e1' } }, 'e1'), true)
  assert.equal(isEnemyCardActionForId({ tag: 'GridLabel', gridLabel: 'e1' }, 'e1'), false)
})

test('asset abilities respect placement and the CardCodeSource proxy quirk', () => {
  const assetSource = { sourceTag: 'OtherSource', tag: 'AssetSource', contents: 'a1' }
  assert.equal(isAssetAbility(abilityLabel(assetSource), 'a1', 'InPlayArea'), true)
  assert.equal(isAssetAbility(abilityLabel(assetSource), 'a1', 'StillInDiscard'), false)
  const cardCodeProxy = proxy(
    { sourceTag: 'OtherSource', tag: 'CardCodeSource', contents: '01001' },
    assetSource,
  )
  assert.equal(isAssetAbility(abilityLabel(cardCodeProxy), 'a1', 'InPlayArea'), true)
  assert.equal(isAssetAbility(abilityLabel(proxy(assetSource)), 'a1', 'InPlayArea'), true)
  assert.equal(isAssetAbility({ tag: 'EngageLabel', enemyId: 'a1' }, 'a1', 'InPlayArea'), false)
})

test('asset card action matches asset id, physical card id and c-prefixed id', () => {
  assert.equal(isAssetCardAction({ tag: 'TargetLabel', target: { contents: 'a1' } }, 'a1', 'card9'), true)
  assert.equal(isAssetCardAction({ tag: 'TargetLabel', target: { contents: 'card9' } }, 'a1', 'card9'), true)
  assert.equal(isAssetCardAction({ tag: 'TargetLabel', target: { contents: 'ca1' } }, 'a1', 'card9'), true)
  assert.equal(isAssetCardAction({ tag: 'TargetLabel', target: { contents: 'other' } }, 'a1', 'card9'), false)
})