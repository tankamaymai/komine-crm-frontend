"""縦書きプレビュー用の「記号だけの書体」を作る。

Chrome の縦書き（text-orientation: upright）は、縦書き用の形を持たない
「-」やかっこを横向きのまま出す。裏側のPDFはこれらを90度回して刷るので、
同じ Noto Sans JP の字を90度回した書体を用意して、画面を刷り上がりにそろえる。

使い方（fontTools が必要。裏側の書体があるフォルダを渡す）:
  python3 scripts/build-vertical-marks-font.py ../komine-crm-backend/src/documents/templates/permit

記号を増やすときは、裏側の ROTATED_IN_VERTICAL と globals.css の unicode-range もそろえる。
元の書体は SIL Open Font License 1.1。著作権と利用条件は書体の中に引き継ぐ。
"""

import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

MARKS = "-‐‑‒–—−－ｰ─━﹘﹣()[]{}=＝~"
FAMILY = "KomineVerticalMarks"
EM, ASCENT, DESCENT = 1000, 880, -120
CENTER_X, CENTER_Y = EM // 2, (ASCENT + DESCENT) // 2


def build(source: Path, target: Path, style: str) -> None:
    src = TTFont(source)
    cmap, glyphs = src.getBestCmap(), src.getGlyphSet()
    names = [".notdef"]
    outlines = {".notdef": TTGlyphPen(None).glyph()}
    mapping = {}
    for char in MARKS:
        source_name = cmap[ord(char)]
        bounds = BoundsPen(glyphs)
        glyphs[source_name].draw(bounds)
        x_min, y_min, x_max, y_max = bounds.bounds
        cx, cy = (x_min + x_max) / 2, (y_min + y_max) / 2
        # 字の真ん中を軸に右へ90度回し、1文字分の枠の真ん中へ置く
        pen = TTGlyphPen(None)
        rotate = (0, -1, 1, 0, CENTER_X - cy, CENTER_Y + cx)
        glyphs[source_name].draw(TransformPen(pen, rotate))
        name = "uni%04X" % ord(char)
        names.append(name)
        outlines[name] = pen.glyph()
        mapping[ord(char)] = name

    font = FontBuilder(EM, isTTF=True)
    font.setupGlyphOrder(names)
    font.setupCharacterMap(mapping)
    font.setupGlyf(outlines)
    glyf = font.font["glyf"]
    for name in names:
        glyf[name].recalcBounds(glyf)
    font.setupHorizontalMetrics({n: (EM, getattr(glyf[n], "xMin", 0)) for n in names})
    font.setupHorizontalHeader(ascent=ASCENT, descent=DESCENT)
    font.setupVerticalMetrics({n: (EM, ASCENT - getattr(glyf[n], "yMax", ASCENT)) for n in names})
    font.setupVerticalHeader(ascent=EM // 2, descent=-EM // 2)
    origin = src["name"]
    font.setupNameTable(
        {
            "copyright": origin.getDebugName(0) or "",
            "familyName": FAMILY,
            "styleName": style,
            "licenseDescription": origin.getDebugName(13) or "SIL Open Font License 1.1",
            "licenseInfoURL": origin.getDebugName(14) or "https://openfontlicense.org",
        }
    )
    font.setupOS2(
        sTypoAscender=ASCENT,
        sTypoDescender=DESCENT,
        usWinAscent=ASCENT,
        usWinDescent=-DESCENT,
        usWeightClass=700 if style == "Bold" else 400,
    )
    font.setupPost()
    # 作り直しても中身が変わらないように、日時は固定する
    font.font["head"].created = font.font["head"].modified = 0
    font.font.recalcTimestamp = False
    font.save(target)


if __name__ == "__main__":
    source_dir = Path(sys.argv[1])
    out_dir = Path(__file__).resolve().parent.parent / "public" / "fonts"
    out_dir.mkdir(parents=True, exist_ok=True)
    for style, weight in (("Regular", 400), ("Bold", 700)):
        build(source_dir / f"NotoSansJP-{style}.ttf", out_dir / f"vertical-marks-{weight}.ttf", style)
