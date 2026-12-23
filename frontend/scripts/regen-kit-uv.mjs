/* WP25-10 ① — regen-kit-uv.mjs (DEVIATION-WP25-UV-01 contract, REPORT-53 half-res).
 *
 * The study kit glb shells were exported with uv=null (t18 kit-uv-audit). This
 * script regenerates per-face box-projection UVs mapped to the t18 half-res atlas
 * 3x2 cell layout (box) / wrap+cap (cyl32), embeds the atlas PNG as the shell
 * baseColorTexture, and writes the glb back. No external deps (hand glb IO).
 *
 * Atlas cell contract (UV-01, glTF flipY=false convention -> v=0 at image TOP):
 *   image top half (v 0..0.5):    front(+Z) c0 | back(-Z) c1 | top(+Y) c2
 *   image bottom half (v .5..1):  bottom(-Y) c0 | left(-X) c1 | right(+X) c2
 *   u = (col + uf)/3 ; v = rowBase + vf*0.5  (rowBase 0 top / 0.5 bottom)
 * Face-domain projection (uf,vf in [0,1]):
 *   front/back: (x,y) ; top/bottom: (x,z) ; left/right: (z,y)
 * cyl32: side wrap u=theta/2pi, v=(y-minY)/h ; cap disc centred.
 *
 * Self-audit: per-node uv min/max must lie inside the assigned cell (C5 uv<=cell).
 * Run: node scripts/regen-kit-uv.mjs [--audit-only]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const KIT = path.join(ROOT, 'public/diorama/kit-study')

/* mesh-name -> atlas key (half-res). Secondary planes keep their own cutout maps
 * (removed/whitelisted at runtime by kitPipeline ②); only shells get atlas UV. */
const SHELL_ATLAS = {
  'partner-desk': 'desk',
  'banker-lamp-base': 'brass' /* R9': baked brass baseColorTexture (was plain factor) */,
  'banker-lamp-stem': 'brass',
  'banker-lamp-shade': 'lamp',
  inkwell: 'inkwell',
  'wingback-chair': 'wingback',
  bookcase: 'bookcase',
}
/* WP25-10 ②: desk-top secondary cutout planes are removed (true-3D shells with
 * atlas UV replace them). The wall-mounted mantel cutouts (portraits/candlestick)
 * are a separate procedural group (MANTEL_GROUP_CUTOUTS), NOT in the glb. */
const SECONDARY_NAMES = new Set([
  'partner-desk-front',
  'banker-lamp-front',
  'banker-lamp-side',
  'open-ledger',
  'inkwell-front',
  'wingback-front',
  'bookcase-front',
])
/* SPEC v1.2 R9' + DEVIATION-WP25-WINGBACK-PIN-UPDATE (t6 approved, VERDICT-PINUPDATE-
 * turn59): public atlas == pins58-refreshed sha. wingback pin 96e20707 VOID ->
 * lane derive authoritative c2d4b914 (512x512); runtime W mirror +/-2% = t14
 * geometry domain. brass = R9' baked base/stem baseColorTexture (64x64, pal8). */
const ATLAS_DIMS = {
  desk: [640, 480],
  wingback: [512, 512],
  bookcase: [512, 768],
  lamp: [256, 128],
  ledger: [100, 177],
  inkwell: [8, 12],
  brass: [64, 64],
}

function readGlb(file) {
  const buf = fs.readFileSync(file)
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not glb: ' + file)
  const jsonLen = buf.readUInt32LE(12)
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'))
  let off = 20 + jsonLen
  let bin = Buffer.alloc(0)
  while (off < buf.length) {
    const len = buf.readUInt32LE(off)
    const type = buf.readUInt32LE(off + 4)
    if (type === 0x004e4942) bin = buf.slice(off + 8, off + 8 + len)
    off += 8 + len
  }
  return { json, bin }
}

function align4(n) {
  return (n + 3) & ~3
}

/* Append a buffer to the BIN, return its byteOffset (4-aligned). */
function appendBin(chunks, data) {
  const byteOffset = chunks.reduce((s, c) => s + align4(c.length), 0)
  chunks.push(data)
  return byteOffset
}

function readVec3(bin, json, accIdx) {
  const a = json.accessors[accIdx]
  const bv = json.bufferViews[a.bufferView]
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0)
  const out = []
  for (let i = 0; i < a.count; i++)
    out.push([
      bin.readFloatLE(off + i * 12),
      bin.readFloatLE(off + i * 12 + 4),
      bin.readFloatLE(off + i * 12 + 8),
    ])
  return out
}
function readIndices(bin, json, accIdx) {
  const a = json.accessors[accIdx]
  const bv = json.bufferViews[a.bufferView]
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0)
  const out = []
  for (let i = 0; i < a.count; i++)
    out.push(
      a.componentType === 5123 ? bin.readUInt16LE(off + i * 2) : bin.readUInt32LE(off + i * 4),
    )
  return out
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
function norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/* classify a face normal to one of six axis faces. */
function faceOf(n) {
  const ax = Math.abs(n[0]),
    ay = Math.abs(n[1]),
    az = Math.abs(n[2])
  if (az >= ax && az >= ay) return n[2] > 0 ? 'front' : 'back'
  if (ay >= ax && ay >= az) return n[1] > 0 ? 'top' : 'bottom'
  return n[0] > 0 ? 'right' : 'left'
}
const CELL = {
  front: [0, 0],
  back: [1, 0],
  top: [2, 0],
  bottom: [0, 0.5],
  left: [1, 0.5],
  right: [2, 0.5],
}

/* per-face domain projection -> (uf,vf) in [0,1] using box extents. */
function faceUV(face, p, mn, mx) {
  const nx = (v, lo, hi) => (hi === lo ? 0 : (v - lo) / (hi - lo))
  switch (face) {
    case 'front':
      return [nx(p[0], mn[0], mx[0]), nx(p[1], mn[1], mx[1])]
    case 'back':
      return [1 - nx(p[0], mn[0], mx[0]), nx(p[1], mn[1], mx[1])]
    case 'top':
      return [nx(p[0], mn[0], mx[0]), 1 - nx(p[2], mn[2], mx[2])]
    case 'bottom':
      return [nx(p[0], mn[0], mx[0]), nx(p[2], mn[2], mx[2])]
    case 'right':
      return [1 - nx(p[2], mn[2], mx[2]), nx(p[1], mn[1], mx[1])]
    case 'left':
      return [nx(p[2], mn[2], mx[2]), nx(p[1], mn[1], mx[1])]
  }
}

/* UV-01 addendum ② pixel-cell mapping: the face UV maps to the cell CONTENT
 * region, inset by the atlas gutter (4px half-res) so the black cell separator
 * is never sampled (gutter not in uv; clears the 8 gutter violations). */
const GUTTER_PX = 4
function cellUV(face, uf, vf, aw, ah) {
  const [col, rowBase] = CELL[face]
  const row = rowBase === 0 ? 0 : 1
  const cw = aw / 3,
    ch = ah / 2
  const uMin = (col * cw + GUTTER_PX) / aw,
    uMax = ((col + 1) * cw - GUTTER_PX) / aw
  const vMin = (row * ch + GUTTER_PX) / ah,
    vMax = ((row + 1) * ch - GUTTER_PX) / ah
  return [uMin + uf * (uMax - uMin), vMin + vf * (vMax - vMin)]
}

/* Build non-indexed POSITION/NORMAL/TEXCOORD_0 for a box shell with per-face UV. */
function regenBox(pos, idx, atlasKey) {
  const mn = [Infinity, Infinity, Infinity],
    mx = [-Infinity, -Infinity, -Infinity]
  for (const p of pos)
    for (let k = 0; k < 3; k++) {
      mn[k] = Math.min(mn[k], p[k])
      mx[k] = Math.max(mx[k], p[k])
    }
  const P = [],
    N = [],
    UV = []
  const faces = {}
  const [aw, ah] = ATLAS_DIMS[atlasKey]
  for (let t = 0; t < idx.length; t += 3) {
    const a = pos[idx[t]],
      b = pos[idx[t + 1]],
      c = pos[idx[t + 2]]
    const n = norm(cross(sub(b, a), sub(c, a)))
    const face = faceOf(n)
    faces[face] = (faces[face] || 0) + 1
    for (const p of [a, b, c]) {
      const [uf, vf] = faceUV(face, p, mn, mx)
      const [u, v] = cellUV(face, uf, vf, aw, ah)
      P.push(p)
      N.push(n)
      UV.push([u, v])
    }
  }
  return { P, N, UV, faces, mn, mx, atlasKey }
}

/* cyl32 wrap UV, INDEXED (keep original 66 verts + indices to stay within the
 * <=150KB/room budget; the u=0/1 seam on tiny lamp/inkwell props is negligible).
 * side u=theta/2pi v=y/h; cap centre verts (radial<r*0.3) -> disc centre. */
function regenCyl(pos, idx, nrm, atlasKey) {
  const mn = [Infinity, Infinity, Infinity],
    mx = [-Infinity, -Infinity, -Infinity]
  for (const p of pos)
    for (let k = 0; k < 3; k++) {
      mn[k] = Math.min(mn[k], p[k])
      mx[k] = Math.max(mx[k], p[k])
    }
  const h = mx[1] - mn[1] || 1
  const cx = (mn[0] + mx[0]) / 2,
    cz = (mn[2] + mx[2]) / 2
  const r = Math.max(mx[0] - cx, mx[2] - cz) || 1
  const UV = pos.map((p) => {
    const radial = Math.hypot(p[0] - cx, p[2] - cz)
    if (radial < r * 0.3) {
      /* UV-01 addendum ①: cap disc centre -> u∈[0.75,1] region (t18 lamp atlas
       * disc at right); centre (0.875, 0.5). Cap rim verts share the side wrap. */
      return [0.875, 0.5]
    }
    const theta = Math.atan2(p[2] - cz, p[0] - cx)
    /* side wrap -> u∈[0,0.75] (t18 lamp atlas wrap region, left 3/4). */
    return [((theta / (2 * Math.PI) + 1) % 1) * 0.75, (p[1] - mn[1]) / h]
  })
  return { P: pos, N: nrm, UV, idx, faces: { wrap: idx.length / 3 }, mn, mx, atlasKey }
}

function f32Buf(arrs) {
  const b = Buffer.alloc(arrs.length * 12)
  arrs.forEach((a, i) => {
    b.writeFloatLE(a[0], i * 12)
    b.writeFloatLE(a[1], i * 12 + 4)
    b.writeFloatLE(a[2], i * 12 + 8)
  })
  return b
}
function f32Buf2(arrs) {
  const b = Buffer.alloc(arrs.length * 8)
  arrs.forEach((a, i) => {
    b.writeFloatLE(a[0], i * 8)
    b.writeFloatLE(a[1], i * 8 + 4)
  })
  return b
}

/* WP25-10 D1 KIT-SHAPE (U1-REV pinned: low-poly recognisable kit, NOT 8-vert box
 * proxies). Each prop is a composite of low-poly box parts (desk kneehole +
 * drawer pedestals; wingback back/wings/arms/seat; bookcase frame/shelves/cornice)
 * plus a dome lamp shade; every part face maps to its atlas cell (pixel-cell
 * gutter-inset). Metres follow PROP_METRICS / STUDY_PROP_METRICS (+-2%). */
function boxPart(w, h, d, x, y, z, atlasKey) {
  const x0 = x - w / 2,
    x1 = x + w / 2,
    y0 = y - h / 2,
    y1 = y + h / 2,
    z0 = z - d / 2,
    z1 = z + d / 2
  const pos = [
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1], // front +Z
    [x1, y0, z0],
    [x0, y0, z0],
    [x0, y1, z0],
    [x1, y1, z0], // back -Z
    [x0, y1, z1],
    [x1, y1, z1],
    [x1, y1, z0],
    [x0, y1, z0], // top +Y
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y0, z1],
    [x0, y0, z1], // bottom -Y
    [x1, y0, z1],
    [x1, y0, z0],
    [x1, y1, z0],
    [x1, y1, z1], // right +X
    [x0, y0, z0],
    [x0, y0, z1],
    [x0, y1, z1],
    [x0, y1, z0], // left -X
  ]
  const idx = []
  for (let f = 0; f < 6; f++) {
    const b = f * 4
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  return regenBox(pos, idx, atlasKey)
}
function mergeParts(parts) {
  const P = [],
    N = [],
    UV = []
  for (const p of parts) {
    P.push(...p.P)
    N.push(...p.N)
    UV.push(...p.UV)
  }
  return { P, N, UV, idx: undefined, faces: { parts: parts.length } }
}
/* Dome lamp shade: upper hemisphere, side wrap UV u∈[0,0.75] (teal glass atlas).
 * h = dome rise (m) separate from r = equator radius so the composition top
 * matches the registered desk-lamp height (1.20m) within +-2%. */
function domeShade(cx, cy, cz, r, h, atlasKey) {
  const rings = 6,
    segs = 16
  const P = [],
    N = [],
    UV = [],
    idx = []
  for (let ri = 0; ri <= rings; ri++) {
    const phi = (ri / rings) * (Math.PI / 2) // 0 equator -> pi/2 pole
    const y = cy + h * Math.sin(phi)
    const rr = r * Math.cos(phi)
    for (let si = 0; si <= segs; si++) {
      const theta = (si / segs) * 2 * Math.PI
      const x = cx + rr * Math.cos(theta)
      const z = cz + rr * Math.sin(theta)
      P.push([x, y, z])
      N.push(norm([x - cx, (y - cy) * (r / h), z - cz]))
      /* pole verts (radial < r*0.3) map to the cap disc centre (u∈[0.75,1]);
       * ring verts use the side wrap u∈[0,0.75] (C5 cyl wrap/cap contract). */
      UV.push(rr < r * 0.3 ? [0.875, 0.5] : [(si / segs) * 0.75, Math.sin(phi)])
    }
  }
  for (let ri = 0; ri < rings; ri++)
    for (let si = 0; si < segs; si++) {
      const a = ri * (segs + 1) + si,
        b = a + segs + 1
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  return { P, N, UV, idx, faces: { dome: 1 } }
}
function lowPolyShape(nm, atlasKey, origPos) {
  switch (nm) {
    case 'partner-desk':
      /* kneehole desk: top slab + two drawer pedestals (centre kneehole gap). */
      /* SPEC v1.2 R9': desk W/D regen 1.5/0.8 (1.4/0.7 void); pedestals shift to
       * +/-0.52 so the outer edge stays inside the 1.5 top slab. */
      return mergeParts([
        boxPart(1.5, 0.06, 0.8, 0, 0.72, 0, atlasKey),
        boxPart(0.42, 0.69, 0.7, -0.52, 0.345, 0, atlasKey),
        boxPart(0.42, 0.69, 0.7, 0.52, 0.345, 0, atlasKey),
      ])
    case 'wingback-chair':
      /* recognisable wingback: tall button-tufted back (rise 1.0) + pronounced
       * forward wings + rolled arms + thick seat cushion (bbox height 1.0m). */
      return mergeParts([
        boxPart(0.75, 1.0, 0.14, 0, 0.5, -0.33, atlasKey),
        boxPart(0.6, 0.2, 0.6, 0, 0.43, 0.08, atlasKey),
        boxPart(0.16, 0.32, 0.66, -0.3, 0.59, 0.07, atlasKey),
        boxPart(0.16, 0.32, 0.66, 0.3, 0.59, 0.07, atlasKey),
        boxPart(0.16, 0.5, 0.3, -0.3, 0.75, -0.18, atlasKey),
        boxPart(0.16, 0.5, 0.3, 0.3, 0.75, -0.18, atlasKey),
      ])
    case 'bookcase':
      /* frame + cornice + 5 shelf recesses (SPEC v1.1 R8; bbox height 2.2m). */
      return mergeParts([
        boxPart(1.2, 2.08, 0.35, 0, 1.04, 0, atlasKey),
        boxPart(1.3, 0.12, 0.42, 0, 2.14, 0, atlasKey),
        boxPart(1.1, 0.04, 0.3, 0, 0.4, 0.03, atlasKey),
        boxPart(1.1, 0.04, 0.3, 0, 0.8, 0.03, atlasKey),
        boxPart(1.1, 0.04, 0.3, 0, 1.2, 0.03, atlasKey),
        boxPart(1.1, 0.04, 0.3, 0, 1.6, 0.03, atlasKey),
        boxPart(1.1, 0.04, 0.3, 0, 2.0, 0.03, atlasKey),
      ])
    case 'banker-lamp-shade': {
      /* dome shade centred on the original shade bbox. */
      const mn = [Infinity, Infinity, Infinity],
        mx = [-Infinity, -Infinity, -Infinity]
      for (const p of origPos)
        for (let k = 0; k < 3; k++) {
          mn[k] = Math.min(mn[k], p[k])
          mx[k] = Math.max(mx[k], p[k])
        }
      const cx = (mn[0] + mx[0]) / 2,
        cz = (mn[2] + mx[2]) / 2
      const r = Math.max(mx[0] - cx, mx[2] - cz) || 0.18
      /* composition top 1.20m registered (STUDY_PROP_METRICS desk-lamp h1.2). */
      return domeShade(cx, mn[1], cz, r, 1.2 - mn[1], atlasKey)
    }
    default:
      return null
  }
}

function processGlb(file, auditOnly) {
  const { json, bin } = readGlb(file)
  const name = path.basename(file)
  /* collect atlas keys needed by this glb's shells. */
  const needed = new Set()
  const nodeByMesh = {}
  json.nodes.forEach((n) => {
    if (n.mesh !== undefined) nodeByMesh[n.mesh] = n.name
  })
  json.meshes.forEach((m, mi) => {
    const nm = nodeByMesh[mi]
    if (SHELL_ATLAS[nm]) needed.add(SHELL_ATLAS[nm])
  })
  const report = { file: name, nodes: {} }
  if (auditOnly) {
    /* audit current uv state only. */
    json.meshes.forEach((m, mi) => {
      const nm = nodeByMesh[mi]
      const prim = m.primitives[0]
      report.nodes[nm] = {
        hasUV: prim.attributes.TEXCOORD_0 !== undefined,
        verts: json.accessors[prim.attributes.POSITION].count,
      }
    })
    return report
  }

  /* Rebuild a SHELLS-ONLY glb from scratch: fresh BIN holds only the regenerated
   * shell geometry + the half-res atlas PNGs. All original per-mesh textures and
   * secondary cutout planes are dropped (② true-3D replaces them) -> minimal bytes
   * for the <=150KB/room budget (⑤ final measure). */
  const chunks = []
  const newBufferViews = []
  const newAccessors = []
  const newImages = []
  const newTextures = []
  const newSamplers = []
  const atlasTex = {}
  const appendChunk = (data) => {
    const byteOffset = chunks.reduce((s, c) => s + align4(c.length), 0)
    chunks.push(data)
    return byteOffset
  }
  for (const key of needed) {
    const png = fs.readFileSync(path.join(KIT, `atlas-${key}-half.png`))
    const byteOffset = appendChunk(png)
    const bvIdx = newBufferViews.length
    newBufferViews.push({ buffer: 0, byteOffset, byteLength: png.length })
    const imgIdx = newImages.length
    newImages.push({ mimeType: 'image/png', bufferView: bvIdx })
    const sampIdx = newSamplers.length
    newSamplers.push({ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 })
    const texIdx = newTextures.length
    newTextures.push({ sampler: sampIdx, source: imgIdx })
    atlasTex[key] = texIdx
  }

  const newMeshes = []
  const newNodes = []
  const newMaterials = []
  const meshRemap = new Map()
  const matRemap = new Map()
  json.meshes.forEach((m, mi) => {
    const nm = nodeByMesh[mi]
    const atlasKey = SHELL_ATLAS[nm]
    const prim = m.primitives[0]
    if (!atlasKey || SECONDARY_NAMES.has(nm)) {
      report.nodes[nm] = {
        removed: true,
        reason: SECONDARY_NAMES.has(nm) ? 'secondary-cutout' : 'non-shell',
      }
      return
    }
    const pos = readVec3(bin, json, prim.attributes.POSITION)
    const idx =
      prim.indices !== undefined ? readIndices(bin, json, prim.indices) : pos.map((_, i) => i)
    /* banker-lamp-shade uses the lamp cyl-wrap atlas (wrap u[0,0.75] + cap disc
     * u[0.75,1]); treat it as cyl for UV even though its shell is a box volume
     * (C5 turn47: shade wrap must be x0.75, not 3x2 box cells). */
    const isCyl = pos.length > 8 || nm === 'banker-lamp-shade'
    const nrm =
      isCyl && prim.attributes.NORMAL !== undefined
        ? readVec3(bin, json, prim.attributes.NORMAL)
        : null
    /* D1: low-poly recognisable shape replaces the 8-vert box proxy. */
    const lp = lowPolyShape(nm, atlasKey, pos)
    const g =
      lp ||
      (isCyl
        ? regenCyl(pos, idx, nrm || pos.map(() => [0, 1, 0]), atlasKey)
        : regenBox(pos, idx, atlasKey))
    const addAcc = (buf, type, count) => {
      const byteOffset = appendChunk(buf)
      const bvIdx = newBufferViews.length
      newBufferViews.push({ buffer: 0, byteOffset, byteLength: buf.length })
      const accIdx = newAccessors.length
      newAccessors.push({ bufferView: bvIdx, componentType: 5126, count, type })
      return accIdx
    }
    const pAcc = addAcc(f32Buf(g.P), 'VEC3', g.P.length)
    const nAcc = addAcc(f32Buf(g.N), 'VEC3', g.N.length)
    const uvAcc = addAcc(f32Buf2(g.UV), 'VEC2', g.UV.length)
    let idxAcc
    if (g.idx) {
      const ib = Buffer.alloc(g.idx.length * 2)
      g.idx.forEach((v, i) => ib.writeUInt16LE(v, i * 2))
      const byteOffset = appendChunk(ib)
      const bvIdx = newBufferViews.length
      newBufferViews.push({ buffer: 0, byteOffset, byteLength: ib.length })
      idxAcc = newAccessors.length
      newAccessors.push({
        bufferView: bvIdx,
        componentType: 5123,
        count: g.idx.length,
        type: 'SCALAR',
      })
    }
    let uMin = Infinity,
      uMax = -Infinity,
      vMin = Infinity,
      vMax = -Infinity
    for (const [u, v] of g.UV) {
      uMin = Math.min(uMin, u)
      uMax = Math.max(uMax, u)
      vMin = Math.min(vMin, v)
      vMax = Math.max(vMax, v)
    }
    report.nodes[nm] = {
      atlas: atlasKey,
      kind: lp ? 'lowpoly' : isCyl ? 'cyl32' : 'box',
      verts: g.P.length,
      faces: g.faces,
      uv: {
        uMin: +uMin.toFixed(4),
        uMax: +uMax.toFixed(4),
        vMin: +vMin.toFixed(4),
        vMax: +vMax.toFixed(4),
      },
    }
    /* material: atlas baseColorTexture, unlit-friendly white factor. D6:
     * the lamp stem AND base are solid brass (pal8 [132,98,39]) — no atlas map
     * (the green glass is reserved for the dome shade). */
    const matIdx = newMaterials.length
    /* SPEC v1.2 R9': ALL shells (incl. lamp base/stem) carry a baked
     * baseColorTexture; the former plain-brass baseColorFactor gap is closed
     * (base/stem sample the baked brass atlas-brass-half.png). */
    newMaterials.push({
      name: nm,
      pbrMetallicRoughness: {
        baseColorTexture: { index: atlasTex[atlasKey], texCoord: 0 },
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0,
        roughnessFactor: 1,
      },
      doubleSided: true,
    })
    const newMi = newMeshes.length
    const primOut = {
      attributes: { POSITION: pAcc, NORMAL: nAcc, TEXCOORD_0: uvAcc },
      material: matIdx,
      mode: 4,
    }
    if (idxAcc !== undefined) primOut.indices = idxAcc
    newMeshes.push({ name: nm, primitives: [primOut] })
    meshRemap.set(mi, newMi)
  })
  /* nodes: keep only shell nodes (preserve translation/rotation/scale if any). */
  json.nodes.forEach((n) => {
    if (n.mesh !== undefined && meshRemap.has(n.mesh)) {
      newNodes.push({ ...n, mesh: meshRemap.get(n.mesh) })
    }
  })

  const totalBin = chunks.reduce((s, c) => s + align4(c.length), 0)
  const newJson = {
    asset: json.asset,
    scene: 0,
    scenes: [{ nodes: newNodes.map((_, i) => i) }],
    nodes: newNodes,
    meshes: newMeshes,
    materials: newMaterials,
    accessors: newAccessors,
    bufferViews: newBufferViews,
    images: newImages,
    textures: newTextures,
    samplers: newSamplers,
    buffers: [{ byteLength: totalBin }],
  }
  /* assemble glb */
  const jsonBuf = Buffer.from(JSON.stringify(newJson), 'utf8')
  const jsonPad = align4(jsonBuf.length)
  const jsonChunk = Buffer.alloc(jsonPad, 0x20)
  jsonBuf.copy(jsonChunk)
  const binBuf = Buffer.alloc(totalBin)
  let o = 0
  for (const c of chunks) {
    c.copy(binBuf, o)
    o += align4(c.length)
  }
  const total = 12 + 8 + jsonPad + 8 + binBuf.length
  const out = Buffer.alloc(total)
  out.writeUInt32LE(0x46546c67, 0)
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(total, 8)
  out.writeUInt32LE(jsonPad, 12)
  out.writeUInt32LE(0x4e4f534a, 16)
  jsonChunk.copy(out, 20)
  let bo = 20 + jsonPad
  out.writeUInt32LE(binBuf.length, bo)
  out.writeUInt32LE(0x004e4942, bo + 4)
  binBuf.copy(out, bo + 8)
  fs.writeFileSync(file, out)
  report.bytes = out.length
  return report
}

const auditOnly = process.argv.includes('--audit-only')
const files = ['desk-lamp.glb', 'wingback-chair.glb', 'bookcase.glb']
const reports = files.map((f) => processGlb(path.join(KIT, f), auditOnly))
console.log(JSON.stringify(reports, null, 2))
