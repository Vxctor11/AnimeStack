import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { NODE_ENV: 'test' },
    setupFiles: ['./tests/setup.js'],
    // Todas las pruebas comparten la base animestack_test: correrlas en serie.
    fileParallelism: false,
  },
});
