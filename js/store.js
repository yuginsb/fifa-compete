// Stockage : lecture publique et écriture par l'organisateur dans la branche « data » du dépôt.
// Pour passer à une autre base de données, seul ce fichier est à remplacer.
import { CONFIG as C } from './config.js?v=4';
import { isTournament } from './engine.js?v=4';

const API = `https://api.github.com/repos/${C.owner}/${C.repo}/contents/${C.path}`;
const RAW = `https://raw.githubusercontent.com/${C.owner}/${C.repo}/${C.branch}/${C.path}`;
const KEY = 'fifa-compete';

const read = (k) => { try { return JSON.parse(localStorage.getItem(`${KEY}:${k}`)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(`${KEY}:${k}`, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

export const local = {
  get state() { const s = read('state'); return isTournament(s) ? s : null; },
  set state(v) { write('state', v); },
  get dirty() { return !!read('dirty'); },
  set dirty(v) { write('dirty', v); },
  get organizer() { return !!read('organizer'); },
  set organizer(v) { write('organizer', v); },
  get token() { return read('token') || ''; },
  set token(v) { write('token', v); },
  get sha() { return read('sha'); },
  set sha(v) { write('sha', v); },
};

const headers = () => ({
  Accept: 'application/vnd.github+json',
  ...(local.token ? { Authorization: `Bearer ${local.token}` } : {}),
});
const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
const encode = (s) => { let out = ''; for (const b of new TextEncoder().encode(s)) out += String.fromCharCode(b); return btoa(out); };
const fail = (code) => Object.assign(new Error(code), { code });

/** Renvoie { state, sha }. Sans clé, se rabat sur la copie brute si l'API limite les appels. */
export async function fetchRemote() {
  const r = await fetch(`${API}?ref=${C.branch}`, { headers: headers(), cache: 'no-store' });
  if (r.ok) {
    const j = await r.json(), state = JSON.parse(decode(j.content));
    if (!isTournament(state)) throw fail('invalid');
    return { state, sha: j.sha };
  }
  if (r.status === 404) return { state: null, sha: null };
  if (local.token) throw fail(r.status === 401 ? 'token' : 'network');
  const raw = await fetch(RAW, { cache: 'no-store' });
  if (!raw.ok) throw fail('network');
  const state = await raw.json();
  if (!isTournament(state)) throw fail('invalid');
  return { state, sha: null };
}

export async function publish(state, sha) {
  const r = await fetch(API, {
    method: 'PUT', headers: headers(),
    body: JSON.stringify({ message: 'Mise à jour de la compète', branch: C.branch, content: encode(JSON.stringify(state, null, 1)), ...(sha ? { sha } : {}) }),
  });
  if (r.ok) return (await r.json()).content.sha;
  if (r.status === 409 || r.status === 422) throw fail('conflict');
  if ([401, 403, 404].includes(r.status)) throw fail('token');
  throw fail('network');
}

export const tokenUrl = `https://github.com/settings/personal-access-tokens/new?name=${C.repo}&description=Scores&target_name=${C.owner}&expires_in=90&contents=write`;
