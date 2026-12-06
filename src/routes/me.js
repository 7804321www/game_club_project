'use strict';

const express = require('express');
const db = require('../db');
const { asyncHandler } = require('../errors');
const { authRequired } = require('../middleware/auth');
const { parseEventFilters } = require('../validators');
const queries = require('../services/eventQueries');

const router = express.Router();

// Зустрічі поточного користувача (де він учасник або організатор).
// GET /api/me/events?past=1&page=&limit=
router.get(
  '/events',
  authRequired,
  asyncHandler(async (req, res) => {
    const filters = { ...parseEventFilters(req.query), mine: true };
    res.json(await queries.listEvents(db, filters, req.user.id));
  })
);

module.exports = router;
