// The little vignette on the home screen: whoever goes down next, by lantern light.
import { $, art } from './dom.js';
import { CALM, createPacer } from '../frames.js';

const scene = $('#hero-scene');
let sceneFrame = 0;
const due = createPacer();
let hero = 'hero';

function drawHomeScene(now) {
  if (!$('#home').classList.contains('active')) {
    sceneFrame = 0;
    return;
  }
  sceneFrame = requestAnimationFrame(drawHomeScene);
  if (!due(now, CALM)) return;
  const { width: w, height: h } = scene.getBoundingClientRect();
  if (!w || !h) return;
  const dpr = window.devicePixelRatio || 1;
  if (scene.width !== Math.round(w * dpr) || scene.height !== Math.round(h * dpr)) {
    scene.width = Math.round(w * dpr);
    scene.height = Math.round(h * dpr);
  }
  const c = scene.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const t = now / 1000;
  const s = Math.round(Math.min(64, h / 4));
  const cols = Math.ceil(w / s / 2) * 2 + 1;
  const left = Math.round((w - cols * s) / 2);
  const mid = (cols - 1) / 2;
  const rows = Math.ceil(h / s);
  const top = h - rows * s;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const wall = y === 0 || (y === 1 && Math.abs(x - mid) >= 2);
      const kind = !wall ? 'floor' : y === 1 && Math.abs(x - mid) === 2 ? 'torch' : 'wall';
      const below = y === 0 && Math.abs(x - mid) >= 2;
      art.tile(c, kind, left + x * s, top + y * s, s, {
        biome: 'crypt', variant: (x * 7 + y * 3) % 13, t,
        walls: { n: y <= 1, s: below, e: wall, w: wall },
      });
    }
  }
  const cx = w / 2;
  const cy = h * 0.66;
  const big = Math.min(h * 0.55, 150);
  for (const [kind, side, row] of [['gem', -1.9, 0.1], ['barrel', 2.1, -0.12], ['ember', 1.35, 0.36]]) {
    art.item(c, kind, cx + side * s - s / 2, cy + row * big - s / 2, s, { t, seed: side });
  }
  art.entity(c, 'slime', cx - 2.9 * s, cy - s * 0.8, s, { t, seed: 3 });
  art.entity(c, hero, cx - big * 0.6, cy - big * 0.6, big, { t });

  // Fade to nothing inside every edge, so the vignette has no border.
  c.save();
  c.globalCompositeOperation = 'destination-in';
  c.translate(w / 2, h / 2);
  c.scale(w / 2, h / 2);
  const fade = c.createRadialGradient(0, 0, 0.25, 0, 0, 1);
  fade.addColorStop(0, '#000');
  fade.addColorStop(0.55, 'rgba(0,0,0,0.85)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fade;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
  // Kept inside the canvas, or its edge would show as a line.
  art.glow(c, cx + big * 0.14, cy, (h - cy) * 0.98, t, '#ff9d3c', 1.4);
  for (const side of [-2, 2]) art.glow(c, cx + side * s, top + 1.6 * s, s * 1.5, t + side, '#ff8a2a', 0.8);
  // Something watches from the dark.
  if (t % 5 < 4.4) {
    for (const [ex, ey] of [[w * 0.86, h * 0.42], [w * 0.1, h * 0.8]]) {
      c.fillStyle = '#ffcf5c';
      c.beginPath();
      c.ellipse(ex, ey, 2.6, 3.4, 0, 0, Math.PI * 2);
      c.ellipse(ex + 11, ey, 2.6, 3.4, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
}

export function animateScene(kind) {
  hero = kind;
  if (!sceneFrame) sceneFrame = requestAnimationFrame(drawHomeScene);
}
