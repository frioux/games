// The art: pixel drawings read from pixels/atlas.png, which pixels/build.py paints with Wet Pixels.
// pixels/normals.png says which way each of those pixels faces, and lit() lights them by it.
//
// Nothing is ever scaled. Each thing is drawn in the atlas at every size it can be wanted, and cel()
// hands back the nearest: { image, sx, sy, w, h, x, y, u }, where (x, y) is the spot in it that lands on
// the ground point and u is how many pixels it spends on one of its own units.

const at = (file) => new URL(`pixels/${file}`, import.meta.url);

const sheet = new Image();
sheet.src = at('atlas.png');
const turned = new Image();
turned.src = at('normals.png');
const [atlas] = await Promise.all([
  fetch(at('atlas.json')).then((got) => {
    if (!got.ok) throw new Error(`atlas.json: ${got.status}`);
    return got.json();
  }),
  sheet.decode(),
  turned.decode(),
]);

function sheetOf(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

// The atlas's pixels, kept in plain memory for recolouring and for reading tones out of.
const read = (image) => {
  const [, g] = sheetOf(image.naturalWidth, image.naturalHeight);
  g.drawImage(image, 0, 0);
  return g.getImageData(0, 0, image.naturalWidth, image.naturalHeight);
};
const pixels = read(sheet);
const normals = read(turned).data;

export const PALETTE = atlas.palette;
export const PRIZES = atlas.prizes;

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
/** The palette again, as [r, g, b] triples. */
export const TONES = Object.fromEntries(Object.entries(PALETTE).map(([name, tones]) => [name, tones.map(rgb)]));

/** One frame's pixel in the atlas, as [r, g, b, a]. */
export function peek(name, frame, x, y) {
  const [left, top] = atlas.sprites[name][0].at[frame];
  const i = ((top + y) * pixels.width + left + x) * 4;
  return pixels.data.subarray(i, i + 4);
}

/** Mixes a #rrggbb colour towards white (amount > 0) or black (amount < 0). */
export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const to = amount > 0 ? 255 : 0;
  const k = Math.abs(amount);
  const mix = (c) => Math.round(c + (to - c) * k);
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

/**
 * The colour the Murk wears at a rank: every thousandfold it toughens, its hue moves a fifth of the way
 * round the wheel, and it burns a little brighter.
 */
export function ranked(hex, rank) {
  if (!rank) return hex;
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + rank * 72 + 360) % 360;
  const l = Math.min(0.7, (max + min) / 2 + 0.04 * Math.min(rank, 4));
  const s = Math.min(1, (d === 0 ? 0 : d / (1 - Math.abs(max + min - 1))) + 0.1);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const [r1, g1, b1] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6];
  const hex2 = (v) => Math.round((v + l - c / 2) * 255).toString(16).padStart(2, '0');
  return `#${hex2(r1)}${hex2(g1)}${hex2(b1)}`;
}

const cache = new Map();
const lightings = new Map();
const letters = new Map();

/**
 * Forget every recoloured figure and set word, so that each is made again when next wanted. A browser can
 * throw away what is on a canvas it is not showing (iOS does, after a spell in the background, or when it is
 * short of memory), and the figure is then drawn as nothing at all. The atlas itself is a picture and is safe.
 */
export function forgetSprites() {
  cache.clear();
  lightings.clear();
  letters.clear();
}

function nearest(name, u) {
  const sizes = atlas.sprites[name];
  let best = sizes[0];
  for (const size of sizes) if (Math.abs(size.u - u) < Math.abs(best.u - u)) best = size;
  return best;
}

/** A cel with every pixel's colour changed: change([r, g, b]) gives the new one. Made once, and kept under key. */
function recoloured(size, frame, key, change) {
  let image = cache.get(key);
  if (!image) {
    if (cache.size > 1500) cache.clear();
    const [sx, sy] = size.at[frame];
    const made = new ImageData(size.w, size.h);
    for (let y = 0; y < size.h; y++) {
      for (let x = 0; x < size.w; x++) {
        const from = ((sy + y) * pixels.width + sx + x) * 4;
        const [r, g, b] = change([pixels.data[from], pixels.data[from + 1], pixels.data[from + 2]]);
        made.data.set([r, g, b, pixels.data[from + 3]], (y * size.w + x) * 4);
      }
    }
    const [canvas, g] = sheetOf(size.w, size.h);
    g.putImageData(made, 0, 0);
    image = canvas;
    cache.set(key, image);
  }
  return { ...size, image, sx: 0, sy: 0 };
}
const swapping = (pairs) => {
  const swap = new Map(pairs.map(([tone, to]) => [parseInt(tone.slice(1), 16), to]));
  return (old) => swap.get((old[0] << 16) | (old[1] << 8) | old[2]) ?? old;
};

/** A frame of `name`, drawn at about u pixels to its unit, in the colours of a rank, or whited out when hurt. */
export function cel(name, u = 1, frame = 0, rank = 0, white = false) {
  const size = nearest(name, u);
  const [sx, sy] = size.at[frame];
  rank %= 5; // five fifths round the colour wheel
  if (white) return recoloured(size, frame, `${name}:${size.u}:${frame}:white`, (old) => old.map((c) => c + (255 - c) * 0.85));
  if (!rank || !atlas.ramps[name]) return { ...size, image: sheet, sx, sy };
  return recoloured(size, frame, `${name}:${size.u}:${frame}:${rank}`, swapping(atlas.ramps[name].map((tone) => [tone, rgb(ranked(tone, rank))])));
}

/** A keeper whose lantern burns in some colour, [r, g, b]. */
export function bearer(u, frame, color) {
  const size = nearest('keeper', u);
  return recoloured(size, frame, `keeper:${size.u}:${frame}:${color}`, swapping([
    ['#ffd76a', color], // the flame, its heart, and its light down the edge of the cloak
    ['#fffbe0', color.map((c) => Math.round(c + (255 - c) * 0.8))],
    ['#e0b060', color.map((c) => Math.round(c * 0.85))],
  ]));
}

const LEANS = 5; // the sides a light can come from, left to right

/**
 * What a light of some colour adds to a cel, to be stamped over it with the 'lighter' blend. The light comes from
 * low down and in front, and from the side that lean says, -1 to 1. It falls in three steps, like the rest of the shading.
 */
export function lit(name, u, frame, lean, color) {
  const size = nearest(name, u);
  const key = `${name}:${size.u}:${color}`;
  let image = lightings.get(key);
  if (!image) {
    // Every frame of it, lit from every side, on one sheet: frames across and sides down.
    if (lightings.size > 500) lightings.clear();
    const made = new ImageData(size.w * size.at.length, size.h * LEANS);
    for (let side = 0; side < LEANS; side++) {
      const lx = ((side / (LEANS - 1)) * 2 - 1) * 0.8;
      const ly = 0.5;
      const lz = Math.sqrt(1 - lx * lx * 0.75 - ly * ly);
      size.at.forEach(([left, top], i) => {
        for (let y = 0; y < size.h; y++) {
          for (let x = 0; x < size.w; x++) {
            const from = ((top + y) * pixels.width + left + x) * 4;
            if (!pixels.data[from + 3]) continue;
            const nx = (normals[from] - 128) / 112;
            const ny = (128 - normals[from + 1]) / 112;
            const facing = nx * lx + ny * ly + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * lz;
            const step = facing > 0.88 ? 1 : facing > 0.62 ? 0.5 : facing > 0.3 ? 0.18 : 0;
            if (!step) continue;
            // Pale things throw back more of it than dark ones.
            const pale = (pixels.data[from] * 2 + pixels.data[from + 1] * 5 + pixels.data[from + 2]) / 2040;
            made.data.set([...color, step * (0.25 + 0.75 * Math.sqrt(pale)) * 255], ((side * size.h + y) * made.width + i * size.w + x) * 4);
          }
        }
      });
    }
    const [canvas, g] = sheetOf(made.width, made.height);
    g.putImageData(made, 0, 0);
    image = canvas;
    lightings.set(key, image);
  }
  const side = Math.round(((Math.max(-1, Math.min(1, lean)) + 1) / 2) * (LEANS - 1));
  return { ...size, image, sx: frame * size.w, sy: side * size.h };
}

/** Puts a cel down with its foot on a point, on whole pixels. */
export function stamp(g, made, x, y) {
  g.drawImage(made.image, made.sx, made.sy, made.w, made.h, Math.round(x) - made.x, Math.round(y) - made.y, made.w, made.h);
}

const pictures = new Map();

/**
 * A thing from the atlas as a picture the page itself can use: { url, w, h }, with its frames side by side.
 * It is a picture and not a canvas, so a browser short of memory cannot empty it.
 */
export function picture(name, u = 1) {
  const size = nearest(name, u);
  const key = `${name}:${size.u}`;
  if (!pictures.has(key)) {
    const [canvas, g] = sheetOf(size.w * size.at.length, size.h);
    size.at.forEach(([x, y], i) => g.drawImage(sheet, x, y, size.w, size.h, i * size.w, 0, size.w, size.h));
    pictures.set(key, { url: `url(${canvas.toDataURL()})`, w: size.w, h: size.h });
  }
  return pictures.get(key);
}

/** The largest size a thing is drawn at that fits in a square this wide. */
export function roomy(name, side) {
  const fits = atlas.sprites[name].filter(({ w, h }) => w <= side && h <= side);
  return (fits.at(-1) ?? atlas.sprites[name][0]).u;
}

/** Everything in the atlas, by name, and the frames of buttons and panels among it. */
export const NAMES = Object.keys(atlas.sprites);
export const FRAMES = NAMES.filter((name) => name.startsWith('frame-'));

/** How wide some lettering is. Sizes are small, mid and large; what a size lacks is set in mid. */
export function measure(text, size) {
  let wide = -1;
  for (const char of text) wide += char === ' ' ? 4 : (atlas.fonts[size][char] ?? atlas.fonts.mid[char]).w + 1;
  return wide;
}

/** The largest size in which some lettering is no wider or taller than this. */
export function fitting(text, wide, tall = Infinity) {
  if (tall >= 14 && measure(text, 'large') <= wide) return 'large';
  return tall >= 7 && measure(text, 'mid') <= wide ? 'mid' : 'small';
}

/** Lettering centred on a point, with a dark edge round it if one is given. */
export function write(g, text, size, x, y, color, edge = null) {
  const key = `${text}:${size}:${color}:${edge}`;
  let made = letters.get(key);
  if (!made) {
    if (letters.size > 300) letters.clear();
    const chars = [...text].map((char) => (char === ' ' ? null : atlas.fonts[size][char] ?? atlas.fonts.mid[char]));
    const tall = Math.max(...chars.map((char) => char?.h ?? 0));
    const lay = (tint) => {
      const [canvas, g2] = sheetOf(measure(text, size) + 2, tall + 2);
      let left = 1;
      for (const char of chars) {
        if (char) g2.drawImage(sheet, ...char.at[0], char.w, char.h, left, 1 + tall - char.h, char.w, char.h);
        left += (char?.w ?? 3) + 1;
      }
      g2.globalCompositeOperation = 'source-in';
      g2.fillStyle = tint;
      g2.fillRect(0, 0, canvas.width, canvas.height);
      return canvas;
    };
    const face = lay(color);
    made = face;
    if (edge) {
      const back = lay(edge);
      const [canvas, g2] = sheetOf(face.width, face.height);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, 1], [1, 1], [-1, -1], [1, -1]]) g2.drawImage(back, dx, dy);
      g2.drawImage(face, 0, 0);
      made = canvas;
    }
    letters.set(key, made);
  }
  g.drawImage(made, Math.round(x - made.width / 2), Math.round(y - made.height / 2));
}

/** A soft round light, to be stamped with the 'lighter' blend. */
export function glowSprite(rgb, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const fade = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, `rgba(${rgb},1)`);
  fade.addColorStop(0.2, `rgba(${rgb},0.5)`);
  fade.addColorStop(0.55, `rgba(${rgb},0.12)`);
  fade.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = fade;
  g.fillRect(0, 0, size, size);
  return canvas;
}
