import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// O vídeo é uma página à parte: não entra no build do app.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  publicDir: false,
  server: { port: 4321, strictPort: true, fs: { allow: ['..'] } },
  build: { outDir: 'dist', emptyOutDir: true },
});
