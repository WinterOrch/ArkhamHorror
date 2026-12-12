#!/usr/bin/env python3
"""One-shot extraction of the canonical faction/skill symbol shapes from the
bundled Arkham icon fonts into src/arkham/glyphPaths.ts (R2 §4.2).

Shape canon = the Arkham / ArkhamSlim font glyphs (the official symbols).
The generated TS file is a DERIVED rendering artifact: if the icon fonts are
ever updated, re-run this script (python3 scripts/extract-glyph-paths.py).

Method: fontTools SVGPathPen per contour; guardian keeps every contour except
the largest (the shield carrier) so only the inner star remains; each glyph is
bbox-fitted into a 24x24 viewBox with 1 unit padding, y flipped (font y-up ->
SVG y-down). No color data is emitted (currentColor at render time).
"""
import datetime
import re
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen

ROOT = Path(__file__).resolve().parent.parent
FONTS = {
    "arkham": ROOT / "src/assets/fonts/arkham.woff2",
    "arkhamslim": ROOT / "src/assets/fonts/arkhamslim.woff2",
}
# id -> (font, codepoint, drop_largest_contour)
GLYPHS = {
    "faction-guardian": ("arkham", 0x51, True),
    "faction-seeker": ("arkham", 0x45, False),
    "faction-rogue": ("arkham", 0x54, False),
    "faction-mystic": ("arkham", 0x57, False),
    "faction-survivor": ("arkham", 0x52, False),
    "faction-neutral": ("arkhamslim", 0x46, False),
    "skill-willpower": ("arkham", 0x41, False),
    "skill-intellect": ("arkham", 0x46, False),
    "skill-combat": ("arkham", 0x44, False),
    "skill-agility": ("arkham", 0x53, False),
}
NUM = re.compile(r"-?\d*\.?\d+(?:e-?\d+)?")


def contours(glyphset, name):
    pen = RecordingPen()
    glyphset[name].draw(pen)
    out, cur = [], []
    for op, args in pen.value:
        if op == "closePath":
            cur.append((op, args))
            out.append(cur)
            cur = []
        elif op == "endPath":
            cur.append((op, args))
            out.append(cur)
            cur = []
        else:
            cur.append((op, args))
    if cur:
        out.append(cur)
    return out


def replay_svg(glyphset, contour):
    pen = SVGPathPen(glyphset)
    for op, args in contour:
        getattr(pen, op)(*args)
    return pen.getCommands()


def bounds(glyphset, contour):
    pen = BoundsPen(glyphset)
    for op, args in contour:
        getattr(pen, op)(*args)
    return pen.bounds


EPS = 0.2  # viewBox units; ~0.11px at a 13px glyph


def transform(path, bx, by, bw, bh):
    s = 22.0 / max(bw, bh)
    ox = 12 - (bx + bw / 2) * s
    oy = 12 + (by + bh / 2) * s  # y flip: y' = oy - y*s

    def pt(x, y):
        return (x * s + ox, oy - y * s)

    ops = []
    cx = cy = 0.0
    for m in re.finditer(r"([MLCQVHZ])([^MLCQVHZ]*)", path):
        cmd, argstr = m.group(1), m.group(2)
        nums = [float(v) for v in NUM.findall(argstr)]
        i = 0
        if cmd == "Z":
            ops.append(("Z", []))
            continue
        arity = {"M": 2, "L": 2, "C": 6, "Q": 4, "V": 1, "H": 1}[cmd]
        while i < len(nums):
            chunk = nums[i : i + arity]
            i += arity
            if cmd == "V":
                cx, cy = cx, chunk[0]
                cmd_out = "L"
            elif cmd == "H":
                cx, cy = chunk[0], cy
                cmd_out = "L"
            elif cmd == "Q":
                # Flatten tiny quadratic traces: sagitta = |C - chordMid| / 2.
                # Below EPS the chord is indistinguishable; above it, split at
                # t=0.5 so RDP still sees the bulge.
                p0 = (cx, cy)
                c = (chunk[0], chunk[1])
                p2 = (chunk[2], chunk[3])
                mid = ((p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2)
                sag = ((c[0] - mid[0]) ** 2 + (c[1] - mid[1]) ** 2) ** 0.5 / 2
                cx, cy = p2
                if sag * s <= EPS:
                    ops.append(("L", [pt(*p2)]))
                else:
                    b = ((p0[0] + 2 * c[0] + p2[0]) / 4, (p0[1] + 2 * c[1] + p2[1]) / 4)
                    ops.append(("L", [pt(*b)]))
                    ops.append(("L", [pt(*p2)]))
                if cmd == "M":
                    cmd = "L"
                continue
            else:
                cmd_out = cmd
                if cmd in "ML":
                    cx, cy = chunk[0], chunk[1]
                elif cmd == "C":
                    cx, cy = chunk[4], chunk[5]
            pairs = []
            if cmd_out == "L":
                pairs = [pt(cx, cy)]
            elif cmd_out == "M":
                pairs = [pt(chunk[0], chunk[1])]
            elif cmd_out == "C":
                pairs = [pt(chunk[0], chunk[1]), pt(chunk[2], chunk[3]), pt(chunk[4], chunk[5])]
            ops.append((cmd_out, pairs))
            if cmd == "M":
                cmd = "L"  # implicit lineto after moveto
    # Simplify: the icon fonts are traced into thousands of tiny staircase
    # segments. Run Douglas-Peucker over each run of lineto points (epsilon
    # 0.2 viewBox units ~ 0.11px at a 13px glyph, invisible), keep curve ops
    # verbatim, round to 1 decimal.
    def rdp(points):
        # iterative Douglas-Peucker (traced contours can be thousands of pts)
        keep = [False] * len(points)
        keep[0] = keep[-1] = True
        stack = [(0, len(points) - 1)]
        while stack:
            lo, hi = stack.pop()
            if hi <= lo + 1:
                continue
            ax, ay = points[lo]
            bx, by = points[hi]
            dx, dy = bx - ax, by - ay
            norm = (dx * dx + dy * dy) ** 0.5 or 1e-9
            worst, idx = -1.0, lo
            for i in range(lo + 1, hi):
                px, py = points[i]
                d = abs((px - ax) * dy - (py - ay) * dx) / norm
                if d > worst:
                    worst, idx = d, i
            if worst > EPS:
                keep[idx] = True
                stack.append((lo, idx))
                stack.append((idx, hi))
        return [p for p, k in zip(points, keep) if k]

    simplified = []
    run = []
    anchor = None

    def flush():
        nonlocal run, anchor
        if run:
            # traced contours close with an explicit lineto back to the start;
            # a degenerate chord would collapse the whole RDP run
            if anchor and abs(anchor[0] - run[-1][0]) < 1e-6 and abs(anchor[1] - run[-1][1]) < 1e-6:
                run.pop()
            pts = ([anchor] if anchor else []) + run
            kept = rdp(pts)
            start = 1 if anchor else 0
            for p in kept[start:]:
                simplified.append(("L", [p]))
            run = []
        anchor = None

    for cmd_out, pairs in ops:
        if cmd_out == "L":
            run.append(pairs[0])
            continue
        flush()
        if cmd_out in ("M", "Q", "C"):
            simplified.append((cmd_out, pairs))
            anchor = pairs[-1]
        elif cmd_out == "Z":
            simplified.append(("Z", []))
            anchor = None
    flush()
    return " ".join(
        c + " ".join(f"{x:.1f} {y:.1f}" for x, y in ps) for c, ps in simplified
    )


def main():
    fonts = {k: TTFont(str(v)) for k, v in FONTS.items()}
    entries = []
    for gid, (fname, cp, drop) in GLYPHS.items():
        font = fonts[fname]
        gs = font.getGlyphSet()
        cmap = font.getBestCmap()
        name = cmap[cp]
        cs = contours(gs, name)
        if drop:
            areas = []
            for c in cs:
                b = bounds(gs, c)
                areas.append((b[2] - b[0]) * (b[3] - b[1]) if b else 0)
            keep = [c for i, c in enumerate(cs) if i != areas.index(max(areas))]
        else:
            keep = cs
        allb = None
        for c in keep:
            b = bounds(gs, c)
            if not b:
                continue
            allb = b if allb is None else (
                min(allb[0], b[0]), min(allb[1], b[1]),
                max(allb[2], b[2]), max(allb[3], b[3]),
            )
        bx, by, bx2, by2 = allb
        paths = [transform(replay_svg(gs, c), bx, by, bx2 - bx, by2 - by) for c in keep]
        paths = [p for p in paths if p]
        entries.append((gid, fname, cp, name, " ".join(paths)))
    today = datetime.date.today().isoformat()
    lines = [
        "/* Canonical faction/skill symbol paths, DERIVED from the bundled Arkham icon",
        " * fonts (shape canon = the official glyphs; R2 §4.2). Generated by",
        " * scripts/extract-glyph-paths.py on " + today + "; re-run it if the fonts change.",
        " * Sources: src/assets/fonts/arkham.woff2 (guardian Q/0x51 inner star only,",
        " * seeker E/0x45, rogue T/0x54, mystic W/0x57, survivor R/0x52, willpower A/0x41,",
        " * intellect F/0x46, combat D/0x44, agility S/0x53) and arkhamslim.woff2",
        " * (neutral F/0x46). Each path is bbox-fitted to a 24x24 viewBox, y flipped.",
        " * No color data: render with currentColor. shield/heart/brain are hand-drawn",
        " * line art (the fonts have no heart/brain glyph; verified full cmap). */",
        "export const GLYPH_PATHS: Record<string, string> = {",
    ]
    for gid, fname, cp, name, path in entries:
        lines.append(f"  // {fname} {name} U+{cp:04X}")
        lines.append(f"  '{gid}': '{path}',")
    lines.append("}")
    lines.append("")
    lines.append("/* Shield carrier for FactionBadge (viewBox 0 0 24 28), aligned to the")
    lines.append(" * printed card's top-left badge (01001 crop). */")
    lines.append("export const SHIELD_PATH =")
    lines.append("  'M12 1.5 L22 5 V14 C22 20 17.6 24.6 12 26.5 C6.4 24.6 2 20 2 14 V5 Z'")
    lines.append("")
    lines.append("/* Anatomical heart line art (stroke, fill none), refined against the")
    lines.append(" * printed 01001 hp crop: tilted outline, aortic arch, vessel stubs,")
    lines.append(" * one interior vessel curve. */")
    lines.append("export const HEART_PATH =")
    lines.append("  'M10.6 20.8C7.2 17.8 4.6 13.6 4.5 9.8C4.4 7.2 5.9 5.4 8.1 5.4C9.7 5.4 10.9 6.2 11.5 7.4C12.5 5.8 14.4 5 16.2 5.6C18.6 6.4 19.9 8.6 19.5 11.2C18.9 15 15.2 18.6 10.6 20.8Z M10.4 5.2C10.2 3.4 11.4 2.2 13 2.4C14.4 2.6 15.2 3.8 14.8 5.2 M8.1 5.4L7.4 3.4 M16.4 5.8L17.4 4 M18 6.6L19.6 5.6 M8.4 9C9.8 10 10.6 11.8 10.8 13.6'")
    lines.append("")
    lines.append("/* Brain line art (stroke, fill none), side view per the printed 01001")
    lines.append(" * sanity crop: lobe outline, central fissure, cerebellum at lower left,")
    lines.append(" * two sulcus curves. */")
    lines.append("export const BRAIN_PATH =")
    lines.append("  'M11.4 4.6C15 4.2 18 6.4 18.4 9.4C20 10.4 20 13 18.4 14C18 16.6 15.6 18.4 13 18C12.4 19.2 11 19.8 9.6 19.4C8.4 19 7.8 18 7.8 17C5.6 16.4 4.2 14.4 4.6 12.2C3.6 10.6 4.2 8.4 5.8 7.6C6.4 5.6 8.6 4.4 11.4 4.6Z M11.6 5C12.6 8 12.4 12 11.4 15.4 M9.6 15.6C8.4 15 7 15.2 6.2 16.2 M16.4 8.2C15 8.8 14.4 10.2 14.8 11.6 M8.2 7.4C9.4 8.2 9.8 9.6 9.2 10.8'")
    lines.append("")
    out = ROOT / "src/arkham/glyphPaths.ts"
    out.write_text("\n".join(lines))
    print(f"wrote {out} ({len(entries)} extracted glyphs)")


if __name__ == "__main__":
    main()