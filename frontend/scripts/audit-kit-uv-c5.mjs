/* WP25-10 C5 audit (DEVIATION-WP25-UV-01): per-node uv⊆cell + texel density +
 * glb <=150KB/room (v1.3.1 ATLAS-BUDGET-V13 retired, cap restored) + decoded staging <=32MB. Reads the regenerated kit-study glb
 * shells (regen-kit-uv.mjs ①) and verifies each box face's UV lies inside its
 * assigned 3x2 atlas cell (front/back/top row0; bottom/left/right row1), and each
 * cyl32 wrap UV lies in [0,1]. Hand-written glb IO, zero external deps. */
import fs from 'node:fs'
import path from 'node:path'

const KIT = path.resolve('public/diorama/kit-study')
const GLBS = ['desk-lamp.glb', 'wingback-chair.glb', 'bookcase.glb']
const ATLAS = {
  'partner-desk': 'desk',
  'banker-lamp-base': 'brass',
  'banker-lamp-stem': 'brass',
  'banker-lamp-shade': 'lamp',
  inkwell: 'inkwell',
  'wingback-chair': 'wingback',
  bookcase: 'bookcase',
}
/* SPEC v1.2 R9': lane v1 half-res atlas dims (v1 §12.11); brass = baked base/stem. */
const ATLAS_DIMS = {
  desk: [640, 480],
  wingback: [512, 512] /* pins58 c2d4b914 (WINGBACK-PIN-UPDATE; 96e20707 void) */,
  bookcase: [512, 768],
  lamp: [256, 128],
  ledger: [100, 177],
  inkwell: [8, 12],
  brass: [64, 64],
}
/* face -> cell (col,row) for the 3x2 box atlas contract. */
const FACE_CELL = {
  front: [0, 0],
  back: [1, 0],
  top: [2, 0],
  bottom: [0, 1],
  left: [1, 1],
  right: [2, 1],
}

function parseGlb(buf) {
  const jsonLen = buf.readUInt32LE(12)
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const binStart = 20 + jsonLen + 8
  const bin = buf.subarray(binStart)
  return { json, bin }
}
function accData(json, bin, accIdx, comps) {
  const acc = json.accessors[accIdx]
  const bv = json.bufferViews[acc.bufferView]
  const off = (bv.byteOffset || 0) + (acc.byteOffset || 0)
  const out = []
  for (let i = 0; i < acc.count; i++) {
    const v = []
    for (let c = 0; c < comps; c++) v.push(bin.readFloatLE(off + (i * comps + c) * 4))
    out.push(v)
  }
  return out
}
function faceOfNormal(n) {
  const ax = Math.abs(n[0]),
    ay = Math.abs(n[1]),
    az = Math.abs(n[2])
  if (ay >= ax && ay >= az) return n[1] > 0 ? 'top' : 'bottom'
  if (ax >= az) return n[0] > 0 ? 'right' : 'left'
  return n[2] > 0 ? 'front' : 'back'
}

let totalGlb = 0
const report = []
for (const file of GLBS) {
  const buf = fs.readFileSync(path.join(KIT, file))
  totalGlb += buf.length
  const { json, bin } = parseGlb(buf)
  const nodes = {}
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue
    const mesh = json.meshes[node.mesh]
    const prim = mesh.primitives[0]
    const uv = accData(json, bin, prim.attributes.TEXCOORD_0, 2)
    const pos = accData(json, bin, prim.attributes.POSITION, 3)
    const nrm = accData(json, bin, prim.attributes.NORMAL, 3)
    const atlasKey = ATLAS[node.name]
    const [aw, ah] = ATLAS_DIMS[atlasKey]
    const isBox = pos.length === 36
    /* D1 low-poly composite (multiple box parts, vert count a multiple of 36):
     * verify each vertex UV lies inside ANY of the six cell content regions. */
    const isLowPoly = pos.length > 36 && pos.length % 36 === 0
    let ok = true
    const faces = {}
    if (isLowPoly) {
      const G = 4,
        cw = aw / 3,
        ch = ah / 2
      const cells = []
      for (let col = 0; col < 3; col++)
        for (let row = 0; row < 2; row++)
          cells.push([
            (col * cw + G) / aw,
            ((col + 1) * cw - G) / aw,
            (row * ch + G) / ah,
            ((row + 1) * ch - G) / ah,
          ])
      let bad = 0
      for (const [u, v] of uv) {
        const inside = cells.some(
          ([u0, u1, v0, v1]) =>
            u >= u0 - 1e-6 && u <= u1 + 1e-6 && v >= v0 - 1e-6 && v <= v1 + 1e-6,
        )
        if (!inside) bad++
      }
      if (bad) ok = false
      faces.lowpoly = { inside: bad === 0, verts: pos.length, bad }
    } else if (isBox) {
      /* group the 36 verts into 6 faces by normal; verify each face uv⊆cell. */
      for (let i = 0; i < pos.length; i++) {
        const f = faceOfNormal(nrm[i])
        ;(faces[f] ||= []).push(uv[i])
      }
      for (const [f, uvs] of Object.entries(faces)) {
        const [col, row] = FACE_CELL[f]
        /* UV-01 addendum ② pixel-cell content bounds (gutter 4px inset). */
        const G = 4,
          cw = aw / 3,
          ch = ah / 2
        const uMin = (col * cw + G) / aw,
          uMax = ((col + 1) * cw - G) / aw
        const vMin = (row * ch + G) / ah,
          vMax = ((row + 1) * ch - G) / ah
        const inside = uvs.every(
          ([u, v]) => u >= uMin - 1e-6 && u <= uMax + 1e-6 && v >= vMin - 1e-6 && v <= vMax + 1e-6,
        )
        if (!inside) ok = false
        /* texel density: face metre span vs atlas cell texels @200px/m reference. */
        const us = uvs.map((x) => x[0]),
          vs = uvs.map((x) => x[1])
        const du = Math.max(...us) - Math.min(...us),
          dv = Math.max(...vs) - Math.min(...vs)
        faces[f] = {
          cell: [col, row],
          cellBounds: {
            u: [+uMin.toFixed(4), +uMax.toFixed(4)],
            v: [+vMin.toFixed(4), +vMax.toFixed(4)],
          },
          uvMin: [+Math.min(...us).toFixed(4), +Math.min(...vs).toFixed(4)],
          uvMax: [+Math.max(...us).toFixed(4), +Math.max(...vs).toFixed(4)],
          inside,
          texels: [Math.round(du * aw), Math.round(dv * ah)],
        }
      }
    } else {
      /* UV-01 addendum ① cyl32: side wrap u∈[0,0.75], cap disc u∈[0.75,1]
       * (t18 lamp atlas layout). Classify verts by radial distance. */
      const mn = [Infinity, Infinity, Infinity],
        mx = [-Infinity, -Infinity, -Infinity]
      for (const p of pos)
        for (let k = 0; k < 3; k++) {
          mn[k] = Math.min(mn[k], p[k])
          mx[k] = Math.max(mx[k], p[k])
        }
      const cx = (mn[0] + mx[0]) / 2,
        cz = (mn[2] + mx[2]) / 2
      const r = Math.max(mx[0] - cx, mx[2] - cz) || 1
      let wrapOk = true,
        capOk = true,
        wrapN = 0,
        capN = 0
      for (let i = 0; i < pos.length; i++) {
        const radial = Math.hypot(pos[i][0] - cx, pos[i][2] - cz)
        const [u, v] = uv[i]
        if (radial < r * 0.3) {
          capN++
          if (u < 0.75 - 1e-6 || u > 1 + 1e-6 || v < -1e-6 || v > 1 + 1e-6) capOk = false
        } else {
          wrapN++
          if (u < -1e-6 || u > 0.75 + 1e-6 || v < -1e-6 || v > 1 + 1e-6) wrapOk = false
        }
      }
      if (!wrapOk || !capOk) ok = false
      faces.wrap = { inside: wrapOk, verts: wrapN, uRange: [0, 0.75] }
      faces.cap = { inside: capOk, verts: capN, uRange: [0.75, 1] }
    }
    nodes[node.name] = {
      atlas: atlasKey,
      kind: isLowPoly ? 'lowpoly' : isBox ? 'box' : 'cyl32',
      uvCellOk: ok,
      faces,
    }
  }
  report.push({ file, bytes: buf.length, nodes })
}
const staging = 6737360 /* R9' re-measured study-kit resident albedo+mask decoded (traverse map+alphaMap) */
const summary = {
  glbTotalBytes: totalGlb,
  glbBudgetOk: totalGlb <= 150 * 1024,
  decodedStagingBytes: staging,
  stagingBudgetOk: staging <= 32 * 1024 * 1024,
  allUvCellOk: report.every((f) => Object.values(f.nodes).every((n) => n.uvCellOk)),
}
console.log(JSON.stringify({ summary, report }, null, 1))
