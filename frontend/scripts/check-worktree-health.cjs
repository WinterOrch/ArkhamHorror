#!/usr/bin/env node
// Worktree health preflight for the partial-clone (blob:none) environment.
//
// WHY THIS EXISTS
// ---------------
// This repo is cloned with `--filter=blob:none` and ~13k tracked files carry
// the skip-worktree index bit. `git status` then reports CLEAN even when those
// files are missing from disk, and unit tests fail with ENOENT / missing
// locale keys that look like upstream breakage but are local environment
// damage. A previous agent session materialized these files for a baseline
// measurement and then DELETED them again to "restore the original disk
// state", silently re-breaking the suite (docs/mobile-ux-delivery.md, P4
// ledger). This script makes that state visible and loud.
//
// RULES FOR AGENTS WORKING IN THIS CLONE
// 1. Never delete tracked files to "restore disk state". Materialized files
//    are the correct state; the skip-worktree bit keeps them out of commits.
// 2. Never mass-clear skip-worktree bits (`git update-index --no-skip-worktree`
//    on bulk lists): git would then see 13k phantom deletions/changes and the
//    next commit could record them. Clearing is a supervisor-approved,
//    per-file operation only.
// 3. Avoid blob-touching git commands (`git ls-tree -l`, `git archive`,
//    `git checkout` of missing paths): they lazy-fetch from the promisor
//    remote (github.com), which is network-blocked here, and hang.
//    Restore missing files from cdn.jsdelivr.net/gh/WinterOrch/ArkhamHorror@<sha>/
//    or codeload.github.com tarballs instead (both reachable).
//
// Usage: node scripts/check-worktree-health.cjs   (exit 1 if files missing)
// Only reads the index (`git ls-files -v`) -- no blob access, no network.

const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..', '..')
const out = execFileSync('git', ['ls-files', '-v'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

let flagged = 0
const missing = []
for (const line of out.split('\n')) {
  if (line[0] !== 'S') continue
  flagged++
  const file = line.slice(2)
  if (!fs.existsSync(path.join(root, file))) missing.push(file)
}

if (missing.length === 0) {
  console.log(`worktree health OK: ${flagged} skip-worktree entries, all present on disk`)
  process.exit(0)
}

console.error(`worktree health BROKEN: ${missing.length}/${flagged} skip-worktree files missing from disk.`)
console.error('git status will still look clean. Tests will fail with ENOENT / missing translations.')
console.error('First 20 missing:')
for (const f of missing.slice(0, 20)) console.error('  ' + f)
console.error('Restore via jsDelivr/codeload (see script header). Do NOT delete materialized files,')
console.error('do NOT mass-clear skip-worktree bits, do NOT "fix" tests to accommodate this state.')
process.exit(1)