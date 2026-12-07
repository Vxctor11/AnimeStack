// QA-25: en producción sin RESEND_API_KEY el servidor no arranca (contrato C-9; BACK-21), con un
// mensaje claro en una línea, igual que con CATALOG_PROVIDER=fixture (ver startupErrors.test.js).
// Se lanza el proceso de verdad.
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url));

// Un valor undefined quita la variable del entorno del hijo.
function run(env, timeout = 20_000) {
  // CATALOG_PROVIDER=rapidapi: fixture tampoco arranca en producción y taparía lo que se prueba.
  const childEnv = { ...process.env, PORT: '0', CATALOG_PROVIDER: 'rapidapi', ...env };
  for (const [k, v] of Object.entries(childEnv)) if (v === undefined) delete childEnv[k];
  const res = spawnSync(process.execPath, ['src/index.js'], {
    cwd: SERVER_DIR,
    env: childEnv,
    encoding: 'utf8',
    timeout,
  });
  return { code: res.status, signal: res.signal, stdout: res.stdout, stderr: res.stderr };
}

describe('arranque y transporte del correo (C-9)', () => {
  it.each([
    ['sin la variable', { RESEND_API_KEY: undefined }],
    ['vacía', { RESEND_API_KEY: '' }],
    ['solo espacios', { RESEND_API_KEY: '   ' }],
  ])('producción con RESEND_API_KEY %s → no arranca: una línea que nombra la variable y código 1', (_name, extra) => {
    const result = run({ NODE_ENV: 'production', ...extra });
    expect(result.signal, 'el proceso no terminó solo (¿llegó a escuchar?)').toBeNull();
    expect(result.code).toBe(1);
    const lines = result.stderr.trim().split(/\r?\n/);
    expect(lines, result.stderr).toHaveLength(1);
    expect(lines[0]).toMatch(/RESEND_API_KEY/);
    expect(result.stderr).not.toMatch(/^\s+at /m);
    expect(result.stdout.trim()).toBe('');
  }, 25_000);

  it('producción con clave → no falla por el correo (llega a escuchar o falla por otra cosa)', () => {
    const result = run({ NODE_ENV: 'production', RESEND_API_KEY: 're_qa_no_es_real' }, 8_000);
    expect(result.stderr).not.toMatch(/RESEND_API_KEY/);
  }, 15_000);

  it('fuera de producción sin clave → arranca (transporte log)', () => {
    const result = run({ NODE_ENV: 'test', RESEND_API_KEY: '' }, 8_000);
    expect(result.stderr).not.toMatch(/RESEND_API_KEY/);
    // Lo corta el timeout: estaba escuchando.
    expect(result.signal).not.toBeNull();
  }, 15_000);
});
