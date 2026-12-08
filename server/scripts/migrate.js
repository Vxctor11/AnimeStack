// Aplica sql/schema.sql. Uso:
//   npm run db:migrate          -> base DB_NAME
//   npm run db:migrate -- --test -> base DB_NAME_TEST (para las pruebas)
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { dbSslOptions } from '../src/dbSsl.js';

const isTest = process.argv.includes('--test');
const dbName = isTest ? process.env.DB_NAME_TEST : process.env.DB_NAME;

if (!dbName) {
  console.error(`Falta ${isTest ? 'DB_NAME_TEST' : 'DB_NAME'} en server/.env`);
  process.exit(1);
}
if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
  console.error('El nombre de la base solo puede tener letras, números y guion bajo');
  process.exit(1);
}

let sslOptions;
try {
  sslOptions = dbSslOptions(process.env.DB_SSL_CA);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

// Columnas agregadas después de crear las tablas. CREATE TABLE IF NOT EXISTS no
// toca tablas que ya existen, y MySQL no tiene ADD COLUMN IF NOT EXISTS.
const ADDED_COLUMNS = [
  ['users', 'avatar', 'MEDIUMBLOB NULL AFTER password_hash'],
  ['users', 'avatar_type', 'VARCHAR(20) NULL AFTER avatar'],
  ['users', 'avatar_updated_at', 'TIMESTAMP NULL AFTER avatar_type'],
  ['users', 'token_version', 'INT UNSIGNED NOT NULL DEFAULT 0 AFTER password_hash'],
  ['users', 'lang', "CHAR(2) NOT NULL DEFAULT 'es' AFTER avatar_updated_at"],
  ['users', 'email_notifications', 'TINYINT(1) NOT NULL DEFAULT 1 AFTER lang'],
  ['user_anime', 'title_english', 'VARCHAR(255) NULL AFTER title'],
];

// Igual para índices y para columnas cuya collation cambió.
const ADDED_INDEXES = [['user_anime', 'ix_user_updated', '(user_id, updated_at)']];
const CHANGED_COLLATIONS = [
  ['share_links', 'token', 'ascii_bin', 'CHAR(43) CHARACTER SET ascii COLLATE ascii_bin NOT NULL'],
];

async function addMissingColumns(conn, db) {
  for (const [table, column, definition] of ADDED_COLUMNS) {
    const [rows] = await conn.query(
      'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [db, table, column],
    );
    if (rows.length === 0) {
      await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
      console.log(`Columna agregada: ${table}.${column}`);
    }
  }
}

async function addMissingIndexes(conn, db) {
  for (const [table, index, columns] of ADDED_INDEXES) {
    const [rows] = await conn.query(
      'SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?',
      [db, table, index],
    );
    if (rows.length === 0) {
      await conn.query(`ALTER TABLE \`${table}\` ADD INDEX \`${index}\` ${columns}`);
      console.log(`Índice agregado: ${table}.${index}`);
    }
  }
}

async function changeCollations(conn, db) {
  for (const [table, column, collation, definition] of CHANGED_COLLATIONS) {
    const [[row]] = await conn.query(
      'SELECT COLLATION_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [db, table, column],
    );
    if (row.name !== collation) {
      await conn.query(`ALTER TABLE \`${table}\` MODIFY \`${column}\` ${definition}`);
      console.log(`Collation cambiada: ${table}.${column} -> ${collation}`);
    }
  }
}

const schemaUrl = new URL('../sql/schema.sql', import.meta.url);
const schema = await readFile(schemaUrl, 'utf8');

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ...sslOptions,
  multipleStatements: true,
});

try {
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
  );
  await conn.query(`USE \`${dbName}\``);
  await conn.query(schema);
  await addMissingColumns(conn, dbName);
  await addMissingIndexes(conn, dbName);
  await changeCollations(conn, dbName);
  console.log(`Esquema aplicado en la base "${dbName}"`);
} catch (err) {
  console.error('Error al aplicar el esquema:', err.message);
  process.exitCode = 1;
} finally {
  await conn.end();
}
