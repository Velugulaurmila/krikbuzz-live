import { useEffect, useRef, useState } from 'react';

export function useMatchWs(matchId, { onBall, onCommentary, onChat, onLeaderboardUpdated }) {
  const [status, setStatus] = useState('connecting');
  const lastSeqRef = useRef(0);
  const callbacksRef = useRef({ onBall, onCommentary, onChat, onLeaderboardUpdated });
  callbacksRef.current = { onBall, onCommentary, onChat, onLeaderboardUpdated };

  useEffect(() => {
    let ws;
    let reconnectTimer;
    let closedByUser = false;

    function connect() {
      setStatus('connecting');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const recentQuery = lastSeqRef.current === 0 ? '&recent=50' : '';
      const url = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}${recentQuery}`;
      ws = new WebSocket(url);

      ws.onopen = () => setStatus('connected');

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ball') {
            if (msg.seq > lastSeqRef.current) {
              lastSeqRef.current = msg.seq;
            }
            callbacksRef.current.onBall?.(msg);
          } else if (msg.type === 'commentary') {
            callbacksRef.current.onCommentary?.(msg);
          } else if (msg.type === 'chat') {
            callbacksRef.current.onChat?.(msg.message);
          } else if (msg.type === 'leaderboard_updated') {
            callbacksRef.current.onLeaderboardUpdated?.();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (closedByUser) return;
        setStatus('reconnecting');
        reconnectTimer = setTimeout(connect, 1500);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      closedByUser = true;
      clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [matchId]);

  return { status };
}
