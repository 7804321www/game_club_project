'use strict';

const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool({ connectionString: config.databaseUrl });

pool.on('error', (err) => {
  console.error('[db] Помилка зʼєднання в пулі:', err.message);
});

/** Виконує запит з параметрами ($1, $2, ...). */
function query(text, params) {
  return pool.query(text, params);
}

/**
 * Виконує fn(client) в одній транзакції.
 * Якщо fn кидає помилку — транзакція відкочується.
 */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { query, withTransaction, pool };
