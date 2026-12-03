// QA-15: SSL hacia MySQL a partir de DB_SSL_CA (BACK-13). Sin conexión TLS real: solo las opciones.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { dbSslOptions } from '../src/dbSsl.js';

// No hace falta un certificado válido: dbSslOptions no interpreta el PEM.
const PEM = ['-----BEGIN CERTIFICATE-----', 'MIIEQTCCAqmgAwIBAgIUQ0FfYWl2ZW4tdGVzdA==', 'AbCdEf0123456789+/==', '-----END CERTIFICATE-----'].join('\n');
const SSL = { ca: PEM, rejectUnauthorized: true, verifyIdentity: true };

describe('dbSslOptions (BACK-13)', () => {
  it.each([
    ['undefined', undefined],
    ['null', null],
    ['vacía', ''],
    ['solo espacios y saltos', '  \n\t '],
    ['solo "\\n" literales', '\\n\\n'],
  ])('%s → sin ssl', (_, value) => {
    const options = dbSslOptions(value);
    expect(options).toEqual({});
    expect(options.ssl).toBeUndefined();
  });

  it('PEM con saltos de línea reales → ssl con ca, rejectUnauthorized y verifyIdentity', () => {
    expect(dbSslOptions(PEM)).toEqual({ ssl: SSL });
  });

  it('PEM en una sola línea con "\\n" literales → se normaliza al mismo PEM', () => {
    const oneLine = PEM.replaceAll('\n', '\\n');
    expect(oneLine).not.toContain('\n');
    expect(dbSslOptions(oneLine)).toEqual({ ssl: SSL });
  });

  it('recorta espacios y saltos sobrantes alrededor (p. ej. un "\\n" final)', () => {
    expect(dbSslOptions(`  ${PEM}\n\n`)).toEqual({ ssl: SSL });
    expect(dbSslOptions(`${PEM.replaceAll('\n', '\\n')}\\n`)).toEqual({ ssl: SSL });
  });

  it('no deja "\\n" literales en el ca', () => {
    const { ssl } = dbSslOptions(PEM.replaceAll('\n', '\\n'));
    expect(ssl.ca).not.toContain('\\n');
    expect(ssl.ca.split('\n')).toHaveLength(4);
  });
});

describe('config.db usa DB_SSL_CA (BACK-13)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const loadConfig = async (value) => {
    vi.stubEnv('DB_SSL_CA', value);
    vi.resetModules();
    return (await import('../src/config.js')).config;
  };

  it('sin DB_SSL_CA, config.db no lleva ssl (igual que antes)', async () => {
    const config = await loadConfig('');
    expect(config.db).not.toHaveProperty('ssl');
  });

  it('con DB_SSL_CA, config.db.ssl lleva las tres opciones', async () => {
    const config = await loadConfig(PEM.replaceAll('\n', '\\n'));
    expect(config.db.ssl).toEqual(SSL);
    // El resto de la conexión no cambia.
    expect(config.db).toEqual(expect.objectContaining({ user: process.env.DB_USER, database: process.env.DB_NAME_TEST }));
  });
});
