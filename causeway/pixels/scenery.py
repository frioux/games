"""What stands on and around the causeway, the lettering, and the colours the game paints the rest with."""

import random

from PIL import Image
from wet_pixels import Drawing

from brushes import INK, bezier, draw, ellipse

STILL = [{}]
PRIZES = ("troops", "coins", "relic")

# Tones the game itself lays down, pixel by pixel, where the shape depends on the screen. Dark to bright,
# except the sky and sea, which run from the top of the screen down.
PALETTE = {
    "sky": ("#070922", "#0c0f33", "#141645", "#1f1d57", "#312765", "#4a3472", "#6a447c", "#8a5684"),
    "sea": ("#6a5590", "#4a4a88", "#34407e", "#25356f", "#1a2b60", "#13224f", "#0d1a40", "#091231"),
    "cloud": ("#1b1c4e", "#3a3570"),
    "stone": ("#12132c", "#191b38", "#212444", "#2a2e51", "#343a60", "#414870", "#525a84", "#6a739c"),
    "plank": ("#150d16", "#22151c", "#302022", "#402b27", "#523a2e", "#674a35", "#835f3f", "#a67e50"),
    "tide": ("#06141f", "#0b202c", "#112e39", "#173d47", "#1e4e55", "#286365", "#398079", "#5aa894"),
    "wall": ("#0f1130", "#1b1e48", "#2a2f62", "#454d8c", "#6a74b8"),
    "brass": ("#4a2c1c", "#a8763a", "#f0c46a"),
    "bronze": ("#0c3038", "#2f7f7a", "#7fe0c8"),
}

NIGHT = ("#0a0b26", "#12143a", "#1c1f50", "#2d3270", "#4a5296")
IRON = ("#0b0d28", "#171a3e", "#2a2f5c", "#4a5288", "#7580b8")
GLASS = {"troops": "#ffe9a8", "coins": "#c4ecfb", "relic": "#dcb4ff"}


def lamp(f, p):
    f.flat([(-1.6, 0), (-0.9, -1.2), (0.9, -1.2), (1.6, 0)], IRON[2])
    f.line([(0, -0.4), (0, -9.4)], 1.5, IRON[1])
    f.line([(-0.5, -0.4), (-0.5, -9.4)], 0.4, IRON[3])
    f.flat([(-1.9, -10.2), (1.9, -10.2), (1.4, -9), (-1.4, -9)], IRON[2], 0.4)
    f.dots(0, -11.8, 3.2, 3.4, "#c8782e")
    f.dots(0, -11.8, 2.2, 3.0, "#ffd76a")
    f.dots(0, -11.7, 1.2, 2.0, "#fffbe0")
    f.flat([(-2.3, -13.3), (0, -15.8), (2.3, -13.3)], IRON[2], 0.4)
    f.dots(-0.5, -14, 0.6, 0.5, IRON[4])
    f.outline()


def chest(f, p):
    wood = ("#2c1712", "#4a291a", "#744524", "#9c6632", "#c48a48")
    f.form([(-6.5, -5.4)] + bezier((-6.5, -6.4), (0, -12.4), (6.5, -6.4)) + [(6.5, -5.4)], wood)
    f.form([(-6.5, -5.4), (6.5, -5.4), (6.2, 0), (-6.2, 0)], wood, light=-0.1)
    f.line([(-6.2, -2.7), (6.1, -2.7)], 0.3, wood[0])
    f.dots(0, -5.9, 12.6, 1.0, GLASS[p["prize"]])
    for x in (-3.9, 3.9):
        f.dots(x, -4.4, 1.3, 8.8, "#b87e30")
        f.dots(x - 0.3, -4.4, 0.5, 8.8, "#f4cc64")
    f.dots(0, -5.2, 2.8, 3, "#f4cc64")
    f.dots(0, -4.9, 0.8, 1.2, wood[0])
    f.outline()


# Cracks across the door, as fractions of it, one more in each frame.
CRACKS = (
    ((0.1, 0.1), (0.3, 0.3), (0.22, 0.5)), ((0.9, 0.15), (0.7, 0.4), (0.8, 0.62)), ((0.5, 0), (0.42, 0.2)),
    ((0.15, 0.95), (0.35, 0.72), (0.3, 0.55)), ((0.85, 0.95), (0.68, 0.78)), ((0.5, 1), (0.6, 0.8), (0.5, 0.7)),
)


def gate(f, p):
    bronze = ("#07232c", "#0f3f4a", "#1c6468", "#32928a", "#74d0b8")
    left, right, top = -8.2, 8.2, -14.3
    f.flat([(left, 0), (left, top), (right, top), (right, 0)], bronze[1])
    f.flat([(left, -5), (left, top), (right, top), (right, -5)], bronze[2])
    for i in range(6):
        x = left + (right - left) * (i + 0.5) / 6
        f.line([(x - 0.7, 0), (x - 0.7, top)], 0.4, bronze[3])
        f.line([(x + 1.3, 0), (x + 1.3, top)], 0.4, bronze[0])
    for y in (-11.4, -2.6):
        f.dots(0, y, right - left, 1.5, bronze[0])
        for i in range(5):
            f.dots(left + (right - left) * (i + 0.5) / 5, y, 0.6, 0.6, bronze[4])
    for crack in CRACKS[: p["worn"]]:
        f.line([(left + u * (right - left), top * (1 - v)) for u, v in crack], 0.5, "#c9fff2")
    for side in (-1, 1):
        x = side * 9.6
        f.form([(x - 1.4, 0), (x - 1.4, -17), (x + 1.4, -17), (x + 1.4, 0)], IRON, light=0.25)
        for y in (-4, -8.5, -13):
            f.dots(x, y, 2.8, 0.3, IRON[0])
        f.flat([(x - 1.7, -16.6), (x, -20.6), (x + 1.7, -16.6)], "#48c4b0", 0.4)
        f.flat([(x - 1, -17), (x - 0.4, -19.6), (x, -17)], "#dcfff4", 0.3)
    f.outline()


def keep(f, p):
    # The unit here is the width of the deck where it meets the gate.
    put = f.image.load()

    def courses(mask, seed):
        """Scattered lit bricks, so that the walls are masonry and not paper."""
        inside, dice = mask.load(), random.Random(seed)
        for y in range(2, f.h, 4):
            for x in range(dice.randrange(6), f.w - 4, 6):
                if dice.random() < 0.3 and all(0 <= x + i < f.w and inside[x + i, y] for i in range(3)):
                    tone = NIGHT[3] if dice.random() < 0.35 else NIGHT[2]
                    for i in range(3):
                        put[x + i, y] = f.pen.color(tone)

    def edge(x, y0, y1, tone=NIGHT[4]):
        f.line([(x, y0), (x, y1)], 0.008, tone)

    wall = [(-1.5, 0.02), (-1.5, -0.3)]
    for i in range(22):
        x, y = -1.5 + i * 3 / 22, -0.3 if i % 2 else -0.36
        wall += [(x, y), (x + 3 / 22, y)]
    wall += [(1.5, 0.02)]
    mask = f.mask(wall)
    f.lay(mask, NIGHT[1])
    courses(mask, 3)
    f.line([(-1.5, -0.295), (1.49, -0.295)], 0.008, NIGHT[3])
    for dx, half, tall in ((-1.45, 0.13, 0.44), (1.45, 0.13, 0.44), (-0.72, 0.17, 0.62), (0.72, 0.17, 0.62)):
        body = f.mask([(dx - half, 0.02), (dx - half, -tall), (dx + half, -tall), (dx + half, 0.02)])
        f.lay(body, NIGHT[1])
        f.flat([(dx + half * 0.35, 0.02), (dx + half * 0.35, -tall), (dx + half, -tall), (dx + half, 0.02)], NIGHT[0])
        courses(f.mask([(dx - half, 0), (dx - half, -tall), (dx + half * 0.35, -tall), (dx + half * 0.35, 0)]), dx)
        edge(dx - half + 0.004, 0, -tall)
        f.flat([(dx - half * 1.25, -tall), (dx, -tall - half * 2.1), (dx + half * 1.25, -tall)], NIGHT[2])
        f.flat([(dx + half * 0.2, -tall), (dx, -tall - half * 2.1), (dx + half * 1.25, -tall)], NIGHT[0])
        f.line([(dx - half * 1.2, -tall - 0.004), (dx, -tall - half * 2.05)], 0.008, NIGHT[4])
        for y in (0.76, 0.48):
            f.dots(dx - half * 0.25, -tall * y, 0.028, 0.06, "#d296ff")
            f.dots(dx - half * 0.25, -tall * y + 0.012, 0.014, 0.028, "#ffe0ff")

    # The gate: a pointed arch, ringed with dressed stone, and a throat that brightens toward the deck.
    def arch(grow, rise=0.0):
        w, h = 0.52 * grow, 0.5 * grow
        return ([(-w, 0.03), (-w, -h * 0.4 - rise)] + bezier((-w, -h * 0.4 - rise), (-w, -h * 0.84), (0, -h))
                + bezier((0, -h), (w, -h * 0.84), (w, -h * 0.4 - rise)) + [(w, 0.03)])

    f.flat(arch(1.13), INK)
    ring = f.mask(arch(1.1)).load()
    for y in range(f.h):
        for x in range(f.w):
            if ring[x, y]:
                dx = abs(x + 0.5 - f.px)
                put[x, y] = f.pen.color(NIGHT[0] if (y * 2 + int(dx)) % 11 < 2 else NIGHT[3] if x < f.px else NIGHT[2])
    f.flat(arch(1.0), INK)
    for grow, tone in ((0.975, "#2a0d52"), (0.88, "#45157a"), (0.76, "#6a229f"), (0.62, "#9434c4"), (0.47, "#c455d8"), (0.32, "#ee86e4"), (0.17, "#ffc4f2")):
        f.flat(arch(grow), tone)


def rock(f, p):
    tones = p["tones"]
    f.form([(-1, 0), (-0.55, -0.85), (0.05, -1.25), (0.35, -1.1), (0.8, -0.5), (1, 0)], tones)
    f.flat([(0.05, -1.25), (0.35, -1.1), (0.8, -0.5), (1, 0), (0.35, 0), (0.25, -0.6)], tones[0])
    f.line([(-0.55, -0.85), (0.05, -1.2)], 0.05, tones[4])
    if p["foam"]:
        f.dots(0, 0, 2.5, 0.1, "#9db8dc")
        f.dots(-0.9, 0.12, 0.8, 0.1, "#5c78a8")
        f.dots(0.7, 0.14, 0.7, 0.1, "#5c78a8")


def moon(f, p):
    f.flat(ellipse(0, 0, 1), "#d8b684")
    f.flat(ellipse(-0.08, -0.08, 0.92), "#f4deaa")
    f.flat(ellipse(-0.2, -0.22, 0.7), "#fff6d4")
    for x, y, r in ((0.3, -0.2, 0.22), (-0.35, 0.3, 0.17), (0.15, 0.5, 0.12), (-0.2, -0.5, 0.11)):
        f.flat(ellipse(x, y, r), "#d8b684")
        f.flat(ellipse(x + 0.06, y + 0.06, r * 0.7), "#ecd09a")


def keg(f, p):
    f.form(ellipse(0, 0, 1, 1.05), ("#2c1712", "#4a291a", "#744524", "#9c6632", "#c48a48"))
    f.dots(0, -0.3, 1.8, 0.28, "#d9a557")
    f.dots(0, 0.45, 1.8, 0.28, "#a8763a")
    f.dots(0.1, -1.2, 0.3, 0.4, "#fff3b0")
    f.outline()


# A lantern tile's slab, whose middle the game stretches: a rim, a bright lip, the face, and its front edge.
SLABS = {
    "troops": ("#5c2a0a", "#fff8d0", "#ffd15e", "#ffb53c", "#e88a24", "#a8541a"),
    "coins": ("#0f3a52", "#ffffff", "#d4f2fc", "#abdcf0", "#7fc0de", "#3c7c9c"),
    "relic": ("#2e0f60", "#fbeeff", "#dcb4ff", "#bd86f8", "#9458e4", "#5c2ca4"),
}


def slabs():
    made = Drawing(12, 14, count=3, pivot=(0, 0), clip="slab")
    for i, kind in enumerate(PRIZES):
        rim, lip, *face, front = SLABS[kind]
        pen = made.cel(i=i)
        pen.rect(rim, 0, 0, 11, 13)
        pen.rect(front, 1, 11, 10, 12)
        for y in range(1, 11):
            pen.line(lip if y == 1 else face[0] if y < 5 else face[1] if y < 9 else face[2], (1, y), (10, y))
        pen.line(lip, (1, 1), (1, 4))
        for x, y in ((0, 0), (11, 0), (0, 13), (11, 13)):
            pen.dot(None, (x, y))
    return made


def tokens():
    pearl = Drawing(7, 7, pivot=(3, 3), clip="pearl")
    key = {"o": "#124760", "a": "#ffffff", "b": "#d4f0fa", "c": "#8cc4e0", "d": "#5a94b8"}
    pearl.cel().rows(0, 0, ["..ooo..", ".obbbo.", "obaabco", "obabcco", "obbccdo", ".occdo.", "..ooo.."], key=key)
    star = Drawing(11, 11, pivot=(5, 5), clip="star")
    key = {"o": "#2c0a5c", "a": "#ffffff", "b": "#ffe9a8"}
    star.cel().rows(0, 0, [
        ".....o.....", "....oao....", "....oao....", ".oooaabooo.", "oaaaaabbbbo", ".oaaaabbbo.",
        "..oaaabbo..", "..oaabbbo..", ".oaabobbbo.", ".oaoo.oobo.", ".oo.....oo."], key=key)
    return {"pearl": pearl, "star": star}


def textures():
    """Wear for the paving: each pixel says whether to go a tone darker (black) or lighter (white)."""
    made = {}
    for name, count in (("stone", 4), ("plank", 2), ("tide", 2)):
        made[name] = one = Drawing(32, 24, count=count, pivot=(0, 0), clip=f"{name}-wear")
        for i in range(count):
            pen, dice = one.cel(i=i), random.Random(f"{name}{i}")
            if name == "plank":
                for y in range(3, 24, 6):
                    x = dice.randrange(20)
                    pen.line("#000000", (x, y), (x + dice.randrange(5, 12), y))
                    pen.line("#ffffff", (x + 3, y + 2), (x + 3 + dice.randrange(3, 7), y + 2))
                continue
            for _ in range(4 + i):  # chips: a dark nick with light caught on its lower lip
                x, y, n = dice.randrange(2, 27), dice.randrange(2, 20), dice.randrange(1, 4)
                pen.line("#000000", (x, y), (x + n, y))
                pen.line("#ffffff", (x, y + 1), (x + n, y + 1))
            if i == 3:
                pen.line("#000000", (9, 0), (12, 6), (10, 11), (15, 17), (14, 23))
    # A wave cut into every other course of the chest's rail.
    wave = made["wave"] = Drawing(32, 24, pivot=(0, 0), clip="wave-wear")
    path = [(0, 14), (4, 9), (8, 9), (12, 14), (16, 14), (20, 9), (24, 9), (28, 14), (31, 14)]
    wave.cel().line("#ffffff", *path, width=2)
    return made


# --- Lettering -----------------------------------------------------------------------------------------

SMALL = {
    "0": "### #.# #.# #.# ###", "1": ".#. ##. .#. .#. ###", "2": "### ..# ### #.. ###", "3": "### ..# .## ..# ###",
    "4": "#.# #.# ### ..# ..#", "5": "### #.. ### ..# ###", "6": "### #.. ### #.# ###", "7": "### ..# .#. .#. .#.",
    "8": "### #.# ### #.# ###", "9": "### #.# ### ..# ###", "+": "... .#. ### .#. ...", ".": ". . . . #",
    "k": "#.. #.# ##. ##. #.#", "M": "#...# ##.## #.#.# #...# #...#", "B": "##. #.# ##. #.# ##.", "e": "... .## #.# ##. .##",
    "∞": "..... .#.#. #.#.# .#.#. .....",
}
TALL = {
    "0": ".###. #...# #..## #.#.# ##..# #...# .###.", "1": "..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.",
    "2": ".###. #...# ....# ..##. .#... #.... #####", "3": "####. ....# ....# .###. ....# ....# ####.",
    "4": "...#. ..##. .#.#. #..#. ##### ...#. ...#.", "5": "##### #.... ####. ....# ....# #...# .###.",
    "6": ".###. #.... #.... ####. #...# #...# .###.", "7": "##### ....# ...#. ..#.. ..#.. ..#.. ..#..",
    "8": ".###. #...# #...# .###. #...# #...# .###.", "9": ".###. #...# #...# .#### ....# ....# .###.",
    "+": "..... ..#.. ..#.. ##### ..#.. ..#.. .....", "−": "..... ..... ..... ##### ..... ..... .....",
    ".": ". . . . . . #", "!": "# # # # # . #", "k": "#... #... #..# #.#. ##.. #.#. #..#",
    "M": "#...# ##.## #.#.# #.#.# #...# #...# #...#", "B": "####. #...# #...# ####. #...# #...# ####.",
    "e": "..... ..... .###. #...# ##### #.... .###.", "∞": "....... ....... .##.##. #..#..# .##.##. ....... .......",
    "a": ".... .... .##. ...# .### #..# .###", "c": ".... .... .### #... #... #... .###",
    "d": "...# ...# .### #..# #..# #..# .###", "h": "#... #... ###. #..# #..# #..# #..#",
    "l": "#. #. #. #. #. #. .#", "n": ".... .... ###. #..# #..# #..# #..#", "r": ".... .... #.## ##.. #... #... #...",
    "s": ".... .... .### #... .##. ...# ###.", "t": ".#. .#. ### .#. .#. .#. ..#",
    "p": "... ... ##. #.# ##. #.. #..",
}


def glyph(rows):
    rows = rows.split()
    made = Image.new("L", (len(rows[0]), len(rows)))
    made.putdata([255 if c == "#" else 0 for row in rows for c in row])
    return made


def bold(im):
    wide = Image.new("L", (im.width + 1, im.height))
    wide.paste(im, (0, 0))
    wide.paste(255, (1, 0), im)
    return wide


def big(im):
    """Twice the size with its corners cut, so that strokes are two pixels wide and turns stay round."""
    get = lambda x, y: im.getpixel((x, y)) if 0 <= x < im.width and 0 <= y < im.height else 0
    out = Image.new("L", (im.width * 2, im.height * 2))
    for y in range(im.height):
        for x in range(im.width):
            p, up, right, left, down = get(x, y), get(x, y - 1), get(x + 1, y), get(x - 1, y), get(x, y + 1)
            cells = (
                left if left == up and left != down and up != right else p,
                up if up == right and up != left and right != down else p,
                left if down == left and down != right and left != up else p,
                right if right == down and right != up and down != left else p,
            )
            for i, v in enumerate(cells):
                out.putpixel((x * 2 + i % 2, y * 2 + i // 2), v)
    return out


def fonts():
    """Every letter as a white drawing, in three sizes."""
    made = {}
    for size, table, cut in (("small", SMALL, glyph), ("mid", TALL, lambda r: bold(glyph(r))), ("large", TALL, lambda r: big(glyph(r)))):
        for i, (char, rows) in enumerate(table.items()):
            if size == "large" and char.isalpha() and char not in "kMBe":
                continue
            mask = cut(rows)
            one = Drawing(*mask.size, pivot=(0, 0), clip=f"{size}-{i}")
            one.cel().image.paste("#ffffff", (0, 0), mask)
            made.setdefault(size, {})[char] = one
    return made


# painter, reach (left, up, right, down), frames
PROPS = {
    "lamp": (lamp, (2.6, 16, 2.6, 0.2), STILL),
    "chest": (chest, (6.8, 10, 6.8, 0.2), [{"prize": prize} for prize in PRIZES]),
    "gate": (gate, (11.4, 21, 11.4, 0.2), [{"worn": n} for n in range(len(CRACKS) + 1)]),
    "keep": (keep, (1.65, 1.05, 1.65, 0.02), STILL),
    "rock": (rock, (1.4, 1.4, 1.4, 0.3), [{"tones": ("#0c1030", "#1c2148", "#30376a", "#4b538c", "#7a86bc"), "foam": True}]),
    "stack": (rock, (1.2, 1.4, 1.2, 0.1), [{"tones": ("#17183f", "#1d1e4a", "#262759", "#34326c", "#544a86"), "foam": False}]),
    "moon": (moon, (1.1, 1.1, 1.1, 1.1), STILL),
    "keg": (keg, (1.2, 1.6, 1.2, 1.2), STILL),
}


def prop(name, u):
    paint, box, poses = PROPS[name]
    return draw(name, u, box, paint, poses)
