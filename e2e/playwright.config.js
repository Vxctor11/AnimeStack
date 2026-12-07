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
      // Igual que `node src/index.js`, pero guarda la salida en e2e/.logs/back.log: el E2E de
      // recuperar la contraseña lee ahí el enlace del transporte `log` del correo (C-9, QA-25).
      command: 'node ../e2e/support/back-with-log.js',
      cwd: '../server',
      url: `http://localhost:${BACK_PORT}/api/health`,
      env: {
        PORT: String(BACK_PORT),
        NODE_ENV: 'test',
        CATALOG_PROVIDER: 'fixture',
        // Sin clave → transporte `log` (nunca un correo real desde el E2E); el enlace apunta al front del E2E.
        RESEND_API_KEY: '',
        PUBLIC_APP_URL: `http://localhost:${FRONT_PORT}`,
      },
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
