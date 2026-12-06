'use strict';

const express = require('express');
const db = require('../db');
const { HttpError, asyncHandler } = require('../errors');
const { authRequired, authOptional } = require('../middleware/auth');
const { parseId, validateEventInput, parseEventFilters } = require('../validators');
const queries = require('../services/eventQueries');

const router = express.Router();

// Поля, які дозволено змінювати через PATCH (білий список імен стовпців).
const EDITABLE = ['title', 'description', 'game_id', 'city', 'location', 'starts_at', 'max_players'];

/** Відповідає повним описом зустрічі разом зі списком учасників. */
async function sendEvent(res, status, id, userId) {
  const event = await queries.getEvent(db, id, userId);
  if (!event) throw new HttpError(404, 'Зустріч не знайдено');
  event.participants = await queries.getParticipants(db, id);
  res.status(status).json(event);
}

async function assertGameExists(client, gameId) {
  const { rowCount } = await client.query('SELECT 1 FROM games WHERE id = $1', [gameId]);
  if (rowCount === 0) {
    throw new HttpError(400, 'Помилка валідації', { game_id: 'Гру не знайдено' });
  }
}

// Список зустрічей з фільтрами: GET /api/events?game_id=&city=&q=&from=&to=&has_spots=1&past=1&page=&limit=
router.get(
  '/',
  authOptional,
  asyncHandler(async (req, res) => {
    const filters = parseEventFilters(req.query);
    res.json(await queries.listEvents(db, filters, req.user ? req.user.id : null));
  })
);

router.get(
  '/:id',
  authOptional,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    await sendEvent(res, 200, id, req.user ? req.user.id : null);
  })
);

// Створення зустрічі: організатор автоматично стає першим учасником.
router.post(
  '/',
  authRequired,
  asyncHandler(async (req, res) => {
    const data = validateEventInput(req.body);
    const id = await db.withTransaction(async (client) => {
      await assertGameExists(client, data.game_id);
      const inserted = await client.query(
        `INSERT INTO events
           (title, description, game_id, organizer_id, city, location, starts_at, max_players)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          data.title,
          data.description || '',
          data.game_id,
          req.user.id,
          data.city,
          data.location,
          data.starts_at,
          data.max_players,
        ]
      );
      const eventId = inserted.rows[0].id;
      await client.query(
        'INSERT INTO event_participants (event_id, user_id) VALUES ($1, $2)',
        [eventId, req.user.id]
      );
      return eventId;
    });
    await sendEvent(res, 201, id, req.user.id);
  })
);

// Редагування: лише організатор.
router.patch(
  '/:id',
  authRequired,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const data = validateEventInput(req.body, { partial: true });
    const keys = Object.keys(data).filter((k) => EDITABLE.includes(k));

    await db.withTransaction(async (client) => {
      const found = await client.query(
        'SELECT organizer_id FROM events WHERE id = $1 FOR UPDATE',
        [id]
      );
      if (found.rowCount === 0) throw new HttpError(404, 'Зустріч не знайдено');
      if (found.rows[0].organizer_id !== req.user.id) {
        throw new HttpError(403, 'Редагувати зустріч може лише організатор');
      }
      if (data.game_id !== undefined) await assertGameExists(client, data.game_id);
      if (data.max_players !== undefined) {
        const { rows } = await client.query(
          'SELECT count(*)::int AS n FROM event_participants WHERE event_id = $1',
          [id]
        );
        if (data.max_players < rows[0].n) {
          throw new HttpError(
            409,
            `Уже записано ${rows[0].n} гравців — ліміт не може бути меншим`
          );
        }
      }
      const sets = keys.map((key, i) => `${key} = $${i + 2}`);
      await client.query(`UPDATE events SET ${sets.join(', ')} WHERE id = $1`, [
        id,
        ...keys.map((key) => data[key]),
      ]);
    });
    await sendEvent(res, 200, id, req.user.id);
  })
);

// Видалення: лише організатор. Учасники видаляються каскадно.
router.delete(
  '/:id',
  authRequired,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const result = await db.query(
      'DELETE FROM events WHERE id = $1 AND organizer_id = $2',
      [id, req.user.id]
    );
    if (result.rowCount === 0) {
      const exists = await db.query('SELECT 1 FROM events WHERE id = $1', [id]);
      throw exists.rowCount
        ? new HttpError(403, 'Видалити зустріч може лише організатор')
        : new HttpError(404, 'Зустріч не знайдено');
    }
    res.status(204).end();
  })
);

// Запис на зустріч. Блокування рядка зустрічі (FOR UPDATE) не дає двом гравцям
// одночасно зайняти останнє місце.
router.post(
  '/:id/join',
  authRequired,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    await db.withTransaction(async (client) => {
      const found = await client.query(
        'SELECT max_players, starts_at FROM events WHERE id = $1 FOR UPDATE',
        [id]
      );
      if (found.rowCount === 0) throw new HttpError(404, 'Зустріч не знайдено');
      const event = found.rows[0];

      if (new Date(event.starts_at) <= new Date()) {
        throw new HttpError(409, 'Ця зустріч уже розпочалась або відбулась');
      }
      const already = await client.query(
        'SELECT 1 FROM event_participants WHERE event_id = $1 AND user_id = $2',
        [id, req.user.id]
      );
      if (already.rowCount > 0) {
        throw new HttpError(409, 'Ви вже берете участь у цій зустрічі');
      }
      const { rows } = await client.query(
        'SELECT count(*)::int AS n FROM event_participants WHERE event_id = $1',
        [id]
      );
      if (rows[0].n >= event.max_players) {
        throw new HttpError(409, 'Вільних місць немає');
      }
      await client.query(
        'INSERT INTO event_participants (event_id, user_id) VALUES ($1, $2)',
        [id, req.user.id]
      );
    });
    await sendEvent(res, 200, id, req.user.id);
  })
);

// Вихід із зустрічі. Організатор вийти не може — лише видалити зустріч.
router.delete(
  '/:id/join',
  authRequired,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const found = await db.query('SELECT organizer_id FROM events WHERE id = $1', [id]);
    if (found.rowCount === 0) throw new HttpError(404, 'Зустріч не знайдено');
    if (found.rows[0].organizer_id === req.user.id) {
      throw new HttpError(400, 'Організатор не може залишити зустріч — видаліть її');
    }
    const result = await db.query(
      'DELETE FROM event_participants WHERE event_id = $1 AND user_id = $2',
      [id, req.user.id]
    );
    if (result.rowCount === 0) throw new HttpError(404, 'Ви не берете участі в цій зустрічі');
    await sendEvent(res, 200, id, req.user.id);
  })
);

module.exports = router;
