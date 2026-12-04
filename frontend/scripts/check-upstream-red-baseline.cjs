#!/usr/bin/env node
// Upstream-red baseline gate (docs/mobile-ux-delivery.md §8.4, supervisor-approved).
//
// Runs the FULL unit suite unchanged (node --test, TAP reporter) and compares
// the failing set against tests/upstream-red-baseline.json. Fails when:
//   (a) a test outside the baseline fails            -> new regression
//   (b) a baseline-listed test passes                -> force write-off: remove
//       the entry in the same commit that fixes it
//   (c) a baseline-listed test is absent/renamed     -> force review
// It never edits, skips or relaxes any test. Exit 0 only when the failing set
// equals the baseline exactly and every baseline name exists in the run.

const { spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const frontend = path.resolve(__dirname, '..')
const baseline = JSON.parse(fs.readFileSync(path.join(frontend, 'tests/upstream-red-baseline.json'), 'utf8'))
const baselineNames = new Set(baseline.tests.map((t) => t.name))
if (baselineNames.size !== baseline.tests.length) {
  console.error('baseline JSON contains duplicate test names')
  process.exit(1)
}

const files = fs
  .readdirSync(path.join(frontend, 'tests'))
  .filter((f) => f.endsWith('.test.mjs'))
  .sort()
  .map((f) => path.join('tests', f))

const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], {
  cwd: frontend,
  encoding: 'utf8',
  maxBuffer: 256 * 1024 * 1024,
})
if (run.error || run.status === null) {
  console.error('test runner crashed:', run.error || `signal ${run.signal}`)
  process.exit(1)
}

// Top-level TAP results only (subtests are indented). Strip TAP directives.
const failed = new Set()
const seen = new Set()
for (const line of run.stdout.split('\n')) {
  const m = /^(not ok|ok) \d+ - (.*?)(?: # (?:SKIP|TODO).*)?$/.exec(line)
  if (!m) continue
  const name = m[2].replace(/\\([\\#])/g, '$1') // TAP escapes \ and #
  seen.add(name)
  if (m[1] === 'not ok') failed.add(name)
}
if (seen.size === 0) {
  console.error('no TAP test results parsed -- runner output unexpected; refusing to pass')
  process.stderr.write(run.stdout.slice(0, 4000))
  process.exit(1)
}

const newRed = [...failed].filter((n) => !baselineNames.has(n))
const turnedGreen = [...baselineNames].filter((n) => seen.has(n) && !failed.has(n))
const absent = [...baselineNames].filter((n) => !seen.has(n))

console.log(`unit suite: ${seen.size} tests, ${failed.size} failing; baseline: ${baselineNames.size} entries (upstream ${baseline.upstreamRef.slice(0, 7)})`)
let bad = false
if (newRed.length) {
  bad = true
  console.error(`\nFAIL: ${newRed.length} new red(s) outside the baseline:`)
  for (const n of newRed) console.error('  + ' + n)
}
if (turnedGreen.length) {
  bad = true
  console.error(`\nFAIL: ${turnedGreen.length} baseline test(s) turned green -- write them off (remove entries in the fixing commit):`)
  for (const n of turnedGreen) console.error('  - ' + n)
}
if (absent.length) {
  bad = true
  console.error(`\nFAIL: ${absent.length} baseline test(s) absent/renamed -- review required:`)
  for (const n of absent) console.error('  ? ' + n)
}
if (bad) process.exit(1)
console.log('OK: failing set equals the approved upstream-red baseline exactly.')