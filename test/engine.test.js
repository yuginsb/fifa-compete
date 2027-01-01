import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js?v=5';

const ids = (n) => Array.from({ length: n }, (_, i) => `p${i}`);
const make = (n, groups, over = {}) => {
  const t = E.newTournament();
  t.players = ids(n).map((id) => ({ id, name: id, team: '' }));
  Object.assign(t.settings, { groups }, over);
  t.groups = E.drawGroups(ids(n), groups);
  t.matches = E.buildMatches(t.groups, t.settings);
  return t;
};

test('chaque paire se rencontre exactement une fois, ou deux en aller-retour', () => {
  for (let n = 2; n <= 9; n++) for (const two of [false, true]) {
    const seen = {};
    E.roundRobin(ids(n), two).flat().forEach((p) => { const k = [...p].sort().join(); seen[k] = (seen[k] || 0) + 1; });
    assert.equal(Object.keys(seen).length, n * (n - 1) / 2);
    assert.ok(Object.values(seen).every((v) => v === (two ? 2 : 1)));
  }
});

test('poules équilibrées et programme sans conflit', () => {
  for (const [n, g, c] of [[4, 1, 1], [7, 2, 2], [8, 2, 3], [16, 4, 4], [13, 3, 2]]) {
    const t = make(n, g, { consoles: c });
    const sizes = t.groups.map((x) => x.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    const slots = {};
    t.matches.forEach((m) => (slots[m.slot] ||= []).push(m));
    Object.values(slots).forEach((ms) => {
      assert.ok(ms.length <= c);
      const p = ms.flatMap((m) => [m.a, m.b]);
      assert.equal(new Set(p).size, p.length);
      assert.equal(new Set(ms.map((m) => m.console)).size, ms.length);
    });
  }
});

test('classement : points puis différence puis confrontation directe', () => {
  const m = (a, b, sa, sb) => ({ a, b, sa, sb });
  assert.deepEqual(E.standings(['x', 'y', 'z'], [m('x', 'y', 1, 0), m('y', 'z', 5, 0), m('x', 'z', 0, 0)]).map((r) => r.id), ['x', 'y', 'z']);
  // a et b : mêmes points, différence et buts ; b a battu a.
  const r = E.standings(['a', 'b', 'c', 'd'], [m('a', 'b', 0, 1), m('a', 'c', 2, 0), m('b', 'd', 1, 1), m('a', 'd', 0, 0), m('b', 'c', 0, 0)]);
  assert.equal(r[0].id, 'b');
  const z = E.standings(['a', 'b'], [m('a', 'b', null, 2)]);
  assert.equal(z[0].j, 0);
});

test('tableau final : tailles, exemptions et poules croisées', () => {
  for (const [n, g, q] of [[4, 2, 1], [8, 2, 2], [9, 3, 2], [16, 4, 2], [12, 3, 1], [20, 4, 3], [5, 1, 4]]) {
    const t = make(n, g, { qualifiers: q });
    t.matches.forEach((m, i) => { m.sa = i % 4; m.sb = (i * 7) % 5; });
    const ko = E.buildKnockout(t);
    const first = ko.rounds[0];
    const inn = first.flatMap((m) => [m.a, m.b]).filter(Boolean);
    assert.equal(inn.length, E.qualifierCount(t));
    assert.equal(new Set(inn).size, inn.length);
    assert.equal(ko.rounds.at(-1).length, 1);
    const g0 = (id) => t.groups.findIndex((x) => x.includes(id));
    if (g > 1) first.filter((m) => !m.bye).forEach((m) => assert.notEqual(g0(m.a), g0(m.b), `${n}/${g}/${q}`));
    // Jouer jusqu'au bout désigne un champion.
    t.ko = ko;
    for (const round of ko.rounds) { round.forEach((m) => { if (!m.bye) { m.sa = 2; m.sb = 2; m.pa = 5; m.pb = 4; } }); E.propagate(ko); }
    assert.ok(E.champion(t));
    const s = E.allMatches(t).map((x) => `${x.m.slot}/${x.m.console}`);
    assert.equal(new Set(s).size, s.length);
  }
});

test('corriger un score efface la suite du tableau', () => {
  const t = make(8, 2);
  t.matches.forEach((m) => { m.sa = 1; m.sb = 0; });
  t.ko = E.buildKnockout(t);
  const [s1, s2] = t.ko.rounds[0];
  Object.assign(s1, { sa: 1, sb: 0 }); Object.assign(s2, { sa: 1, sb: 0 });
  E.propagate(t.ko);
  Object.assign(t.ko.rounds[1][0], { sa: 3, sb: 0 });
  s1.sb = 2; E.propagate(t.ko);
  assert.equal(t.ko.rounds[1][0].a, s1.b);
  assert.equal(t.ko.rounds[1][0].sa, null);
  assert.equal(E.champion(t), null);
});

test('têtes de poule réparties à égalité, tailles toujours équilibrées', () => {
  for (const [n, g, k] of [[8, 2, 2], [13, 4, 4], [9, 3, 2], [10, 2, 4], [16, 4, 8], [7, 3, 6], [6, 3, 0]]) for (let i = 0; i < 50; i++) {
    const heads = ids(n).slice(n - k), groups = E.drawGroups(ids(n), g, heads);
    const per = groups.map((x) => x.filter((id) => heads.includes(id)).length), sizes = groups.map((x) => x.length);
    assert.ok(Math.max(...per) - Math.min(...per) <= 1);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.deepEqual(groups.flat().sort(), ids(n).sort());
  }
});

test('têtes de poule en haut avant les matchs, puis les résultats priment', () => {
  const t = make(8, 2);
  const heads = t.groups.flatMap((g) => g.slice(-2)); // volontairement en fin de poule
  t.players.forEach((p) => { p.head = heads.includes(p.id); });
  const top = (g) => E.groupStandings(t, g).slice(0, 2).map((r) => r.id);
  [0, 1].forEach((g) => assert.ok(top(g).every((id) => heads.includes(id))));
  t.matches.forEach((m) => { const a = heads.includes(m.a), b = heads.includes(m.b); m.sa = a && !b ? 0 : 1; m.sb = b && !a ? 0 : 1; });
  [0, 1].forEach((g) => assert.ok(top(g).every((id) => !heads.includes(id))));
  const q = E.buildKnockout(t).rounds[0].flatMap((m) => [m.a, m.b]);
  assert.deepEqual(q.sort(), [...top(0), ...top(1)].sort());
});
