import pg from 'pg';
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import { getOverBucket, scorePrediction } from './scoring.js';
import { broadcastToMatch } from './wsHub.js';
import { appendBallToCache } from './ballCache.js';

const BATSMEN = ['R. Sharma', 'V. Kohli', 'S. Yadav', 'H. Pandya', 'R. Jadeja', 'K. Rahul'];
const BOWLERS = ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa', 'G. Maxwell'];

const OUTCOMES = [
  { runs: 0, extras: 0, extra_type: null, is_wicket: false, is_legal: true },
  { runs: 1, extras: 0, extra_type: null, is_wicket: false, is_legal: true },
  { runs: 2, extras: 0, extra_type: null, is_wicket: false, is_legal: true },
  { runs: 4, extras: 0, extra_type: null, is_wicket: false, is_legal: true },
  { runs: 6, extras: 0, extra_type: null, is_wicket: false, is_legal: true },
  { runs: 0, extras: 1, extra_type: 'WD', is_wicket: false, is_legal: false },
  { runs: 1, extras: 1, extra_type: 'NB', is_wicket: false, is_legal: false },
  { runs: 0, extras: 0, extra_type: null, is_wicket: true, wicket_type: 'caught', is_legal: true },
];

const listeners = new Set();
const timers = new Map();

export function onBallEmitted(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notifyListeners(ball) {
  for (const fn of listeners) {
    try {
      fn(ball);
    } catch (err) {
      console.error('Ball listener error:', err);
    }
  }
}

export async function generateNextBall(matchId = 'demo') {
  const matchRes = await pool.query(
    `SELECT m.*, COALESCE((SELECT MAX(seq) FROM balls WHERE match_id = $1), 0)::int AS max_ball_seq
     FROM matches m WHERE m.id = $1`,
    [matchId]
  );
  const match = matchRes.rows[0];
  if (!match) return null;

  const realSeq = Math.max(match.current_seq, match.max_ball_seq);
  const nextSeq = realSeq + 1;
  let cycle = match.current_cycle;

  // Count legal balls in current cycle/innings to determine over & ball_in_over
  const countRes = await pool.query(
    `SELECT
       COALESCE(MAX(innings), 1) AS innings,
       COUNT(*) FILTER (WHERE is_legal = TRUE) AS legal_balls,
       COUNT(*) FILTER (WHERE is_wicket = TRUE) AS wickets
     FROM balls
     WHERE match_id = $1 AND cycle = $2`,
    [matchId, cycle]
  );

  let { innings, legal_balls: legalBalls, wickets } = countRes.rows[0];
  legalBalls = Number(legalBalls);
  wickets = Number(wickets);
  innings = Number(innings) || 1;

  // Loop after 5 overs (30 legal balls) or 10 wickets per cycle for fast demo cycling
  if (legalBalls >= 30 || wickets >= 10) {
    cycle += 1;
    legalBalls = 0;
    wickets = 0;
    innings = 1;
  }

  const overNum = Math.floor(legalBalls / 6) + 1;
  const ballInOver = (legalBalls % 6) + 1;

  const outcome = OUTCOMES[nextSeq % OUTCOMES.length];
  const batsman = BATSMEN[(wickets + (nextSeq % 2)) % BATSMEN.length];
  const bowler = BOWLERS[(overNum - 1) % BOWLERS.length];

  let insertRes;
  try {
    insertRes = await pool.query(
      `INSERT INTO balls (
         match_id, seq, cycle, innings, over_num, ball_in_over,
         batsman, bowler, runs, extras, extra_type, is_wicket, wicket_type, is_legal
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [
        matchId,
        nextSeq,
        cycle,
        innings,
        overNum,
        ballInOver,
        batsman,
        bowler,
        outcome.runs,
        outcome.extras,
        outcome.extra_type,
        outcome.is_wicket,
        outcome.wicket_type || null,
        outcome.is_legal,
      ]
    );
  } catch (err) {
    if (err.code === '23505') {
      // Repair matches.current_seq from balls.MAX(seq) and continue on next tick
      await pool.query(
        `UPDATE matches SET current_seq = COALESCE((SELECT MAX(seq) FROM balls WHERE match_id = $1), 0) WHERE id = $1`,
        [matchId]
      );
      return null;
    }
    throw err;
  }

  await pool.query(
    'UPDATE matches SET current_seq = $1, current_cycle = $2 WHERE id = $3',
    [nextSeq, cycle, matchId]
  );

  const ball = insertRes.rows[0];
  appendBallToCache(ball);

  // Settle predictions if this legal ball completes the over
  if (ball.is_legal && ball.ball_in_over === 6) {
    const overRes = await pool.query(
      `SELECT COALESCE(SUM(runs + extras), 0) AS over_runs
       FROM balls
       WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_num = $4`,
      [matchId, cycle, innings, overNum]
    );
    const actualBucket = getOverBucket(Number(overRes.rows[0].over_runs));
    const predsRes = await pool.query(
      `SELECT id, bucket FROM predictions
       WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_num = $4 AND settled = FALSE`,
      [matchId, cycle, innings, overNum]
    );
    for (const p of predsRes.rows) {
      const pts = scorePrediction(p.bucket, actualBucket);
      await pool.query(
        'UPDATE predictions SET points = $1, settled = TRUE WHERE id = $2',
        [pts, p.id]
      );
    }
    broadcastToMatch(matchId, { type: 'leaderboard_updated', matchId, cycle });
  }

  notifyListeners(ball);
  return ball;
}

export function startSimulator(matchId = 'demo', intervalMs = 2000) {
  if (timers.has(matchId)) return;
  const timer = setInterval(() => {
    generateNextBall(matchId).catch((err) => {
      console.error(`Simulator error for ${matchId}:`, err);
    });
  }, intervalMs);
  timers.set(matchId, timer);
}

export function stopSimulator(matchId = 'demo') {
  const timer = timers.get(matchId);
  if (timer) {
    clearInterval(timer);
    timers.delete(matchId);
  }
}

let advisoryClient = null;
let lockRetryTimer = null;

function scheduleLockRetry() {
  if (lockRetryTimer) return;
  lockRetryTimer = setTimeout(() => {
    lockRetryTimer = null;
    resumeSimulators().catch((err) => console.error('[Simulator] Lock retry error:', err));
  }, 5000);
}

export async function resumeSimulators() {
  if (advisoryClient) return;
  const directUrl = config.databaseUrl.replace('-pooler.', '.');
  const client = new pg.Client({ connectionString: directUrl });

  try {
    await client.connect();
    const lockRes = await client.query('SELECT pg_try_advisory_lock(987654) AS locked');
    if (!lockRes.rows[0]?.locked) {
      await client.end().catch(() => {});
      console.log('[Simulator] Advisory lock held by another instance; waiting 5s to retry...');
      scheduleLockRetry();
      return;
    }

    advisoryClient = client;
    const handleDrop = (err) => {
      if (err) console.error('[Simulator] Lock connection dropped:', err.message);
      advisoryClient = null;
      stopSimulator('demo');
      scheduleLockRetry();
    };
    client.on('error', handleDrop);
    client.on('end', () => handleDrop());

    const res = await pool.query('SELECT id FROM matches WHERE simulating = TRUE');
    for (const row of res.rows) {
      startSimulator(row.id, 2000);
    }
  } catch (err) {
    console.error('[Simulator] Failed to acquire advisory lock:', err.message);
    await client.end().catch(() => {});
    scheduleLockRetry();
  }
}
