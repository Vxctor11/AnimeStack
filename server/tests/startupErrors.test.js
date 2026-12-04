// QA-18: un error de configuración al arrancar sale en una sola línea, sin traza, y con código 1
// (BACK-16, R4-B5). Se lanza el proceso de verdad; no llega a escuchar ni a conectar.
// Las variables de server/.env pasan al hijo con el entorno, así no depende de su directorio.
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url));
const INVALID = 'DB_SSL_CA no tiene un certificado PEM válido';

function run(args, env) {
  const res = spawnSync(process.execPath, args, {
    cwd: SERVER_DIR, // lo que se pasa en env tiene prioridad sobre el .env que lea el hijo
    env: { ...process.env, NODE_ENV: 'test', PORT: '0', ...env },
    encoding: 'utf8',
    timeout: 20_000,
  });
  return { code: res.status, signal: res.signal, stdout: res.stdout, stderr: res.stderr };
}

function expectOneCleanLine(result, message) {
  expect(result.signal, 'el proceso no terminó solo (¿llegó a escuchar?)').toBeNull();
  expect(result.code).toBe(1);
  const lines = result.stderr.trim().split(/\r?\n/);
  expect(lines, result.stderr).toEqual([message]);
  expect(result.stderr).not.toMatch(/^\s+at /m);
  expect(result.stdout.trim()).toBe('');
}

describe('errores de configuración al arrancar (BACK-16, R4-B5)', () => {
  it('servidor (src/index.js) con DB_SSL_CA inválida → una línea en stderr y código 1', () => {
    expectOneCleanLine(run(['src/index.js'], { DB_SSL_CA: 'no es un pem' }), INVALID);
  });

  it('servidor con un bundle que tiene un bloque roto → la misma línea', () => {
    const value = '-----BEGIN CERTIFICATE----- AAAA -----END CERTIFICATE----- -----BEGIN CERTIFICATE----- MIIB*roto* -----END CERTIFICATE-----';
    expectOneCleanLine(run(['src/index.js'], { DB_SSL_CA: value }), INVALID);
  });

  it('servidor con otro error de configuración (JWT_SECRET corto) → también una sola línea', () => {
    expectOneCleanLine(run(['src/index.js'], { JWT_SECRET: 'corto' }), 'JWT_SECRET debe tener al menos 32 caracteres');
  });

  it('migración (scripts/migrate.js --test) con DB_SSL_CA inválida → una línea en stderr y código 1', () => {
    expectOneCleanLine(run(['scripts/migrate.js', '--test'], { DB_SSL_CA: 'no es un pem' }), INVALID);
  });
});
