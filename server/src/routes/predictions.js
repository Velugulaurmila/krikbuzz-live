import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const VALID_BUCKETS = new Set(['0-5', '6-10', '11+']);

router.post('/:id/predictions', requireAuth, async (req, res) => {
  try {
    const { id: matchId } = req.params;
    const { innings = 1, over, bucket } = req.body || {};

    if (!VALID_BUCKETS.has(bucket)) {
      return res.status(400).json({ error: 'bucket must be "0-5", "6-10", or "11+"' });
    }
    const overNum = Number(over);
    const inningsNum = Number(innings);
    if (!Number.isInteger(overNum) || overNum < 1 || !Number.isInteger(inningsNum) || inningsNum < 1) {
      return res.status(400).json({ error: 'innings and over must be positive integers starting at 1' });
    }

    const matchRes = await pool.query('SELECT * FROM matches WHERE id = $1', [matchId]);
    const match = matchRes.rows[0];
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const cycle = match.current_cycle;

    // Check if the target over has already started in this cycle/innings
    const startedRes = await pool.query(
      'SELECT 1 FROM balls WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_num = $4 LIMIT 1',
      [matchId, cycle, inningsNum, overNum]
    );
    if (startedRes.rows.length > 0) {
      return res.status(409).json({ error: `Over ${overNum} has already started and is locked` });
    }

    // Determine current legal balls in this cycle/innings to enforce "next over only"
    const countRes = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE is_legal = TRUE) AS legal_balls
       FROM balls
       WHERE match_id = $1 AND cycle = $2 AND innings = $3`,
      [matchId, cycle, inningsNum]
    );
    const legalBalls = Number(countRes.rows[0].legal_balls);
    const nextOver = Math.floor(legalBalls / 6) + 1;

    if (overNum !== nextOver) {
      return res.status(400).json({
        error: `Predictions are only allowed for the next over (over ${nextOver})`,
      });
    }

    const insertRes = await pool.query(
      `INSERT INTO predictions (user_id, match_id, cycle, innings, over_num, bucket)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.user.id, matchId, cycle, inningsNum, overNum, bucket]
    );

    return res.status(201).json({ prediction: insertRes.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'You already predicted this over' });
    }
    console.error('POST /predictions error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
