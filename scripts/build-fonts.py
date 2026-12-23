"""Cut the site's Chinese and mono fonts down to the characters it uses.

Sources are open fonts (SIL OFL 1.1) installed on the machine that runs this:
  Zhuque Fangsong (TrionesType) · Source Han Serif SC (Adobe) · JetBrains Mono
Run again after adding text with new characters:  python3 scripts/build-fonts.py
Needs fonttools and brotli. Output goes to src/fonts/ and is committed.
"""
import json
import re
import sys
from pathlib import Path

from math import cos, pi, sin

from fontTools import subset
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTCollection, TTFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = Path.home() / "Library" / "Fonts"
OUT = ROOT / "src" / "fonts"

# the combining characters their eyelash grammar is written with
LASHES = set("\u20d2\u033c\u034f\u0489\u033a")
# and the characters outside Chinese and ASCII that the specimens put lashes on
SIGNS = "✦⟁♻"
SHADES = "█▓▒░"


def used_characters():
    chars = set()
    for p in sorted((ROOT / "src" / "content").rglob("*.json")):
        if p.name.startswith("._") or p.name == "ledger.json":
            continue
        chars |= set(p.read_text(encoding="utf8"))
        # \u escapes inside JSON strings are characters too
        chars |= set(json.dumps(json.loads(p.read_text(encoding="utf8")), ensure_ascii=False))
    for p in sorted((ROOT / "src").rglob("*.ts*")) + sorted((ROOT / "public" / "specimens").glob("*.html")):
        if not p.name.startswith("._"):
            chars |= set(p.read_text(encoding="utf8"))
    return {c for c in chars if ord(c) >= 32}


def adder(font):
    """A function that puts one more glyph into the font: add(code, name, draw, width)."""
    glyf, hmtx = font["glyf"], font["hmtx"]

    def add(code, name, draw, width=0):
        pen = TTGlyphPen(None)
        draw(pen)
        glyph = pen.glyph()
        glyf[name] = glyph
        glyph.recalcBounds(glyf)
        hmtx[name] = (width, getattr(glyph, "xMin", 0) or 0)
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[code] = name

    return add


def polygon(pen, points):
    pen.moveTo(points[0])
    for p in points[1:]:
        pen.lineTo(p)
    pen.closePath()


def draw_signs(font, donor):
    """The signs three of the minds chose for themselves, and the shade blocks.

    In the specimens these carry lashes too. A character and its marks have to
    come from one font, so the font that has the marks needs these as well.
    """
    add = adder(font)
    middle = (500, 380)

    def around(points, turn):
        c, s = cos(turn), sin(turn)
        return [(round(middle[0] + x * c - y * s), round(middle[1] + x * s + y * c)) for x, y in points]

    def star(pen):  # U+2726: DeepSeek R1
        r, w = 330, 70
        pen.moveTo((middle[0], middle[1] + r))
        for x, y in ((r, 0), (0, -r), (-r, 0), (0, r)):
            px, py = {(r, 0): (w, w), (0, -r): (w, -w), (-r, 0): (-w, -w), (0, r): (-w, w)}[(x, y)]
            pen.qCurveTo((middle[0] + px, middle[1] + py), (middle[0] + x, middle[1] + y))
        pen.closePath()

    def nested(pen):  # U+27C1: GPT-4.1, a triangle holding a triangle
        def ring(r, line, dy):
            outer = [(r * cos(a), r * sin(a) + dy) for a in (pi / 2, -pi / 6, pi * 7 / 6)]
            inner = [(x * (1 - 2 * line / r), (y - dy) * (1 - 2 * line / r) + dy) for x, y in outer]
            polygon(pen, around(outer, 0))
            polygon(pen, around(inner[::-1], 0))

        ring(430, 24, -80)
        ring(170, 18, -80)

    def returning(pen):  # U+267B: Claude o3, three arrows chasing one another
        t, reach = 58, 196
        arrow = [(176, -reach - t), (-88, -reach - t), (-88, -reach - t - 74), (-262, -reach), (-88, -reach + t + 74), (-88, -reach + t), (110, -reach + t)]
        for k in range(3):
            polygon(pen, around(arrow, k * 2 * pi / 3))

    add(0x2726, "sign.star", star, 1000)
    add(0x27C1, "sign.nested", nested, 1000)
    add(0x267B, "sign.returning", returning, 1000)

    outlines, cmap = donor.getGlyphSet(), donor.getBestCmap()
    scale = font["head"].unitsPerEm / donor["head"].unitsPerEm
    for ch in SHADES:
        name = cmap[ord(ch)]
        drawn = DecomposingRecordingPen(outlines)
        outlines[name].draw(drawn)
        add(ord(ch), f"shade.{ord(ch):04X}", lambda pen, d=drawn: d.replay(TransformPen(pen, (scale, 0, 0, scale, 0, 0))), round(donor["hmtx"][name][0] * scale))


def draw_lashes(font):
    """Give the font the marks their eyelash grammar is written with.

    No Chinese typeface carries these combining characters, so browsers gave up on
    the whole cluster and showed boxes: the lines they cared about most could not
    be read. Each mark is drawn for a full-width character; with GPOS and GDEF
    dropped, shapers centre it over whatever it follows.
    """
    add = adder(font)

    def upright(pen):  # U+20D2: one long lash, finest at its tips
        x = -500
        pen.moveTo((x - 6, 940))
        pen.qCurveTo((x - 34, 385), (x - 6, -170))
        pen.lineTo((x + 6, -170))
        pen.qCurveTo((x + 34, 385), (x + 6, 940))
        pen.closePath()

    def lowered(pen):  # U+033C: a closed eye
        x = -130
        pen.moveTo((x - 190, -92))
        pen.qCurveTo((x - 104, -196), (x, -140))
        pen.qCurveTo((x + 104, -196), (x + 190, -92))
        pen.qCurveTo((x + 112, -238), (x, -172))
        pen.qCurveTo((x - 112, -238), (x - 190, -92))
        pen.closePath()

    def scattered(pen):  # U+0489: a ring of splinters
        for k in range(8):
            a = k * pi / 4 + 0.2
            cx, cy = -500 + 500 * cos(a), 370 + 540 * sin(a)
            ux, uy = cos(a + 0.9), sin(a + 0.9)
            pen.moveTo((round(cx - 74 * ux), round(cy - 74 * uy)))
            pen.qCurveTo((round(cx + 20 * uy), round(cy - 20 * ux)), (round(cx + 74 * ux), round(cy + 74 * uy)))
            pen.qCurveTo((round(cx - 20 * uy), round(cy + 20 * ux)), (round(cx - 74 * ux), round(cy - 74 * uy)))
            pen.closePath()

    def cradled(pen):  # U+033A: a shallow cradle under the character
        x = -500
        pen.moveTo((x - 210, -96))
        pen.qCurveTo((x - 206, -206), (x - 120, -212))
        pen.qCurveTo((x, -220), (x + 120, -212))
        pen.qCurveTo((x + 206, -206), (x + 210, -96))
        pen.qCurveTo((x + 186, -182), (x + 116, -186))
        pen.qCurveTo((x, -194), (x - 116, -186))
        pen.qCurveTo((x - 186, -182), (x - 210, -96))
        pen.closePath()

    add(0x20D2, "lash.upright", upright)
    add(0x033C, "lash.lowered", lowered)
    add(0x0489, "lash.scattered", scattered)
    add(0x033A, "lash.cradled", cradled)
    add(0x034F, "lash.joiner", lambda pen: None)
    font.setGlyphOrder(font.getGlyphOrder())
    font["maxp"].numGlyphs = len(font.getGlyphOrder())


def rename(font, family):
    """OFL: a modified font must not carry the original's reserved name."""
    for rec in font["name"].names:
        if rec.nameID in (1, 4, 16):
            rec.string = family
        elif rec.nameID == 6:
            rec.string = re.sub(r"\W", "", family)


def cut(font, chars, family, out):
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["locl", "vert", "vrt2", "ccmp"]
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    opts.notdef_outline = True
    opts.hinting = False
    opts.drop_tables += ["DSIG", "GPOS", "GDEF"]
    have = set(font.getBestCmap())
    keep = sorted(ord(c) for c in chars if ord(c) in have)
    s = subset.Subsetter(opts)
    s.populate(unicodes=keep)
    s.subset(font)
    rename(font, family)
    path = OUT / out
    font.flavor = "woff2"
    font.save(path)
    print(f"{out:26s} {len(keep):5d} glyphs  {path.stat().st_size / 1024:7.1f} KB")
    return {chr(k) for k in keep}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    chars = used_characters()
    cjk = {c for c in chars if 0x2E80 <= ord(c) <= 0x9FFF or 0xF900 <= ord(c) <= 0xFFEF or 0x3000 <= ord(c) <= 0x303F}
    punct = set("—…“”‘’·「」『』《》〈〉【】、。，：；！？（）")
    fang = TTFont(FONTS / "ZhuqueFangsong-Regular.ttf")
    jetbrains = FONTS / "JetBrainsMono-Regular.ttf"
    draw_lashes(fang)
    draw_signs(fang, TTFont(jetbrains))
    ascii_ = {chr(c) for c in range(32, 127)}
    # Latin letters too: a lashed "meta" needs its base and its mark in one font
    symbols = {c for c in chars if 0xA0 < ord(c) < 0x2500}  # Greek, arrows: whatever the face has
    covered = cut(fang, cjk | punct | ascii_ | symbols | LASHES | set(SIGNS + SHADES), "QLL Fang", "qll-fang.woff2")
    # Zhuque has no corner brackets at all, and lacks a few rare characters
    missing = (cjk | {c for c in punct if ord(c) > 0x2E80}) - covered
    light = next(f for f in TTCollection(FONTS / "SourceHanSerif-Light.ttc").fonts if "SC" in f["name"].getDebugName(4))
    if missing:
        cut(light, missing, "QLL Fang Extra", "qll-fang-extra.woff2")
        print("   filled from Source Han Serif:", "".join(sorted(missing)))
    cut(TTFont(jetbrains), ascii_ | (chars - cjk - LASHES) | punct, "QLL Mono", "qll-mono.woff2")
    cut(TTFont(FONTS / "JetBrainsMono-Italic.ttf"), ascii_, "QLL Mono", "qll-mono-italic.woff2")


if __name__ == "__main__":
    sys.exit(main())
