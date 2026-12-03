/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// BASE_PATH is set by the deploy workflow ("/business-scope/" on GitHub Pages).
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  build: { target: 'es2020', sourcemap: true },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'pipeline/**/*.test.mjs'],
    environmentMatchGlobs: [['pipeline/**', 'node']],
    setupFiles: ['src/test/setup.ts'],
    restoreMocks: true,
  },
});
