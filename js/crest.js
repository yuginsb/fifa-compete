// Blasons originaux, dessinés à partir d'un simple numéro : même numéro, même blason partout.
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids.flat().filter(Boolean));
  return el;
}

// fond, second ton, emblème
const COLORS = [
  ['#17468f', '#0f3070', '#ffd447'], ['#b3202c', '#8a1420', '#ffffff'], ['#0f7a4a', '#0a5a36', '#ffe58a'],
  ['#4b2a86', '#371c68', '#f5b8e0'], ['#d9580d', '#b04306', '#fff3dc'], ['#1b1f2a', '#343b4e', '#ff6b5e'],
  ['#0b7f8c', '#075e69', '#ffffff'], ['#f0b400', '#d79a00', '#1c2431'], ['#b32a6e', '#8c1b53', '#ffe9a8'],
  ['#5aa5dc', '#3a86c0', '#0e2440'], ['#6b4226', '#4f2e18', '#ffcf7d'], ['#e9edf2', '#c3ccd8', '#b3202c'],
];
const SHAPES = [
  'M2 3h36v22c0 10-8 16-18 20C10 41 2 35 2 25z',
  'M20 1c6 4 12 5 18 5v17c0 11-8 18-18 22C10 41 2 34 2 23V6c6 0 12-1 18-5z',
  'M20 2a21 21 0 0 1 0 42a21 21 0 0 1 0-42z',
  'M4 2c5 3 11 3 16 0c5 3 11 3 16 0l3 9c-3 4-3 8-2 13c0 10-8 16-17 21C11 40 3 34 3 24c1-5 1-9-2-13z',
  'M20 1l18 9v25l-18 10L2 35V10z',
];
const PATTERNS = [
  [], ['M20 0h20v46H20z'], ['M8 0h6v46H8zM20 0h6v46h-6zM32 0h6v46h-6z'], ['M0 30L32 0h8v8L0 46z'],
  ['M0 10h40v7H0zM0 25h40v7H0z'], ['M20 0h20v23H20zM0 23h20v23H0z'], ['M0 46V30l20-14l20 14v16z'],
];
const EMBLEMS = [
  'M20 10l3.6 7.9l8.6 1l-6.4 5.9l1.7 8.5L20 29l-7.5 4.3l1.7-8.5l-6.4-5.9l8.6-1z', // étoile
  'M23 9L11 25h7l-3 12l14-17h-8z', // éclair
  'M9 30V16l6 5l5-9l5 9l6-5v14zM9 32h22v3H9z', // couronne
  'M20 9c1 6 9 8 9 17a9 9 0 0 1-18 0c0-4 2-6 4-9c1 3 2 4 3 4c1-4 0-8 2-12z', // flamme
  'M20 9l10 14l-10 14l-10-14z', // losange
  'M7 33l9-16l5 8l3-4l9 12z', // montagne
  'M20 11a11 11 0 1 0 9 17a9 9 0 1 1-9-17z', // lune
  'M12 12l4 6h8l4-6l3 12l-11 12l-11-12zM15 23l3 3v-3zM25 23l-3 3v-3z', // renard
  'M20 20L6 13c0 8 4 12 10 13l4 9l4-9c6-1 10-5 10-13z', // aigle
  'M20 10l9 6.5l-3.4 10.5H14.4L11 16.500zM13 30h14v3H13z', // ballon stylisé
  'M10 12h20v6a10 10 0 0 1-8 9.800V31h4v4H14v-4h4v-3.200A10 10 0 0 1 10 18z', // coupe
  'M8 18q6-7 12 0t12 0v6q-6 7-12 0t-12 0zM8 29q6-7 12 0t12 0v4q-6 7-12 0t-12 0z', // vagues
];
export const TROPHY = EMBLEMS[10];
const N = COLORS.length;
export const CREST_MAX = N * EMBLEMS.length * PATTERNS.length * SHAPES.length;

const parts = (n) => {
  const color = n % N, r = Math.floor(n / N), emblem = r % EMBLEMS.length, q = Math.floor(r / EMBLEMS.length);
  return { color, emblem, pattern: q % PATTERNS.length, shape: Math.floor(q / PATTERNS.length) % SHAPES.length };
};
const hash = (s) => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.codePointAt(0), 16777619); return (x >>> 0) % CREST_MAX; };

/** Choisit un blason dont les couleurs et l'emblème sont les moins portés par les autres joueurs. */
export function pickCrest(used, start = Math.floor(Math.random() * CREST_MAX)) {
  const taken = used.map(parts);
  let best = start, cost = Infinity;
  for (let i = 0; i < 400 && cost; i++) {
    const n = (start + i * 1009) % CREST_MAX, p = parts(n);
    const c = taken.reduce((s, t) => s + (t.color === p.color ? 3 : 0) + (t.emblem === p.emblem ? 2 : 0), 0);
    if (c < cost) { best = n; cost = c; }
  }
  return best;
}

/** Blason de chaque joueur. Ceux créés avant les blasons en reçoivent un, toujours le même. */
export function crests(players) {
  const map = new Map(players.filter((p) => Number.isInteger(p.crest)).map((p) => [p.id, p.crest]));
  players.forEach((p) => { if (!map.has(p.id)) map.set(p.id, pickCrest([...map.values()], hash(p.id))); });
  return map;
}

let clip = 0;
export function crest(n, size = 28) {
  const { color, emblem, pattern, shape } = parts(Math.abs(Math.trunc(n)) % CREST_MAX);
  const [a, b, c] = COLORS[color], id = `c${clip++}`;
  return svg('svg', { class: 'crest', viewBox: '0 0 40 46', width: size * 0.87, height: size, 'aria-hidden': 'true' },
    svg('clipPath', { id }, svg('path', { d: SHAPES[shape] })),
    svg('g', { 'clip-path': `url(#${id})` }, svg('path', { d: 'M0 0h40v46H0z', fill: a }), PATTERNS[pattern].map((d) => svg('path', { d, fill: b }))),
    svg('path', { d: EMBLEMS[emblem], fill: c }),
    svg('path', { d: SHAPES[shape], fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
}
