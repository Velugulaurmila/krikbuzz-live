import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../../src/index.js';
import { pool } from '../../src/db/pool.js';
import { config } from '../../src/config.js';

let server;
let baseUrl;

describe('Phase 1: Health & Auth API', () => {
  before(async () => {
    process.env.NODE_ENV = 'test';
    const started = await startServer(0);
    server = started.server;
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  });

  it('GET /api/health returns {"status":"ok"}', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, { status: 'ok' });
  });

  it('POST /api/auth/signup creates fan role and returns token + user', async () => {
    const email = `fan_${Date.now()}@test.local`;
    const res = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'Password123!',
        name: 'Test Fan',
        role: 'admin',
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.ok(body.token);
    assert.equal(body.user.email, email);
    assert.equal(body.user.role, 'fan');
  });

  it('POST /api/auth/login logs in seeded admin', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: config.adminEmail,
        password: config.adminPassword,
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.token);
    assert.equal(body.user.role, 'admin');
  });
});
