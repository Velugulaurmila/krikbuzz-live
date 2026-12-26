export default function BallFeed({ balls, commentaries }) {
  return (
    <section className="card" aria-label="Ball by ball feed">
      <h3 style={{ marginTop: 0 }}>Ball-by-Ball</h3>
      {balls.length === 0 ? (
        <p className="muted">Waiting for the next delivery...</p>
      ) : (
        <div className="list-scroll" role="log" aria-live="polite">
          {balls.map((b) => {
            const comm = commentaries[b.seq] || b.commentary;
            const outcome = b.is_wicket
              ? 'W'
              : b.extra_type
                ? `${b.runs + b.extras}${b.extra_type}`
                : `${b.runs}`;
            return (
              <div
                key={b.seq}
                style={{
                  padding: '0.5rem',
                  borderRadius: '8px',
                  background: 'var(--surface-2)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>
                    {b.over_num - 1}.{b.ball_in_over} • {b.bowler} to {b.batsman}
                  </strong>
                  <span className="badge">{outcome}</span>
                </div>
                {comm && (
                  <p className="muted" style={{ margin: '0.25rem 0 0' }}>
                    {comm}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
