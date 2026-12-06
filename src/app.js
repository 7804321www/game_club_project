'use strict';

const path = require('path');
const express = require('express');
const db = require('./db');
const { asyncHandler, notFoundHandler, errorHandler } = require('./errors');

const authRoutes = require('./routes/auth');
const gameRoutes = require('./routes/games');
const eventRoutes = require('./routes/events');
const meRoutes = require('./routes/me');

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  );
  next();
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(securityHeaders);
  app.use(express.json({ limit: '10kb' }));

  app.get(
    '/api/health',
    asyncHandler(async (req, res) => {
      await db.query('SELECT 1');
      res.json({ status: 'ok' });
    })
  );

  app.use('/api/auth', authRoutes);
  app.use('/api/games', gameRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/me', meRoutes);
  app.use('/api', notFoundHandler);

  // Клієнт — статичні файли з каталогу public (SPA з hash-маршрутизацією).
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
