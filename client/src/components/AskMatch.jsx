import { useState } from 'react';
import { apiFetch } from '../api/client.js';

export default function AskMatch({ matchId }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleAsk(e) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question }),
      });
      setAnswer(res.answer);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card" aria-label="Ask the Match">
      <h3 style={{ marginTop: 0 }}>Ask the Match</h3>
      <form onSubmit={handleAsk} style={{ display: 'flex', gap: '0.5rem' }}>
        <label htmlFor="ask-input" style={{ position: 'absolute', left: '-9999px' }}>
          Ask a question about the match
        </label>
        <input
          id="ask-input"
          className="input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. Who is the top scorer?"
        />
        <button type="submit" className="btn" disabled={loading}>
          {loading ? '...' : 'Ask'}
        </button>
      </form>
      {answer && (
        <p style={{ marginTop: '0.75rem', marginBottom: 0 }} aria-live="polite">
          <strong>Answer:</strong> {answer}
        </p>
      )}
      {error && <p className="error-text" role="alert">{error}</p>}
    </section>
  );
}
