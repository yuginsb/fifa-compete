// Compète d'exemple, affichée avec ?demo=1. Rien n'est enregistré ni publié.
import * as E from './engine.js?v=9';
import { pickCrest } from './crest.js?v=9';

/** Étape 1 : poules en cours. Étape 2 : phase finale en cours. */
export function demoTournament(stage = 1) {
  let s = 20270109;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const t = E.newTournament();
  t.name = 'Coupe d’exemple';
  const names = ['Karim', 'Inès', 'Léo', 'Sofia', 'Noah', 'Jade', 'Malik', 'Zoé', 'Sam', 'Awa', 'Hugo', 'Lina', 'Yanis', 'Emma', 'Tom', 'Aya'].slice(0, stage === 2 ? 16 : 12);
  const groups = stage === 2 ? 4 : 2;
  Object.assign(t.settings, { groups, consoles: 2, start: '2027-01-09T14:00' });
  const used = [];
  t.players = names.map((name, i) => {
    const crest = pickCrest(used, Math.floor(rnd() * 5000)); used.push(crest);
    return { id: `d${i}`, name, team: '', head: i < groups * 2, crest };
  });
  t.groups = E.drawGroups(t.players.map((p) => p.id), groups, t.players.filter((p) => p.head).map((p) => p.id), rnd);
  t.matches = E.buildMatches(t.groups, t.settings);
  const goals = (id) => Math.floor(rnd() * 3.4 + rnd() * (t.players.find((p) => p.id === id).head ? 2.2 : 1.3));
  t.matches.forEach((m) => { if (stage === 2 || m.round < 5) { m.sa = goals(m.a); m.sb = goals(m.b); } });
  if (stage === 2) {
    t.ko = E.buildKnockout(t);
    const play = (m) => { m.sa = goals(m.a); m.sb = goals(m.b); if (m.sa === m.sb) { m.pa = 4; m.pb = 5; } E.propagate(t.ko); };
    t.ko.rounds[0].forEach(play);
    play(t.ko.rounds[1][0]);
  }
  return t;
}
