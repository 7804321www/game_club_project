'use strict';

// Додає демонстраційних користувачів і зустрічі для показу та захисту.
// Пароль усіх демо-користувачів: demo12345. Запуск можна повторювати —
// попередні демо-дані (email @demo.local) спочатку видаляються.
const bcrypt = require('bcryptjs');
const db = require('../src/db');

const DEMO_PASSWORD = 'demo12345';

const USERS = [
  { username: 'olena', email: 'olena@demo.local', city: 'Луцьк' },
  { username: 'andriy', email: 'andriy@demo.local', city: 'Луцьк' },
  { username: 'maria', email: 'maria@demo.local', city: 'Львів' },
  { username: 'taras', email: 'taras@demo.local', city: 'Рівне' },
];

// organizer і players — індекси в масиві USERS; day — зміщення від сьогодні у днях.
const EVENTS = [
  { title: 'Катан після пар', game: 'Катан', organizer: 0, players: [1], city: 'Луцьк',
    location: 'Антикафе «Кубик», вул. Лесі Українки, 12', day: 2, hour: 17, max: 4,
    description: 'Граємо за базовими правилами, одна партія приблизно півтори години. Новачків навчимо.' },
  { title: 'Мафія для новачків', game: 'Мафія', organizer: 1, players: [0, 3], city: 'Луцьк',
    location: 'Коворкінг «Хаб», пр. Волі, 5', day: 3, hour: 18, max: 10,
    description: 'Потрібно щонайменше шестеро. Ведучого призначимо жеребкуванням.' },
  { title: 'Шахи й чай', game: 'Шахи', organizer: 3, players: [2], city: 'Рівне',
    location: 'Кав’ярня «Тура», вул. Соборна, 20', day: 1, hour: 16, max: 2,
    description: 'Товариська партія без таймера. Чай за рахунок організатора.' },
  { title: 'Каркасон: міні-турнір', game: 'Каркасон', organizer: 2, players: [], city: 'Львів',
    location: 'Антикафе «Мозаїка», вул. Городоцька, 7', day: 5, hour: 15, max: 5,
    description: 'Три партії, переможець визначається за сумою очок.' },
  { title: 'Диксит для всіх', game: 'Диксит', organizer: 0, players: [1, 2, 3], city: 'Луцьк',
    location: 'Парк Лесі Українки, альтанка біля фонтану', day: 7, hour: 19, max: 6,
    description: 'Якщо погода погана, переїжджаємо в найближче кафе — напишемо в описі.' },
  { title: 'Кодові імена: команда на команду', game: 'Кодові імена', organizer: 0, players: [1, 2, 3], city: 'Луцьк',
    location: 'Антикафе «Кубик», вул. Лесі Українки, 12', day: 4, hour: 18, max: 8,
    description: 'Два капітани, дві команди. Грали раніше — приходьте, не грали — також.' },
  { title: 'Вечір Пандемії (минулий)', game: 'Пандемія', organizer: 1, players: [0, 3], city: 'Луцьк',
    location: 'Антикафе «Кубик», вул. Лесі Українки, 12', day: -3, hour: 18, max: 4,
    description: 'Кооперативна партія: ми вберегли світ із другої спроби.' },
];

async function main() {
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await db.withTransaction(async (client) => {
    await client.query("DELETE FROM users WHERE email LIKE '%@demo.local'");

    const ids = [];
    for (const u of USERS) {
      const { rows } = await client.query(
        `INSERT INTO users (username, email, password_hash, city)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [u.username, u.email, hash, u.city]
      );
      ids.push(rows[0].id);
    }

    const games = await client.query('SELECT id, title FROM games');
    const gameId = Object.fromEntries(games.rows.map((g) => [g.title, g.id]));

    for (const e of EVENTS) {
      if (!gameId[e.game]) throw new Error(`Гру «${e.game}» не знайдено — спершу виконайте npm run db:init`);
      const { rows } = await client.query(
        `INSERT INTO events
           (title, description, game_id, organizer_id, city, location, starts_at, max_players)
         VALUES ($1, $2, $3, $4, $5, $6,
                 date_trunc('day', now()) + ($7::int * interval '1 day') + ($8::int * interval '1 hour'),
                 $9)
         RETURNING id`,
        [e.title, e.description, gameId[e.game], ids[e.organizer], e.city, e.location, e.day, e.hour, e.max]
      );
      for (const p of [e.organizer, ...e.players]) {
        await client.query(
          'INSERT INTO event_participants (event_id, user_id) VALUES ($1, $2)',
          [rows[0].id, ids[p]]
        );
      }
    }
  });

  console.log(`Готово: ${USERS.length} користувачі, ${EVENTS.length} зустрічей.`);
  console.log(`Вхід: olena@demo.local / ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error('Помилка заповнення демо-даних:', err.message);
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
