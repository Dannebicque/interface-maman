// Accès à la Web API (ou données factices en mode démo).
import { DEMO, accessToken } from './auth.js';

export class SpeakerError extends Error {}

async function api(method, path, { query, body } = {}) {
  const url = new URL('https://api.spotify.com/v1' + path);
  Object.entries(query || {}).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: 'Bearer ' + (await accessToken()),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    const error = new Error(`${res.status} ${path} ${text}`);
    error.status = res.status;
    throw error;
  }
  // Certaines commandes répondent avec un corps vide ou non JSON.
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

const demo = {
  playing: false,
  volume: 60,
  n: 1,
  context: 'Mix du jour',
};

const demoState = () => ({
  is_playing: demo.playing,
  device: { volume_percent: demo.volume, name: 'Echo Cuisine' },
  context: demo.uri ? { uri: demo.uri } : null,
  item: { uri: 'spotify:track:demo' + demo.n, name: 'Titre de démonstration ' + demo.n, artists: [{ name: demo.context }] },
});

export async function devices() {
  if (DEMO) return [{ id: 'k', name: 'Echo Cuisine' }, { id: 's', name: 'Echo Salon' }];
  return (await api('GET', '/me/player/devices')).devices;
}

/** Playlists créées ou suivies par le compte, page par page. */
export async function playlists() {
  if (DEMO) return [{ name: 'Playlist de démonstration', uri: 'spotify:playlist:demo', owner: 'Vous', total: 12 }];
  const all = [];
  for (let offset = 0; ; offset += 50) {
    const page = await api('GET', '/me/playlists', { query: { limit: 50, offset } });
    all.push(...page.items.filter(Boolean).map((p) => ({
      name: p.name,
      uri: p.uri,
      owner: p.owner?.display_name ?? '',
      total: p.items?.total ?? p.tracks?.total,
      image: p.images?.[0]?.url,
    })));
    if (!page.next) return all;
  }
}

/** Pochettes des tuiles. Les mix de Spotify n'en ont pas : ils gardent leur couleur. */
export async function covers(uris) {
  if (DEMO) return {};
  const mine = await playlists().catch(() => []);
  const found = {};
  await Promise.all(uris.map(async (uri) => {
    const [, kind, id] = uri.split(':');
    let image = mine.find((p) => p.uri === uri)?.image;
    if (!image && (kind === 'album' || kind === 'artist')) {
      image = await api('GET', `/${kind}s/${id}`).then((r) => r.images?.[0]?.url).catch(() => undefined);
    }
    if (image) found[uri] = image;
  }));
  return found;
}

/** Retrouve l'enceinte de la pièce par son nom (tel que nommé dans l'app Alexa). */
async function deviceId(room) {
  const wanted = room.device.toLowerCase();
  const found = (await devices()).find((d) => d.name.toLowerCase() === wanted);
  if (!found) throw new SpeakerError(room.label);
  return found.id;
}

/** Toute commande adressée à une enceinte : un échec réseau côté enceinte devient SpeakerError. */
async function command(room, method, path, options = {}) {
  const id = await deviceId(room);
  try {
    await api(method, path, { ...options, query: { ...options.query, device_id: id } });
  } catch (error) {
    if (error.status === 404 || error.status >= 500) throw new SpeakerError(room.label);
    throw error;
  }
}

export async function play(room, what) {
  if (DEMO) {
    demo.playing = true;
    if (what) { demo.context = what.name; demo.uri = what.uri; demo.n = 1; }
    return;
  }
  let body;
  if (what) {
    body = what.uri.startsWith('spotify:track:') ? { uris: [what.uri] } : { context_uri: what.uri };
    // Reprise : on revient au même titre et au même endroit.
    if (what.position) body.position_ms = what.position;
    if (what.track && body.context_uri && /:(playlist|album):/.test(what.uri)) body.offset = { uri: what.track };
  }
  await command(room, 'PUT', '/me/player/play', { body });
}

export async function pause(room) {
  if (DEMO) { demo.playing = false; return; }
  await command(room, 'PUT', '/me/player/pause');
}

export async function skip(room, direction) {
  if (DEMO) { demo.n = Math.max(1, demo.n + (direction === 'next' ? 1 : -1)); demo.playing = true; return; }
  await command(room, 'POST', '/me/player/' + direction);
}

export async function setVolume(room, percent) {
  if (DEMO) { demo.volume = percent; return; }
  await command(room, 'PUT', '/me/player/volume', { query: { volume_percent: percent } });
}

/** Déplace la musique en cours vers une autre pièce. */
export async function transfer(room, keepPlaying) {
  if (DEMO) return;
  const id = await deviceId(room);
  try {
    await api('PUT', '/me/player', { body: { device_ids: [id], play: keepPlaying } });
  } catch (error) {
    if (error.status === 404 || error.status >= 500) throw new SpeakerError(room.label);
    throw error;
  }
}

export async function playbackState() {
  if (DEMO) return demoState();
  return api('GET', '/me/player');
}

export async function search(q) {
  if (DEMO) {
    return [
      { uri: 'spotify:track:ex1', name: q + ' (exemple)', detail: 'Titre · Artiste exemple' },
      { uri: 'spotify:album:ex2', name: 'Album ' + q, detail: 'Album · Artiste exemple' },
    ];
  }
  const res = await api('GET', '/search', { query: { q, type: 'track,album', limit: 8 } });
  const map = (kind) => (item) => ({
    uri: item.uri,
    name: item.name,
    detail: kind + ' · ' + item.artists.map((a) => a.name).join(', '),
    image: (item.album?.images ?? item.images)?.[0]?.url,
  });
  return [...res.tracks.items.map(map('Titre')), ...res.albums.items.map(map('Album'))];
}
