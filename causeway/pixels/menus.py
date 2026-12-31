"""What the menus are made of: the frames of buttons and panels, the title, and the tokens set in among words."""

from PIL import Image, ImageChops, ImageDraw
from wet_pixels import Drawing

from brushes import FINE, INK, Figure, bezier
from icons import FIRE, GOLD, IRON, SEA

# Frames are cut in nine by the page, which stretches the middles: the corners are CORNER pixels square (style.css says so too),
# and nothing between them may change along the way it is stretched.
CORNER = 5
SIDE = CORNER * 2 + 2

# rim, lit edge, face, shaded edge, foot. A face of None lets the page's own colour through.
FRAMES = {
    "gold": (INK, GOLD[4], GOLD[3], GOLD[2], GOLD[1]),
    "ember": (INK, "#ffd9a0", FIRE[2], FIRE[1], FIRE[0]),
    "plain": (INK, "#6a78b8", "#2c3a72", "#222d5e", "#161d44"),
    "ready": (INK, FIRE[3], "#5a3050", "#44244a", FIRE[1]),
    "chosen": (INK, "#a8f4dc", "#24787a", "#1b5f68", "#0f3f4a"),
    "card": ("#0c0a24", "#f0c46a", "#1f3266", "#a8763a", "#4a2c1c"),
    "held": ("#0c0a24", "#fff3b0", "#36559a", "#f0c46a", "#a8763a"),
    "panel": ("#0a0c26", "#4a5688", "#141d42", "#2b3564", "#1a2148"),
    "chip": ("#0a0c26", "#3c4878", "#10183a", "#2b3564", None),
    "gauge": (INK, IRON[4], "#0e1230", IRON[3], IRON[1]),
}


def frame(name):
    rim, lit, face, shaded, foot = FRAMES[name]
    made = Drawing(SIDE, SIDE, pivot=(0, 0), clip=f"frame-{name}")
    pen, end = made.cel(), SIDE - 1
    low = end - 1 if foot is None else end - 2  # where the face stops and the front edge begins
    pen.rect(rim, 0, 0, end, end)
    if foot:
        pen.rect(foot, 1, 2, end - 1, end - 1)
    pen.rect(shaded, 1, 1, end - 1, low)
    pen.rect(face, 2, 2, end - 2, low - 1)
    pen.line(lit, (1, 1), (end - 1, 1))
    pen.line(lit, (1, 1), (1, low - 1))
    # Corners cut in a step of two, the way every solid thing in the game is.
    for right in (False, True):
        for down in (False, True):
            at = lambda x, y: (end - x if right else x, end - y if down else y)
            pen.dot(None, at(0, 0), at(1, 0), at(0, 1))
            pen.dot(rim, at(1, 1))
            if not down:
                pen.dot(lit if not right else shaded, at(2, 2))
    return made


# --- The title: broad pen strokes, given on a grid where a small letter is ten tall and stands on 0 ----------

LETTERS = {
    "C": (13, [bezier((11.4, -11.6), (8.6, -15.4), (1.8, -14.4), (1.8, -7.4)) + bezier((1.8, -7.4), (1.8, -0.4), (8.8, 0.4), (11.6, -3))]),
    "a": (10.4, [bezier((1.8, -8), (3.4, -10), (7.6, -9.6), (7.6, -5.6)) + [(7.6, -1.4)],
                 bezier((7.4, -5.4), (1, -5.8), (0.2, -1.2), (3.8, -1.2)) + bezier((3.8, -1.4), (6.6, -1.4), (7.4, -3), (7.4, -4))]),
    "u": (10.6, [[(1.8, -8.8)] + bezier((1.8, -4), (1.8, -0.6), (7.6, -0.6), (7.6, -4)), [(7.6, -8.8), (7.6, -1.4)]]),
    "s": (9, [bezier((7, -8), (5.6, -9.4), (1.6, -9.2), (1.8, -7.2)) + bezier((1.8, -7.2), (2.2, -4.8), (7, -5.6), (7, -3.2))
              + bezier((7, -3.2), (6.8, -0.8), (3, -0.9), (1.4, -2.4))]),
    "e": (10.2, [[(2, -4.9), (8, -4.9)] + bezier((8, -4.9), (8, -10.8), (1.8, -10.8), (1.8, -5)) + bezier((1.8, -5), (1.8, -0.4), (6.4, -0.6), (8, -2.4))]),
    "w": (14.2, [[(1.6, -8.8), (4.2, -1.6), (7, -8), (9.8, -1.6), (12.4, -8.8)]]),
    "y": (10, [[(1.6, -8.8), (5, -1.6)], bezier((8.6, -8.8), (6.6, -3), (5.4, 3.6), (1.6, 3.2))]),
}
DRY = ("#ffffff", "#fffbe0", "#fff3b0", "#ffe488", "#ffd15e", "#f0b048")
WET = ("#aef2cc", "#5fcba6", "#2f9c8a", "#1f7a78")
SWELL = (0, 0, 1, 1, 1, 0, 0, 0)  # the tide's height along eight pixels


def title(word="Causeway", scale=1.5, thick=2.75, waves=4):
    """The name of the game, standing in the tide, which laps at it."""
    wide = round(sum(LETTERS[c][0] for c in word) * scale) + 6
    up, down = 27, 12
    made = Drawing(wide, up + down, count=waves, pivot=(0, 0), clip="title", ms=260)

    # The strokes, cut fine and then resolved to whole pixels like every other shape.
    big = Image.new("L", (wide * FINE, (up + down) * FINE))
    pen, left = ImageDraw.Draw(big), 3.0
    for c in word:
        span, strokes = LETTERS[c]
        for stroke in strokes:
            points = [((left + x * scale) * FINE, (up + y * scale) * FINE) for x, y in stroke]
            r = thick * scale * FINE / 2 * 0.82
            pen.line(points, 255, width=round(r * 2), joint="curve")
            for x, y in points:
                pen.ellipse([x - r, y - r, x + r, y + r], 255)
        left += span * scale
    face = big.resize((wide, up + down), Image.Resampling.BOX).point(lambda v: 255 if v >= 128 else 0)

    solid = face.load()
    inside = lambda x, y: 0 <= x < wide and 0 <= y < up + down and solid[x, y]
    for i in range(waves):
        f = Figure(made, i, 1)
        body = ImageChops.offset(face, 0, 2)  # the letters' own thickness, below them
        f.lay(body, "#7a4420")
        f.lay(ImageChops.offset(face, 0, 1), "#a8662a")
        put = f.image.load()
        for y in range(up + down):
            for x in range(wide):
                level = up - 5 - SWELL[(x + i * 8 // waves) % 8]
                if inside(x, y):
                    lip = not inside(x, y - 1) or not inside(x - 1, y)
                    if y == level:
                        tone = "#ffffff"
                    elif y > level:
                        tone = WET[0] if lip and y > level + 1 else WET[1 if y < level + 3 else 2 if y < level + 8 else 3]
                    else:
                        tone = DRY[0] if lip else DRY[min(5, max(1, (y - up + 23) // 3))]
                    put[x, y] = f.pen.color(tone)
                elif put[x, y][3] and y > level:
                    put[x, y] = f.pen.color("#0f4a58")
        f.outline()
    return made


def tokens():
    """Embers and the shield wall, small enough to sit in a line of words."""
    ember = Drawing(9, 9, pivot=(0, 0), clip="ember")
    ember.cel().rows(1, 1, ["...a...", "..aba..", ".abcba.", ".abcba.", "abcwcba", ".abcba.", "..aaa.."],
                     key={"a": FIRE[1], "b": FIRE[2], "c": FIRE[3], "w": FIRE[4]})
    Figure(ember, 0, 1).outline()
    ward = Drawing(7, 7, pivot=(0, 0), clip="ward")
    ward.cel().rows(0, 0, ["ggggggg", "gsssttg", "gsssttg", "gssttdg", ".gstdg.", "..gdg..", "...g..."],
                    key={"g": GOLD[3], "s": SEA[3], "t": SEA[2], "d": SEA[1]})
    return {"ember": ember, "ward": ward}


def menus():
    made = {f"frame-{name}": frame(name) for name in FRAMES}
    return {**made, "title": title(), **tokens()}
