// Úsalo en las pruebas que tocan MySQL: vacía la base *_test antes de cada prueba.
import { beforeEach, afterAll } from 'vitest';
import { pool } from '../../src/db.js';
import { config } from '../../src/config.js';

const TABLES = ['share_links', 'friendships', 'user_anime', 'password_resets', 'users'];

export function useTestDb() {
  if (!config.db.database.endsWith('_test')) {
    throw new Error(`Las pruebas solo corren contra una base *_test (actual: ${config.db.database})`);
  }

  beforeEach(async () => {
    const conn = await pool.getConnection();
    try {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      for (const table of TABLES) await conn.query(`TRUNCATE TABLE ${table}`);
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    } finally {
      conn.release();
    }
  });

  afterAll(async () => {
    await pool.end();
  });
}
