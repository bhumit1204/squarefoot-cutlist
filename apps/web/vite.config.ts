import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the build also opens from a folder (Electron, later).
  base: './',
  plugins: [react()],
  // The 3D library is one large file, loaded only when a 3D view is shown.
  build: { chunkSizeWarningLimit: 600 },
});
