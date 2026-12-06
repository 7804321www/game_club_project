'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../errors');

function readToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' && token ? token : null;
}

function decode(token) {
  const payload = jwt.verify(token, config.jwtSecret);
  return { id: Number(payload.sub), username: payload.username };
}

/** Видає JWT для користувача. */
function signToken(user) {
  return jwt.sign({ username: user.username }, config.jwtSecret, {
    subject: String(user.id),
    expiresIn: config.jwtExpiresIn,
  });
}

/** Вимагає дійсний токен; кладе користувача в req.user. */
function authRequired(req, res, next) {
  const token = readToken(req);
  if (!token) return next(new HttpError(401, 'Потрібна авторизація'));
  try {
    req.user = decode(token);
    return next();
  } catch {
    return next(new HttpError(401, 'Сесія недійсна або завершилась'));
  }
}

/** Токен необовʼязковий: гість проходить далі без req.user. */
function authOptional(req, res, next) {
  const token = readToken(req);
  if (token) {
    try {
      req.user = decode(token);
    } catch {
      // недійсний токен трактуємо як гостя
    }
  }
  next();
}

module.exports = { signToken, authRequired, authOptional };
