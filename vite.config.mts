import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    // The Three.js prototype is a lazy chunk; its size is expected.
    chunkSizeWarningLimit: 700,
  },
});
