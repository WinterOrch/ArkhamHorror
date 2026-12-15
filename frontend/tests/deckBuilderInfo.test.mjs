/* Issue 6: the investigator dossier view models derive from the SAME rule
 * predicates as the legality engine, ability prose is localized with a
 * needs-review flag (never hard-translated), and the three surfaces (desktop
 * panel / picker preview / mobile sheet) share one body component. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const info = await server.ssrLoadModule('/src/arkham/deckBuilderInfo.ts')

  test('ability texts: zh gap flags needs-review, back side passes through', () => {
    const card = { text: null, back_text: 'Back prose' }
    const zh = info.abilityTexts(card, 'zh-cn')
    assert.equal(zh.needsReview, true)
    assert.equal(zh.back, 'Back prose')
    const en = info.abilityTexts({ text: 'Front', back_text: null }, 'en')
    assert.equal(en.needsReview, false)
    assert.equal(en.front, 'Front')
    assert.equal(info.abilityTexts(null, 'zh-cn').needsReview, false)
  })

  test('rule clauses cover size / grants / exclusions / required / selects', () => {
    const inv = {
      code: 'c01001',
      deck_requirements: { size: 30, card: { '01001': {} } },
      deck_options: [
        { faction: ['guardian'], level: { min: 0, max: 0 } },
        { not: true, faction: ['seeker'] },
        { faction_select: ['guardian', 'seeker'] },
      ],
    }
    const clauses = info.ruleClauses(inv, null, 30, (c) => `name-${c}`)
    const ids = clauses.map((c) => c.id)
    assert.ok(ids.includes('size'))
    assert.ok(ids.some((i) => i.startsWith('grant-')))
    assert.ok(ids.some((i) => i.startsWith('not-')))
    assert.ok(ids.includes('req-01001'))
    assert.ok(ids.includes('selects'))
    const req = clauses.find((c) => c.id === 'req-01001')
    assert.ok(req.params.count >= 1)
    assert.equal(info.ruleClauses(null, null, 30, (c) => c).length, 0)
  })

  test('compliance badge mirrors the legality report, first violation localized', () => {
    const badge = info.complianceBadge(
      { total: 3 },
      30,
      {
        ok: false,
        errors: [{ messageKey: 'deckBuilder.legality.sizeUnder', params: { missing: 27 } }],
      },
      (k, p) => `${k}:${p.missing}`,
    )
    assert.equal(badge.total, 3)
    assert.equal(badge.target, 30)
    assert.equal(badge.ok, false)
    assert.equal(badge.issues, 1)
    assert.equal(badge.first, 'deckBuilder.legality.sizeUnder:27')
    const ok = info.complianceBadge({ total: 30 }, 30, { ok: true, errors: [] }, (k) => k)
    assert.equal(ok.ok, true)
    assert.equal(ok.first, null)
  })

  test('surfaces share one body; sheet traps focus; menu leads with the reason', () => {
    const sheet = readFileSync('src/arkham/components/DeckBuilderInfoSheet.vue', 'utf8')
    assert.match(sheet, /aria-modal="true"/)
    assert.match(sheet, /e\.key === 'Escape'/)
    assert.match(sheet, /e\.key !== 'Tab'/)
    assert.match(sheet, /position: fixed/)
    const panel = readFileSync('src/arkham/components/DeckBuilderInfoPanel.vue', 'utf8')
    assert.match(panel, /abilityTexts\(card\.value, locale\.value\)/)
    assert.match(panel, /store\.legality\.errors/)
    const picker = readFileSync('src/arkham/components/InvestigatorPicker.vue', 'utf8')
    assert.match(picker, /function onTileClick/)
    assert.match(picker, /emit\('select', previewCode\.value\)/)
    assert.match(picker, /class="picker-preview"/)
    const tile = readFileSync('src/arkham/components/DeckBuilderCardTile.vue', 'utf8')
    assert.match(tile, /class="tile-menu-reason"/)
    const view = readFileSync('src/arkham/views/DeckBuilder.vue', 'utf8')
    assert.match(view, /class="summary-compliance"/)
    assert.match(view, /aria-live="polite"/)
    const deck = readFileSync('src/arkham/components/DeckBuilderDeck.vue', 'utf8')
    assert.match(deck, /class="deck-info-wrap"/)
    assert.match(deck, /@media \(max-width: 800px\)/)
  })

  /* WP18 P3: monolingual clauses, deduped alternates, translation-gap queue */
  test('WP18 P3: zh clauses monolingual; identical alternates drop; gaps queue', () => {
    const labelOf = (kind, code) => {
      const zh = {
        guardian: '守护者',
        seeker: '探求者',
        rogue: '流浪者',
        mystic: '潜修者',
        survivor: '求生者',
        neutral: '中立',
      }
      const cap = code ? code[0].toUpperCase() + code.slice(1) : code
      const traits = { Firearm: '枪械', Spell: '法术', Cursed: '诅咒萦绕' }
      if (kind === 'class') return zh[code] ?? null
      if (kind === 'trait') return traits[cap] ?? null
      return null
    }
    const inv = {
      code: '02001',
      deck_options: [
        { faction: ['guardian', 'neutral'], level: { min: 0, max: 5 } },
        {
          level: { min: 0, max: 0 },
          limit: 5,
          error: 'You cannot have more than 5 cards that are not Guardian or Neutral',
        },
      ],
      deck_requirements: { card: { '02006': { 90060: '90060', '02006': '02006' } } },
    }
    const names = { '02006': '佐伊的十字架', 90060: '佐伊的十字架' }
    const clauses = info.ruleClauses(
      inv,
      null,
      30,
      (c) => names[c] ?? c,
      labelOf,
      'zh-cn',
      () => "Zoey's Cross",
    )
    const grant = clauses.find((c) => c.id === 'grant-0')
    assert.equal(grant.params.label, '守护者/中立 · 0-5')
    assert.equal(
      clauses.some((c) => c.id === 'grant-1'),
      false,
    )
    const limit = clauses.find((c) => c.id === 'limit-1')
    assert.equal(limit.params.limit, 5)
    assert.equal(limit.review, true)
    const req = clauses.find((c) => c.id === 'req-02006')
    assert.equal(req.params.name, '佐伊的十字架')
    assert.deepEqual(req.params.alternates, [])
    assert.equal(info.zhTranslationGap('02001').kind, 'rule-error')
    assert.equal(info.zhTranslationGap('08010').status, 'needs-review')
    assert.match(info.zhTranslationGap('90049').source, /Survivor/)
  })
} finally {
  await server.close()
}
