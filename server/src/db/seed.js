import bcrypt from 'bcryptjs';
import { pool } from './pool.js';
import { config } from '../config.js';

export async function seedDatabase() {
  const adminHash = await bcrypt.hash(config.adminPassword, 10);
  await pool.query(
    `INSERT INTO users (email, password_hash, name, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO NOTHING`,
    [config.adminEmail.toLowerCase(), adminHash, config.adminName]
  );

  await pool.query(
    `INSERT INTO matches (id, title, team_a, team_b, status, current_cycle, current_seq, simulating)
     VALUES ('demo', 'India vs Australia — T20 Live', 'IND', 'AUS', 'live', 1, 0, TRUE)
     ON CONFLICT (id) DO NOTHING`
  );
}
