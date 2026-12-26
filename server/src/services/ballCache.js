import { pool } from '../db/pool.js';

const MAX_CACHE_PER_MATCH = 100000;
const cache = new Map(); // matchId -> Ball[] (sorted by seq ASC)
const inFlightQueries = new Map(); // `${matchId}:${since}` -> Promise<Ball[]>

export async function loadBallCache() {
  const matchesRes = await pool.query('SELECT id FROM matches');
  for (const { id } of matchesRes.rows) {
    const ballsRes = await pool.query(
      `SELECT * FROM (
         SELECT * FROM balls WHERE match_id = $1 ORDER BY seq DESC LIMIT $2
       ) sub ORDER BY seq ASC`,
      [id, MAX_CACHE_PER_MATCH]
    );
    cache.set(id, ballsRes.rows);
  }
}

export function appendBallToCache(ball) {
  let list = cache.get(ball.match_id);
  if (!list) {
    list = [];
    cache.set(ball.match_id, list);
  }
  if (list.length > 0 && list[list.length - 1].seq >= ball.seq) {
    return;
  }
  list.push(ball);
  if (list.length > MAX_CACHE_PER_MATCH) {
    list.shift();
  }
}

export async function getMissedBalls(matchId, since) {
  const list = cache.get(matchId);
  if (list && (list.length === 0 || list[0].seq <= since + 1)) {
    return list.filter((b) => b.seq > since);
  }

  const key = `${matchId}:${since}`;
  if (inFlightQueries.has(key)) {
    return inFlightQueries.get(key);
  }

  const promise = pool
    .query('SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC', [matchId, since])
    .then((res) => res.rows)
    .finally(() => {
      inFlightQueries.delete(key);
    });

  inFlightQueries.set(key, promise);
  return promise;
}
