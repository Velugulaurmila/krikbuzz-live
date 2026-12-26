import { Router } from 'express';
import { answerMatchQuestion } from '../services/askQueries.js';

const router = Router();

router.post('/:id/ask', async (req, res) => {
  try {
    const { id: matchId } = req.params;
    const { question } = req.body || {};
    if (typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'question is required' });
    }
    const answer = await answerMatchQuestion(matchId, question.trim());
    return res.json({ answer });
  } catch (err) {
    console.error('POST /ask error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
