import { useState } from 'react';
import { apiFetch } from '../api/client.js';

const BUCKETS = ['0-5', '6-10', '11+'];

export default function Predictions({ matchId, nextOver, user, onRequireAuth }) {
  const [bucket, setBucket] = useState('6-10');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setLoading(true);
    setError('');
    setStatus('');
    try {
      await apiFetch(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        body: JSON.stringify({ innings: 1, over: nextOver, bucket }),
      });
      setStatus(`Predicted ${bucket} runs for Over ${nextOver}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card" aria-label="Over predictions">
      <h3 style={{ marginTop: 0 }}>Predict Over {nextOver} Runs</h3>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div role="radiogroup" aria-label="Run bucket" style={{ display: 'flex', gap: '0.5rem' }}>
          {BUCKETS.map((b) => (
            <button
              key={b}
              type="button"
              role="radio"
              aria-checked={bucket === b}
              className={`btn ${bucket === b ? '' : 'btn-secondary'}`}
              onClick={() => setBucket(b)}
            >
              {b}
            </button>
          ))}
        </div>
        <button type="submit" className="btn" disabled={loading}>
          {loading ? 'Submitting...' : `Lock Prediction (${bucket})`}
        </button>
      </form>
      {status && <p className="badge" style={{ marginTop: '0.5rem' }}>{status}</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
    </section>
  );
}
