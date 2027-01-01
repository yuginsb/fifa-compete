import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js?v=5';
import { rankHistory, form, totals } from '../js/stats.js?v=5';
import { crests, pickCrest, CREST_MAX } from '../js/crest.js?v=5';
import { demoTournament } from '../js/demo.js?v=5';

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
