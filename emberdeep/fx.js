// Board effects in tile units: particles, blooms, rings, floating text and screen shake.

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createFx() {
  let parts = [];
  let shake = 0;

  const add = (part) => parts.push({ age: 0, ...part });

  return {
    clear() {
      parts = [];
      shake = 0;
    },
    shake(amount) {
      if (!reducedMotion()) shake = Math.max(shake, amount);
    },
    burst(x, y, color, count = 10, speed = 2.4, size = 0.09) {
      const n = reducedMotion() ? Math.min(3, count) : count;
      for (let i = 0; i < n; i++) {
        const angle = Math.random() * Math.PI * 2;
        const v = speed * (0.35 + Math.random() * 0.65);
        add({
          type: 'dot', x, y, color, size: size * (0.5 + Math.random()),
          vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.8, life: 0.3 + Math.random() * 0.3,
        });
      }
    },
    bloom(x, y, color, delay = 0) {
      add({ type: 'bloom', x, y, color, life: 0.42, age: -delay });
    },
    ring(x, y, color, radius = 1.6) {
      add({ type: 'ring', x, y, color, radius, life: 0.45 });
    },
    text(x, y, text, color, size = 0.42) {
      add({ type: 'text', x, y, text, color, size, life: 0.85 });
    },
    update(dt) {
      for (const p of parts) {
        p.age += dt;
        if (p.type !== 'dot' || p.age < 0) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 6 * dt;
      }
      parts = parts.filter((p) => p.age < p.life);
      shake = Math.max(0, shake - dt * 40 - shake * dt * 6);
    },
    /** Camera offset in CSS px. */
    offset: () => (shake ? { x: (Math.random() - 0.5) * shake * 2, y: (Math.random() - 0.5) * shake * 2 } : { x: 0, y: 0 }),
    draw(c, size) {
      for (const p of parts) {
        if (p.age < 0) continue;
        const k = p.age / p.life;
        const x = p.x * size;
        const y = p.y * size;
        c.save();
        if (p.type === 'dot') {
          c.globalAlpha = 1 - k * k;
          c.fillStyle = p.color;
          c.beginPath();
          c.arc(x, y, p.size * size * (1 - k * 0.6), 0, Math.PI * 2);
          c.fill();
        } else if (p.type === 'bloom') {
          const r = size * (0.3 + 0.55 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5));
          const g = c.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, '#fffbe0');
          g.addColorStop(0.35, p.color);
          g.addColorStop(1, `${p.color}00`);
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = 1 - k * k;
          c.fillStyle = g;
          c.fillRect(x - r, y - r, r * 2, r * 2);
        } else if (p.type === 'ring') {
          c.globalAlpha = 1 - k;
          c.strokeStyle = p.color;
          c.lineWidth = size * 0.14 * (1 - k) + 1;
          c.beginPath();
          c.arc(x, y, size * p.radius * (1 - (1 - k) ** 3), 0, Math.PI * 2);
          c.stroke();
        } else {
          const pop = k < 0.18 ? 0.6 + (k / 0.18) * 0.6 : Math.max(1, 1.2 - (k - 0.18));
          c.globalAlpha = k < 0.65 ? 1 : (1 - k) / 0.35;
          c.font = `900 ${Math.round(size * p.size * pop)}px ui-rounded, 'SF Pro Rounded', system-ui, sans-serif`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          const ty = y - size * 0.55 * (1 - (1 - k) ** 2);
          c.lineWidth = 4;
          c.lineJoin = 'round';
          c.strokeStyle = '#170c24';
          c.strokeText(p.text, x, ty);
          c.fillStyle = p.color;
          c.fillText(p.text, x, ty);
        }
        c.restore();
      }
    },
  };
}
