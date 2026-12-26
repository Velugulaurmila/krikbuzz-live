# Krikbuzz Live — Architecture

This document describes the implemented architecture of Krikbuzz Live based on the source code.

## Overview
- **Single-process Node.js + Express server** (`server/src/index.js`) that serves:
  - REST API endpoints under `/api/*`
  - WebSocket server at `/ws` (`server/src/services/wsHub.js`) using `ws`
  - Static production React build (`client/dist/`) built with Vite
- **PostgreSQL** (`server/src/db/pool.js`, `server/src/db/migrate.js`) stores `users`, `matches`, `balls`, `predictions`, and `chat_messages`.

## Database & Auth
- **Migrations & Seeding**: `runMigrations()` creates tables on startup; `seedDatabase()` seeds the `admin` user from `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`) and the `demo` match.
- **Auth** (`server/src/routes/auth.js`, `server/src/middleware/auth.js`):
  - Passwords are hashed with `bcryptjs`.
  - `POST /api/auth/signup` always assigns `role = 'fan'`.
  - `POST /api/auth/login` verifies credentials and issues a 7-day JWT (`Bearer` token).
  - `requireAuth` and `requireAdmin` enforce authentication and admin-only routes.

## Match Simulator & Scoring
- **Simulator** (`server/src/services/simulator.js`):
  - Generates 1 ball every 2 seconds for `demo` (and any match with `simulating = TRUE`).
  - `seq` is a monotonically increasing integer stored in `matches.current_seq` and `balls.seq` (unique per `(match_id, seq)`), so it never resets across restarts.
  - `cycle` increments when `legalBalls >= 30` (5 overs) or `wickets >= 10` in the current cycle.
  - On server startup (when `NODE_ENV !== 'test'`), `resumeSimulators()` resumes any match with `simulating = TRUE`.
- **Scoring** (`server/src/services/scoring.js`):
  - Pure functions compute `runs`, `wickets`, `legalBalls`, `overs` (`completed.ballInOver`), and `runRate`.
  - Wides (`WD`) and no-balls (`NB`) add `runs + extras` to the score with `is_legal = FALSE` so they do not increment `legalBalls`.

## WebSocket & Replay
- **Hub** (`server/src/services/wsHub.js`):
  - Clients connect to `/ws?matchId=<id>&since=<seq>`.
  - On `since=0` (initial connect), only the current cycle's balls are replayed before switching to live delivery; on `since>0` (reconnect), every missed ball (`seq > since`) is replayed in order.
  - On connection, the socket is immediately subscribed with `replaying = true`, buffering any live balls emitted during the DB query.
  - Missed balls (`seq > since`) are queried from PostgreSQL ordered by `seq ASC` and sent to the client.
  - Buffered live balls are sorted by `seq`, deduplicated against `lastSentSeq`, and flushed before switching `replaying = false`.
- **Client** (`client/src/hooks/useMatchWs.js`):
  - Tracks `lastSeqRef` and automatically reconnects after 1.5s with `since=<lastSeqRef.current>`.

## Predictions & Leaderboard
- **Predictions** (`server/src/routes/predictions.js`):
  - `POST /api/matches/:id/predictions` accepts `{ innings, over, bucket }` (`"0-5"`, `"6-10"`, `"11+"`).
  - Enforces 1-indexed overs, next-over-only (`over === Math.floor(legalBalls / 6) + 1`), server-side lock once any ball in that over exists, and a PostgreSQL unique constraint `(user_id, match_id, cycle, innings, over_num)`.
- **Settlement & Leaderboard**:
  - When `ball.is_legal && ball.ball_in_over === 6`, `simulator.js` sums `runs + extras` for that over, computes `getOverBucket`, scores predictions (`10` exact, `3` neighbouring, `0` otherwise), marks them `settled = TRUE`, and broadcasts `{ type: 'leaderboard_updated', matchId, cycle }`.
  - `GET /api/matches/:id/leaderboard` aggregates settled points per user for `current_cycle`.

## Chat & AI
- **Chat** (`server/src/routes/chat.js`, `server/src/middleware/rateLimit.js`):
  - In-memory sliding-window rate limiter allows max 5 messages per 10 seconds per user (HTTP 429).
  - Moderation (`server/src/services/moderation.js`) calls AI first and falls back to `wordListModerate` (HTTP 422 on blocked messages).
- **AI Provider** (`server/src/services/ai.js`):
  - Primary: Groq (`openai/gpt-oss-20b`); Backup: Gemini (`gemini-3.5-flash-lite`).
  - On HTTP 429 or 503, that provider is cooled down for 60 seconds.
- **Commentary** (`server/src/services/commentary.js`):
  - Runs asynchronously on `onBallEmitted` (never delays the ball).
  - Capped to 1 AI call per 10 seconds; otherwise uses `templateCommentary`. Validates that AI output does not contradict `is_wicket`.
- **Ask the Match** (`server/src/services/askQueries.js`, `server/src/routes/ask.js`):
  - AI (or keyword fallback) selects one key from `['score', 'top_scorer', 'wickets', 'bowler_figures', 'run_rate', 'none']`.
  - The server executes the fixed SQL/scoring logic and formats the answer.
