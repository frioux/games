"""The Watch and the Murk. Each figure is about a unit to either side of its foot and two or three tall."""

import math

from brushes import bezier, draw, ellipse, flip

# Five tones each, dark to bright. The game turns these round the colour wheel as the Murk toughens,
# so nothing that should keep its colour may be painted with them.
RAMPS = {
    "grunt": ("#2a1850", "#47297c", "#6b3fa8", "#9160cf", "#c096f0"),
    "runner": ("#43195e", "#762f92", "#b04fc4", "#d77be0", "#f7b5f2"),
    "brute": ("#1b1344", "#302163", "#473087", "#6a4db0", "#9a80d8"),
    "shell": ("#162c46", "#28496a", "#3f6f8f", "#6fa3b8", "#b4dbe0"),
    "raider": ("#4f2a1c", "#8a5522", "#c78a2e", "#e8b750", "#fbe08c"),
    "clot": ("#34103a", "#5c1d54", "#8a2f6d", "#bb5088", "#e88bb0"),
    "mite": ("#511a4c", "#86306e", "#c0508f", "#e580ae", "#ffc0d4"),
    "bloat": ("#591a26", "#9c3530", "#d9603b", "#f3934f", "#ffcb7d"),
    "hexer": ("#0c3442", "#1a6468", "#2f9c8a", "#5fcba6", "#aef2cc"),
    "shade": ("#3c3c78", "#6268a4", "#8e94c9", "#b9c2e6", "#e6ecff"),
    "wall": ("#200e42", "#3b1c68", "#5a2d91", "#8550bd", "#b98ae6"),
    "brood": ("#3a0f48", "#6a2070", "#a0379a", "#d060bd", "#f7a0de"),
    "sealed": ("#0d2344", "#1a456c", "#2c6f96", "#52a3bd", "#a5e0e4"),
    "undertow": ("#431224", "#7a272c", "#b3472f", "#de7a41", "#f9b968"),
}
RAMPS["sealedShut"] = RAMPS["sealed"]
CLOAK = ("#0a2234", "#133f52", "#1f6872", "#38979a", "#7fd0bd")
HIDE = ("#1c1540", "#30265a", "#4b3b7c", "#6d5aa3", "#9a88cc")
HORN = ("#5a4a4c", "#8f7a68", "#c4ad87", "#e8d8ae", "#fff6d8")
DARK, BONE, LIT = "#0d0720", "#f3ecd8", "#fff3b0"

# Standing, landing, standing, rising: the game plays 0, 1, 0, 2.
STEPS = [
    dict(squash=(1, 1), sway=0),
    dict(squash=(1.07, 0.93), sway=1),
    dict(squash=(0.95, 1.06), sway=-1),
]


def dome(w, h, drips, sway=0, lean=0.0, u=8):
    """The shape most of the Murk share: a dome with a dripping hem, whose drips walk."""
    drips = max(2, min(drips, int(w * u / 1.7)))
    points = bezier((-w, -h * 0.42), (-w + lean, -h * 1.08), (w + lean, -h * 1.08), (w, -h * 0.42), n=24)
    for i in range(61):
        x = w * 0.97 * (1 - i / 30)
        t = ((x / w + 1) / 2 * drips + sway * 0.22) % 1
        points.append((x, 0.06 - 0.36 * abs(2 * t - 1) ** 2.5))
    return points


def glare(f, y, gap, r, color, ramp):
    """Two eyes under an angry brow."""
    f.eye(gap, y, r, color, mirror=True, socket=ramp[0])
    if f.u >= 9:
        for side in (1, -1):
            f.line([(side * gap * 0.35, y - r * 0.9), (side * (gap + r * 1.3), y - r * 2.1)], 0.13, ramp[0])


def grin(f, y, w, teeth):
    if f.u < 5:
        f.dots(0, y + 0.15, w, 0.1, DARK)
        return
    f.flat(bezier((-w, y), (0, y + w * 1.05), (w, y)) + bezier((w, y), (0, y + w * 0.2), (-w, y)), DARK, 0.4)
    if f.u >= 7:
        for i in range(teeth):
            x = -w * 0.62 + i * w * 1.24 / (teeth - 1)
            f.dots(x, y + 0.2 + 0.07 * (1 - abs(x) / w), 0.09, 0.16, BONE)


def horns(f, x, y, size):
    shape = bezier((x - size * 0.3, y), (x + size * 0.9, y - size * 0.2), (x + size * 0.75, y - size * 1.25))
    shape += bezier((x + size * 0.75, y - size * 1.25), (x + size * 0.2, y - size * 0.5), (x + size * 0.35, y + size * 0.15))
    f.form(shape, HORN, 0.4)
    f.form(flip(shape), HORN, 0.4, light=0.2)


def grunt(f, p, c):
    for side in (-1, 1):
        f.form(ellipse(side * 1.02, -0.75 - side * p["sway"] * 0.14, 0.3, 0.22, side * 0.6), c, light=-0.4)
    f.line([(0, -1.9), (0.08, -2.3), (0.4, -2.36)], 0.17, c[3])
    f.form(dome(0.95, 2, 5, p["sway"], u=f.u), c)
    glare(f, -1.16, 0.4, 0.2, LIT, c)
    grin(f, -0.8, 0.42, 4)


def runner(f, p, c):
    for side in (-1, 1):
        for n, reach in enumerate((0.9, 1.25)):
            lift = 0.22 if (n + (side > 0) + p["sway"]) % 2 and p["sway"] else 0
            f.line([(side * 0.4, -0.55), (side * reach * 0.85, -0.85 - lift), (side * reach, -0.05 - lift)], 0.13, c[1])
        spine = [(side * 0.2, -1.8), (side * (1.05 + 0.08 * p["sway"]), -2.75), (side * 0.66, -1.3)]
        f.form(spine, c, 0.4, light=0.1 - side * 0.15)
    f.form(dome(0.68, 2.1, 3, p["sway"], u=f.u), c)
    if f.u < 6:
        f.dots(0.3, -1.25, 0.24, 0.2, LIT, mirror=True)
    else:
        for side in (-1, 1):
            f.flat([(side * 0.1, -1.08), (side * 0.56, -1.5), (side * 0.5, -1.02)], LIT, 0.4)
    f.dots(0, -0.72, 0.28, 0.18, DARK, trim=True)


def brute(f, p, c):
    for side in (-1, 1):
        f.form(ellipse(side * 1.04, -1.15 - side * p["sway"] * 0.08, 0.5), c, light=-0.15)
    horns(f, 0.62, -1.75, 0.75)
    f.form(dome(1.12, 2.15, 5, p["sway"], u=f.u), c)
    f.flat([(-0.85, -1.66), (0, -1.36), (0.85, -1.66), (0.85, -1.4), (0, -1.12), (-0.85, -1.4)], c[0])
    f.eye(0.45, -1.14, 0.17, "#ffb36b", mirror=True, shine="#fff0c8")
    f.flat([(-0.58, -0.78), (0.58, -0.78), (0.5, -0.48), (-0.5, -0.48)], DARK)
    for side in (-1, 1) if f.u >= 6 else ():
        f.flat([(side * 0.24, -0.5), (side * 0.42, -1.04), (side * 0.6, -0.5)], BONE, 0.4)
    if f.u >= 9:
        f.line([(0.48, -1.92), (0.76, -1.7)], 0.06, c[4])


def shell(f, p, c):
    f.form(dome(0.92, 2.05, 5, p["sway"], u=f.u), HIDE)
    f.eye(0.36, -1.56, 0.17, LIT, mirror=True, socket=HIDE[0])
    rise = -0.06 * p["sway"]
    edge = bezier((-1.08, -1.25 + rise), (0, -1.55 + rise), (1.08, -1.25 + rise))
    edge += bezier((1.08, -1.25 + rise), (1.1, -0.3), (0, 0.1)) + bezier((0, 0.1), (-1.1, -0.3), (-1.08, -1.25 + rise))
    f.flat(edge, c[0])
    k = 1 - 1.15 / (1.08 * f.u)
    f.form([(x * k, -0.7 + (y + 0.7) * k) for x, y in edge], c)
    if f.u >= 5:
        f.line([(-0.02, -1.35 + rise), (-0.02, -0.05)], 0.06, c[1])
    if f.u >= 7:
        for x, y in ((0.58, -0.88), (0.3, -0.36)):
            f.dots(x, y, 0.16, 0.16, c[4], mirror=True)


def raider(f, p, c):
    f.form(ellipse(0.92, -1.72 + 0.08 * p["sway"], 0.62, 0.7, 0.3), ("#6d5030", "#a88748", "#e0c888", "#fbeab4", "#fffbe0"), light=0.2)
    f.line([(0.62, -1.15), (0.25, -0.9)], 0.1, "#6d5030")
    f.form(dome(0.86, 1.95, 4, p["sway"], -0.12, u=f.u), c)
    band = f.mask([(-0.84, -1.45), (0.8, -1.45), (0.86, -0.98), (-0.88, -0.98)])
    f.lay(band, DARK)
    f.eye(0.36, -1.2, 0.14, "#ffffff", mirror=True)
    if f.u >= 6:
        f.line([(-0.3, -0.72), (0.02, -0.6), (0.36, -0.8)], 0.09, DARK)


def clot(f, p, c):
    s = p["sway"]
    for x, w, h, light in ((-0.62, 0.7, 1.5 + 0.1 * s, -0.2), (0.64, 0.68, 1.6 - 0.1 * s, -0.3), (0, 0.85, 2.2, 0)):
        lump = f.mask([(x + a, b) for a, b in dome(w, h, 3, s, u=f.u)])
        if x == 0:  # a dark seam where the middle lump sits in front of the others
            f.lay(f.mask([(a * 1.12, b * 1.04) for a, b in dome(w, h, 3, s, u=f.u)]), c[0])
        f.model(lump, c, light)
    eyes = ((-0.25, -1.5, 0.2), (0.32, -1.32, 0.13), (-0.8, -0.86, 0.14), (0.86, -0.92, 0.16), (0.05, -0.75, 0.1))
    for x, y, r in eyes[: 5 if f.u >= 6 else 4]:
        f.eye(x, y, r, LIT, socket=c[0])


def mite(f, p, c):
    tip = 0.12 * p["sway"]
    f.form(bezier((tip, -2.2), (1.3, -0.9), (0.9, 0.05), (0, 0.05)) + bezier((0, 0.05), (-0.9, 0.05), (-1.3, -0.9), (tip, -2.2)), c)
    f.eye(0, -0.75, 0.32, LIT, socket=c[0])


def bloat(f, p, c):
    f.dots(0.36, -0.05, 0.36, 0.3, c[0], mirror=True)
    f.line([(0, -2.2), (0.06, -2.5), (0.32, -2.6)], 0.14, c[1])
    f.form(ellipse(0, -1.18, 1.12, 1.1), c)
    hot = "#ffe680" if p["sway"] >= 0 else "#fffbd0"
    cracks = (((-0.92, -1.5), (-0.55, -1.42), (-0.68, -0.95), (-0.3, -0.5)), ((0.3, -2.1), (0.5, -1.8), (0.28, -1.62)), ((0.98, -1.0), (0.66, -0.85), (0.72, -0.42)))
    if f.u >= 5:
        for crack in cracks:
            f.line(crack, 0.09, hot)
    else:
        f.dots(-0.6, -0.7, 0.2, 0.3, hot)
        f.dots(0.6, -1.7, 0.2, 0.2, hot)
    f.dots(0.36, -1.26, 0.36, 0.14, "#2a0a10", mirror=True)
    f.dots(0, -0.8, 0.28, 0.38, "#2a0a10", trim=True)


def hexer(f, p, c):
    s = 0.05 * p["sway"]
    f.line([(1.05, 0), (1.0 + s, -2.3)], 0.13, "#5a4236")
    robe = bezier((0, -2.55), (0.95, -2.2), (0.85, -0.9), (1.0, 0)) + bezier((1.0, 0), (0.5 + s, 0.22), (0, 0.05))
    f.form(robe + bezier((0, 0.05), (-0.5 + s, 0.22), (-1.0, 0)) + bezier((-1.0, 0), (-0.85, -0.9), (-0.95, -2.2), (0, -2.55)), c)
    f.flat(ellipse(0, -1.6, 0.54, 0.6), "#04121a")
    f.eye(0.2, -1.6, 0.11, "#7dffe0", mirror=True)
    if f.u >= 7:
        for side in (-1, 1):
            f.line([(side * 0.5, -0.72), (0, -0.46)], 0.06, "#c8ffe8")
        f.line([(0, -0.46), (0, -0.12)], 0.06, "#c8ffe8")
    f.flat(ellipse(1.0 + s, -2.5, 0.34), "#2fd0b4")
    f.flat(ellipse(0.96 + s, -2.54, 0.2), "#eafff8", 0.4)


def shade(f, p, c):
    s = 0.14 * p["sway"]
    f.form(
        bezier((0, -2.5), (1.15, -2.4), (1.05, -1.1), (0.75, -0.6))
        + bezier((0.75, -0.6), (0.5 + s, -0.2), (0.9 + s, 0.1), (0.3 + s, 0.1))
        + bezier((0.3 + s, 0.1), (0.1, -0.2), (-0.2, 0), (-0.45 - s, -0.3))
        + bezier((-0.45 - s, -0.3), (-0.7, -0.6), (-1.15, -1.2), (0, -2.5)),
        c,
    )
    f.dots(0.34, -1.6, 0.36, 0.56, "#12123c", mirror=True, trim=True)
    f.dots(0.34, -1.52, 0.14, 0.16, "#99ffff", mirror=True)
    f.dots(0, -0.98, 0.28, 0.46, "#12123c", trim=True)


def wall(f, p, c):
    horns(f, 0.78, -1.95, 0.95)
    points = [(-1.25, -0.08), (-1.2, -2.1)]
    for i in range(5):
        x, y = -1.2 + i * 0.48, -2.1 if i % 2 else -2.42
        points += [(x, y), (x + 0.48, y)]
    points += [(1.25, -0.08)]
    body = f.form(points + bezier((1.25, -0.08), (0.6, 0.2 + 0.05 * p["sway"]), (0, 0.02)) + bezier((0, 0.02), (-0.6, 0.2 - 0.05 * p["sway"]), (-1.25, -0.08)), c)
    # Courses of stone, each with a lit lip.
    inside, put = body.load(), f.image.load()
    for n, y in enumerate((-2.05, -1.72, -1.3, -0.86, -0.42)):
        row = round(f.at(0, y)[1])
        for x in range(f.w):
            if 0 < row < f.h - 1 and inside[x, row]:
                put[x, row] = f.pen.color(c[0])
                if inside[x, row + 1] and (x + n * 5) % 7 < 5:
                    put[x, row + 1] = f.pen.color(c[3])
        for x in (-0.9 + 0.3 * (n % 2), 0.95 - 0.3 * (n % 2)):
            if n < 4:
                f.line([(x, y), (x, y + 0.4)], 0.03, c[0])
    glare(f, -1.55, 0.5, 0.18, "#ff8a5c", c)
    # A gate of a mouth, lit from inside.
    gape = 0.06 * p["sway"]
    for grow, tone in ((1.12, c[0]), (1, "#3a0a3e"), (0.8, "#8c1f6c"), (0.55, "#ff5ca8")):
        w, top = 0.62 * grow, -0.3 - (0.58 + gape) * grow
        f.flat([(-w, -0.28), (-w, top)] + bezier((-w, top), (0, top - 0.5 * grow), (w, top)) + [(w, -0.28)], tone)
    for i in range(5):
        x = -0.5 + i * 0.25
        f.flat([(x - 0.11, -0.26), (x, -0.6), (x + 0.11, -0.26)], BONE, 0.4)
    f.dots(0.98, -1.08, 0.13, 0.13, c[4], mirror=True)
    f.dots(0.98, -0.62, 0.13, 0.13, c[4], mirror=True)


def brood(f, p, c):
    s = p["sway"]
    for i in range(-2, 3):
        f.form([(i * 0.32 - 0.16, -2.0), (i * 0.4 + 0.04 * s, -2.78 + abs(i) * 0.15), (i * 0.32 + 0.16, -2.0)], c, 0.4, light=0.2)
    f.form(ellipse(0, -1.3, 1.15, 1.05), c)
    sac = ("#8a2c80", "#c058aa", "#ee92cc", "#ffc4e4", "#fff0f8")
    for n, (x, y, r) in enumerate(((-1.05, -0.5, 0.42), (1.05, -0.5, 0.42), (-0.58, -0.25, 0.36), (0.58, -0.25, 0.36), (0, -0.16, 0.34))):
        r *= 1 + 0.06 * s * (-1) ** n
        f.flat(ellipse(x, y, r + 1 / f.u), c[0])
        f.form(ellipse(x, y, r), sac)
        f.dots(x + r * 0.15, y + r * 0.15, r * 0.7, r * 0.7, "#3a0a3c", trim=True)
    for x, y, r in ((0.5, -1.6, 0.2), (0.24, -1.2, 0.11)):
        f.eye(x, y, r, "#ffd0f0", mirror=True, socket=c[0])
    f.eye(0, -1.86, 0.15, "#ffd0f0", socket=c[0])
    if f.u >= 14:
        f.dots(0.5, -1.55, 0.14, 0.2, "#3a0a3c", mirror=True)
    grin(f, -0.95, 0.5, 5)


def sealed(f, p, c):
    # Two halves of a shell, open, around a single bright eye.
    gape = 1 + 0.05 * p["sway"]
    for grow, tone in ((0.78, "#1b5f8c"), (0.6, "#3fa9d6"), (0.4, "#a8f0ff"), (0.24, "#ffffff")):
        f.flat(ellipse(0, -1.3, grow * 0.8, grow), tone)
    f.flat(ellipse(0, -1.3, 0.13, 0.36), "#06202e")
    for side in (-1, 1):
        half = bezier((side * 0.12, 0), (side * 1.6 * gape, -0.2), (side * 1.6 * gape, -2.4), (side * 0.12, -2.6))
        half += bezier((side * 0.12, -2.6), (side * 0.75, -1.8), (side * 0.75, -0.8), (side * 0.12, 0))
        f.form(half, c, light=0.05)
        for i in (1, 2, 3)[: 3 if f.u >= 14 else 2]:
            a, b = side * (0.15 + i * 0.1), side * (0.55 + i * 0.28) * gape
            f.line(bezier((a, -0.25), (b, -0.6), (b, -2.0), (a, -2.35), n=9), 0.04, c[4])


def sealed_shut(f, p, c):
    f.form(bezier((0, 0), (1.62, -0.1), (1.62, -2.5), (0, -2.6)) + bezier((0, -2.6), (-1.62, -2.5), (-1.62, -0.1), (0, 0)), c)
    for i in range(-3, 4) if f.u >= 14 else (-3, -1, 1, 3):
        a, b = i * 0.07, i * 0.43
        f.line(bezier((a, -0.12), (b, -0.5), (b, -2.1), (a, -2.48), n=9), 0.05, "#d6f6f8")
    rim = bezier((0, 0), (1.62, -0.1), (1.62, -2.5), (0, -2.6), n=20) + bezier((0, -2.6), (-1.62, -2.5), (-1.62, -0.1), (0, 0), n=20)
    f.line(rim, 0.09, "#eaffff" if p["sway"] >= 0 else "#a5e0e4")


def undertow(f, p, c):
    s = 0.16 * p["sway"]
    for side in (-1, 1):
        fin = bezier((side * 0.75, -1.5), (side * 1.75, -2.1 - s), (side * 1.62, -0.85 - s))
        f.form(fin + bezier((side * 1.62, -0.85 - s), (side * 1.3, -1.1), (side * 0.8, -0.7)), c, light=-0.3)
        for y in (-1.45, -1.1):
            f.line([(side * 0.9, y + 0.12), (side * 1.45, y - s)], 0.05, c[0])
    for i in range(5):
        x = -0.5 + i * 0.25
        f.form([(x - 0.15, -2.05), (x, -2.85 + abs(i - 2) * 0.16), (x + 0.15, -2.05)], ("#8a4a1c", "#c47a2a", "#ffd27a", "#ffe9a8", "#fff8d8"), 0.4)
    f.form(
        bezier((0, -2.4), (1.2, -2.3), (1.15, -0.9), (0.7, -0.15)) + bezier((0.7, -0.15), (0, 0.25), (-0.7, -0.15))
        + bezier((-0.7, -0.15), (-1.15, -0.9), (-1.2, -2.3), (0, -2.4)), c)
    f.form(ellipse(0, -0.66, 0.64, 0.5), (c[1], c[2], c[3], c[4], c[4]))
    glare(f, -1.5, 0.48, 0.18, "#fff06a", c)
    grin(f, -0.88, 0.55, 6)
    for side in (-1, 1):
        f.line(bezier((side * 0.5, -0.5), (side * 1.3, -0.55), (side * 1.42, 0.02 - s), n=6), 0.06, c[4])


def keeper(f, p, _):
    s = 0.05 * p["sway"]
    f.line([(0.74, -0.2), (0.95 + s, -2.4)], 0.12, "#6b4a30")
    cloak = bezier((0, -2.2), (0.8, -2.0), (0.75, -1.0), (0.95, -0.05)) + bezier((0.95, -0.05), (0.45 + s * 3, 0.16), (0, 0.02))
    f.form(cloak + bezier((0, 0.02), (-0.45 + s * 3, 0.16), (-0.95, -0.05)) + bezier((-0.95, -0.05), (-0.75, -1.0), (-0.8, -2.0), (0, -2.2)), CLOAK)
    # Lantern light down the near edge of the cloak.
    solid = f.image.getchannel("A").load()
    for y in range(round(f.at(0, -1.9)[1]), round(f.at(0, -0.35)[1])) if f.u >= 6 else ():
        for x in range(f.w - 1, f.px, -1):
            if solid[x, y] and f.image.getpixel((x, y))[:3] != (0x6B, 0x4A, 0x30):
                f.put(x, y, "#e0b060")
                break
    f.flat(ellipse(0.02, -1.5, 0.44, 0.46), "#081420")
    f.dots(0.18, -1.5, 0.14, 0.17, "#ffe9a8", mirror=True)
    if f.u >= 5:
        f.flat(bezier((-0.52, -1.14), (0, -0.86), (0.54, -1.14)) + bezier((0.52, -0.9), (0, -0.6), (-0.5, -0.9)), "#f2b23e")
    if f.u >= 7:
        f.line([(-0.46, -0.9), (0, -0.74), (0.46, -0.9)], 0.06, "#a86a24")
    f.dots(0.95 + s, -2.58, 0.44, 0.66, "#6b4a30")
    f.dots(0.95 + s, -2.58, 0.28, 0.42, "#ffd76a")
    f.dots(0.95 + s, -2.58, 0.14, 0.24, "#fffbe0")


# painter, how far it reaches (left, up, right, down)
CAST = {
    "keeper": (keeper, (1.1, 3.0, 1.3, 0.3)),
    "grunt": (grunt, (1.4, 2.6, 1.4, 0.3)),
    "runner": (runner, (1.5, 3.0, 1.5, 0.3)),
    "brute": (brute, (1.7, 3.0, 1.7, 0.3)),
    "shell": (shell, (1.3, 2.4, 1.3, 0.3)),
    "raider": (raider, (1.1, 2.7, 1.8, 0.3)),
    "clot": (clot, (1.5, 2.5, 1.5, 0.3)),
    "mite": (mite, (1.1, 2.4, 1.1, 0.3)),
    "bloat": (bloat, (1.3, 2.9, 1.3, 0.3)),
    "hexer": (hexer, (1.2, 3.1, 1.5, 0.3)),
    "shade": (shade, (1.2, 2.7, 1.2, 0.3)),
    "wall": (wall, (1.7, 3.3, 1.7, 0.4)),
    "brood": (brood, (1.7, 3.0, 1.7, 0.5)),
    "sealed": (sealed, (1.5, 2.9, 1.5, 0.3)),
    "sealedShut": (sealed_shut, (1.5, 2.9, 1.5, 0.3)),
    "undertow": (undertow, (1.8, 3.1, 1.8, 0.4)),
}


def figure(kind, u):
    paint, box = CAST[kind]
    ramp = RAMPS.get(kind, CLOAK)

    def frame(f, pose):
        paint(f, pose, ramp)
        f.outline()

    return draw(kind.lower(), u, tuple(v * 1.08 for v in box), frame, STEPS, ramp)
