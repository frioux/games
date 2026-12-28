// The cast, painted by hand on small canvases once and then stamped wherever they are needed.
//
// Every figure is drawn in its own units: (0, 0) is the ground under its feet, up is negative,
// and its body is about one unit to either side. sprite(kind) hands back
// { image, flash, size, footX, footY, scale }: draw the image so that (footX, footY) lands on the
// ground point, at `scale` canvas pixels for each unit.

const TAU = Math.PI * 2;

/** Mixes a #rrggbb colour towards white (amount > 0) or black (amount < 0). */
export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const to = amount > 0 ? 255 : 0;
  const k = Math.abs(amount);
  const mix = (c) => Math.round(c + (to - c) * k);
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

function fillBody(g, color, top, bottom) {
  const paint = g.createLinearGradient(0, top, 0, bottom);
  paint.addColorStop(0, shade(color, 0.28));
  paint.addColorStop(0.45, color);
  paint.addColorStop(1, shade(color, -0.55));
  g.fillStyle = paint;
  g.fill();
}

/** A dome with a dripping hem: the shape most of the Murk share. */
function dome(g, w, h, drips = 5, lean = 0) {
  g.beginPath();
  g.moveTo(-w, -h * 0.42);
  g.bezierCurveTo(-w + lean, -h * 1.08, w + lean, -h * 1.08, w, -h * 0.42);
  g.lineTo(w * 0.96, -0.16);
  const step = (w * 1.92) / drips;
  for (let i = 0; i < drips; i++) {
    const x = w * 0.96 - step * i;
    const deep = i % 2 ? 0.02 : 0.2;
    g.quadraticCurveTo(x - step * 0.25, deep, x - step * 0.5, deep === 0.2 ? 0.04 : -0.1);
    g.quadraticCurveTo(x - step * 0.75, -0.3, x - step, -0.16);
  }
  g.closePath();
}

/** Moonlight along the upper right edge, and a soft shine. */
function sheen(g, w, h, lean = 0) {
  g.save();
  g.clip();
  const shine = g.createRadialGradient(-w * 0.35 + lean, -h * 0.78, 0, -w * 0.35 + lean, -h * 0.78, w * 0.9);
  shine.addColorStop(0, 'rgba(255,255,255,0.28)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = shine;
  g.fillRect(-w * 2, -h * 1.3, w * 4, h * 1.6);
  g.strokeStyle = 'rgba(205,215,255,0.55)';
  g.lineWidth = 0.16;
  g.beginPath();
  g.moveTo(lean * 0.6, -h * 0.97);
  g.bezierCurveTo(w * 0.7 + lean, -h * 0.98, w, -h * 0.7, w, -h * 0.3);
  g.stroke();
  g.restore();
}

function eye(g, x, y, r, color = '#fff3b0', tilt = 0) {
  const glow = g.createRadialGradient(x, y, 0, x, y, r * 3);
  glow.addColorStop(0, color);
  glow.addColorStop(0.25, color);
  glow.addColorStop(1, 'rgba(255,240,170,0)');
  g.save();
  g.globalAlpha = 0.55;
  g.fillStyle = glow;
  g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  g.restore();
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, r, r * 1.25, tilt, 0, TAU);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(x - r * 0.25, y - r * 0.35, r * 0.38, 0, TAU);
  g.fill();
}

/** Two eyes under an angry brow. */
function glare(g, y, gap, r, color) {
  eye(g, -gap, y, r, color, 0.35);
  eye(g, gap, y, r, color, -0.35);
}

function grin(g, y, w, teeth = 4) {
  g.fillStyle = 'rgba(8,4,20,0.85)';
  g.beginPath();
  g.moveTo(-w, y);
  g.quadraticCurveTo(0, y + w * 0.9, w, y);
  g.quadraticCurveTo(0, y + w * 0.35, -w, y);
  g.fill();
  g.fillStyle = '#f3ecd8';
  for (let i = 0; i < teeth; i++) {
    const x = -w * 0.6 + (i * w * 1.2) / (teeth - 1);
    g.beginPath();
    g.moveTo(x - 0.07, y + 0.13);
    g.lineTo(x, y + 0.3);
    g.lineTo(x + 0.07, y + 0.13);
    g.fill();
  }
}

function horn(g, x, y, dir, size, color = '#efe3c4') {
  const paint = g.createLinearGradient(x, y, x + dir * size, y - size * 1.2);
  paint.addColorStop(0, shade(color, -0.35));
  paint.addColorStop(1, color);
  g.fillStyle = paint;
  g.beginPath();
  g.moveTo(x - dir * size * 0.3, y);
  g.quadraticCurveTo(x + dir * size * 0.9, y - size * 0.2, x + dir * size * 0.75, y - size * 1.25);
  g.quadraticCurveTo(x + dir * size * 0.2, y - size * 0.5, x + dir * size * 0.3, y + size * 0.15);
  g.closePath();
  g.fill();
}

const PAINT = {
  grunt(g, c) {
    // Little arms.
    g.fillStyle = shade(c, -0.3);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(side * 1.0, -0.75, 0.3, 0.2, side * 0.6, 0, TAU);
      g.fill();
    }
    dome(g, 0.95, 2);
    fillBody(g, c, -2.1, 0.2);
    sheen(g, 0.95, 2);
    // A curl on top.
    g.strokeStyle = shade(c, 0.1);
    g.lineWidth = 0.16;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, -2.02);
    g.quadraticCurveTo(0.1, -2.5, 0.42, -2.36);
    g.stroke();
    glare(g, -1.18, 0.4, 0.2);
    grin(g, -0.82, 0.42);
  },
  runner(g, c) {
    g.strokeStyle = shade(c, -0.45);
    g.lineWidth = 0.13;
    g.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (const reach of [0.9, 1.25]) {
        g.beginPath();
        g.moveTo(side * 0.4, -0.5);
        g.quadraticCurveTo(side * reach, -0.9, side * reach, 0);
        g.stroke();
      }
    }
    // Swept-back spines.
    g.fillStyle = shade(c, 0.15);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 0.3, -1.9);
      g.lineTo(side * 1.05, -2.75);
      g.lineTo(side * 0.62, -1.5);
      g.fill();
    }
    dome(g, 0.66, 2.1, 3);
    fillBody(g, c, -2.2, 0.2);
    sheen(g, 0.66, 2.1);
    g.fillStyle = '#fff3b0';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 0.12, -1.15);
      g.lineTo(side * 0.52, -1.42);
      g.lineTo(side * 0.48, -1.12);
      g.fill();
    }
    g.fillStyle = 'rgba(8,4,20,0.8)';
    g.beginPath();
    g.ellipse(0, -0.78, 0.16, 0.1, 0, 0, TAU);
    g.fill();
  },
  brute(g, c) {
    // Shoulders.
    g.fillStyle = shade(c, -0.2);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.arc(side * 1.02, -1.15, 0.5, 0, TAU);
      g.fill();
    }
    horn(g, -0.6, -1.85, -1, 0.75);
    horn(g, 0.6, -1.85, 1, 0.75);
    dome(g, 1.12, 2.15, 5);
    fillBody(g, c, -2.2, 0.2);
    sheen(g, 1.12, 2.15);
    // Brow, eyes, tusks and a scar.
    g.fillStyle = shade(c, -0.5);
    g.beginPath();
    g.moveTo(-0.85, -1.62);
    g.lineTo(0, -1.32);
    g.lineTo(0.85, -1.62);
    g.lineTo(0.85, -1.4);
    g.lineTo(0, -1.16);
    g.lineTo(-0.85, -1.4);
    g.fill();
    glare(g, -1.14, 0.45, 0.17, '#ffb36b');
    g.fillStyle = 'rgba(8,4,20,0.85)';
    g.fillRect(-0.55, -0.72, 1.1, 0.2);
    g.fillStyle = '#f3ecd8';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 0.3, -0.58);
      g.lineTo(side * 0.44, -1.02);
      g.lineTo(side * 0.56, -0.58);
      g.fill();
    }
    g.strokeStyle = shade(c, 0.4);
    g.lineWidth = 0.06;
    g.beginPath();
    g.moveTo(0.5, -1.95);
    g.lineTo(0.8, -1.72);
    g.stroke();
  },
  shell(g, c) {
    dome(g, 0.9, 2.05);
    fillBody(g, '#4a3a7a', -2.1, 0.2);
    sheen(g, 0.9, 2.05);
    glare(g, -1.55, 0.36, 0.17);
    // A barnacled plate held out in front.
    g.beginPath();
    g.moveTo(-1.05, -1.25);
    g.quadraticCurveTo(0, -1.55, 1.05, -1.25);
    g.quadraticCurveTo(1.1, -0.3, 0, 0.12);
    g.quadraticCurveTo(-1.1, -0.3, -1.05, -1.25);
    g.closePath();
    const plate = g.createLinearGradient(-1, -1.4, 0.8, 0.1);
    plate.addColorStop(0, shade(c, 0.5));
    plate.addColorStop(0.5, c);
    plate.addColorStop(1, shade(c, -0.5));
    g.fillStyle = plate;
    g.fill();
    g.strokeStyle = shade(c, -0.6);
    g.lineWidth = 0.1;
    g.stroke();
    g.strokeStyle = 'rgba(220,245,255,0.6)';
    g.lineWidth = 0.07;
    g.beginPath();
    g.moveTo(-0.9, -1.18);
    g.quadraticCurveTo(0, -1.42, 0.9, -1.18);
    g.stroke();
    g.fillStyle = shade(c, 0.6);
    for (const [x, y] of [[-0.6, -0.85], [0.6, -0.85], [0, -0.2], [0, -0.95]]) {
      g.beginPath();
      g.arc(x, y, 0.1, 0, TAU);
      g.fill();
    }
    g.strokeStyle = shade(c, -0.4);
    g.lineWidth = 0.06;
    g.beginPath();
    g.moveTo(0, -1.4);
    g.lineTo(0, 0.05);
    g.stroke();
  },
  raider(g, c) {
    // The sack, with stolen light inside.
    const glow = g.createRadialGradient(0.95, -1.75, 0, 0.95, -1.75, 1);
    glow.addColorStop(0, 'rgba(255,214,110,0.75)');
    glow.addColorStop(1, 'rgba(255,214,110,0)');
    g.fillStyle = glow;
    g.fillRect(-0.1, -2.8, 2.1, 2.1);
    g.fillStyle = '#e9d7a6';
    g.beginPath();
    g.ellipse(0.95, -1.7, 0.62, 0.7, 0.3, 0, TAU);
    g.fill();
    g.strokeStyle = '#8a6a2c';
    g.lineWidth = 0.1;
    g.beginPath();
    g.moveTo(0.55, -1.25);
    g.lineTo(0.2, -0.9);
    g.stroke();
    dome(g, 0.85, 1.95, 4, -0.15);
    fillBody(g, c, -2, 0.2);
    sheen(g, 0.85, 1.95, -0.15);
    // A bandit's mask.
    g.fillStyle = 'rgba(20,10,10,0.85)';
    g.beginPath();
    g.moveTo(-0.86, -1.42);
    g.quadraticCurveTo(-0.1, -1.6, 0.8, -1.42);
    g.lineTo(0.84, -1.0);
    g.quadraticCurveTo(-0.1, -1.12, -0.9, -1.0);
    g.fill();
    glare(g, -1.2, 0.36, 0.14, '#fff');
    g.strokeStyle = 'rgba(20,10,10,0.8)';
    g.lineWidth = 0.08;
    g.beginPath();
    g.moveTo(-0.3, -0.75);
    g.quadraticCurveTo(0, -0.6, 0.35, -0.82);
    g.stroke();
  },
  clot(g, c) {
    for (const [x, w, h, tone] of [[-0.6, 0.72, 1.5, -0.15], [0.62, 0.7, 1.6, -0.08], [0, 0.85, 2.2, 0]]) {
      g.save();
      g.translate(x, 0);
      dome(g, w, h, 3);
      fillBody(g, tone ? shade(c, tone) : c, -h, 0.2);
      sheen(g, w, h);
      g.restore();
    }
    eye(g, -0.25, -1.5, 0.2);
    eye(g, 0.3, -1.35, 0.13);
    eye(g, -0.68, -0.85, 0.14);
    eye(g, 0.72, -0.95, 0.17);
    eye(g, 0.05, -0.75, 0.1);
    g.fillStyle = 'rgba(255,255,255,0.3)';
    for (const [x, y, r] of [[0.3, -1.95, 0.1], [-0.9, -1.3, 0.07], [0.95, -1.4, 0.06]]) {
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
  },
  mite(g, c) {
    g.beginPath();
    g.moveTo(0, -2.2);
    g.bezierCurveTo(1.3, -0.9, 0.9, 0, 0, 0);
    g.bezierCurveTo(-0.9, 0, -1.3, -0.9, 0, -2.2);
    fillBody(g, c, -2.2, 0);
    sheen(g, 0.8, 1.9);
    eye(g, 0, -0.75, 0.32);
  },
  bloat(g, c) {
    g.fillStyle = shade(c, -0.5);
    g.fillRect(-0.5, -0.2, 0.3, 0.25);
    g.fillRect(0.2, -0.2, 0.3, 0.25);
    g.beginPath();
    g.arc(0, -1.15, 1.12, 0, TAU);
    const skin = g.createRadialGradient(-0.3, -1.5, 0.1, 0, -1.15, 1.15);
    skin.addColorStop(0, shade(c, 0.45));
    skin.addColorStop(0.6, c);
    skin.addColorStop(1, shade(c, -0.55));
    g.fillStyle = skin;
    g.fill();
    // Light leaking through the cracks.
    g.strokeStyle = '#ffe680';
    g.lineWidth = 0.09;
    g.lineJoin = 'round';
    for (const crack of [[[-0.9, -1.5], [-0.5, -1.3], [-0.6, -0.9], [-0.2, -0.6]], [[0.3, -2.2], [0.5, -1.8], [0.3, -1.6]], [[1.0, -1.0], [0.6, -0.8], [0.7, -0.4]]]) {
      g.beginPath();
      crack.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
    g.fillStyle = '#2a0a00';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(side * 0.36, -1.25, 0.2, 0.07, side * 0.3, 0, TAU);
      g.fill();
    }
    g.beginPath();
    g.ellipse(0, -0.82, 0.14, 0.2, 0, 0, TAU);
    g.fill();
    g.strokeStyle = shade(c, -0.5);
    g.lineWidth = 0.14;
    g.beginPath();
    g.moveTo(0, -2.26);
    g.quadraticCurveTo(0.05, -2.6, 0.3, -2.62);
    g.stroke();
  },
  hexer(g, c) {
    // A staff with a lit orb.
    g.strokeStyle = '#2b2018';
    g.lineWidth = 0.13;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(1.05, 0);
    g.lineTo(1.0, -2.3);
    g.stroke();
    const orb = g.createRadialGradient(1, -2.45, 0, 1, -2.45, 0.75);
    orb.addColorStop(0, '#eafff8');
    orb.addColorStop(0.3, '#59f0cf');
    orb.addColorStop(1, 'rgba(89,240,207,0)');
    g.fillStyle = orb;
    g.fillRect(0.2, -3.2, 1.6, 1.5);
    // The robe and its hood.
    g.beginPath();
    g.moveTo(0, -2.55);
    g.bezierCurveTo(0.95, -2.2, 0.85, -0.9, 1.0, 0);
    g.quadraticCurveTo(0.5, 0.2, 0, 0.05);
    g.quadraticCurveTo(-0.5, 0.2, -1.0, 0);
    g.bezierCurveTo(-0.85, -0.9, -0.95, -2.2, 0, -2.55);
    fillBody(g, c, -2.6, 0.2);
    sheen(g, 0.9, 2.4);
    g.fillStyle = 'rgba(4,14,18,0.92)';
    g.beginPath();
    g.ellipse(0, -1.6, 0.52, 0.6, 0, 0, TAU);
    g.fill();
    eye(g, -0.2, -1.6, 0.11, '#7dffe0');
    eye(g, 0.2, -1.6, 0.11, '#7dffe0');
    g.strokeStyle = 'rgba(160,255,230,0.7)';
    g.lineWidth = 0.06;
    g.beginPath();
    g.moveTo(-0.5, -0.7);
    g.lineTo(0, -0.45);
    g.lineTo(0.5, -0.7);
    g.moveTo(0, -0.45);
    g.lineTo(0, -0.1);
    g.stroke();
  },
  shade(g, c) {
    g.beginPath();
    g.moveTo(0, -2.5);
    g.bezierCurveTo(1.15, -2.4, 1.05, -1.1, 0.75, -0.6);
    g.bezierCurveTo(0.5, -0.2, 0.9, 0.1, 0.3, 0.2);
    g.bezierCurveTo(0.1, -0.2, -0.2, 0, -0.45, -0.3);
    g.bezierCurveTo(-0.7, -0.6, -1.15, -1.2, 0, -2.5);
    const mist = g.createLinearGradient(0, -2.5, 0, 0.2);
    mist.addColorStop(0, shade(c, 0.5));
    mist.addColorStop(0.6, c);
    mist.addColorStop(1, 'rgba(142,148,201,0)');
    g.fillStyle = mist;
    g.fill();
    g.fillStyle = 'rgba(10,12,40,0.9)';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(side * 0.33, -1.6, 0.2, 0.3, side * 0.2, 0, TAU);
      g.fill();
    }
    eye(g, -0.33, -1.55, 0.08, '#9ff');
    eye(g, 0.33, -1.55, 0.08, '#9ff');
    g.fillStyle = 'rgba(10,12,40,0.8)';
    g.beginPath();
    g.ellipse(0, -1.0, 0.16, 0.26, 0, 0, TAU);
    g.fill();
  },

  // Bosses.
  wall(g, c) {
    horn(g, -0.75, -2.0, -1, 0.95);
    horn(g, 0.75, -2.0, 1, 0.95);
    // A slab with battlements.
    g.beginPath();
    g.moveTo(-1.25, -0.1);
    g.lineTo(-1.2, -2.1);
    for (let i = 0; i < 5; i++) {
      const x = -1.2 + i * 0.48;
      g.lineTo(x, i % 2 ? -2.1 : -2.4);
      g.lineTo(x + 0.48, i % 2 ? -2.1 : -2.4);
    }
    g.lineTo(1.25, -0.1);
    g.quadraticCurveTo(0.6, 0.2, 0, 0.02);
    g.quadraticCurveTo(-0.6, 0.2, -1.25, -0.1);
    fillBody(g, c, -2.4, 0.2);
    sheen(g, 1.2, 2.3);
    g.strokeStyle = shade(c, -0.5);
    g.lineWidth = 0.05;
    for (const y of [-1.75, -1.3, -0.4]) {
      g.beginPath();
      g.moveTo(-1.2, y);
      g.lineTo(1.2, y);
      g.stroke();
    }
    glare(g, -1.55, 0.5, 0.17, '#ff8a5c');
    // A gate of a mouth, lit from inside.
    g.beginPath();
    g.moveTo(-0.6, -0.3);
    g.lineTo(-0.6, -0.85);
    g.quadraticCurveTo(0, -1.35, 0.6, -0.85);
    g.lineTo(0.6, -0.3);
    g.closePath();
    const maw = g.createLinearGradient(0, -1.2, 0, -0.3);
    maw.addColorStop(0, '#1a0626');
    maw.addColorStop(1, '#ff5ca8');
    g.fillStyle = maw;
    g.fill();
    g.fillStyle = '#f3ecd8';
    for (let i = 0; i < 5; i++) {
      const x = -0.5 + i * 0.25;
      g.beginPath();
      g.moveTo(x - 0.09, -0.3);
      g.lineTo(x, -0.58);
      g.lineTo(x + 0.09, -0.3);
      g.fill();
    }
    g.fillStyle = shade(c, 0.35);
    for (const [x, y] of [[-0.95, -0.95], [0.9, -1.1], [0.95, -0.6], [-0.9, -0.5]]) {
      g.beginPath();
      g.arc(x, y, 0.09, 0, TAU);
      g.fill();
    }
  },
  brood(g, c) {
    // Egg sacs around the hem.
    for (const [x, y, r] of [[-1.05, -0.5, 0.42], [1.05, -0.5, 0.42], [-0.6, -0.2, 0.36], [0.6, -0.2, 0.36], [0, -0.12, 0.34]]) {
      const sac = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
      sac.addColorStop(0, 'rgba(255,210,245,0.95)');
      sac.addColorStop(1, 'rgba(200,70,170,0.75)');
      g.fillStyle = sac;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(40,5,40,0.8)';
      g.beginPath();
      g.arc(x + r * 0.1, y + r * 0.1, r * 0.35, 0, TAU);
      g.fill();
    }
    g.fillStyle = shade(c, 0.2);
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(i * 0.3 - 0.12, -2.1);
      g.lineTo(i * 0.38, -2.75 + Math.abs(i) * 0.15);
      g.lineTo(i * 0.3 + 0.12, -2.1);
      g.fill();
    }
    g.beginPath();
    g.ellipse(0, -1.3, 1.15, 1.05, 0, 0, TAU);
    const skin = g.createRadialGradient(-0.35, -1.75, 0.1, 0, -1.3, 1.2);
    skin.addColorStop(0, shade(c, 0.4));
    skin.addColorStop(0.6, c);
    skin.addColorStop(1, shade(c, -0.6));
    g.fillStyle = skin;
    g.fill();
    for (const [x, y, r] of [[-0.5, -1.55, 0.2], [0.5, -1.55, 0.2], [0, -1.8, 0.15], [-0.25, -1.2, 0.11], [0.25, -1.2, 0.11]]) eye(g, x, y, r, '#ffd0f0');
    grin(g, -0.9, 0.5, 5);
  },
  sealed(g, c) {
    // Two halves of a shell, open, around a single bright eye.
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 0.12, -0.05);
      g.bezierCurveTo(side * 1.5, -0.2, side * 1.5, -2.4, side * 0.12, -2.55);
      g.bezierCurveTo(side * 0.75, -1.8, side * 0.75, -0.8, side * 0.12, -0.05);
      const paint = g.createLinearGradient(side * 0.2, 0, side * 1.3, 0);
      paint.addColorStop(0, shade(c, -0.5));
      paint.addColorStop(1, shade(c, 0.3));
      g.fillStyle = paint;
      g.fill();
      g.strokeStyle = shade(c, 0.55);
      g.lineWidth = 0.05;
      for (let i = 1; i <= 3; i++) {
        g.beginPath();
        g.moveTo(side * (0.15 + i * 0.1), -0.2);
        g.bezierCurveTo(side * (0.5 + i * 0.28), -0.5, side * (0.5 + i * 0.28), -2.1, side * (0.15 + i * 0.1), -2.4);
        g.stroke();
      }
    }
    const core = g.createRadialGradient(0, -1.3, 0, 0, -1.3, 0.8);
    core.addColorStop(0, '#fff');
    core.addColorStop(0.25, '#8fe9ff');
    core.addColorStop(1, 'rgba(60,160,220,0)');
    g.fillStyle = core;
    g.fillRect(-0.9, -2.2, 1.8, 1.8);
    g.fillStyle = '#06202e';
    g.beginPath();
    g.ellipse(0, -1.3, 0.13, 0.36, 0, 0, TAU);
    g.fill();
  },
  sealedShut(g, c) {
    g.beginPath();
    g.moveTo(0, -0.05);
    g.bezierCurveTo(1.6, -0.2, 1.6, -2.4, 0, -2.55);
    g.bezierCurveTo(-1.6, -2.4, -1.6, -0.2, 0, -0.05);
    const paint = g.createLinearGradient(-1.2, -2.4, 1.2, 0);
    paint.addColorStop(0, shade(c, 0.55));
    paint.addColorStop(0.5, c);
    paint.addColorStop(1, shade(c, -0.55));
    g.fillStyle = paint;
    g.fill();
    g.strokeStyle = 'rgba(225,250,255,0.75)';
    g.lineWidth = 0.06;
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(i * 0.06, -0.15);
      g.bezierCurveTo(i * 0.42, -0.5, i * 0.42, -2.1, i * 0.06, -2.45);
      g.stroke();
    }
    g.strokeStyle = '#eaffff';
    g.lineWidth = 0.1;
    g.beginPath();
    g.ellipse(0, -1.3, 1.28, 1.3, 0, 0, TAU);
    g.stroke();
  },
  undertow(g, c) {
    // Fins, a crest, and a long jaw.
    g.fillStyle = shade(c, -0.25);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 0.8, -1.4);
      g.quadraticCurveTo(side * 1.75, -2.1, side * 1.6, -0.9);
      g.quadraticCurveTo(side * 1.3, -1.1, side * 0.85, -0.8);
      g.fill();
    }
    g.fillStyle = '#ffd27a';
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.moveTo(-0.5 + i * 0.25 - 0.13, -2.15);
      g.lineTo(-0.5 + i * 0.25, -2.8 + Math.abs(i - 2) * 0.16);
      g.lineTo(-0.5 + i * 0.25 + 0.13, -2.15);
      g.fill();
    }
    g.beginPath();
    g.moveTo(0, -2.4);
    g.bezierCurveTo(1.2, -2.3, 1.15, -0.9, 0.7, -0.2);
    g.quadraticCurveTo(0, 0.25, -0.7, -0.2);
    g.bezierCurveTo(-1.15, -0.9, -1.2, -2.3, 0, -2.4);
    fillBody(g, c, -2.4, 0.2);
    sheen(g, 1.05, 2.3);
    g.fillStyle = shade(c, 0.45);
    g.beginPath();
    g.ellipse(0, -0.7, 0.62, 0.5, 0, 0, TAU);
    g.fill();
    glare(g, -1.5, 0.48, 0.18, '#fff06a');
    grin(g, -0.85, 0.55, 6);
    g.strokeStyle = shade(c, 0.5);
    g.lineWidth = 0.06;
    g.lineCap = 'round';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 0.5, -0.6);
      g.quadraticCurveTo(side * 1.3, -0.5, side * 1.4, 0.1);
      g.stroke();
    }
  },

  // The Watch.
  keeper(g) {
    // The lantern pole.
    g.strokeStyle = '#3b2a1c';
    g.lineWidth = 0.12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0.72, -0.2);
    g.lineTo(0.95, -2.45);
    g.stroke();
    // The cloak.
    g.beginPath();
    g.moveTo(0, -2.2);
    g.bezierCurveTo(0.8, -2.0, 0.75, -1.0, 0.95, -0.05);
    g.quadraticCurveTo(0.45, 0.14, 0, 0.02);
    g.quadraticCurveTo(-0.45, 0.14, -0.95, -0.05);
    g.bezierCurveTo(-0.75, -1.0, -0.8, -2.0, 0, -2.2);
    const cloak = g.createLinearGradient(-0.8, -2.2, 0.6, 0);
    cloak.addColorStop(0, '#2f8f96');
    cloak.addColorStop(0.5, '#1c5c6e');
    cloak.addColorStop(1, '#0c2a3c');
    g.fillStyle = cloak;
    g.fill();
    // Lantern light on the near side of the cloak.
    g.save();
    g.clip();
    const lit = g.createRadialGradient(0.95, -1.9, 0, 0.95, -1.9, 1.6);
    lit.addColorStop(0, 'rgba(255,220,130,0.7)');
    lit.addColorStop(1, 'rgba(255,220,130,0)');
    g.fillStyle = lit;
    g.fillRect(-1, -2.4, 2.2, 2.6);
    g.restore();
    // The hood's shadow and two small eyes.
    g.fillStyle = '#081a26';
    g.beginPath();
    g.ellipse(0.03, -1.52, 0.42, 0.46, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#ffe9a8';
    g.fillRect(-0.2, -1.56, 0.12, 0.13);
    g.fillRect(0.14, -1.56, 0.12, 0.13);
    // A gold scarf.
    g.fillStyle = '#f2b23e';
    g.beginPath();
    g.moveTo(-0.48, -1.1);
    g.quadraticCurveTo(0, -0.84, 0.5, -1.1);
    g.lineTo(0.48, -0.9);
    g.quadraticCurveTo(0, -0.64, -0.46, -0.9);
    g.fill();
    // The lantern.
    const glow = g.createRadialGradient(0.95, -2.55, 0, 0.95, -2.55, 0.85);
    glow.addColorStop(0, 'rgba(255,236,160,0.95)');
    glow.addColorStop(0.35, 'rgba(255,200,90,0.5)');
    glow.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = glow;
    g.fillRect(0.1, -3.4, 1.7, 1.7);
    g.fillStyle = '#3b2a1c';
    g.fillRect(0.76, -2.86, 0.38, 0.08);
    g.fillRect(0.76, -2.3, 0.38, 0.08);
    g.fillStyle = '#fff6c9';
    g.fillRect(0.82, -2.78, 0.26, 0.48);
  },
};

const cache = new Map();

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

/**
 * Forget every painted figure, so that each is painted again when next wanted. A browser can throw
 * away what is on a canvas it is not showing (iOS does, after a spell in the background, or when
 * it is short of memory), and the figure is then drawn as nothing at all.
 */
export function forgetSprites() {
  cache.clear();
}

/** A figure painted once: its picture, and the same picture whited out for the instant it is hurt. */
export function sprite(kind, color, size = 96) {
  const key = `${kind}:${size}:${color}`;
  if (cache.has(key)) return cache.get(key);
  const make = (flash) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    g.translate(size / 2, size * 0.86);
    g.scale(size * 0.27, size * 0.27);
    PAINT[kind](g, color);
    if (flash) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(0, 0, size, size);
    }
    return canvas;
  };
  const made = { image: make(false), flash: make(true), size, footX: size / 2, footY: size * 0.86, scale: size * 0.27 };
  cache.set(key, made);
  return made;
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
