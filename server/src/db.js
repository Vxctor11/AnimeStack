import mysql from 'mysql2/promise';
import { config } from './config.js';
import { HttpError } from './errors.js';

export const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 10,
});

// Choques entre transacciones que se resuelven volviendo a intentar.
const RETRYABLE = new Set(['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT']);

// Ejecuta fn(conn) en una transacción. Ante un bloqueo mutuo la repite entera
// (fn no debe tener efectos fuera de la base); si se agotan los intentos, 409.
export async function withTransaction(fn, { retries = 2 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await fn(conn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      if (!RETRYABLE.has(err.code)) throw err;
      if (attempt >= retries) throw new HttpError(409, 'Hubo otra operación al mismo tiempo. Inténtalo otra vez.');
    } finally {
      conn.release();
    }
    // Espera corta y desigual para que los dos que chocaron no vuelvan a la vez.
    await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1) + Math.random() * 30));
  }
}

export async function checkConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
  } finally {
    conn.release();
  }
}
