// Compète d'exemple, affichée avec ?demo=1. Rien n'est enregistré ni publié.
import * as E from './engine.js?v=6';
import { pickCrest } from './crest.js?v=6';

export function demoTournament() {
  let s = 20270109;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const t = E.newTournament();
  t.name = 'Coupe d’exemple';
  Object.assign(t.settings, { groups: 2, consoles: 2, start: '2027-01-09T14:00' });
  const used = [];
  t.players = ['Karim', 'Inès', 'Léo', 'Sofia', 'Noah', 'Jade', 'Malik', 'Zoé', 'Sam', 'Awa', 'Hugo', 'Lina'].map((name, i) => {
    const crest = pickCrest(used, Math.floor(rnd() * 5000)); used.push(crest);
    return { id: `d${i}`, name, team: '', head: i < 4, crest };
  });
  t.groups = E.drawGroups(t.players.map((p) => p.id), 2, t.players.filter((p) => p.head).map((p) => p.id), rnd);
  t.matches = E.buildMatches(t.groups, t.settings);
  const goals = (id) => Math.floor(rnd() * 3.4 + rnd() * (t.players.find((p) => p.id === id).head ? 2.2 : 1.3));
  t.matches.forEach((m) => { if (m.round < 5) { m.sa = goals(m.a); m.sb = goals(m.b); } });
  return t;
}
