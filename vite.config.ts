import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  root: '.',
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'Source/Shared'),
      '@frontend': path.resolve(__dirname, 'Source/Frontend'),
      '@game': path.resolve(__dirname, 'Source/GameClient'),
      '@localization': path.resolve(__dirname, 'Source/Localization'),
    },
  },
  build: {
    outDir: 'Generated/FrontendBuild',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:4000',
        ws: true,
      },
    },
  },
});
