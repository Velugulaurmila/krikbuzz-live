import { WebSocketServer } from 'ws';
import { getMissedBalls } from './ballCache.js';
import { onBallEmitted } from './simulator.js';

const matchClients = new Map(); // matchId -> Set<clientState>

function addClient(matchId, state) {
  if (!matchClients.has(matchId)) {
    matchClients.set(matchId, new Set());
  }
  matchClients.get(matchId).add(state);
}

function removeClient(matchId, state) {
  const set = matchClients.get(matchId);
  if (!set) return;
  set.delete(state);
  if (set.size === 0) matchClients.delete(matchId);
}

function sendJson(ws, payload) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

export function broadcastToMatch(matchId, payload) {
  const set = matchClients.get(matchId);
  if (!set) return;
  for (const client of set) {
    if (payload.type === 'ball') {
      if (!client.replaying) {
        if (payload.seq > client.lastSentSeq) {
          client.lastSentSeq = payload.seq;
          sendJson(client.ws, payload);
        }
      } else {
        client.buffer.push(payload);
      }
    } else {
      sendJson(client.ws, payload);
    }
  }
}

export function attachWebSocketServer(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  onBallEmitted((ball) => {
    broadcastToMatch(ball.match_id, {
      type: 'ball',
      ...ball,
      seq: ball.seq,
    });
  });

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceParam = Number(url.searchParams.get('since') ?? 0);
    const since = Number.isFinite(sinceParam) ? sinceParam : 0;

    const clientState = {
      ws,
      matchId,
      replaying: true,
      buffer: [],
      lastSentSeq: since,
    };

    // 1. Subscribe immediately and buffer live balls during DB replay
    addClient(matchId, clientState);

    ws.on('close', () => {
      removeClient(matchId, clientState);
    });

    try {
      // 2. Fetch missed balls from in-memory cache (or coalesced DB fallback)
      const missedBalls = await getMissedBalls(matchId, since);
      let toSend = missedBalls;
      if (since === 0 && missedBalls.length > 0) {
        // For initial connect (since=0), send only the current cycle's balls
        const currentCycle = missedBalls[missedBalls.length - 1].cycle;
        toSend = missedBalls.filter((b) => b.cycle === currentCycle);
      }

      // Stream replay in chunks of 100 without blocking the event loop
      const CHUNK_SIZE = 100;
      for (let i = 0; i < toSend.length; i += CHUNK_SIZE) {
        const chunk = toSend.slice(i, i + CHUNK_SIZE);
        for (const ball of chunk) {
          if (ball.seq > clientState.lastSentSeq) {
            clientState.lastSentSeq = ball.seq;
            sendJson(ws, { type: 'ball', ...ball, seq: ball.seq });
          }
        }
        if (i + CHUNK_SIZE < toSend.length) {
          await new Promise((r) => setImmediate(r));
        }
      }

      // 3. Flush buffer, deduplicating by seq and preserving order
      clientState.buffer.sort((a, b) => a.seq - b.seq);
      for (const buffered of clientState.buffer) {
        if (buffered.seq > clientState.lastSentSeq) {
          clientState.lastSentSeq = buffered.seq;
          sendJson(ws, buffered);
        }
      }
      clientState.buffer = [];
      clientState.replaying = false;
    } catch (err) {
      console.error('WS replay error:', err);
      clientState.replaying = false;
    }
  });

  return wss;
}
