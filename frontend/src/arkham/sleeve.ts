/* WP16 sleeve VC: deterministic per-card randomness + roman levels.
 * The algorithm is byte-for-byte the compare sheet's (sleeve-compare.html):
 * FNV-1a over the bare art code -> mulberry32; every range below is copied
 * from that single source so refresh / hydration / re-render never move the
 * tape, the label or the flap (no CLS, no layout jump). */

export function seedOf(code: string): number {
  let h = 2166136261
  for (const c of code) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const R = (r: () => number, a: number, b: number) => a + r() * (b - a)

/* 0 = nulla (N); 1-5 = I-V; XP beyond 5 extends (VI, VII, ...). */
export function romanLevel(n: number): string {
  if (n <= 0) return 'N'
  const table: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ]
  let out = ''
  let v = n
  for (const [val, sym] of table) {
    while (v >= val) {
      out += sym
      v -= val
    }
  }
  return out
}

/* pen-line width units: CJK glyphs count 1, latin ~0.5, +3 for the separator
   and roman level; drives the adaptive label type size (2 pen lines). */
export function labelUnits(name: string): number {
  let u = 3
  for (const ch of name) u += ch.codePointAt(0)! > 0x2e7f ? 1 : 0.5
  return u
}

export interface SleeveParams {
  units: number
  /* sealing tape across the top cut edge */
  ta: string
  tx: string
  ty: string
  tw: string
  /* optional second strip inside the art area (45% chance) */
  tape2: { ta: string; tx: string; ty: string; tw: string } | null
  /* handwritten label */
  lr: string
  lo: string
  ly: string
  flap: 'fl' | 'fr'
  /* per-character pen jitter */
  chars: { cr: string; cy: string }[]
}

export function sleeveParams(code: string, name: string): SleeveParams {
  const r = mulberry32(seedOf(code))
  const ta = R(r, -4, 4).toFixed(1)
  const tx = R(r, 12, 30).toFixed(0)
  const ty = R(r, -8, -2).toFixed(0)
  const tw = R(r, 45, 70).toFixed(0)
  const ta2 = R(r, -12, 12).toFixed(1)
  const tx2 = R(r, 26, 64).toFixed(0)
  const tw2 = R(r, 44, 64).toFixed(0)
  const lr = R(r, -4, 4).toFixed(1)
  const lo = R(r, -8, 8).toFixed(0)
  const ly = R(r, 10, 18).toFixed(0)
  const flap: 'fl' | 'fr' = r() > 0.5 ? 'fr' : 'fl'
  const show2 = r() > 0.45
  /* the compare sheet only draws ty2 when the second strip exists; keep the
     draw sequence identical so a given code always yields the same sleeve */
  const tape2 = show2
    ? { ta: `${ta2}deg`, tx: `${tx2}%`, ty: `${R(r, 28, 50).toFixed(0)}%`, tw: `${tw2}px` }
    : null
  const chars = [...name].map(() => ({
    cr: `${R(r, -4, 4).toFixed(1)}deg`,
    cy: `${R(r, -1, 1).toFixed(1)}px`,
  }))
  return {
    units: labelUnits(name),
    ta: `${ta}deg`,
    tx: `${tx}%`,
    ty: `${ty}px`,
    tw: `${tw}%`,
    tape2,
    lr: `${lr}deg`,
    lo: `${lo}px`,
    ly: `${ly}px`,
    flap,
    chars,
  }
}
