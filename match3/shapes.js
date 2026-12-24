// SVG art. Each colour has its own silhouette so the board reads without colour vision.

export const PALETTE = [
  { name: 'Pebble', light: '#ff9bb0', base: '#ff3d66', dark: '#a80f38' }, // circle
  { name: 'Block', light: '#9fd8ff', base: '#2f9bff', dark: '#0b55ad' }, // rounded square
  { name: 'Peak', light: '#b6ffc9', base: '#2fd66a', dark: '#0d7a3a' }, // triangle
  { name: 'Gem', light: '#e2bcff', base: '#a855f7', dark: '#5b1aa6' }, // diamond
  { name: 'Spark', light: '#fff3a8', base: '#ffc921', dark: '#b36b00' }, // star
  { name: 'Comb', light: '#ffc2ec', base: '#ff4fc3', dark: '#a3126f' }, // hexagon
];

const SHAPES = [
  { tag: 'circle', geometry: 'cx="50" cy="50" r="36"' },
  { tag: 'rect', geometry: 'x="17" y="17" width="66" height="66" rx="14"' },
  { tag: 'polygon', geometry: 'points="50,17 85,79 15,79"' },
  { tag: 'polygon', geometry: 'points="50,11 87,50 50,89 13,50"' },
  { tag: 'polygon', geometry: 'points="50,12 61,37 88,40 68,58 74,85 50,71 26,85 32,58 12,40 39,37"' },
  { tag: 'polygon', geometry: 'points="28,14 72,14 93,50 72,86 28,86 7,50"' },
];

function body(colour) {
  const { tag, geometry } = SHAPES[colour];
  const c = PALETTE[colour];
  return (
    `<${tag} ${geometry} fill="${c.dark}" stroke="${c.dark}" stroke-width="16" stroke-linejoin="round" transform="translate(0 3)"/>` +
    `<${tag} ${geometry} fill="url(#fill${colour})" stroke="url(#fill${colour})" stroke-width="10" stroke-linejoin="round"/>`
  );
}

const GLOSS = '<ellipse cx="41" cy="35" rx="16" ry="9" fill="#fff" opacity=".45" transform="rotate(-28 41 35)"/>';

const ARROWS =
  '<path d="M22 50H78M32 38L19 50L32 62M68 38L81 50L68 62" fill="none" stroke="#1b1040" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" opacity=".45"/>' +
  '<path d="M22 50H78M32 38L19 50L32 62M68 38L81 50L68 62" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>';

const MARKS = {
  lineH: `<g>${ARROWS}</g>`,
  lineV: `<g transform="rotate(90 50 50)">${ARROWS}</g>`,
  burst:
    '<circle cx="50" cy="52" r="21" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="9 7.5"/>' +
    '<circle cx="50" cy="52" r="9" fill="#fff"/>',
};

function prismArt() {
  const point = (i) => {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    return `${(50 + 38 * Math.cos(angle)).toFixed(1)} ${(50 + 38 * Math.sin(angle)).toFixed(1)}`;
  };
  const wedges = PALETTE.map(
    (c, i) => `<path d="M50 50L${point(i)}A38 38 0 0 1 ${point(i + 1)}Z" fill="${c.base}"/>`,
  ).join('');
  return (
    '<circle cx="50" cy="52" r="43" fill="#fff" opacity=".9"/>' +
    `<g class="spin">${wedges}</g>` +
    '<path d="M50 26L56 44L74 50L56 56L50 74L44 56L26 50L44 44Z" fill="#fff"/>'
  );
}

export function pieceSvg(colour, special) {
  if (special === 'prism') return `<svg viewBox="0 0 100 100">${prismArt()}</svg>`;
  return `<svg viewBox="0 0 100 100">${body(colour)}${GLOSS}${special ? MARKS[special] : ''}</svg>`;
}

/** Gradients shared by every piece; added to the document once. */
export function installDefs() {
  const stops = PALETTE.map(
    (c, i) =>
      `<linearGradient id="fill${i}" x1="0" y1="0" x2=".35" y2="1">` +
      `<stop offset="0" stop-color="${c.light}"/><stop offset=".5" stop-color="${c.base}"/>` +
      `<stop offset="1" stop-color="${c.dark}"/></linearGradient>`,
  ).join('');
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${stops}</defs></svg>`,
  );
}
