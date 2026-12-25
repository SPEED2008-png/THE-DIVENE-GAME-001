import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'Source/Shared'),
      '@frontend': path.resolve(__dirname, 'Source/Frontend'),
      '@game': path.resolve(__dirname, 'Source/GameClient'),
      '@localization': path.resolve(__dirname, 'Source/Localization'),
    },
  },
  test: {
    environment: 'node',
    include: ['Source/Tests/**/*.test.ts'],
    testTimeout: 15000,
  },
});
