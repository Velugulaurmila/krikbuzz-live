import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, getStoredAuth, setStoredAuth } from './api/client.js';
import { useMatchWs } from './hooks/useMatchWs.js';
import Scoreboard from './components/Scoreboard.jsx';
import BallFeed from './components/BallFeed.jsx';
import Predictions from './components/Predictions.jsx';
import Leaderboard from './components/Leaderboard.jsx';
import Chat from './components/Chat.jsx';
import AskMatch from './components/AskMatch.jsx';
import AuthModal from './components/AuthModal.jsx';

const MATCH_ID = 'demo';

export default function App() {
  const [user, setUser] = useState(() => getStoredAuth().user);
  const [showAuth, setShowAuth] = useState(false);
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [commentaries, setCommentaries] = useState({});
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [lbLoading, setLbLoading] = useState(true);
  const [lbError, setLbError] = useState('');

  const loadInitial = useCallback(async () => {
    try {
      const [mData, cData, lbData] = await Promise.all([
        apiFetch('/api/matches'),
        apiFetch(`/api/matches/${MATCH_ID}/chat`),
        apiFetch(`/api/matches/${MATCH_ID}/leaderboard`),
      ]);
      const found = mData.matches?.find((m) => m.id === MATCH_ID) || mData.matches?.[0] || null;
      setMatch(found);
      setChatMessages(cData.messages || []);
      setLeaderboard(lbData.leaderboard || []);
      setLbError('');
    } catch (err) {
      setLbError(err.message);
    } finally {
      setLbLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const { status: wsStatus } = useMatchWs(MATCH_ID, {
    onBall: (ball) => {
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        return [ball, ...prev].slice(0, 60);
      });
      setMatch((prev) => (prev ? { ...prev, current_cycle: ball.cycle } : prev));
    },
    onCommentary: (msg) => {
      setCommentaries((prev) => ({ ...prev, [msg.seq]: msg.text }));
    },
    onChat: (message) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message].slice(-50);
      });
    },
    onLeaderboardUpdated: async () => {
      try {
        const lbData = await apiFetch(`/api/matches/${MATCH_ID}/leaderboard`);
        setLeaderboard(lbData.leaderboard || []);
      } catch {
        // ignore transient refresh errors
      }
    },
  });

  const currentCycleBalls = useMemo(() => {
    if (!match) return [];
    return balls.filter((b) => b.cycle === match.current_cycle);
  }, [balls, match]);

  const scorecard = useMemo(() => {
    let runs = 0;
    let wickets = 0;
    let legalBalls = 0;
    for (const b of currentCycleBalls) {
      runs += (b.runs || 0) + (b.extras || 0);
      if (b.is_wicket) wickets += 1;
      if (b.is_legal) legalBalls += 1;
    }
    const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
    const runRate = legalBalls > 0 ? (runs / (legalBalls / 6)).toFixed(2) : '0.00';
    return { runs, wickets, legalBalls, overs, runRate };
  }, [currentCycleBalls]);

  const nextOver = Math.floor(scorecard.legalBalls / 6) + 1;

  function handleLogout() {
    setStoredAuth(null, null);
    setUser(null);
  }

  return (
    <main className="app-shell">
      <header className="header">
        <h1 style={{ margin: 0, fontSize: '1.4rem' }}>🏏 Krikbuzz Live</h1>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {user ? (
            <>
              <span className="muted">Hi, {user.name}</span>
              <button type="button" className="btn btn-secondary" onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => setShowAuth(true)}>
              Log in / Sign up
            </button>
          )}
        </div>
      </header>

      <Scoreboard match={match} scorecard={scorecard} wsStatus={wsStatus} />

      <div className="grid-2">
        <BallFeed balls={balls} commentaries={commentaries} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Predictions
            matchId={MATCH_ID}
            nextOver={nextOver}
            user={user}
            onRequireAuth={() => setShowAuth(true)}
          />
          <Leaderboard rows={leaderboard} loading={lbLoading} error={lbError} />
        </div>
      </div>

      <div className="grid-2">
        <Chat
          matchId={MATCH_ID}
          messages={chatMessages}
          user={user}
          onRequireAuth={() => setShowAuth(true)}
        />
        <AskMatch matchId={MATCH_ID} />
      </div>

      {showAuth && (
        <AuthModal onClose={() => setShowAuth(false)} onAuthSuccess={setUser} />
      )}
    </main>
  );
}
