# Krikbuzz Live

Real-time cricket match centre built with **React + Vite**, **Node.js + Express**, **`ws` WebSockets**, **PostgreSQL**, and **Groq / Gemini**.

**Live Demo:** https://krikbuzz-live-0ve3.onrender.com/

## Architecture

```text
React (Vite build) ──▶ Express (HTTP + Static + API) ──▶ PostgreSQL
       │                        │
       └─── WebSocket (/ws) ────┴──▶ Simulator (2s loop, monotonic seq, cycle)
                                      ├── Async AI Commentary (Gemini/Groq + template fallback)
                                      ├── Predictions Settlement (10 / 3 pts)
                                      └── Chat (5/10s rate limit, AI + word-list moderation)
```

## Setup

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optionally `GEMINI_API_KEY` or `GROQ_API_KEY`.
2. Install dependencies:
   ```bash
   npm run install:all
   ```
3. Build the React frontend (served by Express):
   ```bash
   npm run build
   ```
4. Start the server:
   ```bash
   npm start
   ```

## Tests

- Unit & API tests: `npm test`
- 50-client WebSocket load test (with server running): `node server/tests/load/wsLoad.js`

## API Contract

- `GET /api/health` → `{"status":"ok"}`
- `POST /api/auth/signup` `{email,password,name}` & `POST /api/auth/login` `{email,password}` → `{token,user}`
- `GET /api/matches`
- `GET /api/matches/:id/balls?since=<seq>` → `{"balls":[...]}`
- `WS /ws?matchId=<id>&since=<seq>` (`since=0` sends only the current cycle's balls then live balls; `since>0` sends every missed ball in order)
- `POST /api/matches/:id/predictions` `{innings,over,bucket}`
- `GET /api/matches/:id/leaderboard`
- `POST /api/matches/:id/chat` `{text}`
- `POST /api/matches/:id/ask` `{question}` → `{answer}`
- `POST /api/matches/:id/simulate` (admin only)

## Limitations
- Single-instance WebSocket hub & in-memory chat rate limiter (no Redis pub/sub yet).
- Free-tier AI quotas (Groq / Gemini) may rate-limit; commentary is capped to 1 AI call per 10s with deterministic template fallback.
- Demo match loops every 5 overs (30 legal balls) or 10 wickets per cycle.
