"""Brushes shared by the cast and the scenery: shapes given in a figure's own units, laid down as hard
pixels on a Wet Pixels cel at whatever size is asked for, so that every size is drawn and none is scaled.

Under the paint lies a Wet Pixels normal layer, filled in by the same strokes: which way each pixel faces,
red to the right and green upwards. The game lights the figures by it."""

import math

from PIL import Image, ImageChops, ImageDraw
from wet_pixels import Drawing

INK = "#0c0a24"  # the outline round everything
FINE = 8  # shapes are cut this much finer than a pixel before deciding which pixels they fill


def bezier(p0, p1, p2, p3=None, n=14):
    """Points along a cubic curve, or a quadratic one when given three points."""
    if p3 is None:
        p0, p1, p2, p3 = p0, [(a + 2 * b) / 3 for a, b in zip(p0, p1)], [(c + 2 * b) / 3 for b, c in zip(p1, p2)], p2
    out = []
    for i in range(n + 1):
        t = i / n
        s = 1 - t
        out.append(tuple(s**3 * a + 3 * s * s * t * b + 3 * s * t * t * c + t**3 * d for a, b, c, d in zip(p0, p1, p2, p3)))
    return out


def ellipse(x, y, rx, ry=None, tilt=0, n=28):
    ry = rx if ry is None else ry
    c, s = math.cos(tilt), math.sin(tilt)
    turns = [i * math.tau / n for i in range(n)]
    return [(x + rx * math.cos(a) * c - ry * math.sin(a) * s, y + rx * math.cos(a) * s + ry * math.sin(a) * c) for a in turns]


def facing(nx, ny):
    """A normal as a colour. ny is downwards here, like everything else drawn, and a sixteenth is near enough."""
    long = max(1, math.hypot(nx, ny))
    return tuple(128 + 16 * round(v / long * 7) for v in (nx, -ny)) + (255, 255)


def shifted(mask, dx, dy):
    moved = Image.new("L", mask.size)
    moved.paste(mask, (dx, dy))
    return moved


def flip(points):
    return [(-x, y) for x, y in points]


class Figure:
    """One frame. (0, 0) is the ground underfoot, up is negative, and `u` pixels make a unit."""

    def __init__(self, drawing, frame, u, squash=(1, 1)):
        self.pen = drawing.cel("ink", frame)
        self.image = self.pen.image
        if not drawing.has("normals"):
            drawing.add_layer("normals", "normal")
        self.normals = drawing.cel("normals", frame).image
        self.w, self.h = drawing.size
        self.px, self.py = drawing.pivot
        self.u = u
        self.squash = squash

    def at(self, x, y):
        return self.px + x * self.u * self.squash[0], self.py + y * self.u * self.squash[1]

    def mask(self, points, cover=0.5):
        big = Image.new("L", (self.w * FINE, self.h * FINE))
        ImageDraw.Draw(big).polygon([tuple(v * FINE for v in self.at(*p)) for p in points], 255)
        return big.resize((self.w, self.h), Image.Resampling.BOX).point(lambda v: 255 if v >= cover * 255 else 0)

    def lay(self, mask, color):
        self.image.paste(self.pen.color(color), (0, 0), mask)
        self.bevel(self.normals, mask)

    def bevel(self, onto, mask, lean=0.7):
        """Face a shape forwards, but for its edges, which turn away by one pixel."""
        onto.paste(facing(0, 0), (0, 0), mask)
        side = {d: ImageChops.subtract(mask, shifted(mask, -d[0], -d[1])) for d in ((1, 0), (-1, 0), (0, 1), (0, -1))}
        for (dx, dy), edge in side.items():
            onto.paste(facing(dx * lean, dy * lean), (0, 0), edge)
        for dx in (1, -1):
            for dy in (1, -1):
                onto.paste(facing(dx * lean, dy * lean), (0, 0), ImageChops.darker(side[dx, 0], side[0, dy]))

    def flat(self, points, color, cover=0.5):
        self.lay(self.mask(points, cover), color)

    def form(self, points, ramp, cover=0.5, light=0.0):
        """Fill a shape as a rounded volume: five tones, dark to bright, lit from the moon's side."""
        mask = self.mask(points, cover)
        self.model(mask, ramp, light)
        return mask

    def model(self, mask, ramp, light=0.0):
        box = mask.getbbox()
        if not box:
            return
        x0, y0, x1, y1 = box
        cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
        tones = [self.pen.color(c) for c in ramp]
        inside, put, turn = mask.load(), self.image.load(), self.normals.load()
        for y in range(y0, y1):
            ny = (y + 0.5 - cy) / ry
            for x in range(x0, x1):
                if inside[x, y]:
                    nx = (x + 0.5 - cx) / rx
                    v = -0.5 * nx - 0.8 * ny - 0.35 * max(0, nx * nx + ny * ny - 0.55) + light
                    put[x, y] = tones[4 if v > 0.72 else 3 if v > 0.36 else 2 if v > -0.3 else 1 if v > -0.72 else 0]
                    turn[x, y] = facing(nx, ny)

    def line(self, points, width, color):
        """A stroke `width` units thick, never thinner than a pixel."""
        thick = max(1, round(width * self.u))
        places = [tuple(math.floor(v) for v in self.at(*p)) for p in points]
        self.pen.line(color, *places, width=thick)

    def dots(self, x, y, wide, tall, color, mirror=False, trim=False):
        """A block of whole pixels centred on a point: never less than one, and matched exactly by its mirror."""
        nx, ny = max(1, round(wide * self.u)), max(1, round(tall * self.u))
        ax, ay = self.at(x, y)
        left, top = round(ax - nx / 2), round(ay - ny / 2)
        for i in range(nx):
            for j in range(ny):
                if trim and min(nx, ny) > 2 and max(nx, ny) > 3 and i in (0, nx - 1) and j in (0, ny - 1):
                    continue
                self.put(left + i, top + j, color)
                if mirror:
                    self.put(2 * self.px - 1 - left - i, top + j, color)
        return left, top, nx, ny

    def put(self, x, y, color):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.pen.dot(color, (x, y))

    def eye(self, x, y, r, color, mirror=False, socket=None, shine="#ffffff"):
        if 2 * r * self.u >= 6:  # room for a round one
            for side in (1, -1) if mirror else (1,):
                if socket:
                    self.flat(ellipse(side * x, y, r + 1.4 / self.u, 1.2 * r + 1.4 / self.u), socket)
                self.flat(ellipse(side * x, y, r, 1.2 * r), color)
                self.dots(side * x - r * 0.35, y - r * 0.45, r * 0.5, r * 0.5, shine)
            return
        if socket and self.u >= 5:
            self.dots(x, y, 2 * r + 2 / self.u, 2.5 * r + 2 / self.u, socket, mirror, trim=True)
        left, top, nx, ny = self.dots(x, y, 2 * r, 2.5 * r, color, mirror, trim=True)
        if nx >= 3 and shine:
            n = max(1, nx // 4)
            for i in range(n):
                for j in range(n):
                    self.put(left + 1 + i, top + 1 + j, shine)
                    if mirror:
                        self.put(2 * self.px - 1 - left - nx + 2 + i, top + 1 + j, shine)

    def outline(self, color=INK):
        """A one-pixel line round the silhouette, on the outside."""
        solid = self.image.getchannel("A").point(lambda v: 255 if v else 0)
        grown = solid
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            grown = ImageChops.lighter(grown, shifted(solid, dx, dy))
        rim = ImageChops.subtract(grown, solid)
        self.image.paste(self.pen.color(color), (0, 0), rim)
        # The line, and any stroke with nothing laid under it, faces the way the whole silhouette does.
        whole = Image.new("RGBA", solid.size)
        self.bevel(whole, grown)
        bare = self.normals.getchannel("A").point(lambda v: 0 if v else 255)
        self.normals.paste(whole, (0, 0), ImageChops.darker(grown, bare))


def draw(clip, u, box, paint, poses, ramp=(), **more):
    """A drawing of `poses` frames. box is how far it reaches from its foot: left, up, right, down, in units."""
    left, up, right, down = (math.ceil(v * u) + 2 for v in box)
    side = max(left, right)
    palette = {f"tone-{i}": c for i, c in enumerate(ramp)}
    made = Drawing(side * 2, up + down, count=len(poses), pivot=(side, up), palette=palette, clip=clip, ms=110)
    for i, pose in enumerate(poses):
        paint(Figure(made, i, u, pose.get("squash", (1, 1))), pose, **more)
    return made
