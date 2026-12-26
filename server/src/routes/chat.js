import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { chatRateLimit } from '../middleware/rateLimit.js';
import { moderateMessage } from '../services/moderation.js';
import { broadcastToMatch } from '../services/wsHub.js';

const router = Router();

router.get('/:id/chat', async (req, res) => {
  try {
    const { id: matchId } = req.params;
    const result = await pool.query(
      'SELECT * FROM chat_messages WHERE match_id = $1 ORDER BY created_at DESC LIMIT 50',
      [matchId]
    );
    return res.json({ messages: result.rows.reverse() });
  } catch (err) {
    console.error('GET /chat error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/:id/chat', requireAuth, chatRateLimit, async (req, res) => {
  try {
    const { id: matchId } = req.params;
    const { text } = req.body || {};

    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'text is required' });
    }

    const cleanText = text.trim().slice(0, 500);
    const mod = await moderateMessage(cleanText);
    if (!mod.allowed) {
      return res.status(422).json({ error: mod.reason || 'Message blocked by moderation' });
    }

    const insertRes = await pool.query(
      `INSERT INTO chat_messages (match_id, user_id, user_name, text)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [matchId, req.user.id, req.user.name, cleanText]
    );

    const message = insertRes.rows[0];
    broadcastToMatch(matchId, { type: 'chat', message });

    return res.status(201).json({ message });
  } catch (err) {
    console.error('POST /chat error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
