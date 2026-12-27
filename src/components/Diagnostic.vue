<script setup>
// Page de configuration et de test (…/?config) : enceintes, playlists, essais de lecture.
import { computed, onMounted, ref } from 'vue';
import { login } from '../auth.js';
import * as spotify from '../spotify.js';
import { SCALES, applyScale, load as read, save } from '../settings.js';
import TileEditor from './TileEditor.vue';

const props = defineProps({ config: { type: Object, required: true } });

const devices = ref([]);
const playlists = ref([]);
const loading = ref(false);
const errors = ref([]);
const needsLogin = ref(false);
const status = ref('');
const scale = ref(read('musique.scale', 1));

function setScale(value) {
  scale.value = value;
  save('musique.scale', value);
  applyScale();
}
const log = ref([]);
const input = ref(props.config.tiles.find((t) => t.uri && !t.uri.includes('A_REMPLACER'))?.uri ?? '');

// Accepte aussi un lien « Partager » : https://open.spotify.com/intl-fr/playlist/ID?si=…
const uri = computed(() => {
  const link = input.value.match(/open\.spotify\.com\/(?:intl-[\w-]+\/)?(playlist|album|track|artist)\/([A-Za-z0-9]+)/);
  return link ? `spotify:${link[1]}:${link[2]}` : input.value.trim();
});

const roomOf = (device) =>
  props.config.rooms.find((r) => r.device.toLowerCase() === device.name.toLowerCase())?.label;
const missingRooms = computed(() =>
  props.config.rooms.filter((r) => !devices.value.some((d) => d.name.toLowerCase() === r.device.toLowerCase())));

const add = (text) => log.value.unshift(new Date().toLocaleTimeString('fr-FR') + '  ' + text);

function report(what, error) {
  if (error.status === 403 || error.message === 'invalid_grant') needsLogin.value = true;
  errors.value.push(`${what} : ${error.message}`);
}

async function load() {
  loading.value = true;
  errors.value = [];
  needsLogin.value = false;
  await Promise.all([
    spotify.devices().then((list) => {
      devices.value = list;
      add(list.length ? 'Enceintes : ' + list.map((d) => d.name).join(' | ') : 'Aucune enceinte visible');
    }).catch((e) => report('Enceintes', e)),
    spotify.playlists().then((list) => { playlists.value = list; }).catch((e) => report('Playlists', e)),
  ]);
  loading.value = false;
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    status.value = 'Copié : ' + text;
  } catch {
    status.value = 'Copie impossible, sélectionnez le texte : ' + text;
  }
}

async function start(room) {
  try {
    await spotify.play(room, { uri: uri.value, name: 'test' });
    add('Lecture envoyée sur ' + room.label);
  } catch (e) {
    add('Échec sur ' + room.label + ' : ' + e.message);
  }
}

onMounted(load);
</script>

<template>
  <main class="diagnostic">
    <h1>Configuration et test</h1>
    <p><a href="./">Retour à la musique</a></p>
    <div>
      <button type="button" class="btn dark" :disabled="loading" @click="load">
        {{ loading ? 'Chargement…' : 'Actualiser' }}
      </button>
    </div>
    <div v-if="errors.length" role="alert">
      <p v-for="e in errors" :key="e">{{ e }}</p>
      <p v-if="needsLogin">
        Il manque une autorisation : reconnectez-vous, puis rouvrez cette page.
        <button type="button" class="btn" @click="login">Reconnecter Spotify</button>
      </p>
    </div>
    <p role="status">{{ status }}</p>

    <h2 id="size-title">Taille du texte</h2>
    <div role="group" aria-labelledby="size-title" class="pair">
      <button
        v-for="[label, value] in SCALES" :key="value" type="button" class="btn" :class="{ dark: scale === value }"
        :aria-pressed="scale === value" @click="setScale(value)"
      >{{ label }}</button>
    </div>

    <TileEditor v-if="!loading" :config="config" :playlists="playlists" :devices="devices" />

    <h2>Enceintes visibles ({{ devices.length }})</h2>
    <ul class="rows">
      <li v-for="d in devices" :key="d.id ?? d.name">
        <div>
          <strong>{{ d.name }}</strong>
          <span>
            {{ d.type }}<template v-if="d.is_active"> · active</template>
            <template v-if="d.supports_volume === false"> · volume non réglable</template>
            <template v-if="roomOf(d)"> · configurée : {{ roomOf(d) }}</template>
          </span>
        </div>
        <button type="button" class="btn" :aria-label="'Copier le nom ' + d.name" @click="copy(d.name)">Copier le nom</button>
      </li>
    </ul>
    <p v-for="r in missingRooms" :key="r.label">
      « {{ r.device }} » ({{ r.label }}) n’est pas visible : vérifiez le nom dans config.json ou réveillez l’enceinte.
    </p>

    <h2>Playlists du compte ({{ playlists.length }})</h2>
    <p>Les mix de Spotify peuvent manquer : collez leur lien « Partager » dans le champ d’essai.</p>
    <ul class="rows">
      <li v-for="p in playlists" :key="p.uri">
        <div>
          <strong>{{ p.name }}</strong>
          <span>{{ p.owner }}<template v-if="p.total != null"> · {{ p.total }} titres</template></span>
          <code>{{ p.uri }}</code>
        </div>
        <button type="button" class="btn" :aria-label="'Essayer ' + p.name" @click="input = p.uri; status = p.name + ' prête à essayer'">Essayer</button>
        <button type="button" class="btn" :aria-label="'Copier l’adresse de ' + p.name" @click="copy(p.uri)">Copier</button>
      </li>
    </ul>

    <h2>Essai de lecture</h2>
    <label for="uri">Adresse ou lien Spotify</label>
    <input id="uri" v-model="input" placeholder="spotify:playlist:… ou https://open.spotify.com/…">
    <p v-if="uri !== input.trim()"><code>{{ uri }}</code> <button type="button" class="btn" @click="copy(uri)">Copier</button></p>
    <div class="pair">
      <button v-for="r in config.rooms" :key="r.label" type="button" class="btn" :disabled="!uri" @click="start(r)">
        Lancer : {{ r.label }}
      </button>
    </div>
    <ul aria-live="polite">
      <li v-for="(line, i) in log" :key="i">{{ line }}</li>
    </ul>
  </main>
</template>
