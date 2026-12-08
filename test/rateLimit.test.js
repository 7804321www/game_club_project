'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimiter } = require('../src/middleware/rateLimit');

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

test('rateLimit: пропускає не більше max запитів у вікні', () => {
  const clock = fakeClock();
  const rl = createRateLimiter({ windowMs: 1000, max: 3, now: clock.now });
  const res = [1, 2, 3, 4].map(() => rl.hit('1.2.3.4').allowed);
  assert.deepEqual(res, [true, true, true, false]);
  assert.equal(rl.hit('5.6.7.8').allowed, true, 'інша адреса має окремий лічильник');
});

test('rateLimit: після завершення вікна лічильник скидається', () => {
  const clock = fakeClock();
  const rl = createRateLimiter({ windowMs: 1000, max: 1, now: clock.now });
  assert.equal(rl.hit('ip').allowed, true);
  assert.equal(rl.hit('ip').allowed, false);
  clock.advance(1000);
  assert.equal(rl.hit('ip').allowed, true);
  clock.advance(1000);
  rl.cleanup();
  assert.equal(rl.size(), 0, 'прострочені записи видаляються');
});

test('rateLimit: обробник повертає 429 і заголовок Retry-After', () => {
  const clock = fakeClock();
  const rl = createRateLimiter({ windowMs: 60000, max: 1, now: clock.now });
  const headers = {};
  const res = { setHeader: (k, v) => { headers[k] = v; } };
  const errors = [];
  const next = (err) => errors.push(err);
  rl.middleware({ ip: '10.0.0.1' }, res, next);
  clock.advance(15000);
  rl.middleware({ ip: '10.0.0.1' }, res, next);
  assert.equal(errors[0], undefined);
  assert.equal(errors[1].status, 429);
  assert.equal(headers['Retry-After'], '45');
});
