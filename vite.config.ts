import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173, open: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000, // Rapier compat ships its WASM inline
    rolldownOptions: {
      output: {
        // three.js changes rarely: keep it in its own file so repeat visits only re-download app code.
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
      },
      // Two pages: the city, and the analytics dashboard.
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        analytics: resolve(import.meta.dirname, 'analytics.html'),
        apartments: resolve(import.meta.dirname, 'apartments.html'),
      },
    },
  },
  optimizeDeps: {
    // Rapier's compat build embeds its WASM; pre-bundling it is unnecessary.
    exclude: ['@dimforge/rapier3d-compat'],
  },
});
