'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildListQuery, buildCountQuery } = require('../src/services/eventQueries');
const { escapeLike } = require('../src/utils');

const base = {
  gameId: null,
  city: null,
  q: null,
  from: null,
  to: null,
  hasSpots: false,
  past: false,
  mine: false,
  page: 1,
  limit: 12,
};

/** Найбільший номер плейсхолдера $N у тексті запиту. */
const maxPlaceholder = (sql) =>
  Math.max(0, ...[...sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])));

test('escapeLike екранує %, _ та \\', () => {
  assert.equal(escapeLike('100%_готово\\'), '100\\%\\_готово\\\\');
});

test('список без фільтрів: $1 — користувач, далі limit і offset', () => {
  const { sql, params } = buildListQuery(base, 7);
  assert.deepEqual(params, [7, 12, 0]);
  assert.equal(maxPlaceholder(sql), params.length);
  assert.match(sql, /e\.starts_at >= now\(\)/);
  assert.match(sql, /ORDER BY e\.starts_at ASC/);
});

test('минулі зустрічі сортуються за спаданням дати', () => {
  const { sql } = buildListQuery({ ...base, past: true }, null);
  assert.match(sql, /e\.starts_at < now\(\)/);
  assert.match(sql, /ORDER BY e\.starts_at DESC/);
});

test('усі фільтри додають параметри по порядку, а не вставляють значення в SQL', () => {
  const f = {
    ...base,
    gameId: 3,
    city: "Луцьк'; DROP TABLE users;--",
    q: '50%',
    from: new Date('2026-12-10T00:00:00'),
    to: new Date('2026-12-11T00:00:00'),
    hasSpots: true,
    page: 3,
    limit: 5,
  };
  const { sql, params } = buildListQuery(f, 1);
  assert.equal(maxPlaceholder(sql), params.length);
  assert.ok(!sql.includes('DROP TABLE'), 'значення не повинні потрапляти в текст SQL');
  assert.equal(params[0], 1);
  assert.equal(params[1], 3);
  assert.equal(params[3], '%50\\%%');
  assert.deepEqual(params.slice(-2), [5, 10]); // limit 5, offset (3-1)*5
});

test('запит підрахунку не містить зайвого $1 без фільтра mine', () => {
  const noMine = buildCountQuery({ ...base, city: 'Луцьк' }, 9);
  assert.deepEqual(noMine.params, ['Луцьк']);
  assert.equal(maxPlaceholder(noMine.sql), noMine.params.length);

  const mine = buildCountQuery({ ...base, mine: true }, 9);
  assert.deepEqual(mine.params, [9]);
  assert.match(mine.sql, /mp\.user_id = \$1/);
});
