import { defineConfig } from 'vite';

export default defineConfig({
  root: 'studio',
  base: './',
  server: {
    port: 5174,
    host: true,
  },
  build: {
    outDir: '../dist-studio',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    minify: 'esbuild',
  },
});
