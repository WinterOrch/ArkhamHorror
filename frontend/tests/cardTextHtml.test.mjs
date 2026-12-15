/* global URL */
/* Issue 7: db prose reaches the dossier surfaces as SANITIZED rich text with
 * [token] glyphs expanded through the SAME TOKEN_MAP the overlay/sheet use
 * (cardPreview.replaceText), and the sheet/prose sit on opaque surfaces.
 * DOMParser only exists in the browser, so the sanitizer behaviour is pinned
 * by the dual-viewport smoke (dossier-info.spec.mjs); here we pin the source
 * contract: whitelist, drop-list, attribute policy, single-source expansion. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('cardPreview exports a whitelist sanitizer + token-expanded prose helper', () => {
  const src = read('../src/arkham/cardPreview.ts')
  assert.match(src, /export function sanitizeCardHtml\(html: string\): string/)
  assert.match(src, /export function cardTextHtml\(raw: string \| null \| undefined\): string/)
  assert.match(src, /return raw \? sanitizeCardHtml\(replaceText\(raw\)\) : ''/)
  assert.match(
    src,
    /const SAFE_TAGS = new Set\(\['B', 'STRONG', 'I', 'EM', 'BR', 'P', 'SPAN', 'DIV', 'SUP'\]\)/,
  )
  assert.match(src, /'SCRIPT',\s*'STYLE',\s*'IFRAME',\s*'OBJECT',\s*'EMBED'/)
  /* attributes: safe class or the two font styles replaceText emits, nothing else */
  assert.match(src, /attr\.name === 'class' && \/\^\[a-z0-9-\]\+\$\/\.test\(attr\.value\)/)
  assert.match(src, /SAFE_STYLE\.test/)
  assert.match(src, /child\.removeAttribute\(attr\.name\)/)
})

test('dossier surfaces render the sanitized html on opaque surfaces', () => {
  const panel = read('../src/arkham/components/DeckBuilderInfoPanel.vue')
  assert.match(panel, /import \{ cardTextHtml \} from '@\/arkham\/cardPreview'/)
  assert.match(panel, /v-html="abilityHtml\.front"/)
  assert.match(panel, /v-html="abilityHtml\.back"/)
  assert.ok(!panel.includes('{{ ability.front }}'), 'raw interpolation must be gone')
  assert.match(panel, /background: var\(--paper\);/)
  assert.match(panel, /\.deck-pane \{[^}]*background: var\(--paper-2\);/)
  const sheet = read('../src/arkham/components/DeckBuilderInfoSheet.vue')
  assert.match(sheet, /background: var\(--surface-panel\);/)
  assert.match(sheet, /--info-surface: var\(--surface-panel\);/)
  assert.ok(!sheet.includes('--surface-2'), 'undefined token was the see-through root cause')
  assert.match(sheet, /background: rgb\(0 0 0 \/ 0\.62\);/)
})
