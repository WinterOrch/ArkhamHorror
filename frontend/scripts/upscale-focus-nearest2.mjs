/* WP25-10 ① — nearest x2 focus-residency upscale (PROTOCOL-ART-DERIVE restore
 * caliber pinned by VERDICT-ART-DERIVE-turn49: restore = nearest x2, pixel-exact;
 * LANCZOS ringing rejected). Mechanical t14 asset processing of the t18-derived
 * half-res atlas (no albedo re-paint; custody stays t18). The full-res focus map
 * is the pixel-doubled derived half atlas, preserving cell placement exactly so
 * the regen box-projection UV (gutter-inset content cells) samples identically.
 * Zero deps: node zlib PNG decode (un-filter) + encode (filter 0 + CRC32).
 *   node scripts/upscale-focus-nearest2.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const KIT = path.join(ROOT, 'public/diorama/kit-study')
const FOCUS = path.join(KIT, 'focus')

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
/* decode PNG -> { w, h, channels, pixels: Buffer (w*h*channels) } */
function decodePNG(file) {
  const buf = fs.readFileSync(file)
  let off = 8
  let w = 0
  let h = 0
  let bitDepth = 8
  let colorType = 6
  let plte = null
  let trns = null
  const idat = []
  while (off < buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    const data = buf.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0)
      h = data.readUInt32BE(4)
      bitDepth = data[8]
      colorType = data[9]
    } else if (type === 'PLTE') plte = data
    else if (type === 'tRNS') trns = data
    else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    off += 12 + len
  }
  if (bitDepth !== 8) throw new Error(`unsupported bitDepth ${bitDepth}`)
  /* colorType 3 = indexed palette; 1 byte/pixel index, expanded via PLTE/tRNS. */
  const indexed = colorType === 3
  const channels = indexed ? 1 : colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : 0
  if (!channels) throw new Error(`unsupported colorType ${colorType}`)
  if (indexed && !plte) throw new Error('colorType 3 without PLTE')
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
    /* expand palette indices to RGB (opaque) or RGBA (if tRNS present). */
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
/* nearest x2 upscale -> encode PNG (filter 0) */
function upscale2(img) {
  const { w, h, channels, pixels } = img
  const W = w * 2
  const H = h * 2
  const stride = W * channels
  const raw = Buffer.alloc(H * (stride + 1))
  let op = 0
  for (let y = 0; y < H; y++) {
    raw[op++] = 0 /* filter None */
    const sy = y >> 1
    for (let x = 0; x < W; x++) {
      const sx = x >> 1
      const si = (sy * w + sx) * channels
      for (let c = 0; c < channels; c++) raw[op++] = pixels[si + c]
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0)
  ihdr.writeUInt32BE(H, 4)
  ihdr[8] = 8
  ihdr[9] = channels === 4 ? 6 : channels === 3 ? 2 : 0
  const idat = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

fs.mkdirSync(FOCUS, { recursive: true })
const report = {}
for (const key of ['desk', 'wingback', 'bookcase', 'lamp', 'inkwell']) {
  const src = path.join(KIT, `atlas-${key}-half.png`)
  const img = decodePNG(src)
  const out = upscale2(img)
  const dst = path.join(FOCUS, `atlas-${key}.png`)
  fs.writeFileSync(dst, out)
  report[key] = {
    half: `${img.w}x${img.h}`,
    full: `${img.w * 2}x${img.h * 2}`,
    bytes: out.length,
  }
}
console.log(JSON.stringify(report, null, 2))
console.log(
  'focus total bytes:',
  Object.values(report).reduce((s, r) => s + r.bytes, 0),
)
