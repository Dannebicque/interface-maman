<script setup>
// Choix des tuiles et des enceintes, enregistré sur la tablette.
import { ref } from 'vue';
import { COLORS, CONFIG_KEY, isConfig, load, save } from '../settings.js';

const props = defineProps({
  config: { type: Object, required: true },
  playlists: { type: Array, required: true },
  devices: { type: Array, required: true },
});

const saved = load(CONFIG_KEY, null);
const draft = ref(JSON.parse(JSON.stringify(isConfig(saved) ? saved : props.config)));
const local = ref(Boolean(load(CONFIG_KEY, null)));
const chosen = ref('');
const message = ref('');

function persist(text = 'Enregistré sur cet appareil.') {
  if (!isConfig(draft.value)) return;
  save(CONFIG_KEY, draft.value);
  local.value = true;
  message.value = text;
}

function add() {
  const playlist = props.playlists.find((p) => p.uri === chosen.value);
  if (!playlist) return;
  draft.value.tiles.push({
    name: playlist.name, note: 'Notre liste', uri: playlist.uri,
    color: COLORS[draft.value.tiles.length % COLORS.length][1],
  });
  persist(playlist.name + ' ajoutée.');
}

function move(index, step) {
  const tiles = draft.value.tiles;
  [tiles[index], tiles[index + step]] = [tiles[index + step], tiles[index]];
  persist('Ordre modifié.');
}

function remove(index) {
  if (!confirm(`Retirer la tuile « ${draft.value.tiles[index].name} » ?`)) return;
  draft.value.tiles.splice(index, 1);
  persist('Tuile retirée.');
}

function reset() {
  if (!confirm('Oublier les réglages de cet appareil et revenir à config.json ?')) return;
  localStorage.removeItem(CONFIG_KEY);
  location.reload();
}

function download() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(draft.value, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'config.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function upload(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!isConfig(data)) throw new Error();
    draft.value = data;
    persist('Configuration importée.');
  } catch {
    message.value = 'Ce fichier n’est pas une configuration valide.';
  }
}
</script>

<template>
  <section class="editor" aria-labelledby="editor-title">
    <h2 id="editor-title">Mes tuiles ({{ draft.tiles.length }})</h2>
    <p>
      {{ local ? 'Cet appareil utilise ses propres réglages : config.json est ignoré.' : 'Réglages lus dans config.json.' }}
      Rechargez la page de musique pour voir les changements.
    </p>

    <ul class="rows">
      <li v-for="(tile, i) in draft.tiles" :key="i">
        <fieldset>
          <legend class="sr-only">Tuile {{ i + 1 }}</legend>
          <label>Nom <input v-model="tile.name" @change="persist()"></label>
          <label>Sous-titre <input v-model="tile.note" @change="persist()"></label>
          <label>Couleur
            <select v-model="tile.color" :style="{ background: tile.color }" @change="persist()">
              <option v-for="[label, value] in COLORS" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>
          <label class="wide">Adresse <input v-model.trim="tile.uri" @change="persist()"></label>
          <div class="wide actions">
            <button type="button" class="btn" :disabled="i === 0" :aria-label="'Monter ' + tile.name" @click="move(i, -1)">Monter</button>
            <button type="button" class="btn" :disabled="i === draft.tiles.length - 1" :aria-label="'Descendre ' + tile.name" @click="move(i, 1)">Descendre</button>
            <button type="button" class="btn" :aria-label="'Retirer ' + tile.name" @click="remove(i)">Retirer</button>
          </div>
        </fieldset>
      </li>
    </ul>

    <label for="add">Ajouter une playlist</label>
    <div class="actions">
      <select id="add" v-model="chosen">
        <option value="" disabled>Choisir…</option>
        <option v-for="p in playlists" :key="p.uri" :value="p.uri">{{ p.name }}</option>
      </select>
      <button type="button" class="btn dark" :disabled="!chosen" @click="add">Ajouter la tuile</button>
    </div>

    <h2>Enceintes des pièces</h2>
    <label v-for="(room, i) in draft.rooms" :key="i">{{ room.label }}
      <select v-model="room.device" @change="persist()">
        <option v-if="!devices.some((d) => d.name === room.device)" :value="room.device">{{ room.device }} (non visible)</option>
        <option v-for="d in devices" :key="d.name" :value="d.name">{{ d.name }}</option>
      </select>
    </label>

    <p role="status">{{ message }}</p>
    <div class="actions">
      <button type="button" class="btn" @click="download">Exporter</button>
      <label class="btn file">Importer <input type="file" accept="application/json,.json" class="sr-only" @change="upload"></label>
      <button type="button" class="btn" :disabled="!local" @click="reset">Revenir à config.json</button>
    </div>
  </section>
</template>
