<script setup>
// Dictée pour la recherche (Chrome : la voix est traitée par le service de Google).
import { onUnmounted, ref } from 'vue';

const emit = defineEmits(['text']);
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const listening = ref(false);
const problem = ref('');
let recognition = null;

function toggle() {
  if (listening.value) return recognition.stop();
  problem.value = '';
  recognition = new Recognition();
  recognition.lang = 'fr-FR';
  recognition.onresult = (e) => emit('text', e.results[0][0].transcript);
  recognition.onerror = () => { problem.value = 'Je n’ai pas entendu. Réessayez.'; };
  recognition.onend = () => { listening.value = false; };
  listening.value = true;
  recognition.start();
}

onUnmounted(() => recognition?.abort());
</script>

<template>
  <template v-if="Recognition">
    <button type="button" class="btn mic" :class="{ dark: listening }" @click="toggle">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </svg>
      {{ listening ? 'J’écoute…' : 'Parler' }}
    </button>
    <span v-if="problem" role="alert">{{ problem }}</span>
  </template>
</template>
