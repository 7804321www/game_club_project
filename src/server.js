'use strict';

const config = require('./config');
const db = require('./db');
const { createApp } = require('./app');

const server = createApp().listen(config.port, () => {
  console.log(`Сервер запущено: http://localhost:${config.port}`);
});

function shutdown(signal) {
  console.log(`\nОтримано ${signal}, завершення роботи...`);
  server.close(() => {
    db.pool.end().finally(() => process.exit(0));
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
