import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // Same-origin cookies in development: the browser talks to Vite, Vite forwards to the API.
      '/api': {
        target: 'http://localhost:5092',
        changeOrigin: false,
      },
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
            },
            { name: 'motion', test: /node_modules[\\/](motion|motion-dom|motion-utils)[\\/]/ },
            {
              name: 'radix',
              test: /node_modules[\\/](radix-ui|@radix-ui)[\\/]/,
            },
            {
              name: 'table',
              test: /node_modules[\\/]@tanstack[\\/](react-table|table-core)[\\/]/,
            },
            { name: 'vendor', test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    css: false,
    // The React app tests render the full shell; parallel workers starve each other under
    // load and make Testing Library's default async timeout flaky.
    maxWorkers: 1,
  },
});
