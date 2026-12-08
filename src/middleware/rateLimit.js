'use strict';

const { HttpError } = require('../errors');

/**
 * Обмеження частоти запитів у пам'яті процесу (фіксоване вікно).
 * Ключ — IP-адреса клієнта. Для кількох екземплярів сервера
 * лічильники слід перенести у спільне сховище.
 */
function createRateLimiter({ windowMs, max, now = Date.now }) {
  const hits = new Map(); // ключ → { count, resetAt }

  function hit(key) {
    const t = now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    return {
      allowed: entry.count <= max,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - t) / 1000)),
    };
  }

  /** Видаляє записи, вікно яких уже минуло. */
  function cleanup() {
    const t = now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= t) hits.delete(key);
    }
  }

  function middleware(req, res, next) {
    const { allowed, retryAfterSec } = hit(req.ip || 'unknown');
    if (allowed) return next();
    res.setHeader('Retry-After', String(retryAfterSec));
    return next(new HttpError(429, 'Забагато спроб. Спробуйте пізніше.'));
  }

  return { hit, cleanup, middleware, size: () => hits.size };
}

module.exports = { createRateLimiter };
