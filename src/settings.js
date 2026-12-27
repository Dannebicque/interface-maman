// Réglages enregistrés sur la tablette.
export const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
export const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));

export const CONFIG_KEY = 'musique.config';
export const SCALES = [['Normal', 1], ['Grand', 1.15], ['Très grand', 1.3]];
export const COLORS = [
  ['Orange', '#ffd9a8'], ['Vert', '#c4ead0'], ['Bleu', '#bfdcff'],
  ['Violet', '#d9ccff'], ['Rose', '#ffc9d2'], ['Jaune', '#f3e58f'],
];

export const applyScale = () =>
  document.documentElement.style.setProperty('--scale', load('musique.scale', 1));

export const isConfig = (c) =>
  Array.isArray(c?.rooms) && c.rooms.length > 0 && c.rooms.every((r) => r.label && r.device)
  && Array.isArray(c.tiles) && c.tiles.every((t) => typeof t.name === 'string');

/** La configuration faite sur la tablette l'emporte sur config.json. */
export async function loadConfig() {
  const local = load(CONFIG_KEY, null);
  if (isConfig(local)) return local;
  return (await fetch('./config.json', { cache: 'no-cache' })).json();
}
