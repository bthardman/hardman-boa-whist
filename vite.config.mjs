import { svelte } from '@sveltejs/vite-plugin-svelte';
import { saveAppForOffline } from './pwa/plugin.mjs';

export default {
  plugins: [svelte(), saveAppForOffline()],
  // In development the stats come through the game server (see server/gameServer.ts).
  server: { proxy: { '/api': 'http://localhost:3000' } },
};
