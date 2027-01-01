import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js?v=9';
import { rankHistory, moves, fate, form, totals } from '../js/stats.js?v=9';
import { crests, pickCrest, CREST_MAX } from '../js/crest.js?v=9';
import { demoTournament } from '../js/demo.js?v=9';

test('historique des rangs cohérent avec le classement', () => {
  const t = demoTournament();
  t.groups.forEach((ids, g) => {
    const { days, ranks } = rankHistory(t, g);
    assert.equal(days, 4);
    for (let d = 0; d < days; d++) assert.deepEqual([...ranks.values()].map((r) => r[d]).sort((a, b) => a - b), ids.map((_, i) => i + 1));
    E.groupStandings(t, g).forEach((r, i) => assert.equal(ranks.get(r.id).at(-1), i + 1));
  });
  assert.equal(rankHistory({ ...t, matches: t.matches.map((m) => ({ ...m, sa: null })) }, 0).days, 0);
});

test('totaux : buts marqués et encaissés s’équilibrent', () => {
  const t = demoTournament(), s = totals(t), sum = (k) => s.rows.reduce((n, r) => n + r[k], 0);
  assert.equal(sum('bp'), s.goals); assert.equal(sum('bc'), s.goals);
  assert.equal(sum('j'), 2 * s.matches);
  t.players.forEach((p) => assert.equal(form(t, p.id).length, 4));
});

test('blasons : stables, et couleurs différentes jusqu’à 12 joueurs', () => {
  const players = Array.from({ length: 12 }, (_, i) => ({ id: `x${i}` }));
  const a = crests(players);
  assert.deepEqual([...a], [...crests(players)]);
  assert.equal(new Set([...a.values()].map((n) => n % 12)).size, 12);
  assert.ok([...crests(Array.from({ length: 40 }, (_, i) => ({ id: `y${i}` }))).values()].every((n) => n >= 0 && n < CREST_MAX));
  assert.ok(Number.isInteger(pickCrest([])));
});

test('places gagnées et perdues : la somme est nulle, rien avant la deuxième journée', () => {
  const t = demoTournament();
  assert.equal([...moves(t, 0).values()].reduce((a, b) => a + b, 0), 0);
  const one = { ...t, matches: t.matches.map((m) => (m.round > 1 ? { ...m, sa: null, sb: null } : m)) };
  assert.ok([...moves(one, 0).values()].every((x) => x === null));
});

test('qualifié ou éliminé : jamais démenti par la suite des matchs', () => {
  for (let k = 0; k < 300; k++) {
    const t = demoTournament(); 
    t.matches.forEach((m) => { const on = Math.random() < 0.75; m.sa = on ? Math.floor(Math.random() * 4) : null; m.sb = on ? Math.floor(Math.random() * 4) : null; });
    const before = fate(t, 0);
    t.matches.forEach((m) => { if (m.sa == null) { m.sa = Math.floor(Math.random() * 6); m.sb = Math.floor(Math.random() * 6); } });
    const end = fate(t, 0);
    assert.equal([...end.values()].filter((x) => x === 'in').length, t.settings.qualifiers);
    before.forEach((v, id) => { if (v) assert.equal(end.get(id), v); });
  }
});

test('exemple de phase finale : huit qualifiés, quarts joués, pas encore de vainqueur', () => {
  const t = demoTournament(2);
  assert.equal(t.ko.rounds[0].length, 4);
  assert.ok(t.ko.rounds[0].every((m) => E.winner(m)));
  assert.ok(t.ko.rounds[2][0].a && !t.ko.rounds[2][0].b);
  assert.equal(E.champion(t), null);
});
