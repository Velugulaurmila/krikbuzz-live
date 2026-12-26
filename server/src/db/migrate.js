import { pool } from './pool.js';

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  team_a TEXT NOT NULL,
  team_b TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live',
  current_cycle INTEGER NOT NULL DEFAULT 1,
  current_seq INTEGER NOT NULL DEFAULT 0,
  simulating BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS balls (
  id SERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  cycle INTEGER NOT NULL,
  innings INTEGER NOT NULL,
  over_num INTEGER NOT NULL,
  ball_in_over INTEGER NOT NULL,
  batsman TEXT NOT NULL,
  bowler TEXT NOT NULL,
  runs INTEGER NOT NULL DEFAULT 0,
  extras INTEGER NOT NULL DEFAULT 0,
  extra_type TEXT,
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  wicket_type TEXT,
  is_legal BOOLEAN NOT NULL DEFAULT TRUE,
  commentary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls (match_id, seq);
CREATE INDEX IF NOT EXISTS idx_balls_match_cycle_innings_over ON balls (match_id, cycle, innings, over_num);

CREATE TABLE IF NOT EXISTS predictions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  cycle INTEGER NOT NULL,
  innings INTEGER NOT NULL,
  over_num INTEGER NOT NULL,
  bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  points INTEGER,
  settled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, match_id, cycle, innings, over_num)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_match_created ON chat_messages (match_id, created_at DESC);
`;

export async function runMigrations() {
  await pool.query(SCHEMA_SQL);
}

if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  runMigrations()
    .then(() => {
      console.log('Migrations completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
