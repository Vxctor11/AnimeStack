import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { NODE_ENV: 'test' },
    // Las pruebas con base de datos comparten animestack_test: correrlas en serie.
    fileParallelism: false,
  },
});
