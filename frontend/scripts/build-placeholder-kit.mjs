/* WP25-3 — placeholder era-prop kit generator (code-face pipeline proof).
 *
 * Produces a tiny glTF 2.0 binary (.glb) with named low-poly box props at METRIC
 * sizes (1 unit = 1 metre, Y-up, base at y=0). Real era props come from t18 via
 * the supervision sign-off list (t1c scene v5 PASS); this placeholder proves the
 * GLTFLoader+Meshopt / unlit / metric / atlas+instancing / revealed-gated /
 * stagger pipeline and gates. Well under the 150KB/room budget.
 *
 * No external deps: hand-writes the glb (JSON chunk + BIN chunk). Run:
 *   node scripts/build-placeholder-kit.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public', 'diorama')
mkdirSync(outDir, { recursive: true })

/* metric prop dimensions (w, h, d) metres — A25 single source. */
export const PROP_METRICS = {
  desk: { w: 1.4, h: 0.75, d: 0.7 },
  chair: { w: 0.5, h: 0.9, d: 0.5 },
  bookcase: { w: 1.2, h: 2.0, d: 0.35 },
  fireplace: { w: 1.5, h: 1.2, d: 0.4 },
}

/* A box with base at y=0, centred in x/z. 24 verts (4/face) + flat normals. */
function makeBox(w, h, d) {
  const x = w / 2
  const z = d / 2
  const faces = [
    // +X
    {
      n: [1, 0, 0],
      v: [
        [x, 0, z],
        [x, 0, -z],
        [x, h, -z],
        [x, h, z],
      ],
    },
    // -X
    {
      n: [-1, 0, 0],
      v: [
        [-x, 0, -z],
        [-x, 0, z],
        [-x, h, z],
        [-x, h, -z],
      ],
    },
    // +Y (top)
    {
      n: [0, 1, 0],
      v: [
        [-x, h, z],
        [x, h, z],
        [x, h, -z],
        [-x, h, -z],
      ],
    },
    // -Y (bottom)
    {
      n: [0, -1, 0],
      v: [
        [-x, 0, -z],
        [x, 0, -z],
        [x, 0, z],
        [-x, 0, z],
      ],
    },
    // +Z
    {
      n: [0, 0, 1],
      v: [
        [-x, 0, z],
        [x, 0, z],
        [x, h, z],
        [-x, h, z],
      ],
    },
    // -Z
    {
      n: [0, 0, -1],
      v: [
        [x, 0, -z],
        [-x, 0, -z],
        [-x, h, -z],
        [x, h, -z],
      ],
    },
  ]
  const positions = []
  const normals = []
  const uvs = []
  const indices = []
  /* UV-01 3x2 box atlas cell per face (col,row): front/back/top row0,
   * bottom/left/right row1. glTF flipY=false (v=0 at image top). */
  const FACE_CELL = [
    [2, 1], // +X right
    [1, 1], // -X left
    [2, 0], // +Y top
    [0, 1], // -Y bottom
    [0, 0], // +Z front
    [1, 0], // -Z back
  ]
  faces.forEach((f, fi) => {
    const base = fi * 4
    const [col, row] = FACE_CELL[fi]
    const uMin = col / 3,
      uMax = (col + 1) / 3
    const vMin = row * 0.5,
      vMax = (row + 1) * 0.5
    /* face v order [bl,br,tr,tl] -> uv [（uMin,vMax),(uMax,vMax),(uMax,vMin),(uMin,vMin)] */
    const corners = [
      [uMin, vMax],
      [uMax, vMax],
      [uMax, vMin],
      [uMin, vMin],
    ]
    for (let k = 0; k < f.v.length; k++) {
      positions.push(...f.v[k])
      normals.push(...f.n)
      uvs.push(...corners[k])
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  })
  return { positions, normals, uvs, indices }
}

const props = Object.entries(PROP_METRICS).map(([name, m]) => ({
  name,
  ...makeBox(m.w, m.h, m.d),
}))

/* Pack BIN: per prop [positions f32][normals f32][indices u16], 4-byte aligned. */
const binParts = []
let offset = 0
const bufferViews = []
const accessors = []
const meshes = []
const nodes = []
const materials = []
const pad = (n) => (4 - (n % 4)) % 4

const colors = {
  desk: [0.42, 0.3, 0.2, 1],
  chair: [0.36, 0.26, 0.18, 1],
  bookcase: [0.3, 0.22, 0.16, 1],
  fireplace: [0.45, 0.4, 0.36, 1],
}

props.forEach((p, i) => {
  const pos = Float32Array.from(p.positions)
  const nor = Float32Array.from(p.normals)
  const uv = Float32Array.from(p.uvs)
  const idx = Uint16Array.from(p.indices)
  const posBytes = pos.byteLength
  const norBytes = nor.byteLength
  const uvBytes = uv.byteLength
  const idxBytes = idx.byteLength
  const bvBase = bufferViews.length
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: posBytes, target: 34962 })
  offset += posBytes + pad(posBytes)
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: norBytes, target: 34962 })
  offset += norBytes + pad(norBytes)
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: uvBytes, target: 34962 })
  offset += uvBytes + pad(uvBytes)
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: idxBytes, target: 34963 })
  offset += idxBytes + pad(idxBytes)
  const accBase = accessors.length
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let v = 0; v < pos.length; v += 3)
    for (let c = 0; c < 3; c++) {
      min[c] = Math.min(min[c], pos[v + c])
      max[c] = Math.max(max[c], pos[v + c])
    }
  accessors.push({
    bufferView: bvBase,
    componentType: 5126,
    count: pos.length / 3,
    type: 'VEC3',
    min,
    max,
  })
  accessors.push({
    bufferView: bvBase + 1,
    componentType: 5126,
    count: nor.length / 3,
    type: 'VEC3',
  })
  accessors.push({
    bufferView: bvBase + 2,
    componentType: 5126,
    count: uv.length / 2,
    type: 'VEC2',
  })
  accessors.push({ bufferView: bvBase + 3, componentType: 5123, count: idx.length, type: 'SCALAR' })
  materials.push({
    name: `${p.name}-mat`,
    pbrMetallicRoughness: {
      baseColorFactor: colors[p.name],
      metallicFactor: 0,
      roughnessFactor: 1,
    },
  })
  meshes.push({
    name: p.name,
    primitives: [
      {
        attributes: { POSITION: accBase, NORMAL: accBase + 1, TEXCOORD_0: accBase + 2 },
        indices: accBase + 3,
        material: i,
      },
    ],
  })
  nodes.push({ name: p.name, mesh: i })
  binParts.push(
    Buffer.from(pos.buffer),
    Buffer.alloc(pad(posBytes)),
    Buffer.from(nor.buffer),
    Buffer.alloc(pad(norBytes)),
    Buffer.from(uv.buffer),
    Buffer.alloc(pad(uvBytes)),
    Buffer.from(idx.buffer),
    Buffer.alloc(pad(idxBytes)),
  )
})

const bin = Buffer.concat(binParts)
const json = {
  asset: { version: '2.0', generator: 'wp25-3-placeholder-kit' },
  scene: 0,
  scenes: [{ nodes: nodes.map((_, i) => i) }],
  nodes,
  meshes,
  materials,
  accessors,
  bufferViews,
  buffers: [{ byteLength: bin.length }],
}
let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8')
jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(pad(jsonBuf.length), 0x20)])
const binPad = Buffer.alloc(pad(bin.length))
const binChunk = Buffer.concat([bin, binPad])

const total = 12 + 8 + jsonBuf.length + 8 + binChunk.length
const header = Buffer.alloc(12)
header.writeUInt32LE(0x46546c67, 0)
header.writeUInt32LE(2, 4)
header.writeUInt32LE(total, 8)
const jsonHeader = Buffer.alloc(8)
jsonHeader.writeUInt32LE(jsonBuf.length, 0)
jsonHeader.writeUInt32LE(0x4e4f534a, 4)
const binHeader = Buffer.alloc(8)
binHeader.writeUInt32LE(binChunk.length, 0)
binHeader.writeUInt32LE(0x004e4942, 4)

const glb = Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binChunk])
const out = join(outDir, 'kit-study-placeholder.glb')
writeFileSync(out, glb)
console.log(`wrote ${out} (${glb.length} bytes, ${props.length} props, budget 150KB=${150 * 1024})`)
if (glb.length > 150 * 1024) {
  console.error('OVER BUDGET')
  process.exit(1)
}
