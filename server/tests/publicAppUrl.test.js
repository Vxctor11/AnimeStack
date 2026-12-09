// BACK-30: PUBLIC_APP_URL (la dirección del front en los enlaces de los correos) debe ser https en
// producción; fuera de producción vale http (localhost, E2E). Se importa config.js en un proceso
// aparte porque lee el entorno al cargarse. Las variables vacías (no ausentes) evitan que dotenv
// cargue el valor de server/.env.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url));
const MESSAGE = 'PUBLIC_APP_URL debe empezar por https:// en producción, p. ej. https://animestack.online';

function loadConfig(env) {
  const res = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', "const { config } = await import('./src/config.js'); console.log(config.mail.appUrl);"],
    {
      cwd: SERVER_DIR,
      env: {
        ...process.env,
        JWT_SECRET: 'x'.repeat(40),
        RESEND_API_KEY: 're_test_no_es_real',
        CATALOG_PROVIDER: 'rapidapi',
        PUBLIC_APP_URL: '',
        CLIENT_ORIGIN: '',
        ...env,
      },
      encoding: 'utf8',
      timeout: 20_000,
    },
  );
  return { code: res.status, stdout: res.stdout.trim(), stderr: res.stderr };
}

describe('PUBLIC_APP_URL y https en producción (BACK-30)', () => {
  it('producción + http:// → no arranca, con el mensaje en español', () => {
    const r = loadConfig({ NODE_ENV: 'production', PUBLIC_APP_URL: 'http://animestack.online' });
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain(MESSAGE);
  }, 25_000);

  it('producción + https:// → ok (sin barra final)', () => {
    const r = loadConfig({ NODE_ENV: 'production', PUBLIC_APP_URL: 'https://animestack.online/' });
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).toBe('https://animestack.online');
  }, 25_000);

  it('producción sin PUBLIC_APP_URL: usa CLIENT_ORIGIN, y con https sigue funcionando', () => {
    const r = loadConfig({ NODE_ENV: 'production', CLIENT_ORIGIN: 'https://animestack.online' });
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).toBe('https://animestack.online');
  }, 25_000);

  it('producción sin PUBLIC_APP_URL y con CLIENT_ORIGIN http:// (o sin él) → no arranca', () => {
    expect(loadConfig({ NODE_ENV: 'production', CLIENT_ORIGIN: 'http://animestack.online' }).stderr).toContain(MESSAGE);
    expect(loadConfig({ NODE_ENV: 'production' }).stderr).toContain(MESSAGE); // el valor por defecto es http://localhost:5174
  }, 40_000);

  it('test y desarrollo + http:// → ok', () => {
    for (const NODE_ENV of ['test', 'development']) {
      const r = loadConfig({ NODE_ENV, PUBLIC_APP_URL: 'http://localhost:5174' });
      expect(r.code, r.stderr).toBe(0);
      expect(r.stdout).toBe('http://localhost:5174');
    }
  }, 40_000);

  it('un valor que no es una dirección sigue fallando con el mensaje de siempre', () => {
    const r = loadConfig({ NODE_ENV: 'test', PUBLIC_APP_URL: 'animestack.online' });
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain('PUBLIC_APP_URL debe ser una dirección http(s)');
  }, 25_000);
});
