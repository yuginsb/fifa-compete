// Logique de la compète : fonctions pures, sans DOM ni réseau.

export const newTournament = () => ({
  version: 1, updatedAt: 0, name: 'Compète FIFA',
  settings: { groups: 2, heads: 2, qualifiers: 2, twoLegs: false, third: true, consoles: 1, start: '', duration: 15 },
  players: [], groups: [], matches: [], ko: null,
});

export const uid = () => Math.random().toString(36).slice(2, 9);
export const groupName = (i) => String.fromCharCode(65 + i);
export const played = (m) => m.sa != null && m.sb != null;

export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Répartit au hasard en n poules de tailles égales à un joueur près, têtes de poule d'abord, réparties à égalité. */
export function drawGroups(ids, n, heads = [], rnd) {
  const groups = Array.from({ length: n }, () => []);
  const top = ids.filter((id) => heads.includes(id)), rest = ids.filter((id) => !heads.includes(id));
  [...shuffle(top, rnd), ...shuffle(rest, rnd)].forEach((id, i) => groups[i % n].push(id));
  return groups;
}

/** Toutes les rencontres d'une poule, journée par journée (méthode du cercle). */
export function roundRobin(ids, twoLegs = false) {
  const t = ids.length % 2 ? [...ids, null] : [...ids];
  const n = t.length, rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const day = [];
    for (let i = 0; i < n / 2; i++) {
      const a = t[i], b = t[n - 1 - i];
      if (a != null && b != null) day.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(day);
    t.splice(1, 0, t.pop());
  }
  return twoLegs ? [...rounds, ...rounds.map((d) => d.map(([a, b]) => [b, a]))] : rounds;
}

export function buildMatches(groups, settings) {
  const perGroup = groups.map((g) => roundRobin(g, settings.twoLegs));
  const out = [];
  const max = Math.max(0, ...perGroup.map((r) => r.length));
  for (let r = 0; r < max; r++) perGroup.forEach((rounds, g) => (rounds[r] || []).forEach(([a, b]) =>
    out.push({ id: uid(), g, round: r + 1, a, b, sa: null, sb: null })));
  return schedule(out, settings.consoles);
}

/** Affecte créneau et console : jamais deux matchs en même temps pour un joueur, repos favorisé. */
export function schedule(matches, consoles) {
  const todo = matches.map((m) => ({ ...m })), done = [], last = new Map();
  for (let slot = 0; todo.length; slot++) {
    const busy = new Set();
    for (let c = 1; c <= Math.max(1, consoles); c++) {
      let best = -1, bestCost = Infinity;
      todo.forEach((m, i) => {
        if (busy.has(m.a) || busy.has(m.b)) return;
        const tired = [m.a, m.b].filter((p) => last.get(p) === slot - 1).length;
        const cost = m.round * 2 + tired * 3;
        if (cost < bestCost) { best = i; bestCost = cost; }
      });
      if (best < 0) break;
      const [m] = todo.splice(best, 1);
      Object.assign(m, { slot, console: c });
      [m.a, m.b].forEach((p) => { busy.add(p); last.set(p, slot); });
      done.push(m);
    }
  }
  return done;
}

function tally(ids, matches) {
  const row = new Map(ids.map((id) => [id, { id, j: 0, g: 0, n: 0, p: 0, bp: 0, bc: 0, diff: 0, pts: 0 }]));
  for (const m of matches) {
    const a = row.get(m.a), b = row.get(m.b);
    if (!played(m) || !a || !b) continue;
    for (const [x, f, c] of [[a, m.sa, m.sb], [b, m.sb, m.sa]]) {
      x.j++; x.bp += f; x.bc += c; x.diff = x.bp - x.bc;
      if (f > c) { x.g++; x.pts += 3; } else if (f === c) { x.n++; x.pts++; } else x.p++;
    }
  }
  return row;
}

/** Classement : points, différence, buts marqués, puis confrontations directes. */
export function standings(ids, matches) {
  const main = (x, y) => y.pts - x.pts || y.diff - x.diff || y.bp - x.bp;
  const rows = [...tally(ids, matches).values()].sort(main);
  const out = [];
  for (let i = 0; i < rows.length;) {
    let k = i + 1;
    while (k < rows.length && main(rows[i], rows[k]) === 0) k++;
    const tied = rows.slice(i, k);
    if (tied.length > 1) {
      const sub = tally(tied.map((r) => r.id), matches);
      tied.sort((x, y) => main(sub.get(x.id), sub.get(y.id)));
    }
    out.push(...tied);
    i = k;
  }
  return out;
}

/** Classement d'une poule du tournoi. À égalité parfaite (donc avant le premier match), les têtes de poule passent devant. */
export function groupStandings(t, g) {
  const head = (id) => (t.players.find((p) => p.id === id)?.head ? 0 : 1);
  return standings([...t.groups[g]].sort((a, b) => head(a) - head(b)), t.matches.filter((m) => m.g === g));
}

export function seedOrder(size) {
  let o = [1];
  while (o.length < size) o = o.flatMap((s) => [s, o.length * 2 + 1 - s]);
  return o;
}

export const qualifierCount = (t) => t.groups.reduce((n, g) => n + Math.min(g.length, t.settings.qualifiers), 0);

/** Construit le tableau final à partir des classements. Les mieux classés sont exemptés si besoin. */
export function buildKnockout(t) {
  const q = [];
  t.groups.forEach((_, g) => groupStandings(t, g)
    .slice(0, t.settings.qualifiers).forEach((r, rank) => q.push({ ...r, g, rank })));
  const avg = (r, k) => (r.j ? r[k] / r.j : 0);
  q.sort((x, y) => x.rank - y.rank || avg(y, 'pts') - avg(x, 'pts') || avg(y, 'diff') - avg(x, 'diff') || avg(y, 'bp') - avg(x, 'bp'));
  if (q.length < 2) return null;
  let size = 2;
  while (size < q.length) size *= 2;
  const order = seedOrder(size), pairs = [];
  for (let i = 0; i < size; i += 2) pairs.push([q[order[i] - 1], q[order[i + 1] - 1] || null]);
  // Évite qu'un premier tour oppose deux joueurs de la même poule.
  const clash = ([a, b]) => b && a.g === b.g;
  for (const p of pairs) {
    if (!clash(p)) continue;
    const s = pairs.find((o) => o !== p && o[1] && !clash([p[0], o[1]]) && !clash([o[0], p[1]]));
    if (s) [p[1], s[1]] = [s[1], p[1]];
  }
  const blank = () => ({ id: uid(), a: null, b: null, sa: null, sb: null, pa: null, pb: null });
  const rounds = [pairs.map(([a, b]) => ({ ...blank(), a: a.id, b: b ? b.id : null, bye: !b }))];
  while (rounds.at(-1).length > 1) rounds.push(Array.from({ length: rounds.at(-1).length / 2 }, blank));
  const ko = { rounds, third: t.settings.third && rounds.length > 1 ? blank() : null };
  scheduleKnockout(ko, t);
  return propagate(ko);
}

export function scheduleKnockout(ko, t) {
  let slot = Math.max(-1, ...t.matches.map((m) => m.slot)) + 1;
  const n = Math.max(1, t.settings.consoles);
  ko.rounds.forEach((round, r) => {
    if (r === ko.rounds.length - 1 && ko.third) { ko.third.slot = slot++; ko.third.console = 1; }
    const real = round.filter((m) => !m.bye);
    real.forEach((m, i) => { m.slot = slot + Math.floor(i / n); m.console = (i % n) + 1; });
    slot += Math.ceil(real.length / n);
  });
}

/** 'a', 'b' ou null si le match n'est pas tranché (égalité : tirs au but). */
export function winnerSide(m) {
  if (m.bye) return 'a';
  if (!m.a || !m.b || !played(m)) return null;
  if (m.sa !== m.sb) return m.sa > m.sb ? 'a' : 'b';
  if (m.pa == null || m.pb == null || m.pa === m.pb) return null;
  return m.pa > m.pb ? 'a' : 'b';
}
export const winner = (m) => { const s = winnerSide(m); return s && m[s]; };
export const loser = (m) => { const s = winnerSide(m); return s && !m.bye ? m[s === 'a' ? 'b' : 'a'] : null; };

/** Fait avancer les vainqueurs. Un match dont l'affiche change perd son score. */
export function propagate(ko) {
  const set = (m, a, b) => {
    if (m.a !== a || m.b !== b) Object.assign(m, { a, b, sa: null, sb: null, pa: null, pb: null });
  };
  for (let r = 1; r < ko.rounds.length; r++) ko.rounds[r].forEach((m, i) =>
    set(m, winner(ko.rounds[r - 1][2 * i]), winner(ko.rounds[r - 1][2 * i + 1])));
  if (ko.third) { const [x, y] = ko.rounds.at(-2); set(ko.third, loser(x), loser(y)); }
  return ko;
}

export const roundName = (ko, r) => {
  const n = ko.rounds[r].length;
  return { 1: 'Finale', 2: 'Demi-finales', 4: 'Quarts de finale' }[n] || `${n}es de finale`;
};

export const champion = (t) => (t.ko ? winner(t.ko.rounds.at(-1)[0]) : null);

/** Tous les matchs à jouer, poules et phase finale, dans l'ordre du programme. */
export function allMatches(t) {
  const list = t.matches.map((m) => ({ m, label: `Poule ${groupName(m.g)}`, ko: false }));
  if (t.ko) {
    t.ko.rounds.forEach((round, r) => round.forEach((m) => { if (!m.bye) list.push({ m, label: roundName(t.ko, r), ko: true }); }));
    if (t.ko.third) list.push({ m: t.ko.third, label: 'Petite finale', ko: true });
  }
  return list.sort((x, y) => x.m.slot - y.m.slot || x.m.console - y.m.console);
}

export const isDone = ({ m, ko }) => (ko ? !!winnerSide(m) : played(m));

export function slotTime(settings, slot) {
  if (!settings.start) return null;
  const d = new Date(settings.start);
  return isNaN(d) ? null : new Date(d.getTime() + slot * settings.duration * 60000);
}

/** Vérifie la forme d'un fichier de compète importé ou téléchargé. */
export function isTournament(x) {
  return !!x && x.version === 1 && typeof x.name === 'string' && !!x.settings &&
    [x.players, x.groups, x.matches].every(Array.isArray) && (x.ko === null || Array.isArray(x.ko?.rounds));
}
