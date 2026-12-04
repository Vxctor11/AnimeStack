// QA-15 / QA-17: SSL hacia MySQL a partir de DB_SSL_CA (BACK-13, BACK-15). Sin conexión TLS real:
// solo las opciones. BACK-15 rearma cada bloque BEGIN/END a 64 caracteres por línea.
import tls from 'node:tls';
import { X509Certificate } from 'node:crypto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { dbSslOptions } from '../src/dbSsl.js';

const BEGIN = '-----BEGIN CERTIFICATE-----';
const END = '-----END CERTIFICATE-----';
const INVALID = 'DB_SSL_CA no tiene un certificado PEM válido';

// Cuerpo base64 determinista (no hace falta un certificado real): 3 líneas de 64 y una de 28.
const body = (seed) => Buffer.from(Array.from({ length: 165 }, (_, i) => (i * 31 + seed) % 256)).toString('base64');
const toPem = (b64) => [BEGIN, ...b64.match(/.{1,64}/g), END].join('\n');

const BODY_A = body(7);
const BODY_B = body(101);
const PEM = toPem(BODY_A); // ya normalizado: así lo devuelve dbSslOptions
const PEM_B = toPem(BODY_B);
const ssl = (ca) => ({ ssl: { ca, rejectUnauthorized: true, verifyIdentity: true } });

describe('dbSslOptions: sin valor (BACK-13)', () => {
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
});

describe('dbSslOptions: formas de pegar el certificado (BACK-13, BACK-15)', () => {
  it('el PEM de prueba tiene líneas de 64 (salvo la última)', () => {
    const lines = PEM.split('\n').slice(1, -1);
    expect(lines.slice(0, -1).every((l) => l.length === 64)).toBe(true);
    expect(lines.at(-1).length).toBeLessThan(64);
  });

  it.each([
    ['saltos reales', PEM],
    ['CRLF reales', PEM.replaceAll('\n', '\r\n')],
    ['"\\n" literales en una sola línea', PEM.replaceAll('\n', '\\n')],
    ['"\\r\\n" literales', PEM.replaceAll('\n', '\\r\\n')],
    ['espacios en lugar de saltos (Render)', PEM.replaceAll('\n', ' ')],
    ['entre comillas dobles', `"${PEM}"`],
    ['entre comillas simples y con "\\n" literales', `'${PEM.replaceAll('\n', '\\n')}'`],
    ['con espacios y saltos sobrantes alrededor', `  \n${PEM}\n\n  `],
    ['con un "\\n" literal al final', `${PEM.replaceAll('\n', '\\n')}\\n`],
  ])('%s → el mismo PEM normalizado, con las tres opciones', (_, value) => {
    expect(dbSslOptions(value)).toEqual(ssl(PEM));
  });

  it('un cuerpo en una sola línea larga se rearma a 64 caracteres por línea', () => {
    const oneLongLine = `${BEGIN}\n${BODY_A}\n${END}`;
    expect(dbSslOptions(oneLongLine)).toEqual(ssl(PEM));
  });

  it('el resultado no conserva "\\n" literales, \\r ni espacios', () => {
    const { ssl: options } = dbSslOptions(PEM.replaceAll('\n', ' '));
    expect(options.ca).not.toMatch(/\\n|\r/);
    const lines = options.ca.split('\n');
    expect(lines).toHaveLength(PEM.split('\n').length);
    // Las cabeceras llevan espacios; el cuerpo, ninguno.
    expect([lines[0], lines.at(-1)]).toEqual([BEGIN, END]);
    for (const line of lines.slice(1, -1)) expect(line).not.toMatch(/\s/);
  });

  it('bundle de 2 certificados (pegado con espacios) → 2 bloques normalizados, en orden', () => {
    const bundle = `${PEM}\n${PEM_B}`.replaceAll('\n', ' ');
    const { ssl: options } = dbSslOptions(bundle);
    expect(options.ca).toBe(`${PEM}\n${PEM_B}`);
    expect(options.ca.match(/-----BEGIN CERTIFICATE-----/g)).toHaveLength(2);
  });
});

describe('dbSslOptions con certificados reales (raíces de Node, sin red)', () => {
  const [ROOT_A, ROOT_B] = tls.rootCertificates;
  const fingerprint = (pem) => new X509Certificate(pem).fingerprint256;

  it('una CA real pegada con espacios (como la guarda Render) vuelve a ser el mismo certificado', () => {
    const { ssl: options } = dbSslOptions(ROOT_A.trim().replaceAll('\n', ' '));
    expect(fingerprint(options.ca)).toBe(fingerprint(ROOT_A));
    // Node la acepta como CA en un contexto TLS.
    expect(() => tls.createSecureContext({ ca: options.ca })).not.toThrow();
  });

  it('un bundle real con "\\n" literales → 2 certificados que Node lee', () => {
    const { ssl: options } = dbSslOptions(`${ROOT_A.trim()}\n${ROOT_B.trim()}`.replaceAll('\n', '\\n'));
    const blocks = options.ca.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);
    expect(blocks.map(fingerprint)).toEqual([fingerprint(ROOT_A), fingerprint(ROOT_B)]);
  });
});

describe('dbSslOptions: valor sin certificado válido (BACK-15)', () => {
  it.each([
    ['texto suelto', 'esto no es un certificado'],
    ['solo BEGIN, sin END', `${BEGIN}\n${BODY_A}`],
    ['bloque vacío', `${BEGIN}\n${END}`],
    ['cuerpo con caracteres fuera de base64', `${BEGIN}\n${BODY_A.slice(0, 40)}*#${BODY_A.slice(40)}\n${END}`],
    ['otro tipo de bloque (clave privada)', PEM.replaceAll('CERTIFICATE', 'PRIVATE KEY')],
  ])('%s → lanza el error en español', (_, value) => {
    expect(() => dbSslOptions(value)).toThrow(INVALID);
  });
});

describe('dbSslOptions: bundle con algún bloque roto (BACK-16, R4-B4)', () => {
  const CORRUPT = `${BEGIN}\nMIIB*corrupto*\n${END}`;

  it.each([
    ['bloque corrupto al final', `${PEM}\n${CORRUPT}`],
    ['bloque corrupto al principio', `${CORRUPT}\n${PEM}`],
    ['bloque corrupto en medio, pegado con espacios', `${PEM}\n${CORRUPT}\n${PEM_B}`.replaceAll('\n', ' ')],
  ])('bundle con un %s → error, aunque haya bloques válidos', (_, value) => {
    expect(() => dbSslOptions(value)).toThrow(INVALID);
  });

  it.each([
    ['el último bloque sin END (pegado truncado)', `${PEM}\n${PEM_B.slice(0, 120)}`],
    ['un bloque sin END en medio', `${PEM}\n${BEGIN}\n${BODY_B.slice(0, 64)}\n${PEM_B}`],
    ['el último sin END, con "\\n" literales', `${PEM}\n${PEM_B.slice(0, 120)}`.replaceAll('\n', '\\n')],
  ])('%s → error', (_, value) => {
    expect(() => dbSslOptions(value)).toThrow(INVALID);
  });

  it('un bundle real con el segundo certificado truncado → error', () => {
    const [ROOT_A, ROOT_B] = tls.rootCertificates;
    expect(() => dbSslOptions(`${ROOT_A.trim()}\n${ROOT_B.trim().slice(0, 300)}`)).toThrow(INVALID);
  });

  it('un bundle sano de 2 sigue funcionando', () => {
    expect(dbSslOptions(`${PEM}\n${PEM_B}`)).toEqual(ssl(`${PEM}\n${PEM_B}`));
  });
});

describe('config.db usa DB_SSL_CA (BACK-13, BACK-15)', () => {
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

  it('con DB_SSL_CA pegada con espacios (Render), config.db.ssl lleva el PEM normalizado', async () => {
    const config = await loadConfig(PEM.replaceAll('\n', ' '));
    expect(config.db.ssl).toEqual(ssl(PEM).ssl);
    expect(config.db).toEqual(expect.objectContaining({ user: process.env.DB_USER, database: process.env.DB_NAME_TEST }));
  });

  it('con DB_SSL_CA sin certificado válido, cargar la configuración falla con el error en español', async () => {
    await expect(loadConfig('no es un pem')).rejects.toThrow(INVALID);
  });
});
