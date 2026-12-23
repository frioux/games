// Short-lived effects in tile units: sparks, dust, rings, sweeps, lightning, damage numbers and screen
// shake. Effects live in fixed pools so a busy fight allocates nothing and can never pile up.

const TAU = Math.PI * 2;
const MAX_PARTS = 320;
const MAX_TEXTS = 40;
const MAX_BOLTS = 10;
const MAX_MARKS = 40;
const MAX_PLAIN = 14; // ordinary damage numbers on screen at once
const SUM = 1.2; // seconds a number goes on gathering hits before a fresh one takes over
const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif";

const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const calm = () => Boolean(reduced?.matches);

const MOVING = new Set(['spark', 'bit', 'puff', 'twinkle', 'dizzy']);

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
  // Big shapes: sweeps, streaks, lit lines and light bursts. Kept apart so sparks cannot push them out.
  const marks = pool(MAX_MARKS);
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

  function mark(type, x, y, color, life, a, b, d, e) {
    const m = marks.take();
    Object.assign(m, { type, x, y, color, life, age: 0, a, b, d, e });
    return m;
  }

  function write(t, x, y, text, color, size, life) {
    t.x = x + (Math.random() - 0.5) * 0.35;
    t.y = y;
    t.text = text;
    t.color = color;
    t.size = size;
    t.age = 0;
    t.life = life;
    t.key = null;
    t.mine = false;
    t.crit = false;
    t.old = 0;
  }

  function drawPart(c, p, k) {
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
      if (p.type === 'puff') c.globalAlpha = 0.7 * (1 - k);
      c.beginPath();
      c.arc(p.x, p.y, p.size * (p.type === 'puff' ? 0.6 + k : 1 - k * 0.6), 0, TAU);
      c.fill();
    } else if (p.type === 'twinkle' || p.type === 'dizzy') {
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
      c.globalAlpha = (calm() ? 0.3 : 0.7) * (1 - k);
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

  function drawMark(c, m, k) {
    if (m.type === 'sweep') {
      // a: aim, b: half arc, d: reach. The blade's edge races round, leaving a tapering crescent.
      const half = Math.min(Math.PI, m.b);
      const head = m.a - half + half * 2 * Math.min(1, k * 2.4);
      const tail = m.a - half + half * 2 * Math.max(0, k * 2.4 - 1.1);
      if (head - tail < 0.05) return;
      c.globalAlpha = 0.85 * (1 - k * k);
      c.beginPath();
      c.arc(m.x, m.y, m.d, tail, head);
      c.arc(m.x - Math.cos(m.a) * 0.25, m.y - Math.sin(m.a) * 0.25, m.d * 0.62, head, tail, true);
      c.closePath();
      c.fillStyle = 'rgba(190,240,255,0.55)';
      c.fill();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 0.14 * (1 - k) + 0.03;
      c.beginPath();
      c.arc(m.x, m.y, m.d, tail, head);
      c.stroke();
    } else if (m.type === 'streak') {
      // From (x,y) to (a,b): a blade of light left behind a flash of movement.
      const dx = m.a - m.x;
      const dy = m.b - m.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = (-dy / d) * 0.22 * (1 - k);
      const ny = (dx / d) * 0.22 * (1 - k);
      c.globalAlpha = 1 - k;
      c.fillStyle = m.color;
      c.beginPath();
      c.moveTo(m.x, m.y);
      c.lineTo(m.x + dx * 0.6 + nx, m.y + dy * 0.6 + ny);
      c.lineTo(m.a, m.b);
      c.lineTo(m.x + dx * 0.6 - nx, m.y + dy * 0.6 - ny);
      c.fill();
    } else if (m.type === 'line') {
      // From (x,y) to (a,b), d wide: the whole struck lane lights, then thins away.
      c.lineCap = 'butt';
      c.globalAlpha = 0.6 * (1 - k);
      c.strokeStyle = m.color;
      c.lineWidth = m.d * (1 - k * 0.4);
      c.beginPath();
      c.moveTo(m.x, m.y);
      c.lineTo(m.a, m.b);
      c.stroke();
      c.globalAlpha = 1 - k;
      c.strokeStyle = '#ffffff';
      c.lineWidth = Math.min(0.3, m.d * 0.3) * (1 - k);
      c.stroke();
      c.lineCap = 'round';
    } else {
      // Spokes of light flying out to radius a.
      const reach = m.a * (1 - (1 - k) ** 3);
      c.globalAlpha = (calm() ? 0.45 : 0.85) * (1 - k);
      c.fillStyle = m.color;
      c.beginPath();
      for (let i = 0; i < 14; i++) {
        const at = (i / 14) * TAU + m.x;
        const long = reach * (i % 2 ? 0.7 : 1);
        c.moveTo(m.x + Math.cos(at - 0.07) * long * 0.45, m.y + Math.sin(at - 0.07) * long * 0.45);
        c.lineTo(m.x + Math.cos(at) * long, m.y + Math.sin(at) * long);
        c.lineTo(m.x + Math.cos(at + 0.07) * long * 0.45, m.y + Math.sin(at + 0.07) * long * 0.45);
      }
      c.fill();
    }
  }

  return {
    clear() {
      parts.clear();
      texts.clear();
      bolts.clear();
      marks.clear();
      shake = 0;
    },
    // amount is in CSS pixels
    shake(amount) {
      if (!calm()) shake = Math.min(11, Math.max(shake, amount));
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
    /** Little stars knocked loose by a crash. */
    stars(x, y, count = 5) {
      spray('dizzy', x, y, '#ffe93d', count, 4, 0.24, 0.55);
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
    sweep(x, y, angle, halfArc, reach) {
      mark('sweep', x, y, '#ffffff', 0.24, angle, halfArc, reach);
    },
    streak(x, y, x2, y2, color = '#eafff2') {
      mark('streak', x, y, color, 0.3, x2, y2);
    },
    line(x, y, x2, y2, width, color) {
      mark('line', x, y, color, 0.28, x2, y2, width);
    },
    burst(x, y, color, radius, life = 0.5) {
      mark('burst', x, y, color, life, radius);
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
    text(x, y, text, color, size = 15, mine = false) {
      const t = texts.take();
      write(t, x, y, text, color, size, mine ? 0.9 : 0.7);
      t.mine = mine;
    },
    /**
     * A damage number. Further hits on the same foe add to it and keep it up, so a stream of blows reads as
     * one total. Lucky strikes are told apart from the rest, big.
     */
    damage(id, x, y, amount, crit, source) {
      const burn = source === 'burn' || source === 'fire';
      const small = burn || source === 'trail' || source === 'beam' || source === 'halo';
      let t = null;
      let oldest = null;
      let plain = 0;
      for (const o of texts.items) {
        if (o.age >= o.life) continue;
        if (o.key === id && o.crit === crit && o.old < SUM) t = o;
        if (o.key === null || o.crit) continue;
        plain++;
        if (!oldest || o.old > oldest.old) oldest = o;
      }
      if (t) {
        t.amount += amount;
        // Back up to full strength, without popping afresh.
        t.age = Math.min(t.age, t.life * 0.2);
      } else {
        const full = !crit && plain >= MAX_PLAIN;
        // In a storm of hits the minor ones are the first not to be told.
        if (full && small) return;
        t = full ? oldest : texts.take();
        write(t, x, y, '', '#ffffff', 12, crit ? 0.7 : 0.45);
        t.key = id;
        t.amount = amount;
        t.crit = crit;
        t.small = small;
        t.burn = burn;
      }
      t.x += (x - t.x) * 0.5;
      t.y = y;
      t.small &&= small;
      t.text = crit ? `${t.amount}!` : `${t.amount}`;
      t.color = crit ? '#ffd12e' : t.burn ? '#ff9d3d' : '#ffffff';
      t.size = crit ? 22 : t.small ? 10 : 11.5;
    },
    update(dt) {
      for (const p of parts.items) {
        if (p.age >= p.life) continue;
        p.age += dt;
        if (!MOVING.has(p.type)) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const drag = Math.max(0, 1 - 5 * dt);
        p.vx *= drag;
        p.vy *= drag;
        if (p.type === 'bit') p.vy += 9 * dt;
      }
      for (const t of texts.items) {
        t.age += dt;
        t.old += dt;
      }
      for (const b of bolts.items) b.age += dt;
      for (const m of marks.items) m.age += dt;
      shake = Math.max(0, shake - dt * 30 - shake * dt * 6);
    },
    /** Camera jitter in CSS px. */
    shakeAmount: () => shake,
    /** Draw everything but text, with the context set to tile units. */
    draw(c) {
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (const m of marks.items) if (m.age < m.life) drawMark(c, m, m.age / m.life);
      for (const p of parts.items) if (p.age < p.life) drawPart(c, p, p.age / p.life);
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
    /**
     * Damage numbers, drawn in CSS px so fonts stay crisp. toX and toY map tiles to the screen; (hx,hy) is
     * the hero on screen, over whom numbers about other things fade out.
     */
    drawText(c, toX, toY, hx, hy) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      for (const t of texts.items) {
        if (t.age >= t.life) continue;
        const k = t.age / t.life;
        const pop = k < 0.15 ? 0.7 + (k / 0.15) * 0.5 : Math.max(1, 1.2 - (k - 0.15));
        const x = toX(t.x);
        // Rises as it ages; a number still gathering hits does not drop back down.
        const y = toY(t.y) - 26 * (1 - (1 - Math.min(1, t.old / t.life)) ** 2);
        let alpha = k < 0.65 ? 1 : (1 - k) / 0.35;
        if (!t.mine && Math.abs(x - hx) < 30 && Math.abs(y - hy) < 34) alpha *= 0.2;
        c.globalAlpha = alpha;
        c.font = `900 ${Math.round(t.size * pop)}px ${FONT}`;
        c.lineWidth = 3.2;
        c.strokeStyle = '#2e1b47';
        c.strokeText(t.text, x, y);
        c.fillStyle = t.color;
        c.fillText(t.text, x, y);
      }
      c.globalAlpha = 1;
    },
  };
}
