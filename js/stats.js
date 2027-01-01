// Chiffres et séries pour les graphiques : fonctions pures.
import { groupStandings, played, winnerSide } from './engine.js?v=6';

/** Rang de chaque joueur d'une poule après chaque journée commencée. */
export function rankHistory(t, g) {
  const ms = t.matches.filter((m) => m.g === g);
  const last = Math.max(0, ...ms.filter(played).map((m) => m.round));
  const ranks = new Map(t.groups[g].map((id) => [id, []]));
  for (let r = 1; r <= last; r++) groupStandings({ ...t, matches: ms.filter((m) => m.round <= r) }, g).forEach((row, i) => ranks.get(row.id).push(i + 1));
  return { days: last, ranks };
}

/** Places gagnées (positif) ou perdues (négatif) depuis la journée précédente. Null avant la deuxième journée. */
export function moves(t, g) {
  const { days, ranks } = rankHistory(t, g);
  return new Map([...ranks].map(([id, r]) => [id, days > 1 ? r.at(-2) - r.at(-1) : null]));
}

/** 'in' si la qualification est certaine, 'out' si elle est impossible, sinon null. Une égalité de points reste indécise. */
export function fate(t, g) {
  const ms = t.matches.filter((m) => m.g === g), rows = groupStandings(t, g), q = t.settings.qualifiers;
  const left = (id) => ms.filter((m) => !played(m) && (m.a === id || m.b === id)).length;
  const over = ms.length > 0 && ms.every(played);
  return new Map(rows.map((r, i) => {
    if (over) return [r.id, i < q ? 'in' : 'out'];
    const others = rows.filter((o) => o !== r), best = r.pts + 3 * left(r.id);
    if (others.filter((o) => o.pts + 3 * left(o.id) >= r.pts).length < q) return [r.id, 'in'];
    return [r.id, others.filter((o) => o.pts > best).length >= q ? 'out' : null];
  }));
}

/** Cinq derniers résultats de poule, du plus ancien au plus récent : V, N ou D. */
export const form = (t, id) => t.matches.filter((m) => played(m) && (m.a === id || m.b === id)).sort((x, y) => x.slot - y.slot).slice(-5)
  .map((m) => { const d = (m.sa - m.sb) * (m.a === id ? 1 : -1); return d > 0 ? 'V' : d < 0 ? 'D' : 'N'; });

const everyMatch = (t) => [...t.matches, ...(t.ko ? [...t.ko.rounds.flat(), t.ko.third].filter(Boolean) : [])]
  .filter((m) => m.a && m.b && played(m));

export function totals(t) {
  const ms = everyMatch(t);
  const rows = t.players.map((p) => ({ id: p.id, j: 0, bp: 0, bc: 0, v: 0 }));
  const by = new Map(rows.map((r) => [r.id, r]));
  let goals = 0, big = null;
  for (const m of ms) {
    goals += m.sa + m.sb;
    const gap = Math.abs(m.sa - m.sb);
    if (gap && (!big || gap > big.gap)) big = { gap, m };
    const w = 'pa' in m ? winnerSide(m) : m.sa === m.sb ? null : m.sa > m.sb ? 'a' : 'b';
    for (const [s, f, c] of [['a', m.sa, m.sb], ['b', m.sb, m.sa]]) {
      const r = by.get(m[s]); if (!r) continue;
      r.j++; r.bp += f; r.bc += c; if (w === s) r.v++;
    }
  }
  const active = rows.filter((r) => r.j);
  const top = (f) => [...active].sort(f)[0] || null;
  return {
    matches: ms.length, goals, big: big?.m || null,
    attack: top((x, y) => y.bp / y.j - x.bp / x.j || y.bp - x.bp), defence: top((x, y) => x.bc / x.j - y.bc / y.j || y.j - x.j),
    rows: active.sort((x, y) => y.bp - x.bp || x.bc - y.bc),
  };
}
