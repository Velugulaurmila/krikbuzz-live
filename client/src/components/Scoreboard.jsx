export default function Scoreboard({ match, scorecard, wsStatus }) {
  if (!match) {
    return (
      <section className="card" aria-busy="true">
        <p className="muted">Loading scoreboard...</p>
      </section>
    );
  }

  return (
    <section className="card" aria-label="Live Scoreboard">
      <div className="header">
        <div>
          <h2 style={{ margin: 0 }}>{match.title}</h2>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            {match.team_a} vs {match.team_b} • Cycle {match.current_cycle}
          </p>
        </div>
        <span className="badge" role="status" aria-live="polite">
          WS: {wsStatus}
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: '1rem',
          marginTop: '0.75rem',
          flexWrap: 'wrap',
        }}
        aria-live="polite"
      >
        <strong style={{ fontSize: '2rem' }}>
          {scorecard.runs}/{scorecard.wickets}
        </strong>
        <span className="muted">({scorecard.overs} ov)</span>
        <span className="badge">RR {scorecard.runRate}</span>
      </div>
    </section>
  );
}
