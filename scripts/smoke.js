'use strict';

// Наскрізна перевірка API на запущеному сервері: npm start, потім npm run smoke.
// Створює тимчасових користувачів smoke_*; прибрати їх можна запитом із README.
const assert = require('node:assert/strict');

const BASE = process.env.BASE_URL || 'http://localhost:3000';

async function call(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const raw = await res.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = raw;
  }
  return { status: res.status, data };
}

let passed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ok   ${name}`);
  } catch (err) {
    console.error(`  FAIL ${name}\n       ${err.message}`);
    process.exit(1);
  }
}

const daysFromNow = (d) => new Date(Date.now() + d * 86400000).toISOString();

async function main() {
  const tag = Date.now().toString(36);
  const mk = (n) => ({
    username: `smoke_${n}_${tag}`,
    email: `smoke_${n}_${tag}@test.local`,
    password: 'smoke-pass-123',
    city: 'Луцьк',
  });
  const [A, B, C] = [mk('a'), mk('b'), mk('c')];
  const tokens = {};
  let gameId;
  let eventId;
  const title = `Смоук ${tag}`;

  console.log(`Перевірка API: ${BASE}`);

  await step('GET /api/health', async () => {
    const r = await call('GET', '/api/health');
    assert.equal(r.status, 200);
  });

  await step('реєстрація трьох користувачів', async () => {
    for (const [key, u] of [['A', A], ['B', B], ['C', C]]) {
      const r = await call('POST', '/api/auth/register', { body: u });
      assert.equal(r.status, 201, JSON.stringify(r.data));
      assert.ok(r.data.token);
      assert.equal(r.data.user.password_hash, undefined, 'хеш пароля не повинен потрапляти у відповідь');
      tokens[key] = r.data.token;
    }
  });

  await step('повторна реєстрація → 409', async () => {
    const r = await call('POST', '/api/auth/register', { body: { ...A, email: `x_${A.email}` } });
    assert.equal(r.status, 409);
    const r2 = await call('POST', '/api/auth/register', { body: { ...A, username: `y_${A.username}`, email: A.email.toUpperCase() } });
    assert.equal(r2.status, 409, 'email має бути унікальним без урахування регістру');
  });

  await step('вхід: неправильний пароль → 401, правильний → 200', async () => {
    const bad = await call('POST', '/api/auth/login', { body: { email: A.email, password: 'wrong-password' } });
    assert.equal(bad.status, 401);
    const ok = await call('POST', '/api/auth/login', { body: { email: A.email, password: A.password } });
    assert.equal(ok.status, 200);
    assert.ok(ok.data.token);
  });

  await step('GET /api/auth/me: без токена 401, з токеном 200', async () => {
    assert.equal((await call('GET', '/api/auth/me')).status, 401);
    const r = await call('GET', '/api/auth/me', { token: tokens.A });
    assert.equal(r.status, 200);
    assert.equal(r.data.username, A.username);
  });

  await step('GET /api/games повертає довідник', async () => {
    const r = await call('GET', '/api/games');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.data) && r.data.length > 0, 'запустіть npm run db:init');
    gameId = r.data[0].id;
    const found = await call('GET', '/api/games?q=' + encodeURIComponent('катан'));
    assert.ok(found.data.some((g) => g.title === 'Катан'), 'пошук ігор без урахування регістру');
  });

  await step('створення зустрічі: без токена 401, некоректні дані 400', async () => {
    const body = { title, game_id: gameId, city: 'Луцьк', location: 'Кафе «Тест»', starts_at: daysFromNow(2), max_players: 2 };
    assert.equal((await call('POST', '/api/events', { body })).status, 401);
    const r = await call('POST', '/api/events', {
      token: tokens.A,
      body: { ...body, title: 'ab', starts_at: daysFromNow(-1) },
    });
    assert.equal(r.status, 400);
    assert.ok(r.data.details.title && r.data.details.starts_at);
  });

  await step('A створює зустріч (ліміт 2), стає першим учасником', async () => {
    const r = await call('POST', '/api/events', {
      token: tokens.A,
      body: { title, game_id: gameId, city: 'Луцьк', location: 'Кафе «Тест»', starts_at: daysFromNow(2), max_players: 2 },
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    eventId = r.data.id;
    assert.equal(r.data.players_count, 1);
    assert.equal(r.data.is_organizer, true);
    assert.equal(r.data.participants.length, 1);
  });

  await step('гість бачить зустріч, is_joined = false', async () => {
    const r = await call('GET', `/api/events/${eventId}`);
    assert.equal(r.status, 200);
    assert.equal(r.data.is_joined, false);
    assert.equal((await call('GET', '/api/events/abc')).status, 400);
    assert.equal((await call('GET', '/api/events/99999999')).status, 404);
  });

  await step('B записується; повторний запис → 409', async () => {
    const r = await call('POST', `/api/events/${eventId}/join`, { token: tokens.B });
    assert.equal(r.status, 200);
    assert.equal(r.data.players_count, 2);
    assert.equal(r.data.is_joined, true);
    assert.equal((await call('POST', `/api/events/${eventId}/join`, { token: tokens.B })).status, 409);
  });

  await step('C не може записатись: місць немає → 409', async () => {
    const r = await call('POST', `/api/events/${eventId}/join`, { token: tokens.C });
    assert.equal(r.status, 409);
  });

  await step('організатор не може вийти зі своєї зустрічі → 400', async () => {
    const r = await call('DELETE', `/api/events/${eventId}/join`, { token: tokens.A });
    assert.equal(r.status, 400);
  });

  await step('фільтри списку: пошук, місто, «є вільні місця»', async () => {
    const byTitle = await call('GET', `/api/events?q=${encodeURIComponent(tag)}`);
    assert.equal(byTitle.data.total, 1);
    const byCity = await call('GET', `/api/events?city=${encodeURIComponent('ЛУЦЬК')}&q=${encodeURIComponent(tag)}`);
    assert.equal(byCity.data.total, 1, 'місто без урахування регістру');
    const spots = await call('GET', `/api/events?has_spots=1&q=${encodeURIComponent(tag)}`);
    assert.equal(spots.data.total, 0, 'повна зустріч не має бути у списку «є вільні місця»');
    assert.equal((await call('GET', '/api/events?from=10.12.2026')).status, 400);
  });

  await step('«мої зустрічі» для B', async () => {
    const r = await call('GET', '/api/me/events', { token: tokens.B });
    assert.equal(r.status, 200);
    assert.ok(r.data.items.some((e) => e.id === eventId));
    assert.equal((await call('GET', '/api/me/events')).status, 401);
  });

  await step('редагування: чужий 403; ліміт поза 2..50 → 400; збільшення 200', async () => {
    const p = (token, body) => call('PATCH', `/api/events/${eventId}`, { token, body });
    assert.equal((await p(tokens.B, { title: 'Злам' })).status, 403);
    assert.equal((await p(tokens.A, { max_players: 1 })).status, 400);
    const r = await p(tokens.A, { max_players: 3, description: 'Оновлений опис' });
    assert.equal(r.status, 200);
    assert.equal(r.data.max_players, 3);
    assert.equal((await p(tokens.A, {})).status, 400);
  });

  await step('після збільшення ліміту C записується; ліміт нижче за кількість учасників 409; B виходить', async () => {
    assert.equal((await call('POST', `/api/events/${eventId}/join`, { token: tokens.C })).status, 200);
    const tooLow = await call('PATCH', `/api/events/${eventId}`, { token: tokens.A, body: { max_players: 2 } });
    assert.equal(tooLow.status, 409, 'ліміт 2 при трьох учасниках має бути відхилено');
    const left = await call('DELETE', `/api/events/${eventId}/join`, { token: tokens.B });
    assert.equal(left.status, 200);
    assert.equal(left.data.players_count, 2);
    assert.equal((await call('DELETE', `/api/events/${eventId}/join`, { token: tokens.B })).status, 404);
  });

  await step('видалення: чужий 403, організатор 204, потім 404', async () => {
    assert.equal((await call('DELETE', `/api/events/${eventId}`, { token: tokens.B })).status, 403);
    assert.equal((await call('DELETE', `/api/events/${eventId}`, { token: tokens.A })).status, 204);
    assert.equal((await call('GET', `/api/events/${eventId}`)).status, 404);
  });

  await step('перегони: двоє одночасно беруть останнє місце — успіх лише в одного', async () => {
    const created = await call('POST', '/api/events', {
      token: tokens.A,
      body: { title: `${title} гонка`, game_id: gameId, city: 'Луцьк', location: 'Кафе «Тест»', starts_at: daysFromNow(3), max_players: 2 },
    });
    assert.equal(created.status, 201);
    const id = created.data.id;
    const results = await Promise.all([
      call('POST', `/api/events/${id}/join`, { token: tokens.B }),
      call('POST', `/api/events/${id}/join`, { token: tokens.C }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 409], `отримано ${statuses}`);
    const final = await call('GET', `/api/events/${id}`);
    assert.equal(final.data.players_count, 2);
    await call('DELETE', `/api/events/${id}`, { token: tokens.A });
  });

  await step('невідомий ендпоінт API → 404 (JSON)', async () => {
    const r = await call('GET', '/api/nothing');
    assert.equal(r.status, 404);
    assert.ok(r.data.error);
  });

  console.log(`\nУсі перевірки пройдено: ${passed}`);
}

main().catch((err) => {
  console.error('Не вдалося виконати перевірку (чи запущено сервер?):', err.message);
  process.exit(1);
});
