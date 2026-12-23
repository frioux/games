// Windfall: geometry shared by the simulation. Tiles, circles, and moving one among the other.

export const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function unit(x, y) {
  const d = Math.hypot(x, y);
  return d > 1e-6 ? { x: x / d, y: y / d } : { x: 0, y: 1 };
}

// Whether (x,y), give or take `pad`, lies on the segment of width t.width from (t.x,t.y) to (t.x2,t.y2).
export function inLine(t, x, y, pad) {
  const dx = t.x2 - t.x;
  const dy = t.y2 - t.y;
  const along = clamp(((x - t.x) * dx + (y - t.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - t.x - dx * along, y - t.y - dy * along) < t.width / 2 + pad;
}

export function tileAt(map, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? 'void' : map.tiles[ty * map.w + tx];
}

// Rock stops everyone. Open sky stops those on foot. The edge of the map stops everyone.
export function solid(map, tx, ty, fly) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  const t = map.tiles[ty * map.w + tx];
  return t === 'rock' || (!fly && t === 'void');
}

export function circleFree(map, x, y, r, fly) {
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      if (solid(map, tx, ty, fly) && Math.hypot(x - clamp(x, tx, tx + 1), y - clamp(y, ty, ty + 1)) < r - 1e-6) return false;
    }
  }
  return true;
}

// Push a circle out of any solid tile it overlaps. Pushing along the surface normal gives sliding.
export function pushOut(map, ent, r, fly) {
  for (let pass = 0; pass < 2; pass++) {
    for (let ty = Math.floor(ent.y - r); ty <= Math.floor(ent.y + r); ty++) {
      for (let tx = Math.floor(ent.x - r); tx <= Math.floor(ent.x + r); tx++) {
        if (!solid(map, tx, ty, fly)) continue;
        const dx = ent.x - clamp(ent.x, tx, tx + 1);
        const dy = ent.y - clamp(ent.y, ty, ty + 1);
        const d = Math.hypot(dx, dy);
        if (d >= r) continue;
        if (d > 1e-6) {
          ent.x += (dx / d) * (r - d);
          ent.y += (dy / d) * (r - d);
        } else {
          // Centre inside the tile: leave by the nearest face.
          const left = ent.x - tx;
          const up = ent.y - ty;
          const m = Math.min(left, 1 - left, up, 1 - up);
          if (m === left) ent.x = tx - r;
          else if (m === 1 - left) ent.x = tx + 1 + r;
          else if (m === up) ent.y = ty - r;
          else ent.y = ty + 1 + r;
        }
      }
    }
  }
}

export function moveCircle(map, ent, dx, dy, r, fly) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.2));
  for (let i = 0; i < n; i++) {
    ent.x += dx / n;
    ent.y += dy / n;
    pushOut(map, ent, r, fly);
  }
}

// True if no rock (and, on foot, no open sky) lies between two points.
export function clearPath(map, ax, ay, bx, by, onFoot) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.ceil(d / 0.25);
  for (let i = 1; i < n; i++) {
    const t = tileAt(map, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n);
    if (t === 'rock' || (onFoot && t === 'void')) return false;
  }
  return true;
}

// The same for a body of some width, so walkers do not snag on the corner of a gap.
export function canWalk(map, a, b, r) {
  const d = unit(b.x - a.x, b.y - a.y);
  const ox = -d.y * r * 0.9;
  const oy = d.x * r * 0.9;
  return clearPath(map, a.x + ox, a.y + oy, b.x + ox, b.y + oy, true) && clearPath(map, a.x - ox, a.y - oy, b.x - ox, b.y - oy, true);
}
