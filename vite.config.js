import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Spotify refuse « localhost » en URL de retour : on sert sur 127.0.0.1.
export default defineConfig({
  base: './',
  plugins: [vue()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 5173, strictPort: true },
});
