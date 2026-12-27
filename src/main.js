import { createApp } from 'vue';
import App from './App.vue';
import './style.css';
import { applyScale } from './settings.js';

applyScale();

createApp(App).mount('#app');

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}
