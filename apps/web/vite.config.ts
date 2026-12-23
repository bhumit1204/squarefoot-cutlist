import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the build also opens from a folder (Electron, later).
  base: './',
  plugins: [react()],
  // The 3D library is one large file, loaded only when a 3D view is shown.
  // The server that `pnpm dev` starts as well. It checks the host, so that stays as it is.
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false, xfwd: true } } },
  build: { chunkSizeWarningLimit: 600 },
});
