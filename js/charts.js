// Graphiques en SVG et HTML, redessinés à la largeur disponible.
import { svg, crest, TROPHY } from './crest.js?v=9';

const painters = new WeakMap();
const watcher = new ResizeObserver((list) => list.forEach(({ target }) => {
  const w = Math.floor(target.clientWidth), p = painters.get(target);
  if (p && w && p.w !== w) { p.w = w; target.replaceChildren(p.draw(w)); p.after?.(target); }
}));
function responsive(draw, after) {
  const el = document.createElement('div');
  el.className = 'chart';
  painters.set(el, { draw, after, w: 0 });
  watcher.observe(el);
  return el;
}

// ---------- infobulle ----------
const tip = document.createElement('div');
tip.id = 'tip'; tip.hidden = true;
document.body.append(tip);
export const hideTip = () => { tip.hidden = true; };
function showTip(x, y, title, rows) {
  const line = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
  tip.replaceChildren(line('t', title), ...rows.map(([value, name, key]) => {
    const r = document.createElement('div'), k = document.createElement('i');
    if (key) k.style.background = `var(${key})`;
    r.append(k, line('v', value), line('k', name));
    return r;
  }));
  tip.hidden = false;
  const { width, height } = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, x + 14))}px`;
  tip.style.top = `${y - height - 12 < 8 ? y + 18 : y - height - 12}px`;
}
addEventListener('scroll', hideTip, { passive: true });

const seriesVar = (i, n) => (n > 8 ? '--soft' : `--s${i + 1}`);

/** Évolution du classement d'une poule : une ligne par joueur, le rang 1 en haut. */
export function rankChart({ days, ranks, qualifiers, label, players }) {
  const ids = [...ranks.keys()], n = ids.length;
  const order = [...ids].sort((a, b) => ranks.get(a).at(-1) - ranks.get(b).at(-1));
  return responsive((w) => {
    const row = 32, L = 24, R = Math.min(132, w * 0.36), T = 24, H = T + row * n + 4;
    const x = (d) => (days === 1 ? w - R - 14 : L + 12 + (d * (w - R - L - 26)) / (days - 1));
    const y = (r) => T + row * (r - 0.5);
    const root = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, role: 'img', tabindex: 0, 'aria-label': label });
    root.append(svg('rect', { x: 0, y: T, width: w, height: row * Math.min(qualifiers, n), rx: 4, class: 'zone' }));
    for (let r = 1; r <= n; r++) root.append(svg('line', { x1: L, x2: w - R, y1: y(r), y2: y(r), class: 'grid' }), text(8, y(r) + 4, r, 'ax'));
    for (let d = 0; d < days; d++) root.append(text(x(d), 14, `J${d + 1}`, 'ax', 'middle'));
    const hair = svg('line', { y1: T, y2: H - 4, class: 'hair', visibility: 'hidden' });
    root.append(hair);
    ids.forEach((id, i) => {
      const color = `var(${seriesVar(i, n)})`, pts = ranks.get(id);
      let d = `M${x(0)} ${y(pts[0])}`;
      for (let k = 1; k < pts.length; k++) { const m = (x(k) - x(k - 1)) / 2; d += `C${x(k - 1) + m} ${y(pts[k - 1])} ${x(k) - m} ${y(pts[k])} ${x(k)} ${y(pts[k])}`; }
      const g = svg('g', { class: 'serie' });
      const p = svg('path', { d, fill: 'none', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      p.style.stroke = color; g.append(p);
      pts.forEach((r, k) => { const c = svg('circle', { cx: x(k), cy: y(r), r: 5, class: 'dot' }); c.style.fill = color; g.append(c); });
      const badge = crest(players.get(id).crest, 22);
      badge.setAttribute('x', w - R + 2); badge.setAttribute('y', y(pts.at(-1)) - 11);
      const t = text(w - R + 27, y(pts.at(-1)) + 4, players.get(id).name, 'nm');
      t.dataset.max = R - 29;
      g.append(badge, t); root.append(g);
    });
    let at = -1;
    const show = (d, cx, cy) => {
      at = d; hair.setAttribute('x1', x(d)); hair.setAttribute('x2', x(d)); hair.setAttribute('visibility', 'visible');
      const rows = [...order].sort((a, b) => ranks.get(a)[d] - ranks.get(b)[d]);
      showTip(cx, cy, `Journée ${d + 1}`, rows.map((id) => [String(ranks.get(id)[d]), players.get(id).name, seriesVar(ids.indexOf(id), n)]));
    };
    const hide = () => { hair.setAttribute('visibility', 'hidden'); hideTip(); };
    root.addEventListener('pointermove', (e) => {
      const px = e.clientX - root.getBoundingClientRect().left;
      let d = 0; for (let k = 1; k < days; k++) if (Math.abs(x(k) - px) < Math.abs(x(d) - px)) d = k;
      show(d, e.clientX, e.clientY);
    });
    root.addEventListener('pointerleave', hide); root.addEventListener('blur', hide);
    const key = (d) => { const b = root.getBoundingClientRect(); show(d, b.left + x(d), b.top + T); };
    root.addEventListener('focus', () => { if (root.matches(':focus-visible')) key(days - 1); });
    root.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: at - 1, ArrowRight: at + 1 }[e.key];
      if (d >= 0 && d < days) { e.preventDefault(); key(d); }
    });
    return root;
  }, fitNames);
}
function text(x, y, value, cls, anchor) {
  const t = svg('text', { x, y, class: cls, 'text-anchor': anchor });
  t.textContent = value; return t;
}
function fitNames(el) {
  el.querySelectorAll('text[data-max]').forEach((t) => {
    const full = t.textContent; let n = full.length;
    while (n > 1 && t.getComputedTextLength() > Number(t.dataset.max)) t.textContent = `${full.slice(0, --n).trimEnd()}…`;
  });
}

/**
 * Tableau final en miroir : les deux moitiés avancent vers la finale, au centre.
 * ko null : cases vides pour le nombre de tours donné. info(m, r) renvoie [titre, lignes] pour l'infobulle.
 */
export function mirrorBracket({ ko, depth, players, title, sub, label, info, winnerSide }) {
  const R = ko ? ko.rounds.length : depth, cols = 2 * R + 1;
  return responsive((avail) => {
    const pitch = Math.min(124, Math.max(46, avail / cols)), w = Math.max(avail, pitch * cols);
    const box = Math.min(60, pitch * 0.76), cup = Math.min(box * 1.45, pitch * 1.06), leaves = 2 ** (R - 1);
    const top = 86, area = Math.max(leaves * (box + 34), cup + 90), H = top + area + 14;
    const off = (w - pitch * cols) / 2, cx = w / 2, cy = top + area / 2;
    const X = (r, right) => (right ? w - off - pitch * (r + 0.5) : off + pitch * (r + 0.5));
    const Y = (r, k) => top + (area / 2 ** (R - 1 - r)) * (k + 0.5);
    const root = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, role: 'img', 'aria-label': label });
    const lines = svg('g', { class: 'bl' }), won = svg('g', { class: 'bl won' }), boxes = svg('g');
    const head = text(cx, 34, title, 'bt', 'middle'); head.dataset.max = avail - 24;
    root.append(head, text(cx, 58, sub, 'bs', 'middle'), lines, won, boxes);
    const place = (x, y, size, id, cls, score, win, tipData, dir = 1) => {
      const g = svg('g', { class: `bx ${cls}` });
      g.append(svg('rect', { x: x - size / 2, y: y - size / 2, width: size, height: size, rx: 3 }));
      const p = id && players.get(id);
      if (p) {
        const c = crest(p.crest, size * 0.76);
        c.setAttribute('x', x - (size * 0.76 * 0.87) / 2); c.setAttribute('y', y - size * 0.38);
        const t = text(x, cls === 'champ' ? y - size / 2 - 12 : y + size / 2 + 15, p.name, 'bn', 'middle'); t.dataset.max = cls === 'champ' ? pitch * 1.6 : pitch - 5;
        g.append(c, t);
      }
      if (score != null) {
        const q = Math.max(8, size * 0.19), bx = x + (dir * size) / 2, by = y - size / 2;
        const s = text(bx, by + q * 0.5, score, 'bq', 'middle'); s.style.fontSize = `${q * 1.45}px`;
        g.append(svg('circle', { cx: bx, cy: by, r: q, class: win ? 'qw' : 'ql' }), s);
      }
      if (tipData) {
        g.addEventListener('pointermove', (e) => showTip(e.clientX, e.clientY, ...tipData));
        g.addEventListener('pointerleave', hideTip);
      }
      boxes.append(g);
    };
    for (let r = 0; r < R; r++) {
      const count = 2 ** (R - 1 - r), last = r === R - 1;
      for (let i = 0; i < count; i++) {
        const m = ko?.rounds[r][i], w1 = m && winnerSide(m);
        if (m?.bye) continue;
        ['a', 'b'].forEach((s, j) => {
          const right = last ? j === 1 : i >= count / 2;
          const k = last ? 0 : 2 * (right ? i - count / 2 : i) + j;
          const x = X(r, right), y = Y(r, k), dir = right ? -1 : 1;
          const nx = last ? cx : X(r + 1, right), ny = last ? cy : Y(r + 1, k >> 1), half = (last ? cup : box) / 2;
          const mid = (x + nx) / 2;
          (w1 === s ? won : lines).append(svg('path', { d: `M${x + (dir * box) / 2} ${y}H${last ? nx - dir * half : mid}${last ? '' : `V${ny}H${nx - dir * half}`}` }));
          place(x, y, box, m?.[s], w1 && w1 !== s ? 'out' : '', m?.[`s${s}`], w1 === s, m && m.a && m.b && info(m, r), dir);
        });
      }
    }
    const final = ko?.rounds[R - 1][0], side = final && winnerSide(final), champ = side && final[side];
    place(cx, cy, cup, champ, 'champ');
    if (!champ) {
      const k = (cup * 0.62) / 46;
      boxes.append(svg('path', { d: TROPHY, class: 'cup', transform: `translate(${cx - 20 * k} ${cy - 23 * k}) scale(${k})` }));
    }
    return root;
  }, fitNames);
}

/** Buts encaissés à gauche, marqués à droite, sur la même échelle. */
export function goalsChart(rows, players) {
  const el = document.createElement('div'), max = Math.max(1, ...rows.flatMap((r) => [r.bp, r.bc]));
  el.className = 'goals';
  const div = (cls, ...kids) => { const d = document.createElement('div'); d.className = cls; d.append(...kids); return d; };
  for (const r of rows) {
    const p = players.get(r.id);
    const side = (v, cls) => { const b = div(`bar-${cls}`); b.style.width = `${(v / max) * 100}%`; const s = document.createElement('span'); s.textContent = v; return div(`half ${cls}`, div('track', b, s)); };
    const nm = div('who', crest(p.crest, 26), document.createTextNode(p.name));
    const line = div('gl', side(r.bc, 'against'), nm, side(r.bp, 'for'));
    line.tabIndex = 0;
    const avg = (v) => (v / r.j).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    line.setAttribute('aria-label', `${p.name} : ${r.bp} buts marqués, ${r.bc} encaissés en ${r.j} matchs`);
    const show = (x, y) => showTip(x, y, `${p.name}, ${r.j} match${r.j > 1 ? 's' : ''}`, [[String(r.bp), `marqués (${avg(r.bp)} par match)`, '--s1'], [String(r.bc), `encaissés (${avg(r.bc)} par match)`, '--s2']]);
    line.addEventListener('pointermove', (e) => show(e.clientX, e.clientY));
    line.addEventListener('focus', () => { if (line.matches(':focus-visible')) { const b = line.getBoundingClientRect(); show(b.left + b.width / 2, b.top); } });
    line.addEventListener('pointerleave', hideTip); line.addEventListener('blur', hideTip);
    el.append(line);
  }
  return el;
}
