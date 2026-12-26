import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { computeScorecard } from '../services/scoring.js';
import { startSimulator, stopSimulator, generateNextBall } from '../services/simulator.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const matchesRes = await pool.query('SELECT * FROM matches ORDER BY created_at ASC');
    const matches = await Promise.all(
      matchesRes.rows.map(async (m) => {
        const ballsRes = await pool.query(
          'SELECT runs, extras, is_wicket, is_legal FROM balls WHERE match_id = $1 AND cycle = $2 ORDER BY seq ASC',
          [m.id, m.current_cycle]
        );
        return {
          ...m,
          scorecard: computeScorecard(ballsRes.rows),
        };
      })
    );
    return res.json({ matches });
  } catch (err) {
    console.error('GET /api/matches error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id/balls', async (req, res) => {
  try {
    const { id } = req.params;
    const since = Number(req.query.since ?? 0);
    const safeSince = Number.isFinite(since) ? since : 0;

    const result = await pool.query(
      'SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC',
      [id, safeSince]
    );
    return res.json({ balls: result.rows });
  } catch (err) {
    console.error('GET /api/matches/:id/balls error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id/leaderboard', async (req, res) => {
  try {
    const { id } = req.params;
    const matchRes = await pool.query('SELECT current_cycle FROM matches WHERE id = $1', [id]);
    if (!matchRes.rows[0]) {
      return res.status(404).json({ error: 'Match not found' });
    }
    const cycle = matchRes.rows[0].current_cycle;

    const lbRes = await pool.query(
      `SELECT u.id AS user_id, u.name, COALESCE(SUM(p.points), 0)::int AS points,
              COUNT(p.id)::int AS predictions_count
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = $1 AND p.cycle = $2 AND p.settled = TRUE
       GROUP BY u.id, u.name
       ORDER BY points DESC, predictions_count ASC`,
      [id, cycle]
    );

    return res.json({ leaderboard: lbRes.rows, cycle });
  } catch (err) {
    console.error('GET /api/matches/:id/leaderboard error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { action = 'start' } = req.body || {};

    const matchRes = await pool.query('SELECT * FROM matches WHERE id = $1', [id]);
    if (!matchRes.rows[0]) {
      return res.status(404).json({ error: 'Match not found' });
    }

    if (action === 'stop') {
      stopSimulator(id);
      await pool.query('UPDATE matches SET simulating = FALSE WHERE id = $1', [id]);
      return res.json({ status: 'stopped', matchId: id });
    }

    if (action === 'step') {
      const ball = await generateNextBall(id);
      return res.json({ status: 'stepped', ball });
    }

    await pool.query('UPDATE matches SET simulating = TRUE WHERE id = $1', [id]);
    startSimulator(id, 2000);
    return res.json({ status: 'started', matchId: id });
  } catch (err) {
    console.error('POST /api/matches/:id/simulate error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
