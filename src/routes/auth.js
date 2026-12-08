'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { HttpError, asyncHandler } = require('../errors');
const { signToken, authRequired } = require('../middleware/auth');
const { validateRegister, validateLogin } = require('../validators');
const { createRateLimiter } = require('../middleware/rateLimit');
const config = require('../config');

const router = express.Router();

// Обмеження спроб входу й реєстрації: захист від підбору паролів і масової реєстрації.
const WINDOW_MS = 15 * 60 * 1000;
const authLimiter = createRateLimiter({ windowMs: WINDOW_MS, max: config.authRateLimitMax });
setInterval(authLimiter.cleanup, WINDOW_MS).unref();

// Фіктивний хеш: порівнюємо з ним, коли email не знайдено,
// щоб час відповіді не видавав, чи існує такий користувач.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const publicUser = (row) => ({
  id: row.id,
  username: row.username,
  email: row.email,
  city: row.city,
  created_at: row.created_at,
});

router.post(
  '/register',
  authLimiter.middleware,
  asyncHandler(async (req, res) => {
    const data = validateRegister(req.body);
    const hash = await bcrypt.hash(data.password, 10);
    try {
      const { rows } = await db.query(
        `INSERT INTO users (username, email, password_hash, city)
         VALUES ($1, $2, $3, $4)
         RETURNING id, username, email, city, created_at`,
        [data.username, data.email, hash, data.city]
      );
      const user = publicUser(rows[0]);
      res.status(201).json({ token: signToken(user), user });
    } catch (err) {
      if (err.code === '23505') {
        const field = /email/.test(err.constraint || '') ? 'email' : 'username';
        const message =
          field === 'email' ? 'Цей email уже зареєстровано' : 'Цей логін уже зайнято';
        throw new HttpError(409, message, { [field]: message });
      }
      throw err;
    }
  })
);

router.post(
  '/login',
  authLimiter.middleware,
  asyncHandler(async (req, res) => {
    const { email, password } = validateLogin(req.body);
    const { rows } = await db.query(
      `SELECT id, username, email, city, created_at, password_hash
         FROM users WHERE fold_case(email) = fold_case($1)`,
      [email]
    );
    const row = rows[0];
    const ok = await bcrypt.compare(password, row ? row.password_hash : DUMMY_HASH);
    if (!row || !ok) throw new HttpError(401, 'Невірний email або пароль');

    const user = publicUser(row);
    res.json({ token: signToken(user), user });
  })
);

router.get(
  '/me',
  authRequired,
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      'SELECT id, username, email, city, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    if (!rows[0]) throw new HttpError(401, 'Користувача не існує');
    res.json(publicUser(rows[0]));
  })
);

module.exports = router;
