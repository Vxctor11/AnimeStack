import { defineConfig } from '@playwright/test'
import { BACK_PORT, FRONT_PORT } from './ports.js'

// Levanta back (catálogo `fixture`, sin red; base *_test) y front (Vite) en puertos propios.
// Las credenciales de MySQL salen de server/.env (o de DOTENV_CONFIG_PATH). Ver README.md.
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${FRONT_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'es-ES',
  },
  projects: [
    { name: 'movil-375', use: { browserName: 'chromium', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
    { name: 'escritorio-1280', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    {
      command: 'node src/index.js',
      cwd: '../server',
      url: `http://localhost:${BACK_PORT}/api/health`,
      env: { PORT: String(BACK_PORT), NODE_ENV: 'test', CATALOG_PROVIDER: 'fixture' },
      reuseExistingServer: false,
      timeout: 30_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'node node_modules/vite/bin/vite.js --config ../e2e/vite.e2e.config.js',
      cwd: '../client',
      url: `http://localhost:${FRONT_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
