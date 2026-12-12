import assert from 'node:assert/strict'
import fs from 'node:fs'
import { resolve } from 'node:path'
import { before, after, test } from 'node:test'
import { createServer } from 'vite'
import { createI18n } from 'vue-i18n'

// The deckBuilder lazy scopes must stay key-for-key parallel (vue-i18n falls
// back per key, so a missing zh key silently renders English), and every
// legality messageKey emitted by deckBuilderRules must resolve in both.

const root = resolve('.')
let server
let en
let zh
let loadCampaignMessages
let i18nMod
before(async () => {
  server = await createServer({
    root,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  en = (await server.ssrLoadModule('/src/locales/en/deckBuilder.ts')).default
  zh = (await server.ssrLoadModule('/src/locales/zh-cn/deckBuilder.ts')).default
  loadCampaignMessages = (await server.ssrLoadModule('/src/locales/campaigns.ts')).loadCampaignMessages
  i18nMod = await server.ssrLoadModule('/src/locales/i18n.ts')
})
after(async () => {
  await server?.close()
})

const keyPaths = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value && typeof value === 'object' ? keyPaths(value, path) : [path]
  })

test('en and zh-cn deckBuilder scopes have identical key trees', () => {
  assert.deepEqual(keyPaths(zh).sort(), keyPaths(en).sort())
})

test('every deckBuilderRules legality messageKey resolves in both scopes', () => {
  const source = fs.readFileSync(resolve(root, 'src/arkham/deckBuilderRules.ts'), 'utf8')
  const keys = [...source.matchAll(/messageKey: '(deckBuilder\.legality\.[^']+)'/g)].map((m) => m[1])
  assert.ok(keys.length >= 8, 'expected the full legality key set')
  const resolveKey = (obj, path) => path.split('.').reduce((acc, part) => acc?.[part], obj)
  for (const key of keys) {
    const leaf = key.replace('deckBuilder.', '')
    assert.equal(typeof resolveKey(en, leaf), 'string', `en missing ${key}`)
    assert.equal(typeof resolveKey(zh, leaf), 'string', `zh-cn missing ${key}`)
  }
})

test('loadCampaignMessages discovers and merges the deckBuilder scope', async () => {
  // The page calls loadCampaignMessages('deckBuilder') on mount; the glob must
  // discover both barrels and merge them under the deckBuilder namespace.
  i18nMod.setI18n(createI18n({ locale: 'en', fallbackLocale: 'en', messages: { en: {}, 'zh-cn': {} } }))
  await loadCampaignMessages('deckBuilder')
  const merged = i18nMod.messagesFor('en')
  assert.equal(typeof merged.deckBuilder?.title, 'string')
  assert.equal(typeof merged.deckBuilder?.legality?.sizeUnder, 'string')
})

test('zh-cn base.json fills the class names and cycle names the builder reads', () => {
  const zhBase = JSON.parse(fs.readFileSync(resolve(root, 'src/locales/zh-cn/base.json'), 'utf8'))
  for (const cls of ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral']) {
    assert.equal(typeof zhBase.classNames[cls], 'string', `classNames.${cls}`)
  }
  const cycles = JSON.parse(fs.readFileSync(resolve(root, 'src/arkham/data/cycles.json'), 'utf8'))
  for (const cycle of cycles) {
    assert.equal(typeof zhBase.cardSetNames.cycles[cycle.code], 'string', `cycles.${cycle.code}`)
  }
  assert.equal(typeof zhBase.pageTitles.deckBuilder, 'string')
  const enBase = JSON.parse(fs.readFileSync(resolve(root, 'src/locales/en/base.json'), 'utf8'))
  assert.equal(typeof enBase.pageTitles.deckBuilder, 'string')
})
