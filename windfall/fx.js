// Short-lived effects in tile units: sparks, dust, rings, lightning, damage numbers and screen shake.
// Particles live in fixed pools so a busy fight allocates nothing and can never pile up.

const TAU = Math.PI * 2;
const MAX_PARTS = 280;
const MAX_TEXTS = 40;
const MAX_BOLTS = 8;
const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif";

const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

// A ring buffer: when full, the oldest effect makes way.
function pool(size) {
  const items = Array.from({ length: size }, () => ({ age: 1, life: 0 }));
  let next = 0;
  return {
    items,
    take() {
      const item = items[next];
      next = (next + 1) % size;
      return item;
    },
    clear() {
      for (const item of items) item.life = 0;
    },
  };
}

export function createFx() {
  const parts = pool(MAX_PARTS);
  const texts = pool(MAX_TEXTS);
  const bolts = pool(MAX_BOLTS);
  let shake = 0;

  function part(type, x, y, color, size, life, vx = 0, vy = 0) {
    const p = parts.take();
    p.type = type;
    p.x = x;
    p.y = y;
    p.color = color;
    p.size = size;
    p.life = life;
    p.age = 0;
    p.vx = vx;
    p.vy = vy;
    return p;
  }

  function spray(type, x, y, color, count, speed, size, life) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.35 + Math.random() * 0.65);
      part(type, x, y, color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.7), Math.cos(a) * v, Math.sin(a) * v);
    }
  }

  return {
    clear() {
      parts.clear();
      texts.clear();
      bolts.clear();
      shake = 0;
    },
    // amount is in CSS pixels
    shake(amount) {
      if (!reduced?.matches) shake = Math.min(9, Math.max(shake, amount));
    },
    /** Bright streaks flying outward, for hits and breakage. */
    sparks(x, y, color, count, speed = 6) {
      spray('spark', x, y, color, count, speed, 0.07, 0.25);
    },
    /** Chunky bits that slow and shrink, for deaths. */
    bits(x, y, color, count, speed = 4, size = 0.13) {
      spray('bit', x, y, color, count, speed, size, 0.55);
    },
    /** Soft puffs, for dust and cloud. */
    puffs(x, y, color, count, speed = 1.5, size = 0.2) {
      spray('puff', x, y, color, count, speed, size, 0.45);
    },
    mote(x, y, color, count = 5) {
      spray('twinkle', x, y, color, count, 2.2, 0.16, 0.45);
    },
    ring(x, y, color, radius, life = 0.35, width = 0.18) {
      part('ring', x, y, color, radius, life).vx = width;
    },
    flash(x, y, color, radius, life = 0.18) {
      part('flash', x, y, color, radius, life);
    },
    slash(x, y, angle) {
      part('slash', x, y, '#ffffff', 0.6, 0.16).vx = angle;
    },
    bolt(points, color = '#ffe93d', width = 0.14, life = 0.22) {
      const b = bolts.take();
      b.age = 0;
      b.life = life;
      b.color = color;
      b.width = width;
      b.path = [];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const z = points[i];
        const d = Math.hypot(z.x - a.x, z.y - a.y);
        const n = Math.max(2, Math.ceil(d * 2));
        const nx = -(z.y - a.y) / (d || 1);
        const ny = (z.x - a.x) / (d || 1);
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
          const jag = k === 0 || k === n ? 0 : (Math.random() - 0.5) * 0.55;
          b.path.push(a.x + ((z.x - a.x) * k) / n + nx * jag, a.y + ((z.y - a.y) * k) / n + ny * jag);
        }
      }
    },
    text(x, y, text, color, size = 15) {
      const t = texts.take();
      t.x = x + (Math.random() - 0.5) * 0.35;
      t.y = y;
      t.text = text;
      t.color = color;
      t.size = size;
      t.age = 0;
      t.life = 0.7;
    },
    update(dt) {
      for (const p of parts.items) {
        if (p.age >= p.life) continue;
        p.age += dt;
        if (p.type === 'spark' || p.type === 'bit' || p.type === 'puff' || p.type === 'twinkle') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const drag = Math.max(0, 1 - 5 * dt);
          p.vx *= drag;
          p.vy *= drag;
          if (p.type === 'bit') p.vy += 9 * dt;
        }
      }
      for (const t of texts.items) t.age += dt;
      for (const b of bolts.items) b.age += dt;
      shake = Math.max(0, shake - dt * 30 - shake * dt * 6);
    },
    /** Camera jitter in CSS px. */
    shakeAmount: () => shake,
    /** Draw everything but text, with the context set to tile units. */
    draw(c) {
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (const p of parts.items) {
        if (p.age >= p.life) continue;
        const k = p.age / p.life;
        c.globalAlpha = 1 - k * k;
        if (p.type === 'spark') {
          c.strokeStyle = p.color;
          c.lineWidth = p.size;
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
          c.stroke();
        } else if (p.type === 'bit' || p.type === 'puff') {
          c.fillStyle = p.color;
          if (p.type === 'puff') c.globalAlpha = 0.75 * (1 - k);
          c.beginPath();
          c.arc(p.x, p.y, p.size * (p.type === 'puff' ? 0.6 + k : 1 - k * 0.6), 0, TAU);
          c.fill();
        } else if (p.type === 'twinkle') {
          const s = p.size * (1 - k * 0.5);
          c.fillStyle = p.color;
          c.beginPath();
          c.moveTo(p.x, p.y - s);
          c.quadraticCurveTo(p.x, p.y, p.x + s, p.y);
          c.quadraticCurveTo(p.x, p.y, p.x, p.y + s);
          c.quadraticCurveTo(p.x, p.y, p.x - s, p.y);
          c.quadraticCurveTo(p.x, p.y, p.x, p.y - s);
          c.fill();
        } else if (p.type === 'ring') {
          c.globalAlpha = 1 - k;
          c.strokeStyle = p.color;
          c.lineWidth = p.vx * (1 - k) + 0.02;
          c.beginPath();
          c.arc(p.x, p.y, p.size * (1 - (1 - k) ** 3), 0, TAU);
          c.stroke();
        } else if (p.type === 'flash') {
          c.globalAlpha = 0.75 * (1 - k);
          c.fillStyle = p.color;
          c.beginPath();
          c.arc(p.x, p.y, p.size * (0.7 + k * 0.3), 0, TAU);
          c.fill();
        } else {
          c.strokeStyle = p.color;
          c.lineWidth = 0.16 * (1 - k);
          c.beginPath();
          c.arc(p.x, p.y, p.size, p.vx + k * 3, p.vx + k * 3 + 2.2);
          c.stroke();
        }
      }
      for (const b of bolts.items) {
        if (b.age >= b.life) continue;
        c.globalAlpha = 1 - (b.age / b.life) ** 2;
        c.beginPath();
        c.moveTo(b.path[0], b.path[1]);
        for (let i = 2; i < b.path.length; i += 2) c.lineTo(b.path[i], b.path[i + 1]);
        c.strokeStyle = '#3b2a8c';
        c.lineWidth = b.width * 2.4;
        c.stroke();
        c.strokeStyle = b.color;
        c.lineWidth = b.width * 1.3;
        c.stroke();
        c.strokeStyle = '#ffffff';
        c.lineWidth = b.width * 0.5;
        c.stroke();
      }
      c.globalAlpha = 1;
    },
    /** Damage numbers, drawn in CSS px so fonts stay crisp. toX and toY map tiles to the screen. */
    drawText(c, toX, toY) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      for (const t of texts.items) {
        if (t.age >= t.life) continue;
        const k = t.age / t.life;
        const pop = k < 0.15 ? 0.7 + (k / 0.15) * 0.5 : Math.max(1, 1.2 - (k - 0.15));
        c.globalAlpha = k < 0.65 ? 1 : (1 - k) / 0.35;
        c.font = `900 ${Math.round(t.size * pop)}px ${FONT}`;
        const x = toX(t.x);
        const y = toY(t.y) - 34 * (1 - (1 - k) ** 2);
        c.lineWidth = 3.5;
        c.strokeStyle = '#2e1b47';
        c.strokeText(t.text, x, y);
        c.fillStyle = t.color;
        c.fillText(t.text, x, y);
      }
      c.globalAlpha = 1;
    },
  };
}
