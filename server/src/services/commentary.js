import { pool } from '../db/pool.js';
import { callAI } from './ai.js';
import { onBallEmitted } from './simulator.js';
import { broadcastToMatch } from './wsHub.js';

export function templateCommentary(ball) {
  const overLabel = `${ball.over_num - 1}.${ball.ball_in_over}`;
  if (ball.is_wicket) {
    return `${overLabel} WICKET! ${ball.bowler} dismisses ${ball.batsman} (${ball.wicket_type || 'out'}).`;
  }
  if (ball.extra_type === 'WD') {
    return `${overLabel} Wide ball by ${ball.bowler}, 1 extra added.`;
  }
  if (ball.extra_type === 'NB') {
    return `${overLabel} No-ball from ${ball.bowler}! ${ball.runs + ball.extras} runs added.`;
  }
  if (ball.runs === 6) {
    return `${overLabel} SIX! ${ball.batsman} launches ${ball.bowler} over the ropes.`;
  }
  if (ball.runs === 4) {
    return `${overLabel} FOUR! Crisp boundary by ${ball.batsman} off ${ball.bowler}.`;
  }
  if (ball.runs === 0) {
    return `${overLabel} Dot ball, ${ball.bowler} keeps ${ball.batsman} quiet.`;
  }
  return `${overLabel} ${ball.batsman} takes ${ball.runs} run${ball.runs > 1 ? 's' : ''} off ${ball.bowler}.`;
}

export function isCommentaryFactuallyValid(line, ball) {
  if (!line || line.length > 220) return false;
  const lower = line.toLowerCase();
  if (ball.is_wicket && !lower.includes('wicket') && !lower.includes('out')) {
    return false;
  }
  if (!ball.is_wicket && /\bwicket\b/i.test(lower)) {
    return false;
  }
  return true;
}

let lastAiCommentaryAt = 0;
const COMMENTARY_MIN_INTERVAL_MS = 10_000;

export async function generateBallCommentary(ball) {
  let aiLine = null;
  const now = Date.now();
  if (now - lastAiCommentaryAt >= COMMENTARY_MIN_INTERVAL_MS) {
    lastAiCommentaryAt = now;
    const prompt = `Write ONE short cricket commentary sentence (max 20 words) using ONLY these facts:
Bowler: ${ball.bowler}, Batsman: ${ball.batsman}, Runs: ${ball.runs}, Extras: ${ball.extras} (${ball.extra_type || 'none'}), Wicket: ${ball.is_wicket}.`;
    aiLine = await callAI(prompt, { maxTokens: 60, timeoutMs: 3500 });
  }

  const text = isCommentaryFactuallyValid(aiLine, ball) ? aiLine : templateCommentary(ball);

  await pool.query('UPDATE balls SET commentary = $1 WHERE id = $2', [text, ball.id]);
  broadcastToMatch(ball.match_id, {
    type: 'commentary',
    matchId: ball.match_id,
    seq: ball.seq,
    text,
  });
}

export function attachCommentaryListener() {
  return onBallEmitted((ball) => {
    // Async, never blocks or delays the ball event
    generateBallCommentary(ball).catch((err) => {
      console.error('Commentary generation error:', err);
    });
  });
}
