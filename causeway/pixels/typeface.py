"""The typeface the menus are set in: every letter a Wet Pixels drawing, traced into causeway.woff.

A letter is ten pixels to the em, eight above the line's foot and two below, so text set at ten times a whole
number of the screen's pixels lands exactly on them. The bold is the same drawing gone over twice.
"""

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from wet_pixels import Drawing

from scenery import TALL, bold, glyph

UNIT = 100  # font units to a pixel
UP, DOWN = 8, 2
DATE = 3850000000  # a fixed day, so that building twice gives the same file

# Rows run down from seven above the line. Two more may hang below it; a letter that needs none leaves them out.
FACE = {
    **{c: TALL[c] for c in "0123456789"},
    "0": ".###. #...# #...# #...# #...# #...# .###.", "1": ".#. ##. .#. .#. .#. .#. ###",
    "A": ".##. #..# #..# #### #..# #..# #..#", "B": "###. #..# #..# ###. #..# #..# ###.", "C": ".### #... #... #... #... #... .###",
    "D": "###. #..# #..# #..# #..# #..# ###.", "E": "#### #... #... ###. #... #... ####", "F": "#### #... #... ###. #... #... #...",
    "G": ".### #... #... #.## #..# #..# .###", "H": "#..# #..# #..# #### #..# #..# #..#", "I": "### .#. .#. .#. .#. .#. ###",
    "J": "..## ...# ...# ...# ...# #..# .##.", "K": "#..# #..# #.#. ##.. #.#. #..# #..#", "L": "#... #... #... #... #... #... ####",
    "M": "#...# ##.## #.#.# #.#.# #...# #...# #...#", "N": "#...# ##..# ##..# #.#.# #..## #..## #...#",
    "O": ".##. #..# #..# #..# #..# #..# .##.", "P": "###. #..# #..# ###. #... #... #...", "Q": ".##. #..# #..# #..# #..# #.#. .#.#",
    "R": "###. #..# #..# ###. #.#. #..# #..#", "S": ".### #... #... .##. ...# ...# ###.", "T": "##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..",
    "U": "#..# #..# #..# #..# #..# #..# .##.", "V": "#...# #...# #...# .#.#. .#.#. ..#.. ..#..",
    "W": "#...# #...# #...# #.#.# #.#.# ##.## #...#", "X": "#...# #...# .#.#. ..#.. .#.#. #...# #...#",
    "Y": "#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..", "Z": "#### ...# ..#. .#.. #... #... ####",
    "a": ".... .... .##. ...# .### #..# .###", "b": "#... #... ###. #..# #..# #..# ###.", "c": "... ... .## #.. #.. #.. .##",
    "d": "...# ...# .### #..# #..# #..# .###", "e": ".... .... .##. #..# #### #... .###", "f": ".## #.. ### #.. #.. #.. #..",
    "g": ".... .... .### #..# #..# #..# .### ...# .##.", "h": "#... #... ###. #..# #..# #..# #..#", "i": "# . # # # # #",
    "j": ".# .. .# .# .# .# .# .# #.", "k": "#... #... #..# #.#. ##.. #.#. #..#", "l": "#. #. #. #. #. #. .#",
    "m": "..... ..... ####. #.#.# #.#.# #.#.# #.#.#", "n": ".... .... ###. #..# #..# #..# #..#", "o": ".... .... .##. #..# #..# #..# .##.",
    "p": ".... .... ###. #..# #..# #..# ###. #... #...", "q": ".... .... .### #..# #..# #..# .### ...# ...#", "r": "... ... #.# ##. #.. #.. #..",
    "s": ".... .... .### #... .##. ...# ###.", "t": ".#. .#. ### .#. .#. .#. ..#", "u": ".... .... #..# #..# #..# #..# .###",
    "v": "..... ..... #...# #...# .#.#. .#.#. ..#..", "w": "..... ..... #...# #.#.# #.#.# #.#.# .#.#.", "x": "... ... #.# #.# .#. #.# #.#",
    "y": ".... .... #..# #..# #..# #..# .### ...# .##.", "z": ".... .... #### ...# .##. #... ####",
    ".": ". . . . . . #", ",": ".. .. .. .. .. .. .# #.", ":": ". . . # . . #", ";": ".. .. .. .# .. .. .# #.", "!": "# # # # # . #",
    "?": ".##. #..# ...# ..#. .#.. .... .#..", "'": "# # . . . . .", '"': "#.# #.# ... ... ... ... ...", "’": ".# .# #. .. .. .. ..",
    "‘": ".# #. #. .. .. .. ..", "“": ".#.# #.#. #.#. .... .... .... ....", "”": ".#.# .#.# #.#. .... .... .... ....",
    "-": "... ... ... ... ### ... ...", "−": "..... ..... ..... ..... ##### ..... .....", "–": ".... .... .... .... #### .... ....",
    "—": "...... ...... ...... ...... ###### ...... ......", "+": "..... ..... ..#.. ..#.. ##### ..#.. ..#..", "=": ".... .... .... #### .... #### ....",
    "×": "..... ..... #...# .#.#. ..#.. .#.#. #...#", "/": "...# ...# ..#. ..#. .#.. .#.. #...", "\\": "#... #... .#.. .#.. ..#. ..#. ...#",
    "%": "##..# ##..# ...#. ..#.. .#... #..## #..##", "&": ".#... #.#.. #.#.. .#... #.#.# #..#. .##.#", "#": ".#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.",
    "$": "..#.. .#### #.#.. .###. ..#.# ####. ..#..", "*": "... #.# .#. #.# ... ... ...", "@": ".###. #...# #.### #.#.# #.### #.... .###.",
    "(": ".# #. #. #. #. #. .#", ")": "#. .# .# .# .# .# #.", "[": "## #. #. #. #. #. ##", "]": "## .# .# .# .# .# ##",
    "<": "... ..# .#. #.. .#. ..# ...", ">": "... #.. .#. ..# .#. #.. ...", "_": ".... .... .... .... .... .... .... ####", "|": "# # # # # # #",
    "…": "..... ..... ..... ..... ..... ..... #.#.#", "·": ". . . . # . .", "∞": "....... ....... .##.##. #..#..# .##.##. ....... .......",
    "←": "...... ..#... .#.... ###### .#.... ..#... ......", "→": "...... ...#.. ....#. ###### ....#. ...#.. ......",
    "¼": "#..... #..#.. #.#... ..#.#. .#..#. #..### ....#.", "½": "#..... #..#.. #.#... ..###. .#...# #...#. ...###",
    # A pearl and an ember, for wherever the page cannot set a picture in the line.
    "◦": ".... .... .##. #..# #..# .##. ....", "✦": "..... ..#.. ..#.. ##### ..#.. ..#.. .....",
}

# Letters too close-set to be gone over twice, drawn wider for the bold.
ROOMY = {
    "m": "....... ....... ###.##. #..#..# #..#..# #..#..# #..#..#", "w": "....... ....... #..#..# #..#..# #..#..# #..#..# .##.##.",
    "x": ".... .... #..# #..# .##. #..# #..#", "M": "#.....# ##...## #.#.#.# #..#..# #.....# #.....# #.....#",
    "W": "#.....# #.....# #.....# #..#..# #..#..# #..#..# .##.##.", "“": ".#..# #..#. #..#. ..... ..... ..... .....",
    "”": ".#..# .#..# #..#. ..... ..... ..... .....", '"': "#..# #..# .... .... .... .... ....", "…": "....... ....... ....... ....... ....... ....... #..#..#",
    "∞": "......... ......... .##...##. #..#.#..# #...#...# #..#.#..# .##...##.",
}


def outline(mask, pen):
    """Walks round the ink of a letter, solid on the walker's right, and hands the corners to a glyph pen."""
    w, h = mask.size
    dots = mask.load()
    ink = lambda x, y: 0 <= x < w and 0 <= y < h and dots[x, y]
    edges = {}
    for y in range(h):
        for x in range(w):
            if not ink(x, y):
                continue
            for beside, a, b in (((x, y - 1), (x, y), (x + 1, y)), ((x + 1, y), (x + 1, y), (x + 1, y + 1)),
                                 ((x, y + 1), (x + 1, y + 1), (x, y + 1)), ((x - 1, y), (x, y + 1), (x, y))):
                if not ink(*beside):
                    edges.setdefault(a, []).append(b)
    while edges:
        start = here = next(iter(edges))
        path, way = [], None
        while True:
            ways = edges[here]
            # Where two dots meet only at a corner, turn right, so that each keeps an outline of its own.
            to = ways[0] if way is None or len(ways) == 1 else next(b for b in ways if (b[0] - here[0], b[1] - here[1]) == (-way[1], way[0]))
            ways.remove(to)
            if not ways:
                del edges[here]
            step = (to[0] - here[0], to[1] - here[1])
            if step != way:
                path.append(here)
            here, way = to, step
            if here == start:
                break
        points = [(x * UNIT, (UP - 1 - y) * UNIT) for x, y in path]
        pen.moveTo(points[0])
        for point in points[1:]:
            pen.lineTo(point)
        pen.closePath()


def build(heavy):
    names, glyphs, widths = {}, {}, {}

    def add(name, mask, wide):
        pen = TTGlyphPen(None)
        if mask:
            outline(mask, pen)
        glyphs[name], widths[name] = pen.glyph(), (wide * UNIT, 0)

    box = "#### #..# #..# #..# #..# #..# ####"
    for name, char, rows in [(".notdef", None, box), *((f"uni{ord(c):04X}", c, rows) for c, rows in ({**FACE, **ROOMY} if heavy else FACE).items())]:
        cut = glyph(rows)
        if heavy:
            cut = bold(cut)
        one = Drawing(*cut.size, pivot=(0, 0), clip=f"letter-{len(glyphs)}")
        one.cel().image.paste("#ffffff", (0, 0), cut)
        add(name, one.flatten(0).getchannel("A"), cut.width + 1)
        if char:
            names[ord(char)] = name
    for code in (0x20, 0xA0):
        names[code] = "space"
    add("space", None, 4 if heavy else 3)

    style = "Bold" if heavy else "Regular"
    font = FontBuilder(UNIT * (UP + DOWN), isTTF=True)
    font.setupGlyphOrder([".notdef", "space", *(name for name in glyphs if name not in (".notdef", "space"))])
    font.setupCharacterMap(names)
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics({name: (wide, glyphs[name].xMin if glyphs[name].numberOfContours else 0) for name, (wide, _) in widths.items()})
    font.setupHorizontalHeader(ascent=UP * UNIT, descent=-DOWN * UNIT)
    font.setupOS2(sTypoAscender=UP * UNIT, sTypoDescender=-DOWN * UNIT, sTypoLineGap=0, usWinAscent=UP * UNIT, usWinDescent=DOWN * UNIT,
                  usWeightClass=700 if heavy else 400, sxHeight=5 * UNIT, sCapHeight=7 * UNIT)
    font.setupNameTable({"familyName": "Causeway", "styleName": style, "uniqueFontIdentifier": f"Causeway {style}", "fullName": f"Causeway {style}", "psName": f"Causeway-{style}", "version": "1.0"})
    font.setupPost()
    font.font["head"].created = font.font["head"].modified = DATE
    font.font.recalcTimestamp = False
    font.font.flavor = "woff"
    return font.font


def save(folder):
    for heavy in (False, True):
        build(heavy).save(folder / f"causeway-{'bold' if heavy else 'regular'}.woff")
