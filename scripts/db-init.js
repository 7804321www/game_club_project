'use strict';

// Створює таблиці та заповнює довідник ігор. Можна запускати повторно.
const fs = require('fs');
const path = require('path');
const db = require('../src/db');

async function main() {
  for (const file of ['schema.sql', 'seed.sql']) {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'db', file), 'utf8');
    await db.query(sql);
    console.log(`Виконано db/${file}`);
  }
  console.log('База даних готова.');
}

main()
  .catch((err) => {
    console.error('Помилка ініціалізації БД:', err.message);
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
