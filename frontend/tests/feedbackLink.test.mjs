/* global URL */
/* WP14 (user adjudication): one external feedback entry in the desktop nav, the
 * mobile menu and the site footer, all reading the single-source URL, beside
 * (never replacing) the internal reports page. Source pins in the WP6 style. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')
const link = read('src/feedbackLink.ts')
const nav = read('src/components/NavBar.vue')
const app = read('src/App.vue')
const baseCss = read('src/styles/base.css')
const en = JSON.parse(read('src/locales/en/base.json'))
const zh = JSON.parse(read('src/locales/zh-cn/base.json'))

const URL_EXPECTED = 'https://github.com/WinterOrch/ArkhamHorror/issues'

test('WP14 the tracker URL has exactly one spelling', () => {
  assert.ok(link.includes(`export const FEEDBACK_URL = '${URL_EXPECTED}'`))
  for (const [name, src] of [
    ['NavBar', nav],
    ['App', app],
  ]) {
    assert.ok(src.includes("import { FEEDBACK_URL } from '@/feedbackLink'"), `${name} imports it`)
    assert.ok(!src.includes('github.com/WinterOrch'), `${name} must not hardcode the URL`)
  }
})

test('WP14 nav + mobile menu carry the external link with safe target/rel', () => {
  const anchors = nav.match(/<a\s+:href="FEEDBACK_URL"[^>]*>/g) ?? []
  assert.equal(anchors.length, 2, 'desktop nav and mobile menu')
  for (const a of anchors) {
    assert.match(a, /target="_blank"/)
    assert.match(a, /rel="noopener noreferrer"/)
  }
  assert.match(nav, /class="nav-link nav-feedback"/)
  assert.match(nav, /class="nav-feedback"/)
  assert.equal((nav.match(/icon="external-link"/g) ?? []).length, 2)
  /* the internal reports page stays: the external link is additive */
  assert.match(nav, /to="\/reports" class="nav-link"/)
  assert.match(nav, /<router-link to="\/reports">/)
})

test('WP14 footer carries the same link and keeps the about link', () => {
  assert.match(
    app,
    /class="footer-feedback"\s+:href="FEEDBACK_URL"\s+target="_blank"\s+rel="noopener noreferrer"/,
  )
  assert.match(app, /icon="external-link"/)
  assert.match(app, /<router-link to="\/about">\{\{ \$t\('nav\.about'\) \}\}\.<\/router-link>/)
  assert.match(baseCss, /footer \.footer-feedback \{/)
  assert.match(baseCss, /footer \.footer-feedback \.external-icon \{/)
})

test('WP14 bilingual labels, internal reports label untouched', () => {
  assert.equal(en.nav.feedback, 'Feedback')
  assert.equal(zh.nav.feedback, '反馈')
  assert.equal(en.nav.reports, 'Reports')
  assert.equal(zh.nav.reports, '问题报告')
})

test('WP14 zero new hex in the added rules', () => {
  const navIcon = nav.match(/\.nav-feedback \.external-icon \{[\s\S]*?\n\}/)[0]
  const footerRule = baseCss.match(/footer \.footer-feedback \{[\s\S]*?\n\}/)[0]
  const footerIcon = baseCss.match(/footer \.footer-feedback \.external-icon \{[\s\S]*?\n\}/)[0]
  for (const block of [navIcon, footerRule, footerIcon, link]) {
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'no hex in the WP14 additions')
  }
})
