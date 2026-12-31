"""Paints Causeway's art and packs it into atlas.png and atlas.json, with normals.png to light it by, and makes the app's icons and the typeface.

The drawing is done with Wet Pixels (https://github.com/DeadInternetStudios/wet-pixels, MIT), which is only
needed here: the game itself just reads what this makes. To build again after changing anything here:

    git clone https://github.com/DeadInternetStudios/wet-pixels ../wet-pixels
    pip install 'Pillow>=10' fonttools
    PYTHONPATH=../wet-pixels/skills/pixel/scripts python3 causeway/pixels/build.py

Perspective makes everything shrink with distance. Scaling pixel art would spoil it, so each thing is drawn
afresh at each size the game can ask for, and the game takes the nearest.
"""

import json
from pathlib import Path

from PIL import Image
from wet_pixels import Drawing

import typeface
from cast import CAST, RAMPS, figure
from icons import icons
from menus import menus
from scenery import PALETTE, PRIZES, fonts, prop, slabs, textures, tokens

HERE = Path(__file__).parent
WIDE = 1024

# How many pixels a causeway unit can cover, far end to near, on any screen: see `fit` in view.js.
FAR, NEAR = 0.8, 3.7
RADII = {
    "keeper": 3.0, "grunt": 2.2, "runner": 1.8, "brute": 3.8, "shell": 2.7, "raider": 2.6, "clot": 3.1, "mite": 1.4,
    "bloat": 2.8, "hexer": 2.8, "shade": 2.3, "wall": 8, "brood": 7.5, "sealed": 7.5, "sealedShut": 7.5, "undertow": 7,
}


LIT = ("lamp", "chest", "gate")  # what the weapons shine on, besides everyone in the cast


def ladder(low, high, step=1.1):
    """Whole numbers of pixels from low to high, going up by at least a tenth."""
    sizes = [max(2, int(low))]
    while sizes[-1] < high:
        sizes.append(max(sizes[-1] + 1, round(sizes[-1] * step)))
    return sizes


def fine(low, high, step):
    return [round(low + i * step, 2) for i in range(round((high - low) / step) + 1)]


class Atlas:
    def __init__(self):
        self.cels = []

    def add(self, drawing, u=1, keep=False, lit=False):
        """Queue every frame, trimmed alike, and return the record that will say where they landed.
        What is lit has its normals packed as well."""
        frames = [drawing.flatten(i) for i in range(drawing.count)]
        boxes = [f.getbbox() for f in frames if f.getbbox()]
        box = (0, 0, *drawing.size) if keep else tuple(pick(b[i] for b in boxes) for i, pick in enumerate((min, min, max, max)))
        record = {"u": u, "w": box[2] - box[0], "h": box[3] - box[1], "x": drawing.pivot[0] - box[0], "y": drawing.pivot[1] - box[1], "at": [None] * len(frames)}
        for i, frame in enumerate(frames):
            normals = drawing.flatten(i, "normal").crop(box) if lit else None
            self.cels.append((frame.crop(box), record, i, normals))
        return record

    def pack(self):
        self.cels.sort(key=lambda cel: (-cel[0].height, -cel[0].width))
        x = y = tall = 0
        for image, record, i, _ in self.cels:
            if x + image.width > WIDE:
                x, y, tall = 0, y + tall, 0
            record["at"][i] = [x, y]
            x, tall = x + image.width, max(tall, image.height)
        sheet = Image.new("RGBA", (WIDE, y + tall))
        normals = Image.new("RGB", sheet.size, (128, 128, 255))
        for image, record, i, turned in self.cels:
            sheet.paste(image, tuple(record["at"][i]))
            if turned:
                normals.paste(turned.convert("RGB"), tuple(record["at"][i]))
        return sheet, normals


def icon():
    """The app's icon, on a 45-pixel grid: the Watch on the causeway, and what is coming."""
    made = Drawing(45, 45, pivot=(0, 0), clip="icon")
    pen = made.cel()
    for y in range(45):
        pen.line(PALETTE["sea"][min(7, y // 5)], (0, y), (44, y))
        half = 7 + y * 0.32
        left, right = round(22.5 - half), round(21.5 + half)
        rail = round(half * 0.42)
        tone = min(6, 3 + y // 14)
        pen.line(PALETTE["stone"][tone - (y % 9 == 0) * 2], (left, y), (right, y))
        pen.line(PALETTE["plank"][tone - (y % 9 == 0) * 2], (left, y), (left + rail, y))
        pen.line(PALETTE["tide"][tone - (y % 9 == 0) * 2], (right - rail, y), (right, y))
        pen.dot(PALETTE["brass"][2 if y % 2 else 1], (left + rail, y))
        pen.dot(PALETTE["bronze"][2 if y % 2 else 1], (right - rail, y))
    image = pen.image

    def stamp(drawing, x, y):
        image.alpha_composite(drawing.flatten(0), (x - drawing.pivot[0], y - drawing.pivot[1])) if y >= drawing.pivot[1] else image.alpha_composite(
            drawing.flatten(0).crop((0, drawing.pivot[1] - y, *drawing.size)), (x - drawing.pivot[0], 0))

    stamp(prop("moon", 4), 39, 6)
    for u, x, y in ((3, 18, 7), (3, 27, 8), (4, 22, 14), (5, 17, 21), (5, 28, 22)):
        stamp(figure("grunt", u), x, y)
    for x, y in ((13, 38), (31, 38), (22, 43)):
        stamp(figure("keeper", 6), x, y)
    return image


def save_icon(image):
    image.convert("RGB").resize((180, 180), Image.Resampling.NEAREST).save(HERE.parent / "icon-180.png", optimize=True)
    runs = {}
    for y in range(image.height):
        x = 0
        while x < image.width:
            color, start = image.getpixel((x, y))[:3], x
            while x < image.width and image.getpixel((x, y))[:3] == color:
                x += 1
            runs.setdefault("#%02x%02x%02x" % color, []).append(f"M{start} {y}h{x - start}v1h-{x - start}z")
    paths = "\n".join(f'<path fill="{color}" d="{"".join(d)}"/>' for color, d in runs.items())
    size = f"{image.width} {image.height}"
    (HERE.parent / "icon.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size}" shape-rendering="crispEdges">\n{paths}\n</svg>\n')


def main():
    atlas = Atlas()
    sprites = {kind: [atlas.add(figure(kind, u), u, lit=True) for u in ladder(1.2 * RADII[kind] * FAR, 1.2 * RADII[kind] * NEAR)] for kind in CAST}
    sizes = {
        "lamp": fine(0.7, 3.7, 0.2), "chest": fine(0.8, 2.6, 0.2), "gate": fine(1.0, 2.7, 0.1), "keep": range(72, 154, 6),
        "rock": ladder(3, 30, 1.25), "stack": ladder(8, 50, 1.25), "moon": range(8, 23, 2), "keg": ladder(2, 7),
    }
    for name, steps in sizes.items():
        sprites[name] = [atlas.add(prop(name, u), u, lit=name in LIT) for u in steps]
    sprites["slab"] = [atlas.add(slabs(), keep=True)]
    for name, one in {**tokens(), **textures(), **icons(), **menus()}.items():
        sprites[name] = [atlas.add(one, keep=True)]
    letters = {size: {char: atlas.add(one, keep=True) for char, one in table.items()} for size, table in fonts().items()}
    sheet, normals = atlas.pack()
    sheet.save(HERE / "atlas.png", optimize=True)
    normals.save(HERE / "normals.png", optimize=True)
    data = {"ramps": RAMPS, "palette": PALETTE, "prizes": PRIZES, "sprites": sprites, "fonts": letters}
    (HERE / "atlas.json").write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    save_icon(icon())
    typeface.save(HERE)
    print(f"{len(atlas.cels)} cels on a {sheet.width} by {sheet.height} sheet")


if __name__ == "__main__":
    main()
