'use strict';

/** Помилка з HTTP-статусом, яку можна показати клієнту. */
class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}

/** Обгортка для async-обробників: передає відхилені проміси в errorHandler. */
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function notFoundHandler(req, res, next) {
  next(new HttpError(404, 'Ендпоінт не знайдено'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = Number(err.status) || 500;
  let message = err.message;
  let details = err.details;

  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Некоректний JSON у тілі запиту';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Тіло запиту завелике';
  } else if (err.code === '22P02' || err.code === '22003') {
    status = 400;
    message = 'Некоректне значення параметра';
  } else if (err.code === '23503') {
    status = 400;
    message = 'Повʼязаний запис не існує';
  } else if (err.code === '23505') {
    status = 409;
    message = 'Такий запис уже існує';
  }

  if (status >= 500) {
    console.error('[error]', err);
    message = 'Внутрішня помилка сервера';
    details = undefined;
  }

  res.status(status).json({ error: message, ...(details ? { details } : {}) });
}

module.exports = { HttpError, asyncHandler, notFoundHandler, errorHandler };
