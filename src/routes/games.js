'use strict';

const express = require('express');
const db = require('../db');
const { HttpError, asyncHandler } = require('../errors');
const { parseId } = require('../validators');
const { escapeLike } = require('../utils');

const router = express.Router();

const SELECT = `
  SELECT g.id, g.title, g.description, g.min_players, g.max_players, g.duration_min,
         (SELECT count(*)::int FROM events e
           WHERE e.game_id = g.id AND e.starts_at >= now()) AS upcoming_events
    FROM games g`;

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const term = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const params = [];
    let where = '';
    if (term) {
      params.push(`%${escapeLike(term)}%`);
      where = 'WHERE fold_case(g.title) LIKE fold_case($1)';
    }
    const { rows } = await db.query(`${SELECT} ${where} ORDER BY g.title`, params);
    res.json(rows);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const { rows } = await db.query(`${SELECT} WHERE g.id = $1`, [id]);
    if (!rows[0]) throw new HttpError(404, 'Гру не знайдено');
    res.json(rows[0]);
  })
);

module.exports = router;
