export default function Leaderboard({ rows, loading, error }) {
  return (
    <section className="card" aria-label="Prediction Leaderboard">
      <h3 style={{ marginTop: 0 }}>Leaderboard</h3>
      {loading && <p className="muted">Loading leaderboard...</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="muted">No settled predictions yet for this cycle.</p>
      )}
      {rows.length > 0 && (
        <ol style={{ margin: 0, paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {rows.map((r) => (
            <li key={r.user_id} style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{r.name}</span>
              <strong>{r.points} pts</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
