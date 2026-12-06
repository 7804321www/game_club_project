'use strict';

const { HttpError } = require('./errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[\p{L}\p{N}_.-]{3,30}$/u;

const text = (v) => (typeof v === 'string' ? v.trim() : '');

function fail(errors) {
  throw new HttpError(400, 'Помилка валідації', errors);
}

/** Перетворює значення з URL/JSON на додатне ціле або кидає 400. */
function parseId(value, name = 'id') {
  if (!/^\d{1,9}$/.test(String(value)) || Number(value) <= 0) {
    throw new HttpError(400, `Некоректний ${name}`);
  }
  return Number(value);
}

function validateRegister(body = {}) {
  const errors = {};
  const username = text(body.username);
  const email = text(body.email).toLowerCase();
  const city = text(body.city);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!USERNAME_RE.test(username)) {
    errors.username = 'Логін: 3–30 символів (літери, цифри, _ . -)';
  }
  if (!EMAIL_RE.test(email) || email.length > 255) {
    errors.email = 'Вкажіть коректний email';
  }
  // bcrypt використовує лише перші 72 байти пароля
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    errors.password = 'Пароль: від 8 символів (не більше 72 байтів)';
  }
  if (city.length > 60) {
    errors.city = 'Місто: до 60 символів';
  }
  if (Object.keys(errors).length) fail(errors);

  return { username, email, password, city: city || null };
}

function validateLogin(body = {}) {
  const email = text(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const errors = {};
  if (!email) errors.email = 'Вкажіть email';
  if (!password) errors.password = 'Вкажіть пароль';
  if (Object.keys(errors).length) fail(errors);
  return { email, password };
}

/**
 * Перевіряє дані зустрічі.
 * partial = true — для PATCH: перевіряються лише передані поля.
 */
function validateEventInput(body = {}, { partial = false, now = new Date() } = {}) {
  const errors = {};
  const out = {};
  const has = (key) => body[key] !== undefined;
  const check = (key) => !partial || has(key);

  if (check('title')) {
    const v = text(body.title);
    if (v.length < 3 || v.length > 120) errors.title = 'Назва: від 3 до 120 символів';
    else out.title = v;
  }

  if (has('description')) {
    const v = text(body.description);
    if (v.length > 2000) errors.description = 'Опис: до 2000 символів';
    else out.description = v;
  }

  if (check('game_id')) {
    const n = Number(body.game_id);
    if (!Number.isInteger(n) || n <= 0) errors.game_id = 'Оберіть гру';
    else out.game_id = n;
  }

  if (check('city')) {
    const v = text(body.city);
    if (v.length < 2 || v.length > 60) errors.city = 'Місто: від 2 до 60 символів';
    else out.city = v;
  }

  if (check('location')) {
    const v = text(body.location);
    if (v.length < 3 || v.length > 200) errors.location = 'Місце: від 3 до 200 символів';
    else out.location = v;
  }

  if (check('starts_at')) {
    const d = typeof body.starts_at === 'string' ? new Date(body.starts_at) : null;
    if (!d || Number.isNaN(d.getTime())) errors.starts_at = 'Вкажіть коректну дату й час';
    else if (d <= now) errors.starts_at = 'Дата початку має бути в майбутньому';
    else out.starts_at = d.toISOString();
  }

  if (check('max_players')) {
    const n = Number(body.max_players);
    if (!Number.isInteger(n) || n < 2 || n > 50) {
      errors.max_players = 'Кількість гравців: від 2 до 50';
    } else {
      out.max_players = n;
    }
  }

  if (Object.keys(errors).length) fail(errors);
  if (partial && Object.keys(out).length === 0) {
    throw new HttpError(400, 'Немає полів для оновлення');
  }
  return out;
}

function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Дата у форматі РРРР-ММ-ДД → Date (початок дня за часом сервера). */
function parseDay(value, name, endExclusive = false) {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `Параметр ${name}: очікується формат РРРР-ММ-ДД`);
  }
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    throw new HttpError(400, `Параметр ${name}: некоректна дата`);
  }
  if (endExclusive) d.setDate(d.getDate() + 1); // «до» — включно з цим днем
  return d;
}

/** Розбирає параметри фільтра списку зустрічей з рядка запиту. */
function parseEventFilters(query = {}) {
  const flag = (v) => v === '1' || v === 'true';
  return {
    gameId: query.game_id ? parseId(query.game_id, 'game_id') : null,
    city: text(query.city).slice(0, 60) || null,
    q: text(query.q).slice(0, 100) || null,
    from: parseDay(query.from, 'from'),
    to: parseDay(query.to, 'to', true),
    hasSpots: flag(query.has_spots),
    past: flag(query.past),
    page: clampInt(query.page, 1, 100000, 1),
    limit: clampInt(query.limit, 1, 50, 12),
  };
}

module.exports = {
  parseId,
  validateRegister,
  validateLogin,
  validateEventInput,
  parseEventFilters,
};
