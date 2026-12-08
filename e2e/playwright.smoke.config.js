// QA-30 (parte 2): smoke de solo lectura contra la copia desplegada (Worker de Cloudflare).
// Se lanza SOLO con BASE_URL: `BASE_URL=https://... npx playwright test -c playwright.smoke.config.js`.
// No levanta back ni front, no crea cuentas y no entra en la suite normal (playwright.config.js).
import { defineConfig } from '@playwright/test'

const baseURL = process.env.BASE_URL
if (!baseURL) throw new Error('Define BASE_URL, p. ej. BASE_URL=https://animestack.victorortiz928.workers.dev')

export default defineConfig({
  testDir: './smoke',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000, // Render puede tardar ~60 s en la primera petición si está dormido
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'es-ES',
  },
  projects: [
    { name: 'movil-375', use: { browserName: 'chromium', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
    { name: 'escritorio-1280', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
  ],
})
