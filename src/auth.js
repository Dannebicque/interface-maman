// OAuth « Authorization Code + PKCE » : aucun secret, aucun serveur.
export const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID || '';
export const DEMO = !CLIENT_ID;

const KEY = 'musique.tokens';
const SCOPES = 'user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative';
const redirectUri = () => location.origin + location.pathname;

const b64url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const read = () => {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
};

export const isConnected = () => DEMO || Boolean(read());
export const logout = () => localStorage.removeItem(KEY);

export async function login() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(64)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  sessionStorage.setItem('pkce', JSON.stringify({ verifier, state, back: location.search }));
  location.assign('https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirectUri(),
    scope: SCOPES,
    state,
    code_challenge_method: 'S256',
    code_challenge: b64url(new Uint8Array(hash)),
  }));
}

async function requestToken(params, previous = {}) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
  });
  const json = await res.json();
  if (!res.ok) {
    // Au bout de 6 mois Spotify répond invalid_grant : il faut se reconnecter.
    if (json.error === 'invalid_grant') logout();
    throw new Error(json.error || 'token');
  }
  localStorage.setItem(KEY, JSON.stringify({
    access: json.access_token,
    refresh: json.refresh_token || previous.refresh,
    // Date de la connexion : Spotify l'oublie au bout de 180 jours.
    since: params.grant_type === 'authorization_code' ? Date.now() : previous.since,
    expires: Date.now() + (json.expires_in - 60) * 1000,
  }));
}

/** À appeler au démarrage : traite le retour de Spotify (?code=…). */
export async function handleRedirect() {
  const query = new URLSearchParams(location.search);
  const code = query.get('code');
  if (!code) return;
  const saved = JSON.parse(sessionStorage.getItem('pkce') || 'null');
  history.replaceState(null, '', redirectUri());
  if (!saved || saved.state !== query.get('state')) return;
  if (saved.back) history.replaceState(null, '', redirectUri() + saved.back);
  await requestToken({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(),
    code_verifier: saved.verifier,
  });
}

/** Jours restants avant la reconnexion obligatoire (null si inconnu). */
export function daysLeft() {
  const since = read()?.since;
  return since ? Math.ceil(180 - (Date.now() - since) / 86400000) : null;
}

let refreshing = null;

export async function accessToken() {
  let tokens = read();
  if (!tokens) throw new Error('invalid_grant');
  if (Date.now() > tokens.expires) {
    refreshing ??= requestToken({ grant_type: 'refresh_token', refresh_token: tokens.refresh }, tokens)
      .finally(() => { refreshing = null; });
    await refreshing;
    tokens = read();
  }
  return tokens.access;
}
