'use strict';

require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (isProduction) {
    throw new Error('Змінна середовища JWT_SECRET обовʼязкова у production');
  }
  jwtSecret = 'dev-only-secret-change-me';
  console.warn('[config] JWT_SECRET не задано — використано тимчасовий ключ для розробки');
}

module.exports = {
  isProduction,
  port: Number(process.env.PORT) || 3000,
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgres://postgres:postgres@localhost:5432/boardgame_meet',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
};
