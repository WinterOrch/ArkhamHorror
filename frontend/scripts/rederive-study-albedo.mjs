/* WP25-10 round-2 ① — desk/wingback albedo re-derive from the r5 2D cutout
 * master (t1g self-signs the master; t14 mechanical per-face crop, NO repaint).
 * The turn49 derived atlas front cell read as a procedural BRICK GRID (drawer
 * panels / button-tufting turned into brick rows). ego round-2 rejects brick
 * fields: re-derive each face from the signed r5 master art —
 *   desk front = drawer panels + kneehole shadow; side = wood grain; top = teal
 *   leather. wingback front = button-tufting diamond + wings; side = leather.
 * Source masters (t18, read-only): out/kit/study/tex-{partner-desk,wingback}-front.png
 * Output: public/diorama/kit-study/atlas-{desk,wingback}-half.png (3x2 box cells,
 * gutter-inset content, dark pal8 ink separators). Then regen-kit-uv embeds the
 * half atlas + upscale-focus-nearest2 produces the pixel-exact full-res focus.
 * Zero deps: node zlib PNG decode/encode (reuse nearest caliber).
 *   node scripts/rederive-study-albedo.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const KIT = path.join(ROOT, 'public/diorama/kit-study')
const MASTER = '/home/kumiko/diorama-art/out/kit/study'
const GUTTER = 4 /* half-res gutter px (matches regen cellUV GUTTER_PX) */
const INK = [18, 15, 11] /* pal8 ink separator */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
function paeth(a, b, c) {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}
function decodePNG(file) {
  const buf = fs.readFileSync(file)
  let off = 8,
    w = 0,
    h = 0,
    colorType = 6,
    plte = null,
    trns = null
  const idat = []
  while (off < buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    const data = buf.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0)
      h = data.readUInt32BE(4)
      colorType = data[9]
    } else if (type === 'PLTE') plte = data
    else if (type === 'tRNS') trns = data
    else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    off += 12 + len
  }
  const indexed = colorType === 3
  const channels = indexed ? 1 : colorType === 6 ? 4 : colorType === 2 ? 3 : 1
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const stride = w * channels
  const pixels = Buffer.alloc(h * stride)
  let prev = Buffer.alloc(stride)
  let rp = 0
  for (let y = 0; y < h; y++) {
    const filter = raw[rp++]
    const line = raw.subarray(rp, rp + stride)
    rp += stride
    const cur = pixels.subarray(y * stride, (y + 1) * stride)
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels] : 0
      const b = prev[x]
      const c = x >= channels ? prev[x - channels] : 0
      let v = line[x]
      if (filter === 1) v += a
      else if (filter === 2) v += b
      else if (filter === 3) v += (a + b) >> 1
      else if (filter === 4) v += paeth(a, b, c)
      cur[x] = v & 0xff
    }
    prev = cur
  }
  if (indexed) {
    const outCh = trns ? 4 : 3
    const exp = Buffer.alloc(w * h * outCh)
    for (let i = 0; i < w * h; i++) {
      const idx = pixels[i]
      exp[i * outCh] = plte[idx * 3]
      exp[i * outCh + 1] = plte[idx * 3 + 1]
      exp[i * outCh + 2] = plte[idx * 3 + 2]
      if (trns) exp[i * outCh + 3] = idx < trns.length ? trns[idx] : 255
    }
    return { w, h, channels: outCh, pixels: exp }
  }
  return { w, h, channels, pixels }
}
function encodePNG(w, h, rgb) {
  const stride = w * 3
  const raw = Buffer.alloc(h * (stride + 1))
  let op = 0
  for (let y = 0; y < h; y++) {
    raw[op++] = 0
    rgb.copy(raw, op, y * stride, (y + 1) * stride)
    op += stride
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const idat = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
const px = (img, x, y) => {
  const i = (y * img.w + x) * img.channels
  return [img.pixels[i], img.pixels[i + 1], img.pixels[i + 2]]
}
/* nearest-scale a master crop [x0,y0,x1,y1] into a dest rect (dx,dy,dw,dh). */
function blitCrop(img, crop, dst, dx, dy, dw, dh) {
  const [x0, y0, x1, y1] = crop
  const cw = x1 - x0,
    ch = y1 - y0
  for (let j = 0; j < dh; j++) {
    const sy = y0 + Math.min(ch - 1, Math.floor((j / dh) * ch))
    for (let i = 0; i < dw; i++) {
      const sx = x0 + Math.min(cw - 1, Math.floor((i / dw) * cw))
      const c = px(img, sx, sy)
      const o = ((dy + j) * dst.w + dx + i) * 3
      dst.rgb[o] = c[0]
      dst.rgb[o + 1] = c[1]
      dst.rgb[o + 2] = c[2]
    }
  }
}
/* fill a rect with a flat tone + subtle VERTICAL wood grain (not brick rows). */
function fillWood(dst, dx, dy, dw, dh, base, vertical = true) {
  for (let j = 0; j < dh; j++)
    for (let i = 0; i < dw; i++) {
      const g = vertical
        ? Math.sin(i * 0.7) * 6 + Math.sin(i * 0.13 + j * 0.02) * 4
        : Math.sin(j * 0.5) * 5
      const o = ((dy + j) * dst.w + dx + i) * 3
      dst.rgb[o] = Math.max(0, Math.min(255, base[0] + g))
      dst.rgb[o + 1] = Math.max(0, Math.min(255, base[1] + g * 0.7))
      dst.rgb[o + 2] = Math.max(0, Math.min(255, base[2] + g * 0.5))
    }
}
/* 3x2 cell content rect (gutter-inset) for a face. */
function cellRect(face, w, h) {
  const CELL = {
    front: [0, 0],
    back: [1, 0],
    top: [2, 0],
    bottom: [0, 1],
    left: [1, 1],
    right: [2, 1],
  }
  const [col, row] = CELL[face]
  const cw = w / 3,
    ch = h / 2
  return [
    Math.round(col * cw + GUTTER),
    Math.round(row * ch + GUTTER),
    Math.round(cw - 2 * GUTTER),
    Math.round(ch - 2 * GUTTER),
  ]
}
function buildAtlas(key, masterFile, faces, woodBase, leatherBase) {
  const img = decodePNG(path.join(MASTER, masterFile))
  const W = key === 'desk' ? 320 : 256
  const H = key === 'desk' ? 240 : 256
  const dst = { w: W, h: H, rgb: Buffer.alloc(W * H * 3) }
  /* ink background (gutter separators). */
  for (let i = 0; i < W * H; i++) {
    dst.rgb[i * 3] = INK[0]
    dst.rgb[i * 3 + 1] = INK[1]
    dst.rgb[i * 3 + 2] = INK[2]
  }
  for (const face of ['front', 'back', 'top', 'bottom', 'left', 'right']) {
    const [dx, dy, dw, dh] = cellRect(face, W, H)
    if (faces[face]) blitCrop(img, faces[face], dst, dx, dy, dw, dh)
    else if (face === 'top') fillWood(dst, dx, dy, dw, dh, leatherBase, false)
    else fillWood(dst, dx, dy, dw, dh, woodBase, true)
  }
  const out = encodePNG(W, H, dst.rgb)
  fs.writeFileSync(path.join(KIT, `atlas-${key}-half.png`), out)
  return { key, master: `${img.w}x${img.h}`, atlas: `${W}x${H}`, bytes: out.length }
}
const report = []
/* desk: front = drawer pedestals + kneehole (below teal top); top = teal leather;
 * right = wood side. wood base sampled from the master pedestal mahogany. */
report.push(
  buildAtlas(
    'desk',
    'tex-partner-desk-front.png',
    {
      front: [8, 50, 230, 148],
      top: [20, 12, 220, 50],
      right: [196, 60, 236, 140],
      left: [2, 60, 40, 140],
    },
    [96, 44, 26],
    [26, 84, 74],
  ),
)
/* wingback: front = button-tufting DIAMOND pattern (master back panel, tileable
 * leather — not whole-chair perspective which fragments across box parts);
 * top = red leather crown; left/right = wing/arm side. */
report.push(
  buildAtlas(
    'wingback',
    'tex-wingback-front.png',
    {
      front: [38, 12, 124, 112],
      top: [40, 4, 122, 30],
      left: [4, 60, 30, 150],
      right: [132, 60, 158, 150],
    },
    [104, 32, 26],
    [120, 34, 28],
  ),
)
console.log(JSON.stringify(report, null, 2))
