// Aplica sql/schema.sql. Uso:
//   npm run db:migrate          -> base DB_NAME
//   npm run db:migrate -- --test -> base DB_NAME_TEST (para las pruebas)
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';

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

const schemaUrl = new URL('../sql/schema.sql', import.meta.url);
const schema = await readFile(schemaUrl, 'utf8');

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  multipleStatements: true,
});

try {
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
  );
  await conn.query(`USE \`${dbName}\``);
  await conn.query(schema);
  console.log(`Esquema aplicado en la base "${dbName}"`);
} catch (err) {
  console.error('Error al aplicar el esquema:', err.message);
  process.exitCode = 1;
} finally {
  await conn.end();
}
