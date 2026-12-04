#!/usr/bin/env node
/*
 * check-font-sizes.cjs -- P0 mobile typography guard (plan §4 P0 item 14).
 *
 * Scans src/**\/*.{vue,css,scss} style blocks for font-size declarations whose
 * EFFECTIVE MOBILE value is below the 12px informational floor, evaluated at a
 * 390x844 portrait phone:
 *   - rem is always 16px (html has no font-size; only body ever scaled).
 *   - em is assumed a 16px base (static analysis cannot know the cascade).
 *   - vw/vh resolve against 390/844.
 *   - a declaration inside a mobile-matching @media (max-width <= 800px etc.)
 *     overrides the base declaration of the same selector, mirroring the
 *     cascade, so the P0 pattern "tiny desktop value + >=12px mobile branch"
 *     passes.
 *
 * Exemptions (plan §3.2 / P0 item 14):
 *   - debug components (components/debug/* and *Debug*.vue) entirely;
 *   - decorative selectors (watermark / texture);
 *   - pure-decoration sizes <= 0.5em;
 *   - var()-driven sizes are skipped: card-width-linked sizes self-heal at the
 *     72px phone card width (plan P0 instruction: do not touch them).
 *
 * P0 runs this locally as a warning report; P4 wires it into CI. --strict
 * exits 1 on any violation. --max-warnings <n> exits 1 only when the count
 * exceeds n -- the P4 CI gate, pinned to the accepted baseline so existing
 * warnings do not fail the build but a new one does.
 *
 * Usage: node scripts/check-font-sizes.cjs [--strict] [--max-warnings <n>] [path-filter ...]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const FLOOR_PX = 12;
const VIEWPORT = { w: 390, h: 844 };
const ROOT_PX = 16;
const EM_BASE_PX = 16;

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const maxWarningsIndex = args.indexOf('--max-warnings');
const maxWarnings = maxWarningsIndex >= 0 ? Number(args[maxWarningsIndex + 1]) : Infinity;
if (maxWarningsIndex >= 0 && !Number.isInteger(maxWarnings)) {
  console.error('--max-warnings needs an integer count');
  process.exit(2);
}
const filters = args.filter((a, i) => !a.startsWith('--') && !(maxWarningsIndex >= 0 && i === maxWarningsIndex + 1));

const KEYWORDS = {
  'xx-small': 9, 'x-small': 10, small: 13, medium: 16,
  large: 18, 'x-large': 24, 'xx-large': 32, smaller: 13.3, larger: 19.2,
};

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(vue|css|scss)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function isDebugFile(rel) {
  return rel.includes('components/debug/') || /Debug[^/]*\.vue$/.test(rel);
}

/* Strip comments but keep line structure so reported line numbers stay true. */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

/* Extract <style> blocks from a .vue SFC; whole file for css/scss. */
function styleChunks(file, text) {
  if (!file.endsWith('.vue')) return [{ text, offset: 0 }];
  const chunks = [];
  const re = /<style[^>]*>/g;
  let m;
  while ((m = re.exec(text))) {
    const end = text.indexOf('</style>', m.index);
    if (end === -1) continue;
    chunks.push({ text: text.slice(m.index + m[0].length, end), offset: m.index + m[0].length });
  }
  return chunks;
}

/*
 * Flat brace/semicolon walker. Collects font-size declarations with their
 * selector path and enclosing @media conditions. Quoted strings are passed
 * through so data-URIs cannot confuse the splitter.
 */
function collectDeclarations(text) {
  const decls = [];
  const stack = [];
  let buf = '';
  let bufStart = 0;
  let quote = null;
  const flush = (endIdx) => {
    const decl = buf.trim();
    if (/^font-size\s*:/i.test(decl)) {
      const media = stack.filter((h) => /^@media/i.test(h));
      const selectors = stack.filter((h) => !/^@/.test(h));
      decls.push({
        value: decl.replace(/^font-size\s*:/i, '').trim(),
        selector: selectors.join(' '),
        media,
        index: bufStart,
      });
    }
    buf = '';
    bufStart = endIdx + 1;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      buf += c;
      if (c === quote && text[i - 1] !== '\\') quote = null;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; buf += c; continue; }
    if (c === '{') { stack.push(buf.trim()); buf = ''; bufStart = i + 1; }
    else if (c === '}') { flush(i); stack.pop(); bufStart = i + 1; }
    else if (c === ';') { flush(i); }
    else buf += c;
  }
  return decls;
}

/* Does an @media condition match the 390x844 portrait touch phone? */
function mediaMatchesMobile(condition) {
  const c = condition.toLowerCase();
  if (/pointer\s*:\s*fine/.test(c)) return false;
  if (/orientation\s*:\s*landscape/.test(c)) return false;
  const max = c.match(/max-width\s*:\s*(\d+)px/);
  const min = c.match(/min-width\s*:\s*(\d+)px/);
  if (max && VIEWPORT.w > Number(max[1])) return false;
  if (min && VIEWPORT.w < Number(min[1])) return false;
  return Boolean(max || min || /orientation\s*:\s*portrait/.test(c));
}

/* Resolve a font-size value to px at the phone viewport, or null if static
 * evaluation is not possible (var(), percentages, unknown functions). */
function resolvePx(raw) {
  let s = raw.replace(/!important/i, '').trim().toLowerCase();
  if (KEYWORDS[s] !== undefined) return KEYWORDS[s];
  if (s.includes('var(') || s.includes('%')) return null;
  if (!/^[\d\s.+\-*/(),a-z]+$/.test(s)) return null;
  /* Scale every number carrying a unit, then drop the unit. */
  s = s.replace(/(\d*\.?\d+)(px|rem|em|vw|vh)?/g, (m, n, unit) => {
    const v = Number(n);
    switch (unit) {
      case 'px': return String(v);
      case 'rem': return String(v * ROOT_PX);
      case 'em': return String(v * EM_BASE_PX);
      case 'vw': return String((v * VIEWPORT.w) / 100);
      case 'vh': return String((v * VIEWPORT.h) / 100);
      default: return m;
    }
  });
  s = s.replace(/calc\(/g, '(')
    .replace(/min\(/g, 'Math.min(')
    .replace(/max\(/g, 'Math.max(')
    .replace(/clamp\(/g, '__clamp(');
  if (!/^[\d\s.+\-*/(),Math.minax_clmp]*$/.test(s)) return null;
  try {
    const clamp = (lo, v, hi) => Math.max(lo, Math.min(v, hi));
    // eslint-disable-next-line no-new-func
    const result = new Function('__clamp', `"use strict"; return (${s});`)(clamp);
    return typeof result === 'number' && Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

function isDecorativeSize(raw) {
  const m = raw.trim().match(/^(\d*\.?\d+)em$/i);
  return Boolean(m && Number(m[1]) <= 0.5);
}

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') line++;
  return line;
}

const files = walk(SRC, []).filter((f) => {
  const rel = path.relative(ROOT, f);
  return filters.length === 0 || filters.some((flt) => rel.includes(flt));
});

const violations = [];
let skippedVar = 0;
let exempted = 0;

for (const file of files) {
  const rel = path.relative(ROOT, file);
  if (isDebugFile(rel)) continue;
  const original = fs.readFileSync(file, 'utf8');
  for (const chunk of styleChunks(file, original)) {
    const text = stripComments(chunk.text);
    const decls = collectDeclarations(text);
    /* Group by selector so a mobile @media branch overrides the base value. */
    const groups = new Map();
    for (const d of decls) {
      const key = d.selector;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(d);
    }
    for (const entries of groups.values()) {
      const base = entries.filter((d) => d.media.length === 0);
      const mobile = entries.filter((d) => d.media.every(mediaMatchesMobile) && d.media.length > 0);
      const effective = mobile.length ? mobile[mobile.length - 1] : base[base.length - 1];
      if (!effective) continue;
      if (/watermark|texture/i.test(effective.selector)) { exempted++; continue; }
      if (isDecorativeSize(effective.value)) { exempted++; continue; }
      const px = resolvePx(effective.value);
      if (px === null) { skippedVar++; continue; }
      if (px < FLOOR_PX) {
        violations.push({
          file: rel,
          line: lineAt(original, chunk.offset + effective.index),
          selector: effective.selector || '(top level)',
          value: effective.value,
          px: Math.round(px * 10) / 10,
        });
      }
    }
  }
}

violations.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
for (const v of violations) {
  console.warn(`WARN ${v.file}:${v.line}  ${v.selector}  font-size: ${v.value}  -> ${v.px}px @390px (< ${FLOOR_PX}px)`);
}
console.log(`\ncheck-font-sizes: ${files.length} files scanned, ${violations.length} violation(s), ` +
  `${exempted} decorative exemption(s), ${skippedVar} var()/unresolvable value(s) skipped.`);
if (strict && violations.length > 0) process.exit(1);
if (violations.length > maxWarnings) {
  console.error(`check-font-sizes: ${violations.length} violation(s) exceed the --max-warnings budget of ${maxWarnings}.`);
  process.exit(1);
}