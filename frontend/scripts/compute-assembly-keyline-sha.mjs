#!/usr/bin/env node
/* SPEC v1.2 R14' / F3 (VERDICT-SCENE-SPEC-v12 receipt hygiene): reproducible
 * assembly key-line sha computation. The CI receipt must attach the sha of the
 * roof-geometry key lines so the acceptor can re-derive it from the pinned HEAD
 * blob without trusting a hand-copied number (the R1 receipt 3.66/3.00 mismatch
 * defect). Convention 239fe6e8: extract by CONTENT anchors (not fixed line
 * numbers, which drift), hash the exact bytes, print the lines for audit.
 *
 *   node scripts/compute-assembly-keyline-sha.mjs [git-ref]   (default HEAD)
 *
 * Authority = `git show <ref>:<path>` blob (R12 live-frame==HEAD). Key lines:
 *   buildingAssembly.ts : `const roofW =` .. `group.add(chimMesh)` (roof/gable/
 *                         chimney geometry incl. R1' full-span renderOrder).
 *   houseLayout.ts      : SHELL roof constants (roofAngleDeg / roofHalfSpan /
 *                         roofRise / ridgeDatum / roofSlope / chimneyBase /
 *                         chimneyTop).
 * sha256( buildingAssemblyKeyLines + "\n---\n" + houseLayoutKeyLines ).
 */
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const ref = process.argv[2] ?? 'HEAD'
const BA = 'frontend/src/arkham/components/3d/buildingAssembly.ts'
const HL = 'frontend/src/arkham/components/3d/houseLayout.ts'
const blob = (p) => execSync(`git show ${ref}:${p}`, { maxBuffer: 64 * 1024 * 1024 }).toString()

/* buildingAssembly: roof geometry block, content-anchored inclusive range. */
const baLines = blob(BA).split('\n')
const start = baLines.findIndex((l) => l.includes('const roofW ='))
const end = baLines.findIndex((l) => l.includes('group.add(chimMesh)'))
if (start < 0 || end < 0 || end < start)
  throw new Error(`roof block anchors not found (start=${start} end=${end})`)
const baKey = baLines.slice(start, end + 1)

/* houseLayout: SHELL roof constants, content-anchored (order preserved). */
const hlLines = blob(HL).split('\n')
const anchors = [
  'roofAngleDeg:',
  'roofHalfSpan:',
  'roofRise:',
  'ridgeDatum:',
  'roofSlope:',
  'chimneyBase:',
  'chimneyTop:',
]
const hlKey = anchors.map((a) => {
  const line = hlLines.find((l) => l.includes(a))
  if (!line) throw new Error(`SHELL anchor not found: ${a}`)
  return line
})

const payload = baKey.join('\n') + '\n---\n' + hlKey.join('\n')
const sha = createHash('sha256').update(payload).digest('hex')
console.log(`ref: ${ref}`)
console.log(`buildingAssembly key lines: L${start + 1}-L${end + 1} (${baKey.length} lines)`)
console.log(`houseLayout SHELL anchors: ${anchors.length} lines`)
console.log(`assembly key-line sha256: ${sha}`)
if (process.argv.includes('--lines')) {
  console.log('--- buildingAssembly ---')
  baKey.forEach((l, i) => console.log(`${start + 1 + i}: ${l}`))
  console.log('--- houseLayout ---')
  hlKey.forEach((l) => console.log(l))
}
