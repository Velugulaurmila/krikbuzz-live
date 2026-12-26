import WebSocket from 'ws';
import assert from 'node:assert/strict';

const BASE_WS_URL = process.env.WS_URL || 'ws://localhost:3000/ws?matchId=demo';
const CLIENTS = 50;
const OBSERVE_MS = 5000;

async function runLoadTest() {
  console.log(`Connecting ${CLIENTS} WebSocket clients to ${BASE_WS_URL}&since=0...`);
  const sockets = [];
  const clientBalls = Array.from({ length: CLIENTS }, () => new Map()); // seq -> timestamp
  let connected = 0;
  let errors = 0;
  let maxInitialSeq = 0;

  for (let i = 0; i < CLIENTS; i++) {
    const ws = new WebSocket(`${BASE_WS_URL}&since=0`);
    ws.on('open', () => {
      connected += 1;
    });
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') {
        const now = Date.now();
        if (!clientBalls[i].has(msg.seq)) {
          clientBalls[i].set(msg.seq, now);
        }
        if (connected < CLIENTS && msg.seq > maxInitialSeq) {
          maxInitialSeq = msg.seq;
        }
      }
    });
    ws.on('error', () => {
      errors += 1;
    });
    sockets.push(ws);
  }

  // Wait for all 50 clients to connect (up to 15s for TLS/cold start) and finish initial replay
  const replayStart = Date.now();
  while (connected < CLIENTS && Date.now() - replayStart < 15000) {
    await new Promise((r) => setTimeout(r, 100));
  }
  while (clientBalls.some((m) => m.size === 0) && Date.now() - replayStart < 15000) {
    await new Promise((r) => setTimeout(r, 100));
  }
  const replayTimeMs = Date.now() - replayStart;

  let maxInitialSeq = 0;
  for (const map of clientBalls) {
    for (const seq of map.keys()) {
      if (seq > maxInitialSeq) maxInitialSeq = seq;
    }
  }

  await new Promise((r) => setTimeout(r, OBSERVE_MS));

  // Verify every client received every live ball (seq > maxInitialSeq) within 1000ms
  const allLiveSeqs = new Set();
  for (const map of clientBalls) {
    for (const seq of map.keys()) {
      if (seq > maxInitialSeq) allLiveSeqs.add(seq);
    }
  }

  let maxSpreadMs = 0;
  for (const seq of allLiveSeqs) {
    const times = [];
    for (let i = 0; i < CLIENTS; i++) {
      if (!clientBalls[i].has(seq)) {
        const c0 = Array.from(clientBalls[0].keys()).sort((a, b) => a - b);
        const ci = Array.from(clientBalls[i].keys()).sort((a, b) => a - b);
        console.error(
          `DEBUG: connected=${connected}/${CLIENTS}, errors=${errors}, maxInitialSeq=${maxInitialSeq}, ` +
          `c0=[${c0[0]}..${c0[c0.length - 1]}](len=${c0.length}), ` +
          `c${i}=[${ci[0]}..${ci[ci.length - 1]}](len=${ci.length})`
        );
      }
      assert.ok(clientBalls[i].has(seq), `Client ${i} missed live ball seq=${seq}`);
      times.push(clientBalls[i].get(seq));
    }
    const spread = Math.max(...times) - Math.min(...times);
    if (spread > maxSpreadMs) maxSpreadMs = spread;
    assert.ok(spread <= 1000, `Ball seq=${seq} took ${spread}ms (> 1000ms) across clients`);
  }

  // Test reconnect replay: close client 0, wait 2.5s, reconnect with since=lastSeq
  const client0Seqs = Array.from(clientBalls[0].keys()).sort((a, b) => a - b);
  const lastSeqBeforeDisconnect = client0Seqs[client0Seqs.length - 1] || 0;
  sockets[0].close();

  await new Promise((r) => setTimeout(r, 2500));

  const replayedSeqs = [];
  await new Promise((resolve, reject) => {
    const wsReconnect = new WebSocket(`${BASE_WS_URL}&since=${lastSeqBeforeDisconnect}`);
    wsReconnect.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') {
        replayedSeqs.push(msg.seq);
      }
    });
    wsReconnect.on('error', reject);
    setTimeout(() => {
      wsReconnect.close();
      resolve();
    }, 1500);
  });

  // Verify missed balls arrived in strictly ascending order > lastSeqBeforeDisconnect
  assert.ok(replayedSeqs.length >= 1, 'Expected at least 1 missed ball on reconnect');
  for (let i = 0; i < replayedSeqs.length; i++) {
    assert.ok(replayedSeqs[i] > lastSeqBeforeDisconnect, 'Replayed seq must be > since');
    if (i > 0) {
      assert.ok(replayedSeqs[i] > replayedSeqs[i - 1], 'Replayed seqs must be strictly increasing');
    }
  }

  for (let i = 1; i < sockets.length; i++) sockets[i].close();

  console.log(
    `Load test PASSED: connected=${connected}/${CLIENTS}, replayTimeMs=${replayTimeMs}, liveBalls=${allLiveSeqs.size}, maxSpreadMs=${maxSpreadMs}, replayedSeqs=[${replayedSeqs.join(', ')}], errors=${errors}`
  );
}

runLoadTest().catch((err) => {
  console.error('Load test FAILED:', err);
  process.exit(1);
});
