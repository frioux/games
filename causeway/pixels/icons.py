"""The icons on the upgrades, the armoury, the beacon's works and the buttons, each on a grid of 20 by 20.
Here (0, 0) is the top left corner and a unit is a pixel. Leave a pixel clear all round for the outline."""

import math

from wet_pixels import Drawing

from brushes import INK, Figure, bezier, ellipse
from cast import CLOAK
from scenery import IRON

GOLD = ("#6b3a16", "#a8662a", "#e09a38", "#ffd15e", "#fff3b0")
STEEL = ("#2a3158", "#4d5a8a", "#8290bc", "#bccae8", "#f4f8ff")
WOOD = ("#2c1712", "#4a291a", "#744524", "#9c6632", "#c48a48")
RED = ("#4a1226", "#8a2036", "#c83c44", "#f06a56", "#ffb08a")
ICE = ("#1c4a78", "#2f7fb0", "#62bce0", "#a8e8fa", "#ffffff")
VIOLET = ("#2e0f60", "#5c2ca4", "#9458e4", "#bd86f8", "#f0dcff")
SEA = ("#0c3442", "#1a6468", "#2f9c8a", "#5fcba6", "#c8fae0")
BONE = ("#5a4a4c", "#8f7a68", "#c4ad87", "#e8d8ae", "#fffbe8")
FIRE = ("#8a2036", "#d9502f", "#ff8a3c", "#ffc94e", "#fffbe0")


def box(f, ramp, x0, y0, x1, y1):
    """A block of whole pixels, lit along its top and left and dark along its foot and right."""
    p = f.pen
    p.rect(ramp[2], x0, y0, x1, y1)
    p.line(ramp[1], (x1, y0), (x1, y1))
    p.line(ramp[1], (x0, y1), (x1, y1))
    p.line(ramp[3], (x0, y0), (x1, y0))
    p.line(ramp[3], (x0, y0), (x0, y1))


def stick(f, ramp, a, b):
    """A pole three pixels thick, lit from the upper left."""
    p = f.pen
    p.line(ramp[2], a, b, width=3)
    p.line(ramp[3], a, b)


def flame(f, x, foot, w, h):
    """A flame, hot in the middle."""
    for k, tone in ((1, FIRE[1]), (0.74, FIRE[2]), (0.5, FIRE[3]), (0.28, FIRE[4])):
        a, b = w * k, h * k
        f.flat(bezier((x, foot), (x - a * 1.5, foot - b * 0.1), (x - a * 0.2, foot - b * 0.55), (x + a * 0.15, foot - b))
               + bezier((x + a * 0.15, foot - b), (x + a * 0.4, foot - b * 0.6), (x + a * 1.5, foot - b * 0.3), (x, foot)), tone, 0.4)


def spark(f, x, y, n, color, core="#ffffff"):
    f.pen.line(color, (x - n, y), (x + n, y))
    f.pen.line(color, (x, y - n), (x, y + n))
    f.pen.dot(core, (x, y))


def lantern(f, x, y, big=1):
    """A hand lantern whose glass is centred on (x, y)."""
    p, n = f.pen, 3 + big
    p.line(IRON[4], (x - 2, y - n - 3), (x + 2, y - n - 3))
    p.line(IRON[4], (x - 3, y - n - 2), (x - 3, y - n - 1))
    p.line(IRON[4], (x + 3, y - n - 2), (x + 3, y - n - 1))
    p.rect(GOLD[1], x - n, y - n, x + n, y + n)
    p.rect(GOLD[2], x - n + 1, y - n, x + n - 1, y + n)
    p.rect(GOLD[3], x - n + 1, y - n + 2, x + n - 1, y + n - 1)
    p.rect(GOLD[4], x - 1, y - 2, x + 1, y + 2)
    p.dot("#ffffff", (x, y - 1), (x, y), (x, y + 1))
    for row in (y - n, y + n):
        p.line(STEEL[1], (x - n - 1, row), (x + n + 1, row))
    p.line(STEEL[2], (x - n, y - n - 1), (x + n, y - n - 1))
    p.line(STEEL[1], (x - n, y - n + 1), (x - n, y + n - 1))
    p.line(STEEL[0], (x + n, y - n + 1), (x + n, y + n - 1))


def hood(f, x, foot, h, ramp=CLOAK):
    """One of the Watch, from the front."""
    w = h * 0.42
    f.form(bezier((x - w, foot), (x - w * 0.9, foot - h * 0.6), (x - w * 0.5, foot - h), (x, foot - h))
           + bezier((x, foot - h), (x + w * 0.5, foot - h), (x + w * 0.9, foot - h * 0.6), (x + w, foot)), ramp)
    y = round(foot - h * 0.62)
    f.flat(ellipse(x, y, w * 0.56, h * 0.2), INK)
    f.pen.dot("#c8fff0", (round(x - 2), y), (round(x + 1), y))


def shield(f, x, y, w, h, ramp, rim):
    def outline(k):
        a, b = w * k, h * k
        return ([(x - a, y - b), (x, y - b * 1.12), (x + a, y - b)] + bezier((x + a, y - b), (x + a, y + b * 0.45), (x, y + b * 1.15))
                + bezier((x, y + b * 1.15), (x - a, y + b * 0.45), (x - a, y - b)))
    f.form(outline(1), rim)
    f.form(outline(1 - 1.7 / w), ramp)


def pearl(f, x, y, r):
    f.flat(ellipse(x, y, r), "#5a94b8")
    f.flat(ellipse(x - 0.3, y - 0.4, r - 0.5), "#8cc4e0")
    f.flat(ellipse(x - 0.5, y - 0.6, r - 1), "#d4f0fa")
    f.dots(x - r * 0.35, y - r * 0.4, max(1, r * 0.55), max(1, r * 0.55), "#ffffff")


def arrow(f, a, b, tip=STEEL, shaft=WOOD):
    """An arrow flying up and to the right."""
    f.pen.line(shaft[3], a, b)
    f.pen.line(shaft[1], (a[0] + 1, a[1]), (b[0] + 1, b[1]))
    x, y = b
    f.pen.poly(tip[3], (x + 2, y - 2), (x - 3, y - 1), (x + 1, y + 3))
    f.pen.line(tip[4], (x + 2, y - 2), (x - 3, y - 1))
    f.pen.line(tip[1], (x + 2, y - 1), (x + 1, y + 3))
    x, y = a
    for n in (0, 2):
        f.pen.line(RED[3], (x + n, y - n), (x + n - 3, y - n))
        f.pen.line(RED[2], (x + n, y - n), (x + n, y - n + 3))


# --- Upgrades ------------------------------------------------------------------------------------------


def keen(f):
    p = f.pen
    p.poly(STEEL[2], (18, 1), (14, 2), (6, 10), (9, 13), (17, 5))
    p.line(STEEL[4], (17, 1), (14, 2), (6, 10))
    p.line(STEEL[3], (17, 2), (7, 12))
    p.line(STEEL[1], (18, 2), (17, 5), (9, 13))
    p.line(GOLD[3], (4, 9), (10, 15), width=2)
    p.line(GOLD[1], (4, 10), (9, 15))
    stick(f, WOOD, (6, 13), (3, 16))
    p.rect(GOLD[2], 1, 16, 3, 18)
    p.dot(GOLD[4], (1, 16), (2, 16), (1, 17))


def swift(f):
    p = f.pen
    for y, x0, x1 in ((6, 1, 4), (10, 1, 3), (14, 1, 4)):
        p.line(ICE[3], (x0, y), (x1, y))
        p.line(ICE[1], (x0, y + 1), (x1 - 1, y + 1))
    p.rect(GOLD[2], 10, 1, 13, 2)
    p.line(GOLD[4], (10, 1), (12, 1))
    p.rect(GOLD[1], 11, 3, 12, 4)
    p.line(GOLD[2], (16, 3), (17, 4), width=2)
    f.form(ellipse(11.8, 11.3, 6.9), GOLD)
    f.flat(ellipse(11.8, 11.3, 5.1), BONE[2])
    f.flat(ellipse(12, 11.6, 4.6), BONE[4])
    p.line(INK, (11, 11), (11, 7))
    p.line(RED[2], (11, 11), (14, 9))
    p.dot(INK, (11, 11), (12, 11))


def recruits(f):
    lantern(f, 10, 11, 2)


def pierce(f):
    p = f.pen
    f.form(ellipse(9.5, 9.5, 6), VIOLET)
    f.flat(ellipse(11.5, 7.8, 2.6), INK)
    arrow(f, (4, 15), (15, 4))
    p.line(VIOLET[2], (7, 12), (9, 10), width=3)  # the stretch of shaft that is inside
    p.line(VIOLET[1], (6, 12), (8, 14))


def sapper(f):
    p = f.pen
    p.line(STEEL[1], (5, 17), (15, 5), width=3)
    p.line(STEEL[3], (4, 17), (14, 5))
    p.line(STEEL[2], (15, 5), (15, 2), (12, 1), (9, 2), width=2)
    p.line(STEEL[4], (14, 1), (11, 1), (9, 2))
    p.line(STEEL[2], (4, 16), (2, 18), width=2)
    p.line(RED[2], (8, 14), (11, 10), width=3)
    p.line(RED[3], (7, 14), (10, 10))


def bounty(f):
    lantern(f, 10, 12, 1)
    for x, y, n in ((3, 4, 2), (17, 5, 1), (2, 14, 1), (17, 16, 1)):
        spark(f, x, y, n, GOLD[3])


def guard(f):
    shield(f, 9.5, 9.6, 7.4, 7.4, SEA, GOLD)
    p = f.pen
    p.rect(GOLD[3], 9, 5, 10, 13)
    p.rect(GOLD[3], 6, 8, 13, 9)
    p.line(GOLD[1], (6, 10), (13, 10))


def crit(f):
    for r, tone in ((8, RED[2]), (6.2, BONE[4]), (4.4, RED[2]), (2.4, BONE[4])):
        f.flat(ellipse(9, 11, r), tone)
    f.pen.line(RED[3], (3, 7), (6, 4))
    p = f.pen
    p.line(WOOD[1], (9, 11), (15, 5))
    p.line(WOOD[3], (9, 10), (15, 4))
    p.poly(GOLD[3], (14, 3), (17, 1), (18, 3), (16, 6))
    p.line(GOLD[1], (18, 3), (16, 6))


def blast(f):
    points = []
    for i in range(20):
        a, r = i * math.tau / 20 - 0.2, (8.8, 5.2, 7.4, 5)[i % 4]
        points.append((9.8 + r * math.cos(a), 9.8 + r * math.sin(a)))
    for k, tone in ((1, FIRE[1]), (0.78, FIRE[2]), (0.56, FIRE[3]), (0.32, FIRE[4])):
        f.flat([(9.8 + (x - 9.8) * k, 9.8 + (y - 9.8) * k) for x, y in points], tone, 0.4)


def chill(f):
    p = f.pen
    for a in range(3):
        c, s = math.cos(a * math.pi / 3 + math.pi / 2), math.sin(a * math.pi / 3 + math.pi / 2)
        ends = [(round(9.5 + k * 8 * c), round(9.5 + k * 8 * s)) for k in (-1, 1)]
        p.line(ICE[2], *ends, width=2)
    for a in range(6):
        c, s = math.cos(a * math.pi / 3 + math.pi / 2), math.sin(a * math.pi / 3 + math.pi / 2)
        x, y = 9.5 + 4.6 * c, 9.5 + 4.6 * s
        for turn in (0.75, -0.75):
            d = a * math.pi / 3 + math.pi / 2 + turn
            p.line(ICE[3], (round(x), round(y)), (round(x + 3 * math.cos(d)), round(y + 3 * math.sin(d))))
    p.rect(ICE[4], 8, 8, 11, 11)
    p.dot(ICE[2], (8, 11), (11, 11), (11, 8))


def magnet(f):
    p = f.pen
    stick(f, WOOD, (2, 17), (11, 8))
    p.line(STEEL[2], (10, 8), (13, 5), width=2)
    p.line(STEEL[3], (12, 6), (11, 2), (14, 1), width=1)
    p.line(STEEL[4], (13, 5), (17, 3))
    p.rect(GOLD[2], 13, 9, 17, 14)
    p.rect(GOLD[3], 14, 10, 16, 13)
    p.rect(GOLD[4], 15, 11, 15, 12)
    p.line(STEEL[2], (12, 8), (18, 8))
    p.line(STEEL[1], (12, 15), (18, 15))
    p.line(STEEL[3], (15, 5), (15, 7))


def fleet(f):
    p = f.pen
    p.rect(WOOD[3], 7, 2, 13, 12)
    p.line(WOOD[4], (7, 2), (7, 12))
    p.line(WOOD[1], (13, 2), (13, 12))
    p.poly(WOOD[3], (7, 10), (13, 10), (18, 13), (18, 15), (7, 15))
    p.line(WOOD[4], (13, 11), (17, 13))
    p.rect(BONE[3], 6, 2, 14, 4)
    p.line(BONE[1], (6, 4), (14, 4))
    p.rect(WOOD[0], 7, 16, 18, 17)
    for y in (7, 10):
        p.line(GOLD[3], (10, y), (13, y))
    for i in range(3):  # a wing at the heel
        p.line(ICE[4], (6, 8 + i * 2), (1 + i, 6 + i * 2))
        p.line(ICE[3], (6, 9 + i * 2), (2 + i, 7 + i * 2))


def plunder(f):
    f.form(bezier((2, 9), (1, 0), (18, 0), (17, 9)) + [(17, 10), (2, 10)], VIOLET)
    for x in (6, 9, 13):
        f.pen.line(VIOLET[1], (x, 3), (round(9.5 + (x - 9.5) * 0.7), 9))
    f.form(bezier((1.5, 11), (2, 19), (17, 19), (17.5, 11)), VIOLET, light=-0.2)
    f.flat(ellipse(9.5, 11, 7.6, 2.7), INK)
    f.flat(ellipse(9.5, 12, 6.5, 1.8), RED[3])
    pearl(f, 9.8, 10.6, 3.1)


def reap(f):
    p = f.pen
    for side in (-1, 1):
        x = 9.5 + side * 7
        p.line(GOLD[2], (round(9.5 + side * 4.5), 4), (round(x), 4), (round(x), 7), (round(9.5 + side * 3.5), 10))
    f.form([(4, 2), (15, 2), (15, 6)] + bezier((15, 6), (14.5, 12), (9.5, 12)) + bezier((9.5, 12), (4.5, 12), (4, 6)), GOLD)
    p.line(GOLD[4], (4, 2), (14, 2))
    p.rect(GOLD[2], 8, 12, 11, 14)
    p.line(GOLD[1], (11, 12), (11, 14))
    box(f, WOOD, 5, 15, 14, 17)
    p.rect(INK, 7, 6, 8, 7)
    p.rect(INK, 11, 6, 12, 7)
    p.line(INK, (8, 9), (11, 9))


def sidearm(f):
    p = f.pen
    for m in (lambda x: x, lambda x: 19 - x):
        p.poly(STEEL[2], (m(2), 2), (m(5), 2), (m(13), 11), (m(11), 13), (m(2), 5))
        p.line(STEEL[4], (m(2), 2), (m(12), 12))
        p.line(STEEL[1], (m(2), 5), (m(11), 13))
        p.line(GOLD[3], (m(10), 15), (m(15), 10), width=2)
        p.line(WOOD[3], (m(14), 14), (m(16), 16), width=2)
        p.rect(GOLD[2], min(m(16), m(17)), 16, max(m(16), m(17)), 17)


# --- The armoury ---------------------------------------------------------------------------------------


def edge(f):
    p = f.pen
    f.form(ellipse(9.5, 8, 6.8), STEEL)
    f.flat(ellipse(9.5, 8, 2), STEEL[0])
    p.rect(GOLD[3], 9, 7, 10, 8)
    p.line(WOOD[3], (8, 9), (3, 18), width=2)
    p.line(WOOD[2], (11, 9), (16, 18), width=2)
    p.line(WOOD[1], (6, 15), (13, 15), width=2)
    spark(f, 16, 3, 2, FIRE[3])


def quarter(f):
    p = f.pen
    f.form(bezier((3, 12), (3, 5), (14, 5), (14, 12)) + [(13, 17), (4, 17)], GOLD)
    p.line(GOLD[3], (13, 12), (17, 8), width=2)
    p.line(GOLD[1], (14, 13), (18, 8))
    p.line(GOLD[2], (3, 9), (1, 9), (1, 14), (4, 15))
    p.rect(GOLD[2], 7, 4, 10, 6)
    p.line(GOLD[4], (7, 4), (9, 4))
    p.dot(GOLD[1], (8, 3), (9, 3))
    p.line(GOLD[1], (4, 17), (13, 17))
    flame(f, 17, 7, 2.4, 6)


def diving(f):
    p = f.pen
    f.form(bezier((3, 14), (4, 3), (15, 3), (16, 14)) + [(17, 16), (2, 16)], GOLD)
    p.line(STEEL[3], (9, 1), (10, 1))
    p.rect(STEEL[2], 9, 2, 10, 4)
    p.line(GOLD[1], (2, 16), (17, 16))
    p.line(GOLD[4], (3, 14), (15, 14))
    f.flat(ellipse(9.8, 9.6, 3.4), GOLD[1])
    f.flat(ellipse(9.8, 9.6, 2.5), ICE[2])
    p.dot(ICE[4], (8, 8), (9, 8), (8, 9))
    for x, y in ((3, 4), (16, 3), (17, 7)):
        p.dot(ICE[3], (x, y))


def muster(f):
    hood(f, 9.8, 13, 11, (CLOAK[0],) + tuple(CLOAK[:4]))
    for x in (5.4, 14.4):
        f.flat(bezier((x - 5.4, 18.6), (x - 4.6, 5), (x + 4.6, 5), (x + 5.4, 18.6)), INK)
        hood(f, x, 18.6, 10.6)


def drill(f):
    p = f.pen
    p.poly(GOLD[2], (2, 7), (2, 11), (14, 15), (14, 3))
    p.poly(GOLD[3], (2, 7), (2, 8), (14, 8), (14, 3))
    p.line(GOLD[1], (2, 11), (14, 15))
    p.rect(GOLD[1], 14, 2, 15, 16)
    p.line(GOLD[4], (14, 2), (14, 15))
    p.line(GOLD[4], (3, 7), (12, 4))
    p.rect(STEEL[2], 1, 7, 2, 11)
    p.line(RED[2], (5, 12), (5, 17), (9, 17), (9, 14), width=2)
    for y0, y1 in ((5, 4), (9, 9), (13, 14)):
        p.line(ICE[3], (17, y0), (18, y1))


def chisels(f):
    p = f.pen
    p.line(STEEL[3], (3, 16), (9, 10), width=3)
    p.line(STEEL[4], (2, 15), (8, 9))
    p.line(STEEL[1], (4, 17), (10, 11))
    p.line(RED[2], (9, 10), (12, 7), width=3)
    p.line(RED[3], (9, 9), (11, 7))
    p.poly(WOOD[3], (10, 3), (13, 1), (18, 7), (16, 9))
    p.line(WOOD[4], (10, 3), (12, 1), (18, 6))
    p.line(WOOD[1], (11, 5), (16, 9))
    for x, y in ((2, 11), (7, 17), (2, 18)):
        p.dot(GOLD[4], (x, y))


def vanguard(f):
    f.form(ellipse(9.5, 9.5, 8.2), GOLD)
    f.flat(ellipse(9.5, 9.5, 6.6), WOOD[1])
    f.form(ellipse(9.5, 9.5, 6), RED)
    p = f.pen
    p.rect(GOLD[2], 9, 4, 10, 15)
    p.rect(GOLD[2], 4, 9, 15, 10)
    f.form(ellipse(9.8, 9.8, 2.7), STEEL)
    for a in range(8):
        p.dot(GOLD[4], (round(9 + 7.2 * math.cos(a * math.pi / 4 + 0.4)), round(9 + 7.2 * math.sin(a * math.pi / 4 + 0.4))))


def rally(f):
    p = f.pen
    p.line(WOOD[3], (4, 2), (4, 18), width=2)
    p.line(WOOD[1], (5, 2), (5, 18))
    p.rect(GOLD[3], 3, 1, 5, 2)
    p.poly(RED[2], (6, 3), (12, 4), (18, 3), (15, 8), (18, 13), (12, 13), (6, 12))
    p.line(RED[3], (6, 3), (12, 4), (17, 3))
    p.line(RED[1], (6, 12), (12, 13), (17, 13))
    flame(f, 11, 12, 3, 8)


# --- The beacon's works --------------------------------------------------------------------------------


def wardens(f):
    hood(f, 8, 18.6, 15)
    p = f.pen
    p.line(WOOD[3], (15, 7), (15, 18))
    p.line(WOOD[1], (16, 7), (16, 18))
    flame(f, 15.6, 8, 2.8, 7)


def wardrill(f):
    p = f.pen
    p.line(WOOD[2], (15, 2), (17, 9), (15, 16), width=2)
    p.line(WOOD[4], (15, 2), (16, 8))
    p.line(BONE[3], (14, 2), (14, 16))
    hood(f, 7, 18.6, 13)
    p.line(STEEL[4], (9, 9), (18, 9))
    p.dot(GOLD[3], (18, 8), (18, 10), (18, 9))


def night(f):
    f.form(ellipse(8.5, 9.5, 7.6), GOLD, light=0.35)
    f.flat(ellipse(12.4, 7.4, 6.4), "#000001")
    pixels = f.image.load()
    for y in range(f.h):
        for x in range(f.w):
            if pixels[x, y][:3] == (0, 0, 1):
                pixels[x, y] = (0, 0, 0, 0)
    spark(f, 12, 7, 2, GOLD[4])
    f.pen.dot(GOLD[4], (17, 3), (16, 11))
    pearl(f, 14.5, 15.5, 3)


# --- Weapons -------------------------------------------------------------------------------------------


def bow(f):
    p = f.pen
    limb = [(5, 2), (11, 3), (16, 8), (17, 14)]
    p.line(WOOD[1], *[(x + 1, y) for x, y in limb], width=2)
    p.line(WOOD[3], *limb, width=2)
    p.line(WOOD[4], (6, 2), (11, 3), (15, 7))
    p.line(BONE[4], (5, 2), (17, 14))
    p.rect(RED[2], 13, 4, 14, 6)
    arrow(f, (4, 15), (13, 6))


def grape(f):
    p = f.pen
    for x, y in ((14, 3), (17, 7), (12, 7), (16, 12)):
        f.form(ellipse(x + 0.5, y + 0.5, 1.6), STEEL)
    p.poly(GOLD[2], (1, 14), (5, 18), (13, 13), (8, 7))
    p.line(GOLD[4], (1, 13), (8, 7))
    p.line(GOLD[3], (2, 14), (9, 9))
    p.line(GOLD[1], (5, 18), (13, 13))
    p.line(GOLD[3], (7, 6), (14, 13), width=2)
    p.rect(WOOD[2], 1, 15, 3, 18)


def harpoon(f):
    p = f.pen
    stick(f, WOOD, (2, 17), (12, 7))
    p.poly(ICE[3], (18, 1), (10, 4), (13, 6), (15, 9))
    p.line(ICE[4], (18, 1), (10, 4))
    p.line(ICE[1], (18, 2), (15, 9))
    p.line(BONE[3], (5, 14), (9, 17), (14, 15), (17, 17))
    p.line(BONE[1], (5, 15), (9, 18), (14, 16))


def rime(f):
    lantern(f, 10, 11, 2)
    pixels = f.image.load()
    swap = {f.pen.color(a): f.pen.color(b) for a, b in zip(GOLD, ICE)}
    for y in range(f.h):
        for x in range(f.w):
            pixels[x, y] = swap.get(pixels[x, y], pixels[x, y])
    for x, n in ((6, 2), (9, 3), (13, 2)):
        f.pen.line(ICE[4], (x, 16), (x, 15 + n))


def keg(f):
    f.form(ellipse(9.5, 11.5, 6.6, 7), WOOD)
    p = f.pen
    p.line(WOOD[1], (7, 6), (7, 17))
    p.line(WOOD[1], (12, 6), (12, 17))
    for y in (8, 14):
        p.rect(STEEL[2], 3, y, 15, y + 1)
        p.line(STEEL[3], (4, y), (9, y))
        p.line(STEEL[1], (4, y + 1), (15, y + 1))
    p.line(BONE[3], (10, 4), (12, 2), (15, 2))
    spark(f, 16, 3, 2, FIRE[3])


def storm(f):
    p = f.pen
    stick(f, STEEL, (2, 17), (9, 10))
    f.form(ellipse(10.5, 9.5, 2.8), VIOLET)
    p.line(VIOLET[3], (12, 7), (13, 3), (15, 5), (18, 1))
    p.line(VIOLET[4], (13, 9), (15, 8), (16, 11), (18, 9))
    p.line(VIOLET[3], (9, 6), (7, 4), (8, 2), (5, 1))
    p.line(VIOLET[2], (12, 12), (12, 15), (14, 15), (15, 18))


def pitch(f):
    p = f.pen
    f.form(ellipse(9.5, 13.2, 7, 5), IRON[1:] + ("#a8b2dc",))
    p.rect(STEEL[1], 4, 8, 15, 9)
    p.line(STEEL[3], (4, 8), (11, 8))
    flame(f, 9.4, 9, 4.2, 8.6)
    p.line(FIRE[2], (5, 10), (5, 13))
    p.dot(FIRE[3], (5, 13))
    p.line(FIRE[1], (13, 10), (13, 12))


# --- Buttons -------------------------------------------------------------------------------------------

LIGHT, DIM = "#f1f6ff", "#7f8db8"


def back(f):
    f.pen.poly(LIGHT, (3, 9), (9, 3), (9, 15))
    f.pen.rect(LIGHT, 9, 7, 16, 11)
    f.pen.line(DIM, (10, 11), (16, 11))
    f.pen.line(DIM, (4, 10), (9, 15))


def halt(f):
    for x in (5, 11):
        f.pen.rect(LIGHT, x, 4, x + 3, 15)
        f.pen.line(DIM, (x + 3, 4), (x + 3, 15))


def horn(f, tone=LIGHT):
    f.pen.rect(DIM, 2, 7, 5, 12)
    f.pen.poly(tone, (5, 7), (10, 3), (10, 16), (5, 12))
    f.pen.line(DIM, (10, 3), (10, 16))


def sound(f):
    horn(f)
    f.pen.line(GOLD[3], (13, 7), (14, 9), (14, 10), (13, 12))
    f.pen.line(GOLD[3], (15, 4), (17, 8), (17, 11), (15, 15))


def mute(f):
    horn(f, "#b4bedc")
    f.pen.line(RED[3], (13, 7), (18, 12))
    f.pen.line(RED[3], (18, 7), (13, 12))


def unknown(f):
    f.pen.rows(6, 3, [".#####..", "##...##.", "##...##.", ".....##.", "...###..", "...##...", "........", "...##...", "...##..."][:9],
               key={"#": DIM})


# Named for the table in content.js that each belongs to.
ICONS = {
    "card": {"keen": keen, "swift": swift, "recruits": recruits, "pierce": pierce, "sapper": sapper, "bounty": bounty, "guard": guard,
             "crit": crit, "blast": blast, "chill": chill, "magnet": magnet, "fleet": fleet, "plunder": plunder, "reap": reap, "sidearm": sidearm},
    "good": {"edge": edge, "quarter": quarter, "bounty": diving, "recruits": muster, "drill": drill, "sapper": chisels, "vanguard": vanguard, "rally": rally},
    "work": {"wardens": wardens, "drill": wardrill, "night": night},
    "arm": {"bow": bow, "grape": grape, "harpoon": harpoon, "rime": rime, "keg": keg, "storm": storm, "pitch": pitch},
    "key": {"back": back, "pause": halt, "sound": sound, "mute": mute, "unknown": unknown},
}


def icons():
    made = {}
    for kind, table in ICONS.items():
        for name, paint in table.items():
            one = made[f"{kind}-{name}"] = Drawing(20, 20, pivot=(0, 0), clip=f"{kind}-{name}")
            f = Figure(one, 0, 1)
            paint(f)
            f.outline()
    return made
