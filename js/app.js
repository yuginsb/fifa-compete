import * as E from './engine.js?v=8';
import { crest, crests, pickCrest } from './crest.js?v=8';
import { rankHistory, moves, fate, form, totals } from './stats.js?v=8';
import { rankChart, mirrorBracket, goalsChart, hideTip } from './charts.js?v=8';
import { demoTournament } from './demo.js?v=8';
import { local, fetchRemote, publish, tokenUrl } from './store.js?v=8';

const $ = (s) => document.querySelector(s);
const PLURAL = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const DEMO = Number(new URLSearchParams(location.search).get('demo') ?? 0);
const TABS = [['poules', 'Poules'], ['programme', 'Programme'], ['finale', 'Finale'], ['stats', 'Stats'], ...(DEMO ? [] : [['organisation', 'Organisation']])];
const isTab = (x) => TABS.some(([id]) => id === x);
const organizer = () => !DEMO && local.organizer;
let state = DEMO ? demoTournament(DEMO) : local.state || E.newTournament();
let badges = new Map();
const openGroups = new Map();
let tab = isTab(location.hash.slice(1)) ? location.hash.slice(1) : 'poules';
let filter = '';
let sync = 'loading'; // loading | ok | offline | local | saving | conflict | token | error
let conflict = null, timer = null, busy = false, edits = 0;

// ---------- utilitaires d'affichage ----------
// Tout passe par des nœuds texte : aucun nom saisi n'est interprété comme du HTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return el;
}
const btn = (label, onclick, cls = '', props = {}) => h('button', { type: 'button', class: `b ${cls}`, onclick, ...props }, label);
const player = (id) => state.players.find((p) => p.id === id);
const pname = (id, fallback = 'À déterminer') => player(id)?.name || fallback;
const time = (slot) => E.slotTime(state.settings, slot)?.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const badge = (id, size) => crest(badges.get(id) ?? 0, size);
const who = (id, size = 26, extra = null) => h('span', { class: 'who' }, player(id) && badge(id, size), h('span', {}, pname(id), player(id)?.team && h('span', { class: 'team' }, player(id).team), extra));

function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3500);
}

function ask(title, text, yes, danger = true) {
  return new Promise((res) => {
    const d = h('dialog', { 'aria-label': title }, h('h3', {}, title), h('p', { class: 'soft' }, text),
      h('div', { class: 'row' }, btn('Annuler', () => d.close('')), btn(yes, () => d.close('y'), danger ? 'danger' : 'main')));
    d.addEventListener('close', () => { d.remove(); res(d.returnValue === 'y'); });
    document.body.append(d); d.showModal();
  });
}

// ---------- enregistrement ----------
function commit() {
  if (DEMO) return;
  state.updatedAt = Date.now();
  edits++;
  local.state = state; local.dirty = true;
  if (!local.token) sync = 'local';
  else if (sync !== 'conflict') { sync = 'saving'; clearTimeout(timer); timer = setTimeout(push, 1200); }
  setTimeout(redraw, 0); // laisse le focus passer au champ suivant
}

async function push() {
  if (!local.token || !local.dirty || sync === 'conflict') return;
  if (busy) { timer = setTimeout(push, 800); return; }
  busy = true; sync = 'saving';
  const at = edits;
  try {
    local.sha = await publish(state, local.sha);
    if (at === edits) { local.dirty = false; sync = 'ok'; } else timer = setTimeout(push, 300);
  } catch (e) {
    if (e.code === 'conflict') {
      try { conflict = await fetchRemote(); sync = 'conflict'; } catch { sync = 'error'; }
    } else sync = e.code === 'token' ? 'token' : 'error';
  }
  busy = false; refresh();
}

// Vrai tant qu'un champ contient une frappe pas encore validée, ou qu'une question est affichée.
let editing = false;
addEventListener('input', () => { editing = true; }, true);
for (const type of ['change', 'focusout']) addEventListener(type, () => { editing = false; }, true);
const typing = () => editing || !!$('dialog');

// Redessiner remplace les éléments de la page : on attend la fin d'un clic en cours pour ne pas le perdre.
let pressed = false, waiting = false, stale = false;
function redraw() { if (pressed) waiting = true; else render(); }
addEventListener('pointerdown', () => { pressed = true; }, true);
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => {
  pressed = false;
  if (waiting) { waiting = false; setTimeout(redraw, 0); }
}, true);
// Mise à jour venue du réseau : pendant une saisie, seul l'état de publication change.
function refresh() {
  if (!typing()) { redraw(); return; }
  stale = true;
  const el = $('#sync'); if (el) el.textContent = SYNC[sync];
}
addEventListener('focusout', () => { if (stale) setTimeout(redraw, 0); });

async function pull() {
  if (busy || DEMO) return;
  busy = true;
  const at = edits;
  try {
    const r = await fetchRemote();
    if (at !== edits) { /* modifié entre-temps : la publication s'en charge */ }
    else if (typing()) { /* ne pas remplacer les données sous une saisie en cours */ sync = local.dirty ? sync : 'ok'; }
    else if (local.dirty) {
      if (local.token) {
        if (r.sha === local.sha || !r.state || !r.state.updatedAt) { local.sha = r.sha; sync = 'saving'; timer = setTimeout(push, 100); }
        else { conflict = r; sync = 'conflict'; }
      } else sync = 'local';
    } else {
      if (r.state && r.state.updatedAt > state.updatedAt) { state = r.state; local.state = state; }
      if (r.sha) local.sha = r.sha;
      sync = 'ok';
    }
  } catch (e) { sync = e.code === 'token' ? 'token' : local.token && local.dirty ? 'error' : 'offline'; }
  busy = false;
  refresh();
}

const SYNC = {
  loading: 'Chargement…', ok: 'À jour', offline: 'Hors ligne, dernière version connue',
  local: 'Modifications gardées sur cet appareil, non publiées', saving: 'Publication…',
  conflict: 'À vérifier : une autre version est en ligne', token: 'Clé GitHub refusée, rien n’est publié',
  error: 'Publication impossible pour l’instant',
};

// ---------- matchs ----------
function scoreInput(m, key, side, after) {
  return h('input', {
    class: 'g', type: 'number', min: 0, max: 99, inputmode: 'numeric', 'data-k': `${m.id}-${key}`,
    'aria-label': `${key[0] === 'p' ? 'Tirs au but' : 'Buts'} de ${pname(m[side])}`, value: m[key] ?? '',
    onchange: (e) => {
      const v = e.target.value.trim(), n = Number(v);
      m[key] = v === '' || !Number.isInteger(n) || n < 0 || n > 99 ? null : n;
      if (key[0] === 's' && !(E.played(m) && m.sa === m.sb) && 'pa' in m) m.pa = m.pb = null;
      after?.(); commit();
    },
  });
}
const afterKo = () => E.propagate(state.ko);
const canScore = (ko) => organizer() && (ko || !state.ko);

function matchRow({ m, ko, label }, where) {
  const w = ko ? E.winnerSide(m) : E.played(m) && m.sa !== m.sb ? (m.sa > m.sb ? 'a' : 'b') : null;
  const edit = canScore(ko) && m.a && m.b, after = ko ? afterKo : null;
  const info = where === 'programme'
    ? [label, state.settings.consoles > 1 && `console ${m.console}`]
    : [time(m.slot), state.settings.consoles > 1 && `console ${m.console}`];
  const draw = ko && E.played(m) && m.sa === m.sb;
  return h('div', { class: 'match' },
    h('div', { class: `side h ${w === 'a' ? 'win' : ''}` }, who(m.a)),
    edit ? h('div', { class: 'score' }, scoreInput(m, 'sa', 'a', after), '–', scoreInput(m, 'sb', 'b', after))
      : E.played(m) ? h('div', { class: 'score done' }, `${m.sa} – ${m.sb}`) : h('div', { class: 'score wait' }, 'à jouer'),
    h('div', { class: `side ${w === 'b' ? 'win' : ''}` }, who(m.b)),
    draw && edit && h('div', { class: 'pens' }, 'Tirs au but', scoreInput(m, 'pa', 'a', after), '–', scoreInput(m, 'pb', 'b', after)),
    draw && !edit && m.pa != null && m.pb != null && h('div', { class: 'info' }, `Tirs au but : ${m.pa} – ${m.pb}`),
    h('div', { class: 'info' }, info.filter(Boolean).join(', ')));
}

// ---------- écrans ----------
const empty = (title, text, action) => h('div', { class: 'card empty' }, h('h2', {}, title), h('p', { class: 'soft' }, text), action);
const notDrawn = () => empty('Les poules ne sont pas encore tirées',
  organizer() ? 'Ajoute les joueurs puis lance le tirage.' : 'Reviens après le tirage au sort.',
  organizer() ? btn('Préparer la compète', () => go('organisation'), 'main') : null);

function viewGroups() {
  if (!state.groups.length) return notDrawn();
  const q = state.settings.qualifiers;
  return [
    h('p', { class: 'soft' }, `Les ${q > 1 ? `${q} premiers` : 'premiers'} de chaque poule se qualifient. Égalité : différence de buts, buts marqués, puis confrontation directe.`),
    organizer() && state.ko && h('p', { class: 'note' }, 'La phase finale est lancée : les scores de poule sont verrouillés. Pour les corriger, annule d’abord la phase finale dans son onglet.'),
    h('div', { class: 'groups' }, state.groups.map((_, g) => {
      const ms = state.matches.filter((m) => m.g === g), mv = moves(state, g), ft = fate(state, g);
      return h('section', { class: 'card' }, h('h2', {}, `Poule ${E.groupName(g)}`),
        h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, h('span', { 'aria-label': 'Rang' }, '')), h('th', {}, h('span', { 'aria-label': 'Évolution' }, '')), h('th', { class: 'n' }, 'Joueur'),
          [['J', 'Joués'], ['G', 'Gagnés'], ['N', 'Nuls'], ['P', 'Perdus'], ['Buts', 'Marqués et encaissés', 'wide'], ['Diff', 'Différence de buts'], ['Pts', 'Points'], ['Forme', 'Cinq derniers matchs', 'wide']].map(([a, t, c]) => h('th', { title: t, class: c }, a)))),
        h('tbody', {}, E.groupStandings(state, g).map((r, i) => h('tr', { class: i < q ? 'q' : '' },
          h('td', { class: 'pos' }, String(i + 1)), h('td', { class: 'mv' }, arrow(mv.get(r.id))),
          h('td', { class: 'n' }, who(r.id, 30, ft.get(r.id) && h('span', { class: `fate ${ft.get(r.id)}` }, ft.get(r.id) === 'in' ? 'Qualif. assurée' : 'Hors course'))),
          [r.j, r.g, r.n, r.p].map((v) => h('td', {}, String(v))), h('td', { class: 'wide' }, `${r.bp}:${r.bc}`), h('td', {}, r.diff > 0 ? `+${r.diff}` : String(r.diff)), h('td', { class: 'pts' }, String(r.pts)),
          h('td', { class: 'wide' }, h('span', { class: 'forme' }, form(state, r.id).map((x) => h('span', { class: `r${x}`, title: { V: 'Victoire', N: 'Nul', D: 'Défaite' }[x] }, x)))))))),
        h('p', { class: 'key small soft' }, h('span', {}, h('i'), `Place${q > 1 ? 's' : ''} qualificative${q > 1 ? 's' : ''}`),
          [...mv.values()].some((x) => x != null) && h('span', {}, '▲▼ depuis la journée précédente')),
        h('h3', { class: 'sub' }, 'Évolution du classement'), rankCard(g),
        h('details', { class: 'list', open: openGroups.get(g) ?? organizer(), ontoggle: (e) => openGroups.set(g, e.target.open) },
          h('summary', {}, `Matchs (${ms.filter(E.played).length} sur ${ms.length} joués)`),
          [...new Set(ms.map((m) => m.round))].sort((a, b) => a - b).map((r) => [h('h4', {}, `Journée ${r}`), ms.filter((m) => m.round === r).map((m) => matchRow({ m, ko: false }, 'poule'))])));
    })),
  ];
}

function arrow(n) {
  if (n == null) return null;
  const s = Math.abs(n) > 1 ? 's' : '';
  return n ? h('span', { class: n > 0 ? 'up' : 'down', role: 'img', 'aria-label': `${Math.abs(n)} place${s} ${n > 0 ? 'gagnée' : 'perdue'}${s}` }, `${n > 0 ? '▲' : '▼'}${Math.abs(n)}`)
    : h('span', { class: 'soft', role: 'img', 'aria-label': 'Place inchangée' }, '=');
}

const chartPlayers = () => new Map(state.players.map((p) => [p.id, { name: p.name, crest: badges.get(p.id) }]));

function rankCard(g) {
  const { days, ranks } = rankHistory(state, g);
  if (!days) return h('p', { class: 'soft small' }, 'Le graphique apparaîtra dès le premier score.');
  return rankChart({ days, ranks, qualifiers: state.settings.qualifiers, players: chartPlayers(), label: `Évolution du classement de la poule ${E.groupName(g)}. ${E.groupStandings(state, g).map((r, i) => `${i + 1} ${pname(r.id)}`).join(', ')}.` });
}

function viewStats() {
  const t = totals(state), dec = (x) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (!t.matches) return empty('Pas encore de statistiques', 'Elles apparaîtront dès le premier score.');
  const tile = (label, value, detail) => h('div', { class: 'card tile' }, h('p', { class: 'soft small' }, label), h('div', { class: 'val' }, value), h('p', { class: 'soft small' }, detail));
  const b = t.big && (t.big.sa > t.big.sb ? [t.big.a, t.big.b, t.big.sa, t.big.sb] : [t.big.b, t.big.a, t.big.sb, t.big.sa]);
  return [
    h('div', { class: 'tiles' },
      tile('Buts marqués', String(t.goals), `en ${PLURAL(t.matches, 'match')}, ${dec(t.goals / t.matches)} par match`),
      tile('Meilleure attaque', who(t.attack.id, 34), `${dec(t.attack.bp / t.attack.j)} buts marqués par match`),
      tile('Meilleure défense', who(t.defence.id, 34), `${dec(t.defence.bc / t.defence.j)} buts encaissés par match`),
      b && tile('Plus large victoire', who(b[0], 34), `${b[2]} – ${b[3]} contre ${pname(b[1])}`)),
    h('section', { class: 'card' }, h('h2', {}, 'Buts par joueur'),
      h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'k2' }), 'Encaissés'), h('span', {}, h('i', { class: 'k1' }), 'Marqués')),
      goalsChart(t.rows, chartPlayers())),
  ];
}

function viewProgramme() {
  if (!state.groups.length) return notDrawn();
  const all = E.allMatches(state), next = all.find((x) => !E.isDone(x))?.m.slot;
  const list = all.filter((x) => !filter || x.m.a === filter || x.m.b === filter);
  const slots = [...new Set(list.map((x) => x.m.slot))];
  return [
    h('div', { class: 'bar' }, h('h2', {}, 'Programme'),
      h('select', { 'aria-label': 'Filtrer par joueur', 'data-k': 'filter', onchange: (e) => { filter = e.target.value; render(); } },
        h('option', { value: '' }, 'Tous les joueurs'), state.players.map((p) => h('option', { value: p.id, selected: p.id === filter }, p.name)))),
    h('div', { class: 'slots' }, slots.map((s) => h('section', { class: `card slot ${s === next ? 'now' : ''}` },
      h('div', { class: 'bar' }, h('time', {}, time(s) || `Tour ${s + 1}`), s === next && h('span', { class: 'tag' }, 'À jouer maintenant')),
      list.filter((x) => x.m.slot === s).map((x) => matchRow(x, 'programme'))))),
  ];
}

function koCard(m, final) {
  const w = E.winnerSide(m);
  if (m.bye) return h('div', { class: 'ko' }, h('div', { class: 'l win' }, who(m.a)), h('div', { class: 'l soft small' }, 'Exempté de ce tour'));
  const edit = canScore(true) && m.a && m.b, draw = E.played(m) && m.sa === m.sb;
  const line = (s) => h('div', { class: `l ${w === s ? 'win' : w ? 'out' : ''}` }, m[s] ? who(m[s]) : h('span', { class: 'soft' }, 'À déterminer'),
    edit ? h('span', { class: 'row' }, scoreInput(m, `s${s}`, s, afterKo), draw && scoreInput(m, `p${s}`, s, afterKo))
      : m[`s${s}`] != null && h('b', {}, `${m[`s${s}`]}${draw && m[`p${s}`] != null ? ` (${m[`p${s}`]})` : ''}`));
  return h('div', { class: `ko ${final ? 'final' : ''}` },
    h('div', { class: 'small soft' }, [time(m.slot) || `Tour ${m.slot + 1}`, state.settings.consoles > 1 && `console ${m.console}`].filter(Boolean).join(', ')),
    line('a'), line('b'), draw && !w && h('p', { class: 'small soft' }, edit ? 'Égalité : saisis les tirs au but dans la deuxième case.' : 'Égalité : tirs au but.'));
}

function bracket(ko, n, sub) {
  const names = ko && ko.rounds.map((_, r) => E.roundName(ko, r));
  const ends = ko && E.winner(ko.rounds.at(-1)[0]);
  return h('div', { class: 'night', tabindex: 0, role: 'group', 'aria-label': 'Tableau final' }, mirrorBracket({
    ko, depth: Math.max(1, Math.ceil(Math.log2(n))), players: chartPlayers(), title: state.name, sub, winnerSide: E.winnerSide,
    label: ends ? `Tableau final. Vainqueur : ${pname(ends)}.` : `Tableau final, ${sub}.${ko ? ' Le détail des matchs est sous le tableau.' : ''}`,
    info: (m, r) => [[names[r], time(m.slot)].filter(Boolean).join(', '), ['a', 'b'].map((s) => [m[`s${s}`] == null ? '–' : `${m[`s${s}`]}${m[`p${s}`] != null ? ` (${m[`p${s}`]})` : ''}`, pname(m[s])])],
  }));
}

function viewFinal() {
  if (!state.groups.length) return notDrawn();
  if (!state.ko) {
    const left = state.matches.filter((m) => !E.played(m)).length, n = E.qualifierCount(state);
    const launch = async () => {
      if (left && !await ask('Lancer avant la fin des poules ?', `Il reste ${PLURAL(left, 'match')} de poule sans score. Les qualifiés seront pris sur le classement actuel.`, 'Lancer quand même')) return;
      state.ko = E.buildKnockout(state); commit();
    };
    if (n < 2) return empty('Pas assez de qualifiés', 'Il faut au moins 2 qualifiés pour une phase finale.');
    const begun = state.matches.some(E.played);
    return [bracket(begun ? E.buildKnockout(state) : null, n, !left ? 'Affiches prêtes' : begun ? 'Affiches provisoires, selon le classement actuel' : 'En attente des poules'), empty(left ? `Encore ${PLURAL(left, 'match')} de poule` : 'Les poules sont terminées',
      `${PLURAL(n, 'joueur')} se qualifieront pour la phase finale.`,
      organizer() ? btn('Lancer la phase finale', launch, left ? '' : 'main') : null)];
  }
  const { rounds, third } = state.ko, champ = E.champion(state);
  return [
    h('div', { class: 'bar' }, h('h2', {}, 'Phase finale'), organizer() && btn('Annuler la phase finale', async () => {
      if (await ask('Annuler la phase finale ?', 'Le tableau et ses scores seront effacés. Les poules restent intactes.', 'Annuler la phase finale')) { state.ko = null; commit(); }
    }, 'danger')),
    bracket(state.ko, 0, champ ? `${pname(champ)} remporte la compète` : 'Route vers la finale'),
    rounds.map((ms, r) => h('section', { class: 'stack' }, h('h3', {}, E.roundName(state.ko, r)), h('div', { class: 'kos' }, ms.map((m) => koCard(m, r === rounds.length - 1))))).reverse(),
    third && h('section', { class: 'stack' }, h('h3', {}, 'Petite finale'), h('div', { class: 'kos' }, koCard(third))),
  ];
}

const heads = () => state.players.filter((p) => p.head);
const hasScores = () => state.matches.some((m) => m.sa != null || m.sb != null) || !!state.ko;

async function draw() {
  if (hasScores() && !await ask('Refaire le tirage ?', 'Tous les scores et la phase finale seront effacés.', 'Refaire le tirage')) return;
  setup(E.drawGroups(state.players.map((p) => p.id), state.settings.groups, heads().map((p) => p.id)));
  toast('Tirage effectué, le programme est prêt.');
}
function setup(groups) {
  state.groups = groups; state.ko = null; state.matches = E.buildMatches(groups, state.settings); commit();
}

function viewAdmin() {
  if (!local.organizer) return empty('Espace organisateur', 'Ici se préparent la compète et la saisie des scores. Pour publier, il faut une clé GitHub de ce dépôt.',
    btn('Passer en mode organisateur', () => { local.organizer = true; render(); }, 'main'));
  const s = state.settings, n = state.players.length, drawn = state.groups.length > 0;
  s.heads ??= 2; // absent des compètes créées avant cette option
  const maxHeads = Math.min(n, s.groups * s.heads);
  const maxG = Math.max(1, Math.min(16, Math.floor(n / 2)));
  const num = (label, key, min, max, hint) => h('label', { class: 'f' }, label,
    h('input', { type: 'number', min, max, value: s[key], 'data-k': key, onchange: (e) => {
      s[key] = Math.min(max, Math.max(min, Math.round(Number(e.target.value)) || min));
      if (key === 'consoles' && drawn) { replan(); }
      commit();
    } }), hint && h('span', { class: 'small soft' }, hint));
  const replan = () => {
    const re = new Map(E.schedule(state.matches, s.consoles).map((m) => [m.id, m]));
    state.matches = state.matches.map((m) => ({ ...m, slot: re.get(m.id).slot, console: re.get(m.id).console })).sort((a, b) => a.slot - b.slot || a.console - b.console);
    if (state.ko) E.scheduleKnockout(state.ko, state);
  };
  const add = (e) => {
    e.preventDefault();
    const f = e.target, names = f.names.value.split(/[,;\n]/).map((x) => x.trim().slice(0, 40)).filter(Boolean);
    const known = new Set(state.players.map((p) => p.name.toLowerCase()));
    const fresh = names.filter((x) => !known.has(x.toLowerCase()) && known.add(x.toLowerCase()));
    if (fresh.length < names.length) toast('Les noms déjà inscrits ont été ignorés.');
    if (!fresh.length) return;
    fresh.forEach((name) => state.players.push({ id: E.uid(), name, team: '', crest: pickCrest([...crests(state.players).values()]) }));
    f.names.value = ''; commit();
  };
  const field = (p, key, label) => h('input', { value: p[key], maxlength: 40, 'aria-label': `${label} de ${p.name}`, placeholder: label, 'data-k': `${p.id}-${key}`,
    onchange: (e) => { const v = e.target.value.trim(); if (key === 'name' && !v) { e.target.value = p.name; return; } p[key] = v; commit(); } });
  const move = (p) => h('select', { 'aria-label': `Poule de ${p.name}`, disabled: hasScores(), onchange: (e) => {
    const to = Number(e.target.value), from = state.groups.findIndex((g) => g.includes(p.id));
    if (state.groups[from].length <= 2) { toast('Une poule doit garder au moins 2 joueurs.'); render(); return; }
    setup(state.groups.map((g, i) => (i === from ? g.filter((x) => x !== p.id) : i === to ? [...g, p.id] : g)));
  } }, state.groups.map((g, i) => h('option', { value: i, selected: g.includes(p.id) }, `Poule ${E.groupName(i)}`)));

  return [
    syncCard(),
    h('section', { class: 'card stack' }, h('h2', {}, `Joueurs (${n})`),
      drawn ? h('p', { class: 'soft small' }, `Le tirage est fait. Tu peux renommer un joueur${hasScores() ? '' : ' ou le changer de poule'}. Pour en ajouter ou en retirer, annule le tirage plus bas.`)
        : h('form', { class: 'row', onsubmit: add }, h('textarea', { name: 'names', rows: 1, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.form.requestSubmit(); } }, 'aria-label': 'Noms des joueurs', placeholder: 'Un nom, ou plusieurs séparés par des virgules', 'data-k': 'names', class: 'grow' }), h('button', { class: 'b main' }, 'Ajouter')),
      n > 0 && h('p', { class: 'soft small' }, 'Clique sur un blason pour en obtenir un autre.'),
      n > 0 && h('p', { class: 'soft small' }, heads().length > maxHeads
        ? `${heads().length} têtes de poule choisies pour ${maxHeads} places : retires-en ${heads().length - maxHeads} avec l’étoile.`
        : `Têtes de poule : ${heads().length} sur ${maxHeads}, à choisir avec l’étoile. ${drawn ? 'Pour appliquer un changement, relance « Refaire le tirage ».' : `Le tirage en place ${s.heads} par poule.`}`),
      h('ul', { class: 'players' }, state.players.map((p) => h('li', { class: drawn ? 'drawn' : '' }, h('button', { type: 'button', class: 'x', title: 'Changer le blason', 'aria-label': `Changer le blason de ${p.name}`, 'data-k': `${p.id}-crest`, onclick: () => {
          p.crest = pickCrest([...badges].filter(([id]) => id !== p.id).map(([, c]) => c)); commit();
        } }, badge(p.id, 32)), field(p, 'name', 'Nom'), field(p, 'team', 'Équipe'),
        h('button', { type: 'button', class: `x star ${p.head ? 'on' : ''}`, 'aria-pressed': String(!!p.head), 'aria-label': `Tête de poule : ${p.name}`, title: 'Tête de poule', 'data-k': `${p.id}-head`, onclick: () => {
          if (!p.head && heads().length >= maxHeads) { toast(`Les ${maxHeads} têtes de poule sont déjà choisies.`); return; }
          p.head = !p.head; commit();
        } }, p.head ? '★' : '☆'),
        drawn ? move(p) : h('button', { type: 'button', class: 'x', 'aria-label': `Retirer ${p.name}`, onclick: () => { state.players = state.players.filter((x) => x !== p); commit(); } }, '✕'))))),
    h('section', { class: 'card stack' }, h('h2', {}, 'Format'),
      h('div', { class: 'form' },
        h('label', { class: 'f' }, 'Nom de la compète', h('input', { value: state.name, maxlength: 60, 'data-k': 'tname', onchange: (e) => { state.name = e.target.value.trim() || 'Compète FIFA'; commit(); } })),
        !drawn && num('Nombre de poules', 'groups', 1, maxG, n ? `${PLURAL(n, 'joueur')}, ${maxG} poule${maxG > 1 ? 's' : ''} au maximum` : null),
        num('Têtes de poule par poule', 'heads', 0, 4),
        num('Qualifiés par poule', 'qualifiers', 1, 8, state.ko ? 'Sans effet sur la phase finale déjà lancée' : null),
        num('Consoles disponibles', 'consoles', 1, 12),
        num('Minutes par match', 'duration', 5, 120, 'Pause comprise'),
        h('label', { class: 'f' }, 'Début', h('input', { type: 'datetime-local', value: s.start, 'data-k': 'start', onchange: (e) => { s.start = e.target.value; commit(); } }))),
      !drawn && h('label', { class: 'c' }, h('input', { type: 'checkbox', checked: s.twoLegs, onchange: (e) => { s.twoLegs = e.target.checked; commit(); } }), 'Matchs aller-retour en poule'),
      !state.ko && h('label', { class: 'c' }, h('input', { type: 'checkbox', checked: s.third, onchange: (e) => { s.third = e.target.checked; commit(); } }), 'Jouer une petite finale'),
      h('div', { class: 'row' },
        btn(drawn ? 'Refaire le tirage' : 'Tirer les poules au sort', draw, drawn ? '' : 'main', { disabled: n < 2 || s.groups > maxG || heads().length > maxHeads }),
        drawn && btn('Annuler le tirage', async () => {
          if (hasScores() && !await ask('Annuler le tirage ?', 'Les poules, tous les scores et la phase finale seront effacés. Les joueurs restent inscrits.', 'Annuler le tirage')) return;
          Object.assign(state, { groups: [], matches: [], ko: null }); commit();
        }, 'danger')),
      !drawn && s.groups > maxG && h('p', { class: 'small soft' }, `Il faut au moins 2 joueurs par poule : ajoute des joueurs ou réduis le nombre de poules.`)),
    h('section', { class: 'card stack' }, h('h2', {}, 'Sauvegarde'), h('div', { class: 'row' },
      btn('Télécharger une copie', () => {
        const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' })), download: 'compete-fifa.json' });
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }),
      btn('Restaurer une copie', () => {
        const i = h('input', { type: 'file', accept: '.json,application/json', onchange: async () => {
          try {
            const x = JSON.parse(await i.files[0].text());
            if (!E.isTournament(x)) throw 0;
            if (await ask('Remplacer la compète actuelle ?', `« ${x.name} » prendra la place de tout ce qui est affiché.`, 'Remplacer')) { state = x; commit(); }
          } catch { toast('Ce fichier n’est pas une copie de compète valide.'); }
        } });
        i.click();
      }),
      btn('Nouvelle compète', async () => {
        if (await ask('Repartir de zéro ?', 'Joueurs, poules et scores seront effacés. Télécharge une copie avant si tu veux les garder.', 'Tout effacer')) { state = E.newTournament(); commit(); }
      }, 'danger'))),
    h('div', { class: 'row' }, h('a', { href: '?demo=1' }, 'Voir une compète d’exemple'), btn('Quitter le mode organisateur', () => { local.organizer = false; render(); })),
  ];
}

function syncCard() {
  if (sync === 'conflict' && conflict) return h('section', { class: 'card note warn stack' }, h('h3', {}, 'Une autre version est en ligne'),
    h('p', {}, 'Elle a été modifiée depuis un autre appareil. Choisis celle à garder, l’autre sera perdue.'),
    h('div', { class: 'row' },
      btn('Prendre celle en ligne', () => { if (conflict.state) state = conflict.state; local.state = state; local.sha = conflict.sha; local.dirty = false; conflict = null; sync = 'ok'; render(); }),
      btn('Garder la mienne', () => { local.sha = conflict.sha; conflict = null; sync = 'saving'; commit(); })));
  if (local.token) return h('section', { class: 'card bar' }, h('div', {}, h('h3', {}, 'Publication'), h('p', { class: 'soft' }, SYNC[sync])),
    h('div', { class: 'row' }, ['error', 'token'].includes(sync) && btn('Réessayer', () => { sync = 'saving'; render(); local.dirty ? push() : pull(); }, 'main'),
      btn('Retirer la clé', async () => { if (await ask('Retirer la clé de cet appareil ?', 'Tu ne pourras plus publier de scores depuis cet appareil.', 'Retirer')) { clearTimeout(timer); local.token = ''; sync = local.dirty ? 'local' : 'ok'; render(); } })));
  return h('section', { class: 'card stack' }, h('h2', {}, 'Publier pour tout le monde'),
    h('p', {}, 'Sans clé, tes changements restent sur cet appareil. À faire une seule fois :'),
    h('ol', {}, h('li', {}, h('a', { href: tokenUrl, target: '_blank', rel: 'noopener' }, 'Crée une clé GitHub'), ' limitée au dépôt fifa-compete (« Only select repositories »), avec le droit « Contents : Read and write ».'),
      h('li', {}, 'Colle-la ici. Elle reste dans ce navigateur, ne la partage pas.')),
    h('form', { class: 'row', onsubmit: (e) => {
      e.preventDefault(); const v = e.target.key.value.trim(); if (!v) return;
      local.token = v; sync = 'loading'; render(); pull();
    } }, h('input', { name: 'key', type: 'password', autocomplete: 'off', 'aria-label': 'Clé GitHub', placeholder: 'github_pat_…', class: 'grow' }), h('button', { class: 'b main' }, 'Enregistrer la clé')),
    local.dirty && h('div', {}, btn('Revenir à la version en ligne', async () => {
      if (!await ask('Abandonner tes changements ?', 'Les changements faits sur cet appareil seront perdus.', 'Abandonner')) return;
      try { const r = await fetchRemote(); state = r.state || E.newTournament(); local.state = state; local.sha = r.sha; local.dirty = false; sync = 'ok'; render(); } catch { toast('Version en ligne inaccessible pour l’instant.'); }
    })));
}

// ---------- page ----------
function go(t) { tab = t; history.replaceState(null, '', `#${t}`); render(); scrollTo(0, 0); }

function render() {
  stale = false;
  const k = document.activeElement?.dataset?.k, scroll = $('.night .chart')?.scrollLeft;
  const drafts = [...document.querySelectorAll('#app [name]')].map((x) => [x.name, x.value]).filter(([, v]) => v);
  const all = E.allMatches(state), done = all.filter(E.isDone).length, champ = E.champion(state);
  document.title = state.name;
  badges = crests(state.players);
  hideTip();
  $('#app').replaceChildren(
    h('header', {}, h('div', { class: 'wrap' }, h('h1', {}, state.name),
      h('p', { class: 'meta' }, champ && h('span', { class: 'champ' }, `Vainqueur : ${pname(champ)}`), h('span', {}, PLURAL(state.players.length, 'joueur')),
        all.length > 0 && h('span', {}, `${done} sur ${PLURAL(all.length, 'match')} joué${done > 1 ? 's' : ''}`), !DEMO && h('span', { id: 'sync' }, SYNC[sync])),
      h('nav', { 'aria-label': 'Sections' }, TABS.map(([id, label]) => h('button', { type: 'button', 'aria-current': tab === id ? 'page' : null, onclick: () => go(id) }, label))))),
    h('main', { class: 'wrap' }, DEMO && h('div', { class: 'note bar' }, 'Compète d’exemple : joueurs et scores fictifs. ', h('span', { class: 'row' }, DEMO === 2 ? h('a', { href: '?demo=1#poules' }, 'Exemple en phase de poules') : h('a', { href: '?demo=2#finale' }, 'Exemple en phase finale'), h('a', { href: './' }, 'Ouvrir la vraie compète'))), { poules: viewGroups, programme: viewProgramme, stats: viewStats, finale: viewFinal, organisation: viewAdmin }[tab]()));
  drafts.forEach(([name, v]) => { const x = document.querySelector(`#app [name="${name}"]`); if (x) x.value = v; });
  if (k) document.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus();
  if (scroll) { const b = $('.night .chart'); if (b) requestAnimationFrame(() => { b.scrollLeft = scroll; }); }
}

render();
pull();
setInterval(() => { if (!document.hidden && !local.dirty) pull(); }, 90000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !local.dirty) pull(); });
addEventListener('hashchange', () => { const t = location.hash.slice(1); if (isTab(t)) { tab = t; render(); } });
