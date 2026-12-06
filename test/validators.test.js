'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseId,
  validateRegister,
  validateLogin,
  validateEventInput,
  parseEventFilters,
} = require('../src/validators');

const NOW = new Date('2026-12-01T12:00:00Z');
const validEvent = () => ({
  title: 'Вечір Катану',
  game_id: 2,
  city: 'Луцьк',
  location: 'Кафе «Кубик», вул. Лесі Українки, 1',
  starts_at: '2026-12-10T16:00:00Z',
  max_players: 4,
});

function throwsValidation(fn, field) {
  assert.throws(fn, (err) => {
    assert.equal(err.status, 400);
    if (field) assert.ok(err.details && err.details[field], `очікувалась помилка поля ${field}`);
    return true;
  });
}

test('parseId приймає додатні цілі й відхиляє решту', () => {
  assert.equal(parseId('42'), 42);
  for (const bad of ['0', '-1', '1.5', 'abc', '', undefined, '12345678901']) {
    assert.throws(() => parseId(bad), (e) => e.status === 400);
  }
});

test('validateRegister нормалізує email і місто', () => {
  const r = validateRegister({
    username: ' Влад_42 ',
    email: ' Vlad@Example.COM ',
    password: 'secret123',
    city: '',
  });
  assert.equal(r.username, 'Влад_42');
  assert.equal(r.email, 'vlad@example.com');
  assert.equal(r.city, null);
});

test('validateRegister відхиляє некоректні дані', () => {
  const ok = { username: 'vlad', email: 'a@b.cc', password: 'secret123' };
  throwsValidation(() => validateRegister({ ...ok, username: 'ab' }), 'username');
  throwsValidation(() => validateRegister({ ...ok, username: 'bad name!' }), 'username');
  throwsValidation(() => validateRegister({ ...ok, email: 'not-an-email' }), 'email');
  throwsValidation(() => validateRegister({ ...ok, password: 'short' }), 'password');
  throwsValidation(() => validateRegister({ ...ok, password: 'я'.repeat(40) }), 'password'); // 80 байтів
  throwsValidation(() => validateRegister(undefined), 'username');
});

test('validateLogin вимагає email і пароль', () => {
  assert.deepEqual(validateLogin({ email: 'A@B.cc', password: 'x' }), {
    email: 'a@b.cc',
    password: 'x',
  });
  throwsValidation(() => validateLogin({}), 'email');
});

test('validateEventInput приймає коректну зустріч', () => {
  const r = validateEventInput(validEvent(), { now: NOW });
  assert.equal(r.title, 'Вечір Катану');
  assert.equal(r.max_players, 4);
  assert.equal(r.starts_at, '2026-12-10T16:00:00.000Z');
});

test('validateEventInput відхиляє дату в минулому та неправильні числа', () => {
  const past = { ...validEvent(), starts_at: '2026-11-01T10:00:00Z' };
  throwsValidation(() => validateEventInput(past, { now: NOW }), 'starts_at');
  throwsValidation(
    () => validateEventInput({ ...validEvent(), starts_at: 'вчора' }, { now: NOW }),
    'starts_at'
  );
  throwsValidation(() => validateEventInput({ ...validEvent(), max_players: 1 }, { now: NOW }), 'max_players');
  throwsValidation(() => validateEventInput({ ...validEvent(), max_players: 51 }, { now: NOW }), 'max_players');
  throwsValidation(() => validateEventInput({ ...validEvent(), max_players: 2.5 }, { now: NOW }), 'max_players');
  throwsValidation(() => validateEventInput({ ...validEvent(), game_id: 'x' }, { now: NOW }), 'game_id');
  throwsValidation(() => validateEventInput({ ...validEvent(), title: 'ab' }, { now: NOW }), 'title');
});

test('validateEventInput у режимі partial перевіряє лише передані поля', () => {
  assert.deepEqual(validateEventInput({ max_players: 6 }, { partial: true, now: NOW }), {
    max_players: 6,
  });
  throwsValidation(() => validateEventInput({ max_players: 0 }, { partial: true }), 'max_players');
  assert.throws(() => validateEventInput({}, { partial: true }), (e) => e.status === 400);
});

test('parseEventFilters: значення за замовчуванням і межі', () => {
  const d = parseEventFilters({});
  assert.equal(d.page, 1);
  assert.equal(d.limit, 12);
  assert.equal(d.past, false);
  assert.equal(d.hasSpots, false);
  assert.equal(d.gameId, null);

  const f = parseEventFilters({ limit: '999', page: '-3', has_spots: '1', past: 'true', game_id: '5', city: ' Луцьк ' });
  assert.equal(f.limit, 50);
  assert.equal(f.page, 1);
  assert.equal(f.hasSpots, true);
  assert.equal(f.past, true);
  assert.equal(f.gameId, 5);
  assert.equal(f.city, 'Луцьк');
});

test('parseEventFilters: діапазон дат, «до» — включно', () => {
  const f = parseEventFilters({ from: '2026-12-10', to: '2026-12-10' });
  assert.ok(f.to - f.from === 24 * 3600 * 1000 || f.to > f.from);
  assert.throws(() => parseEventFilters({ from: '10.12.2026' }), (e) => e.status === 400);
  assert.throws(() => parseEventFilters({ game_id: 'abc' }), (e) => e.status === 400);
});
