// Draws a scene on the canvas: the twilight marsh, the bramble gates and the firefly, all by hand.
import { WORLD_HEIGHT as H, WATER_Y, gapCentre } from './engine.js';
import { sharpness } from '../frames.js';

const MIN_WIDTH = 300;
const MAX_WIDTH = 1400;
const TAU = Math.PI * 2;

const calm = matchMedia('(prefers-reduced-motion: reduce)');

// A repeatable scatter: the same n always gives the same number in [0, 1).
const noise = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const wrap = (value, size) => ((value % size) + size) % size;

function glowSprite(rgb) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const g = sprite.getContext('2d');
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, `rgba(${rgb},1)`);
  fade.addColorStop(0.18, `rgba(${rgb},0.55)`);
  fade.addColorStop(0.5, `rgba(${rgb},0.14)`);
  fade.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return sprite;
}

export function createView(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false }); // it covers the page, so there is nothing to blend it with
  const gold = glowSprite('255,222,110');
  const teal = glowSprite('140,245,230');

  // The visible world: `width` wide, with `top` and `bottom` spare rows above and below it.
  let width = 360;
  let scale = 1;
  let ratio = 1;
  let left = 0;
  let top = 0;
  let bottom = 0;
  let particles = [];
  let shake = 0;
  let lastScroll = 0;
  let sparkDue = 0;
  let flutter = 0;
  let dusk = null; // the sky's colours, painted once: a gradient this big is slow to work out every frame

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    ratio = sharpness(w, h);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    width = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, (H * w) / h));
    scale = Math.min(w / width, h / H);
    left = (w / scale - width) / 2;
    top = bottom = (h / scale - H) / 2;
    paintDusk();
  }

  const fireflyX = () => Math.min(width * 0.28, 300);

  function glow(sprite, x, y, radius, alpha) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }

  function disc(x, y, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  function paintDusk() {
    const made = document.createElement('canvas');
    const k = ratio * scale;
    // In whole pixels that line up with the screen's, so that it is copied and never stretched.
    made.width = canvas.width;
    made.height = Math.min(canvas.height, Math.ceil(k * (top + WATER_Y)) + 1);
    const c = made.getContext('2d', { alpha: false });
    const g = c.createLinearGradient(0, 0, 0, k * (top + WATER_Y));
    g.addColorStop(0, '#0b0a2a');
    g.addColorStop(0.3, '#1d1a52');
    g.addColorStop(0.55, '#4a2b73');
    g.addColorStop(0.74, '#8c3f7c');
    g.addColorStop(0.88, '#d8686a');
    g.addColorStop(1, '#f7b267');
    c.fillStyle = g;
    c.fillRect(0, 0, made.width, made.height);
    dusk = made;
  }

  function sky(time, scroll) {
    ctx.drawImage(dusk, -left, -top, dusk.width / (ratio * scale), dusk.height / (ratio * scale));

    for (let i = 0; i < 110; i++) {
      const x = wrap(noise(i) * MAX_WIDTH - scroll * 0.02, MAX_WIDTH);
      if (x > width) continue;
      const y = -top + noise(i + 500) ** 1.5 * (330 + top);
      ctx.globalAlpha = (0.35 + 0.45 * Math.sin(time * (0.6 + noise(i + 9) * 2) + i)) * (1 - Math.max(0, y) / 400) + 0.1;
      disc(x, y, 0.6 + noise(i + 900) * 1.1, '#fff6e0');
    }
    ctx.globalAlpha = 1;

    // A thin moon, cut from a disc.
    const mx = width * 0.8;
    glow(teal, mx, 84, 62, 0.22);
    ctx.fillStyle = '#fdf1d6';
    ctx.beginPath();
    ctx.arc(mx, 84, 21, -0.5 * Math.PI, 0.5 * Math.PI);
    ctx.bezierCurveTo(mx + 8, 99, mx + 8, 69, mx, 63);
    ctx.fill();
  }

  function ridge(scroll, speed, base, height, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, WATER_Y);
    for (let x = 0; x <= width + 8; x += 8) {
      const u = x + scroll * speed;
      const y = base - height * (0.5 + 0.3 * Math.sin(u * 0.011) + 0.2 * Math.sin(u * 0.029 + 2));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width + 8, WATER_Y);
    ctx.fill();
  }

  function reeds(time, scroll, speed, spacing, size, color) {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineCap = 'round';
    const first = Math.floor((scroll * speed) / spacing) - 1;
    for (let i = first; i <= first + width / spacing + 2; i++) {
      const base = i * spacing - scroll * speed + noise(i * 3) * spacing;
      for (let blade = 0; blade < 5; blade++) {
        const x = base + (blade - 2) * 5 * size;
        const h = (22 + noise(i * 11 + blade) * 46) * size;
        const sway = Math.sin(time * 1.3 + i + blade) * 3 + (noise(i + blade * 7) - 0.5) * 18 * size;
        ctx.lineWidth = 2 * size;
        ctx.beginPath();
        ctx.moveTo(x, WATER_Y + 4);
        ctx.quadraticCurveTo(x, WATER_Y - h * 0.6, x + sway, WATER_Y - h);
        ctx.stroke();
        if (blade === 2 && noise(i * 5) > 0.35) {
          ctx.beginPath();
          ctx.ellipse(x + sway * 0.85, WATER_Y - h * 0.93, 3 * size, 8 * size, sway / (h * 1.2), 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  function water(time, scroll, x, y) {
    const g = ctx.createLinearGradient(0, WATER_Y, 0, H + bottom);
    g.addColorStop(0, '#7a4a72');
    g.addColorStop(0.12, '#2c2456');
    g.addColorStop(1, '#0a0a22');
    ctx.fillStyle = g;
    ctx.fillRect(0, WATER_Y, width, H - WATER_Y + bottom);

    ctx.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const depth = noise(i + 40);
      const rx = wrap(noise(i + 70) * (width + 80) - scroll * (0.6 + depth) + Math.sin(time + i) * 6, width + 80) - 40;
      const ry = WATER_Y + 3 + depth * (H - WATER_Y + bottom - 6);
      ctx.strokeStyle = `rgba(255,190,160,${0.3 * (1 - depth) + 0.06})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + 8 + depth * 22, ry);
      ctx.stroke();
    }

    // The firefly's reflection, broken up by ripples.
    const near = Math.max(0, 1 - (WATER_Y - y) / 420);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const w = (26 - i * 2) * (0.5 + near);
      ctx.fillStyle = `rgba(255,214,110,${(0.1 + near * 0.35) * (1 - i / 7)})`;
      ctx.fillRect(x - w / 2 + Math.sin(time * 4 + i * 1.7) * 4, WATER_Y + 4 + i * 7, w, 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    ctx.fillStyle = 'rgba(255,220,190,0.5)';
    ctx.fillRect(0, WATER_Y, width, 1.5);
  }

  // One vine, from its root (off screen or under water) to its tip at the edge of the gap.
  function vine(x, root, tip, seed, lit, time) {
    const dir = Math.sign(tip - root);
    const length = Math.abs(tip - root);
    // The stems taper into the tip and writhe more the further they are from it.
    const strand = (t, phase) => {
      const fromTip = (1 - t) * length;
      return Math.sin(fromTip * 0.045 + phase) * 11 * Math.min(1, fromTip / 60);
    };
    const path = (phase, offset = 0) => {
      ctx.beginPath();
      for (let i = 0, steps = Math.ceil(length / 7); i <= steps; i++) {
        const t = i / steps;
        ctx.lineTo(x + strand(t, phase) + offset, root + (tip - dir * 17 - root) * t);
      }
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // A dense core, so the solid part looks as solid as it is.
    ctx.strokeStyle = '#170d2b';
    ctx.lineWidth = 34;
    path(seed, 0);
    ctx.stroke();

    // Thorns, alternating sides.
    ctx.fillStyle = '#170d2b';
    for (let d = 26, i = 0; d < length; d += 19, i++) {
      const side = i % 2 ? 1 : -1;
      const y = tip - dir * d;
      const reach = 27 + noise(seed * 9 + i) * 8;
      ctx.beginPath();
      ctx.moveTo(x + side * 12, y - 8);
      ctx.quadraticCurveTo(x + side * 22, y - 2, x + side * reach, y + dir * 7);
      ctx.quadraticCurveTo(x + side * 20, y + 5, x + side * 12, y + 8);
      ctx.fill();
    }

    for (const [phase, color, thick] of [[seed, '#2b1845', 17], [seed + Math.PI, '#21123a', 14]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thick;
      path(phase);
      ctx.stroke();
      // Rim light: cool from the sky, warmer as the firefly comes near.
      ctx.strokeStyle = `rgba(${120 + lit * 135},${190 + lit * 30},${190 - lit * 90},${0.35 + lit * 0.55})`;
      ctx.lineWidth = 1.6;
      path(phase, -thick / 2 + 1);
      ctx.stroke();
    }

    // Leaves.
    for (let d = 44, i = 0; d < length; d += 57, i++) {
      const side = noise(seed * 3 + i) > 0.5 ? 1 : -1;
      const y = tip - dir * d;
      const sway = Math.sin(time * 1.6 + i + seed) * 0.12;
      ctx.save();
      ctx.translate(x + side * 17, y);
      ctx.rotate(side * (0.5 * dir + sway));
      ctx.fillStyle = lit > 0.35 ? '#3f7a5c' : '#24524e';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * 8, -9, side * 19, 0);
      ctx.quadraticCurveTo(side * 8, 9, 0, 0);
      ctx.fill();
      ctx.restore();
    }

    // The tip: a thorny knot reaching exactly to the gap, with a few berries.
    const cy = tip - dir * 17;
    ctx.fillStyle = '#21123a';
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * TAU;
      const r = i % 2 ? 17 : 27;
      ctx.lineTo(x + Math.cos(a) * r, cy + Math.sin(a) * Math.min(r, 17));
    }
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const bx = x + (i - 1) * 9 + (noise(seed * 5 + i) - 0.5) * 8;
      const by = cy - dir * noise(seed * 7 + i) * 16 + dir * 5;
      glow(gold, bx, by, 9, 0.12 + lit * 0.2);
      disc(bx, by, 2.4 + noise(seed + i) * 1.6, '#c0396f');
      disc(bx - 1, by - 1, 1, '#ffc2d6');
    }
  }

  function dewdrop(x, y, time) {
    const bob = Math.sin(time * 3) * 1.5;
    ctx.globalCompositeOperation = 'lighter';
    glow(teal, x, y + bob, 30, 0.55 + 0.2 * Math.sin(time * 4));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#9ff0ea';
    ctx.beginPath();
    ctx.moveTo(x, y - 11 + bob);
    ctx.bezierCurveTo(x + 3, y - 5 + bob, x + 8, y - 2 + bob, x + 8, y + 3 + bob);
    ctx.arc(x, y + 3 + bob, 8, 0, Math.PI);
    ctx.bezierCurveTo(x - 8, y - 2 + bob, x - 3, y - 5 + bob, x, y - 11 + bob);
    ctx.fill();
    disc(x - 3, y + 1 + bob, 2.3, '#ffffff');
  }

  function firefly(x, y, vy, time, dead) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(dead ? 2.4 : Math.max(-0.4, Math.min(0.55, vy / 800)));

    const beat = Math.sin(time * (flutter > 0 ? 55 : 24));
    for (const [angle, alpha] of [[-0.45, 0.4], [-1.0, 0.7]]) {
      ctx.save();
      ctx.translate(1, -5);
      ctx.rotate(angle + (dead ? 0 : beat * 0.55) + Math.PI);
      ctx.fillStyle = `rgba(210,240,255,${alpha})`;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(10, 0, 11, 5, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Lantern abdomen.
    ctx.fillStyle = dead ? '#8b8450' : '#fff27a';
    ctx.beginPath();
    ctx.ellipse(-8, 2, 10, 8, -0.25, 0, TAU);
    ctx.fill();
    disc(-10, 1, 4.5, dead ? '#a59d68' : '#fffde0');
    ctx.strokeStyle = 'rgba(150,110,20,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-9, -5);
    ctx.quadraticCurveTo(-6, 2, -9, 9);
    ctx.stroke();

    disc(2, 0, 7, '#3a2440');
    disc(9, -2, 5.8, '#4a2c48');
    disc(11.2, -3.2, 2.3, '#ffffff');
    disc(11.8, -3, 1.3, '#160b20');

    ctx.strokeStyle = '#4a2c48';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    for (const lift of [0, 4]) {
      ctx.beginPath();
      ctx.moveTo(10, -7);
      ctx.quadraticCurveTo(14 + lift, -16, 18 + lift, -13 + lift);
      ctx.stroke();
    }
    for (const leg of [-1, 4]) {
      ctx.beginPath();
      ctx.moveTo(leg, 5);
      ctx.lineTo(leg + 2, 11);
      ctx.stroke();
    }
    ctx.restore();
  }

  function burst(y, count, speed, life) {
    for (let i = 0; i < (calm.matches ? Math.ceil(count / 3) : count); i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.3 + Math.random() * 0.7);
      particles.push({ x: fireflyX() - 6, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: life * (0.5 + Math.random() / 2), size: 4 + Math.random() * 6 });
    }
  }

  return {
    resize,
    flap(y) {
      flutter = 0.22;
      burst(y + 6, 7, 70, 0.45);
    },
    dewdrop(y) {
      burst(y, 16, 130, 0.7);
    },
    die(y) {
      burst(y, 40, 230, 1.1);
      if (!calm.matches) shake = 10;
    },
    reset() {
      paintDusk();
      particles = [];
      shake = 0;
    },

    // scene = { time, scroll, y, vy, game, distance, dead }, with `game` null on the title screen.
    draw(scene, dt) {
      const { time, scroll, y, vy, game, distance, dead } = scene;
      const x = fireflyX();
      const moved = Math.max(0, scroll - lastScroll);
      lastScroll = scroll;
      flutter -= dt;
      shake *= Math.exp(-dt * 8);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#07061a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * scale * left, ratio * scale * top);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -top, width, H + top + bottom);
      ctx.clip();
      if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

      sky(time, scroll);
      ridge(scroll, 0.08, 548, 150, '#5a3470');
      ridge(scroll, 0.18, 576, 100, '#35234f');
      reeds(time, scroll, 0.45, 62, 0.9, '#241741');

      // Fireflies far off over the marsh.
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const fx = wrap(noise(i + 3) * (width + 60) - scroll * 0.3 + Math.sin(time * 0.5 + i) * 18, width + 60) - 30;
        const fy = 380 + noise(i + 17) * 180 + Math.sin(time * 0.8 + i * 2) * 12;
        glow(gold, fx, fy, 7, Math.max(0, Math.sin(time * 1.4 + i * 2.3)) * 0.6);
      }
      // The firefly lights the air around it.
      const pulse = dead ? 0.35 : 1 + Math.sin(time * 5) * 0.07;
      glow(gold, x - 6, y, 190 * pulse, dead ? 0.1 : 0.34);
      ctx.globalCompositeOperation = 'source-over';

      if (game) {
        for (const gate of game.gates) {
          const gx = x + gate.x - distance;
          if (gx < -50 || gx > width + 50) continue;
          const centre = gapCentre(gate, game.time);
          const nearest = Math.hypot(gx - x, Math.max(0, gate.gap / 2 - Math.abs(y - centre)));
          const lit = dead ? 0 : Math.max(0, 1 - nearest / 190);
          const seed = 1 + gate.index * 1.37;
          vine(gx, -top - 20, centre - gate.gap / 2, seed, lit, time);
          vine(gx, H + 10, centre + gate.gap / 2, seed + 2.1, lit, time);
          if (gate.dew && !gate.dew.taken) dewdrop(gx, centre + gate.dew.offset, time);
        }
      }

      water(time, scroll, x, y);
      reeds(time, scroll, 1.25, 190, 0.75, '#0d0a22');

      // Sparks left behind, and bursts.
      sparkDue -= dt;
      if (!dead && sparkDue <= 0) {
        sparkDue = calm.matches ? 0.12 : 0.035;
        particles.push({ x: x - 14, y: y + 4 + (Math.random() - 0.5) * 6, vx: game ? -20 : -110, vy: 12, age: 0, life: 0.75, size: 7 });
      }
      ctx.globalCompositeOperation = 'lighter';
      particles = particles.filter((p) => (p.age += dt) < p.life);
      for (const p of particles) {
        p.x += p.vx * dt - moved;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-dt * 2.5);
        p.vy = p.vy * Math.exp(-dt * 2.5) + 60 * dt;
        const fade = 1 - p.age / p.life;
        glow(gold, p.x, p.y, p.size * (0.4 + fade), fade);
      }
      glow(gold, x - 9, y + 2, 46 * pulse, dead ? 0.25 : 0.95);
      ctx.globalCompositeOperation = 'source-over';

      firefly(x, y, vy, time, dead);
      ctx.restore();
    },
  };
}
