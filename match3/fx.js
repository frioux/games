// Particles, blasts and confetti on one overlay canvas. Coordinates are viewport CSS pixels.
import { PALETTE } from './shapes.js';

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => reducedQuery.matches;

export function createFx(canvas) {
  const ctx = canvas.getContext('2d');
  let items = [];
  let frame = 0;
  let last = 0;

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * ratio;
    canvas.height = window.innerHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function add(life, draw, delay = 0) {
    items.push({ age: -delay, life, draw });
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    items = items.filter((item) => {
      item.age += dt * 1000;
      if (item.age < 0) return true;
      if (item.age >= item.life) return false;
      ctx.save();
      item.draw(item.age / item.life, item.age / 1000);
      ctx.restore();
      return true;
    });
    frame = items.length ? requestAnimationFrame(tick) : 0;
  }

  const colourOf = (colour) => PALETTE[colour]?.base ?? '#ffffff';

  function burst(x, y, colour, size, delay = 0) {
    if (reducedMotion()) return;
    for (let i = 0; i < 7; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = size * (1.5 + Math.random() * 3);
      const radius = size * (0.05 + Math.random() * 0.07);
      const fill = i % 3 ? colourOf(colour) : PALETTE[colour]?.light ?? '#ffffff';
      add(380 + Math.random() * 200, (p, t) => {
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * speed * t, y + Math.sin(angle) * speed * t + size * 7 * t * t, radius * (1 - p * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }, delay);
    }
  }

  function line(x1, y1, x2, y2, width, stroke, alpha) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // A beam that shoots out from the origin in both directions.
  function streak(origin, from, to, colour, width) {
    add(340, (p) => {
      const reach = Math.min(1, p * 2.6);
      const x1 = origin.x + (from.x - origin.x) * reach;
      const y1 = origin.y + (from.y - origin.y) * reach;
      const x2 = origin.x + (to.x - origin.x) * reach;
      const y2 = origin.y + (to.y - origin.y) * reach;
      line(x1, y1, x2, y2, width * (1 - p), colourOf(colour), 0.8 * (1 - p));
      line(x1, y1, x2, y2, width * 0.35 * (1 - p), '#ffffff', 1 - p);
    });
  }

  function ring(x, y, radius, colour) {
    add(380, (p) => {
      const eased = 1 - (1 - p) ** 3;
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = radius * 0.3 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(x, y, radius * eased, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.35 * (1 - p);
      ctx.fillStyle = colourOf(colour);
      ctx.fill();
    });
  }

  function zap(x1, y1, x2, y2, colour, delay = 0) {
    const jitter = Array.from({ length: 4 }, () => Math.random() - 0.5);
    add(280, (p) => {
      const length = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / length;
      const ny = (x2 - x1) / length;
      ctx.lineJoin = 'round';
      for (const [width, stroke] of [[7, colourOf(colour)], [2.5, '#ffffff']]) {
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        jitter.forEach((j, i) => {
          const along = (i + 1) / 5;
          ctx.lineTo(x1 + (x2 - x1) * along + nx * j * 28, y1 + (y2 - y1) * along + ny * j * 28);
        });
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }, delay);
  }

  function confetti(count = 140) {
    if (reducedMotion()) return;
    const width = window.innerWidth;
    for (let i = 0; i < count; i++) {
      const x = Math.random() * width;
      const drift = (Math.random() - 0.5) * 90;
      const speed = 180 + Math.random() * 240;
      const spin = 3 + Math.random() * 9;
      const fill = PALETTE[i % PALETTE.length].base;
      add(2600, (p, t) => {
        ctx.globalAlpha = p > 0.8 ? (1 - p) * 5 : 1;
        ctx.translate(x + drift * t + Math.sin(t * spin) * 14, -20 + speed * t + 60 * t * t);
        ctx.rotate(t * spin);
        ctx.scale(1, Math.cos(t * spin * 1.7));
        ctx.fillStyle = fill;
        ctx.fillRect(-4, -7, 8, 14);
      }, Math.random() * 500);
    }
  }

  function clear() {
    items = [];
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }

  return { burst, streak, ring, zap, confetti, clear };
}
