'use strict';

const { escapeLike } = require('../utils');

// Стовпці, які повертає API для зустрічі. $1 завжди = id поточного користувача (або NULL).
const COLUMNS = `
  e.id, e.title, e.description, e.city, e.location, e.starts_at, e.max_players, e.created_at,
  e.game_id, g.title AS game_title, g.duration_min,
  e.organizer_id, u.username AS organizer_name,
  pc.cnt AS players_count,
  EXISTS (SELECT 1 FROM event_participants j WHERE j.event_id = e.id AND j.user_id = $1) AS is_joined,
  (e.organizer_id = $1) AS is_organizer`;

const FROM = `
  FROM events e
  JOIN games g ON g.id = e.game_id
  JOIN users u ON u.id = e.organizer_id
  LEFT JOIN LATERAL (
    SELECT count(*)::int AS cnt FROM event_participants p WHERE p.event_id = e.id
  ) pc ON true`;

/**
 * Будує умову WHERE за фільтрами.
 * withUser = true — $1 зарезервовано під id користувача.
 */
function buildWhere(f, userId, withUser) {
  const params = withUser ? [userId] : [];
  const where = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  where.push(f.past ? 'e.starts_at < now()' : 'e.starts_at >= now()');
  if (f.gameId) where.push(`e.game_id = ${add(f.gameId)}`);
  if (f.city) where.push(`fold_case(e.city) = fold_case(${add(f.city)})`);
  if (f.q) {
    const p = add(`%${escapeLike(f.q)}%`);
    where.push(`(fold_case(e.title) LIKE fold_case(${p}) OR fold_case(g.title) LIKE fold_case(${p}))`);
  }
  if (f.from) where.push(`e.starts_at >= ${add(f.from)}`);
  if (f.to) where.push(`e.starts_at < ${add(f.to)}`);
  if (f.hasSpots) where.push('pc.cnt < e.max_players');
  if (f.mine) {
    where.push(
      'EXISTS (SELECT 1 FROM event_participants mp WHERE mp.event_id = e.id AND mp.user_id = $1)'
    );
  }
  return { sql: where.join(' AND '), params };
}

function buildListQuery(f, userId) {
  const { sql: where, params } = buildWhere(f, userId, true);
  const order = f.past ? 'e.starts_at DESC, e.id DESC' : 'e.starts_at ASC, e.id ASC';
  params.push(f.limit, (f.page - 1) * f.limit);
  const sql = `SELECT ${COLUMNS} ${FROM}
    WHERE ${where}
    ORDER BY ${order}
    LIMIT $${params.length - 1} OFFSET $${params.length}`;
  return { sql, params };
}

function buildCountQuery(f, userId) {
  const { sql: where, params } = buildWhere(f, userId, Boolean(f.mine));
  const sql = `SELECT count(*)::int AS total ${FROM} WHERE ${where}`;
  return { sql, params };
}

/** Список зустрічей за фільтрами з пагінацією. */
async function listEvents(db, filters, userId) {
  const list = buildListQuery(filters, userId);
  const count = buildCountQuery(filters, userId);
  const [rows, total] = await Promise.all([
    db.query(list.sql, list.params),
    db.query(count.sql, count.params),
  ]);
  return {
    items: rows.rows,
    total: total.rows[0].total,
    page: filters.page,
    limit: filters.limit,
  };
}

/** Одна зустріч за id (або null). */
async function getEvent(db, id, userId) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} ${FROM} WHERE e.id = $2`,
    [userId, id]
  );
  return rows[0] || null;
}

async function getParticipants(db, eventId) {
  const { rows } = await db.query(
    `SELECT u.id, u.username, u.city, p.joined_at
       FROM event_participants p
       JOIN users u ON u.id = p.user_id
      WHERE p.event_id = $1
      ORDER BY p.joined_at, u.id`,
    [eventId]
  );
  return rows;
}

module.exports = {
  buildListQuery,
  buildCountQuery,
  listEvents,
  getEvent,
  getParticipants,
};
