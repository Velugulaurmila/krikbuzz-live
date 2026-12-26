import { pool } from '../db/pool.js';
import { computeScorecard } from './scoring.js';
import { callAI } from './ai.js';

const QUERY_KEYS = ['score', 'top_scorer', 'wickets', 'bowler_figures', 'run_rate', 'none'];

export function fallbackSelectQuery(question) {
  const q = String(question).toLowerCase();
  if (q.includes('top scorer') || q.includes('most runs') || q.includes('highest')) return 'top_scorer';
  if (q.includes('bowler') || q.includes('bowling') || q.includes('figures')) return 'bowler_figures';
  if (q.includes('run rate') || q.includes('rr')) return 'run_rate';
  if (q.includes('wicket')) return 'wickets';
  if (q.includes('score') || q.includes('runs') || q.includes('over')) return 'score';
  return 'none';
}

export async function selectQueryKey(question) {
  const prompt = `Pick ONE query key from [${QUERY_KEYS.join(', ')}] that best answers: "${question}". Reply with ONLY the key.`;
  const aiResp = await callAI(prompt, { maxTokens: 20, timeoutMs: 3000 });
  if (aiResp) {
    const cleaned = aiResp.toLowerCase().replace(/[^a-z_]/g, '');
    if (QUERY_KEYS.includes(cleaned)) {
      console.log(`[Ask] Gemini selected queryKey="${cleaned}" for question="${question}"`);
      return cleaned;
    }
  }
  return fallbackSelectQuery(question);
}

export async function answerMatchQuestion(matchId, question) {
  const matchRes = await pool.query('SELECT * FROM matches WHERE id = $1', [matchId]);
  const match = matchRes.rows[0];
  if (!match) return 'Match not found.';

  const queryKey = await selectQueryKey(question);
  if (queryKey === 'none') {
    return 'The available match data cannot answer that question.';
  }

  const ballsRes = await pool.query(
    'SELECT * FROM balls WHERE match_id = $1 AND cycle = $2 ORDER BY seq ASC',
    [matchId, match.current_cycle]
  );
  const balls = ballsRes.rows;

  if (balls.length === 0) {
    return 'No balls have been bowled in the current cycle yet.';
  }

  const card = computeScorecard(balls);

  if (queryKey === 'score') {
    return `${match.team_a} are ${card.runs}/${card.wickets} in ${card.overs} overs (RR: ${card.runRate}).`;
  }

  if (queryKey === 'wickets') {
    return `${card.wickets} wicket${card.wickets === 1 ? '' : 's'} have fallen so far in ${card.overs} overs.`;
  }

  if (queryKey === 'run_rate') {
    return `The current run rate is ${card.runRate} runs per over (${card.runs} runs in ${card.overs} overs).`;
  }

  if (queryKey === 'top_scorer') {
    const batRes = await pool.query(
      `SELECT batsman, SUM(runs)::int AS runs, COUNT(*) FILTER (WHERE is_legal = TRUE)::int AS balls
       FROM balls WHERE match_id = $1 AND cycle = $2
       GROUP BY batsman ORDER BY runs DESC, balls ASC LIMIT 1`,
      [matchId, match.current_cycle]
    );
    const top = batRes.rows[0];
    return `Top scorer is ${top.batsman} with ${top.runs} runs off ${top.balls} balls.`;
  }

  if (queryKey === 'bowler_figures') {
    const bowlRes = await pool.query(
      `SELECT bowler,
              COUNT(*) FILTER (WHERE is_wicket = TRUE)::int AS wickets,
              SUM(runs + extras)::int AS runs_conceded,
              COUNT(*) FILTER (WHERE is_legal = TRUE)::int AS legal_balls
       FROM balls WHERE match_id = $1 AND cycle = $2
       GROUP BY bowler ORDER BY wickets DESC, runs_conceded ASC LIMIT 1`,
      [matchId, match.current_cycle]
    );
    const best = bowlRes.rows[0];
    const overs = `${Math.floor(best.legal_balls / 6)}.${best.legal_balls % 6}`;
    return `Best bowling figures: ${best.bowler} with ${best.wickets}/${best.runs_conceded} in ${overs} overs.`;
  }

  return 'The available match data cannot answer that question.';
}
