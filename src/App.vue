<script setup>
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from 'vue';
import { DEMO, daysLeft, handleRedirect, isConnected, login } from './auth.js';
import { load, loadConfig, save } from './settings.js';
import { keepAwakeOnPower } from './wakelock.js';
import VoiceButton from './components/VoiceButton.vue';
import * as spotify from './spotify.js';
import MediaList from './components/MediaList.vue';
import Diagnostic from './components/Diagnostic.vue';

const params = new URLSearchParams(location.search);
const diagnostic = params.has('config') || params.has('test');

const config = ref(null);
const connected = ref(false);
const fatal = ref('');
const tab = ref('lists');
const roomIndex = ref(load('musique.room', 0));
const kept = ref(load('musique.kept', []));
const state = ref(null);
const currentTile = ref('');
const covers = ref({});
const last = ref(load('musique.last', null));
const pending = ref('');
const remaining = ref(null);
const query = ref('');
const results = ref([]);
const searched = ref(false);
const busy = ref(false);
const info = ref('');

const dialog = ref(null);
const retryButton = ref(null);
const failures = ref(0);
const failedRoom = ref('');
let lastAction = null;
let timer = null;

watch(roomIndex, (v) => save('musique.room', v));
watch(kept, (v) => save('musique.kept', v), { deep: true });
watch(last, (v) => save('musique.last', v));

const room = computed(() => config.value?.rooms[roomIndex.value] ?? config.value?.rooms[0]);
const playing = computed(() => Boolean(state.value?.is_playing));
const track = computed(() => state.value?.item ?? null);
const volume = computed(() => Math.round((state.value?.device?.volume_percent ?? 60) / 20));
const isKept = (uri) => kept.value.some((k) => k.uri === uri);

function toggleKeep(item) {
  kept.value = isKept(item.uri) ? kept.value.filter((k) => k.uri !== item.uri) : [...kept.value, item];
}

const keepTrack = () => toggleKeep({
  uri: track.value.uri,
  name: track.value.name,
  detail: 'Titre · ' + track.value.artists.map((a) => a.name).join(', '),
  image: track.value.album?.images?.[0]?.url,
});

/** Retient ce qui joue, pour la tuile « Reprendre ». */
function remember() {
  const s = state.value;
  if (!s?.is_playing || !s.item) return;
  const uri = s.context?.uri ?? s.item.uri;
  const known = [...config.value.tiles, ...kept.value, ...results.value].find((i) => i.uri === uri)
    ?? (last.value?.uri === uri ? last.value : null);
  last.value = { uri, name: known?.name ?? s.item.name, track: s.item.uri, position: s.progress_ms ?? 0 };
}

function handle(error) {
  if (error instanceof spotify.SpeakerError) {
    failures.value += 1;
    failedRoom.value = error.message;
    nextTick(() => {
      if (!dialog.value.open) dialog.value.showModal();
      retryButton.value.focus();
    });
  } else if (error.message === 'invalid_grant') {
    connected.value = false;
  } else {
    console.error(error);
    info.value = 'Cela n’a pas marché. Réessayez dans un instant.';
  }
}

async function refresh() {
  if (!connected.value || document.hidden) return;
  try {
    state.value = await spotify.playbackState();
    remember();
    remaining.value = DEMO ? null : daysLeft();
  } catch (error) {
    if (error.message === 'invalid_grant') connected.value = false;
  }
}

async function run(key, action) {
  if (busy.value) return;
  busy.value = true;
  pending.value = key;
  info.value = '';
  lastAction = [key, action];
  try {
    await action();
    failures.value = 0;
    // Spotify met un court instant à refléter la commande.
    await new Promise((r) => setTimeout(r, DEMO ? 0 : 700));
    await refresh();
  } catch (error) {
    handle(error);
  } finally {
    busy.value = false;
    pending.value = '';
  }
}

const listen = (item, key = item.uri) => run(key, async () => {
  await spotify.play(room.value, item);
  currentTile.value = item.uri;
  // La reprise garde le nom choisi (playlist, album…).
  last.value = { uri: item.uri, name: item.name, track: item.track, position: item.position ?? 0 };
});
const resume = () => listen(last.value, 'resume');
const toggle = () => run('toggle', () => (playing.value ? spotify.pause(room.value) : spotify.play(room.value)));
const skip = (direction) => run(direction, () => spotify.skip(room.value, direction));
const louder = (step) => run(step > 0 ? 'louder' : 'quieter',
  () => spotify.setVolume(room.value, Math.min(5, Math.max(0, volume.value + step)) * 20));

function chooseRoom(index) {
  if (busy.value) return;
  roomIndex.value = index;
  if (track.value) run('room' + index, () => spotify.transfer(room.value, playing.value));
}

async function doSearch() {
  if (!query.value.trim()) return;
  document.activeElement?.blur(); // referme le clavier de la tablette
  info.value = '';
  try {
    results.value = await spotify.search(query.value.trim());
    searched.value = true;
  } catch (error) {
    handle(error);
  }
}

function retry() {
  dialog.value.close();
  run(...lastAction);
}

onMounted(async () => {
  try {
    config.value = await loadConfig();
    await handleRedirect();
  } catch (error) {
    console.error(error);
    fatal.value = 'La musique ne démarre pas. Appelle David.';
    if (!config.value) return;
    fatal.value = '';
  }
  connected.value = isConnected();
  keepAwakeOnPower();
  await refresh();
  if (connected.value && !diagnostic) {
    spotify.covers(config.value.tiles.map((t) => t.uri).filter(Boolean)).then((found) => { covers.value = found; });
  }
  timer = setInterval(refresh, 5000);
  document.addEventListener('visibilitychange', refresh);
});

onUnmounted(() => {
  clearInterval(timer);
  document.removeEventListener('visibilitychange', refresh);
});
</script>

<template>
  <p v-if="fatal" class="full">{{ fatal }}</p>

  <main v-else-if="config && !connected" class="full">
    <h1>La musique est déconnectée</h1>
    <p>Appelle David pour la reconnecter.</p>
    <button class="btn dark" type="button" @click="login">Connecter Spotify</button>
  </main>

  <Diagnostic v-else-if="config && diagnostic" :config="config" />

  <div v-else-if="config" class="screen">
    <main class="left">
      <h1 class="sr-only">Ma musique</h1>
      <nav aria-label="Choisir ma musique" class="tabs">
        <button
          v-for="[id, label] in [['lists', 'Mes listes'], ['search', 'Chercher'], ['kept', 'Gardés']]"
          :key="id" type="button" class="btn" :class="{ dark: tab === id }"
          :aria-pressed="tab === id" @click="tab = id"
        >{{ label }}</button>
      </nav>

      <p v-if="remaining !== null && remaining <= 14" class="warning" role="status">
        La musique va bientôt se déconnecter. Appelle David cette semaine.
      </p>
      <p v-if="info" class="info" role="alert">{{ info }}</p>

      <button v-if="tab === 'lists' && last" type="button" class="btn resume" @click="resume">
        {{ pending === 'resume' ? 'Un instant…' : 'Reprendre : ' + last.name }}
      </button>

      <ul v-if="tab === 'lists'" class="tiles">
        <li v-for="tile in config.tiles" :key="tile.name">
          <button
            type="button" class="tile" :style="{ background: tile.color }"
            :disabled="!tile.uri" :aria-pressed="currentTile === tile.uri && Boolean(tile.uri)"
            @click="listen(tile)"
          >
            <img v-if="covers[tile.uri]" :src="covers[tile.uri]" alt="">
            <span class="text">
              <strong>{{ tile.name }}</strong>
              <span>{{ pending === tile.uri ? 'Un instant…' : !tile.uri ? 'Pas encore prête' : currentTile === tile.uri ? '✓ Choisie' : tile.note }}</span>
            </span>
          </button>
        </li>
      </ul>

      <template v-else-if="tab === 'search'">
        <form role="search" class="search" @submit.prevent="doSearch">
          <label for="q">Un chanteur, une chanson ou un album</label>
          <div>
            <input id="q" v-model="query" type="search" enterkeyhint="search">
            <button class="btn dark" type="submit">Chercher</button>
            <VoiceButton @text="(text) => { query = text; doSearch(); }" />
          </div>
        </form>
        <p v-if="searched && !results.length" role="status">Rien trouvé.</p>
        <MediaList :items="results" :pending="pending" :is-kept="isKept" keep-label="Gardé ✓" @play="listen" @keep="toggleKeep" />
      </template>

      <template v-else>
        <p v-if="!kept.length">Rien pour l’instant. Touchez « Garder » sur une musique que vous aimez.</p>
        <MediaList :items="kept" :pending="pending" :is-kept="isKept" keep-label="Retirer" @play="listen" @keep="toggleKeep" />
      </template>
    </main>

    <section class="player" aria-label="Lecture en cours">
      <div role="group" aria-label="Où écouter" class="pair">
        <button
          v-for="(r, i) in config.rooms" :key="r.label" type="button" class="btn" :class="{ dark: i === roomIndex }"
          :aria-pressed="i === roomIndex" @click="chooseRoom(i)"
        >{{ pending === 'room' + i ? 'Un instant…' : (i === roomIndex ? '✓ ' : '') + r.label }}</button>
      </div>

      <div aria-live="polite" class="now">
        <img v-if="track?.album?.images?.[0]" :src="track.album.images[0].url" alt="">
        <span>{{ pending ? 'Un instant…' : (playing ? 'Ça joue' : 'En pause') + ' : ' + room.label.toLowerCase() }}</span>
        <strong>{{ track?.name ?? 'Choisissez une musique' }}</strong>
        <span>{{ track?.artists.map((a) => a.name).join(', ') }}</span>
      </div>

      <button type="button" class="btn dark play" :aria-disabled="busy" @click="toggle">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path :d="playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'" />
        </svg>
        {{ pending === 'toggle' ? 'Un instant…' : playing ? 'Pause' : 'Écouter' }}
      </button>

      <div class="pair">
        <button type="button" class="btn" @click="skip('previous')">{{ pending === 'previous' ? 'Un instant…' : 'Précédente' }}</button>
        <button type="button" class="btn" @click="skip('next')">{{ pending === 'next' ? 'Un instant…' : 'Suivante' }}</button>
      </div>

      <button type="button" class="btn keep" :disabled="!track" :aria-pressed="Boolean(track) && isKept(track.uri)" @click="keepTrack">
        {{ track && isKept(track.uri) ? 'Gardé ✓' : 'Garder ce titre' }}
      </button>

      <div>
        <p class="volume-label" aria-live="polite">Volume : {{ volume }} sur 5</p>
        <div class="pair">
          <button type="button" class="btn" @click="louder(-1)">{{ pending === 'quieter' ? 'Un instant…' : 'Moins fort' }}</button>
          <button type="button" class="btn" @click="louder(1)">{{ pending === 'louder' ? 'Un instant…' : 'Plus fort' }}</button>
        </div>
      </div>

      <p v-if="DEMO" class="demo">Mode démonstration : aucun son.</p>
    </section>

    <dialog ref="dialog" aria-labelledby="err-title" aria-describedby="err-text">
      <h2 id="err-title">L’enceinte « {{ failedRoom }} » ne répond pas</h2>
      <p id="err-text">Dites à voix haute, près d’elle :<br><strong>« Alexa, mets Spotify »</strong><br>puis touchez Réessayer.</p>
      <p v-if="failures > 2"><strong>Ça ne marche toujours pas ? Appelle David.</strong></p>
      <button ref="retryButton" type="button" class="btn dark" @click="retry">Réessayer</button>
      <button type="button" class="btn" @click="dialog.close()">Fermer</button>
    </dialog>
  </div>
</template>
