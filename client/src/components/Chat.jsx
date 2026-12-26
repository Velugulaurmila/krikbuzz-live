import { useState } from 'react';
import { apiFetch } from '../api/client.js';

export default function Chat({ matchId, messages, user, onRequireAuth }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  async function handleSend(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!text.trim()) return;
    setSending(true);
    setError('');
    try {
      await apiFetch(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="card" aria-label="Live Fan Chat">
      <h3 style={{ marginTop: 0 }}>Fan Chat</h3>
      <div className="list-scroll" role="log" aria-live="polite" style={{ marginBottom: '0.75rem' }}>
        {messages.length === 0 ? (
          <p className="muted">No messages yet. Say hello!</p>
        ) : (
          messages.map((m) => (
            <div key={m.id}>
              <strong>{m.user_name}:</strong> <span>{m.text}</span>
            </div>
          ))
        )}
      </div>
      <form onSubmit={handleSend} style={{ display: 'flex', gap: '0.5rem' }}>
        <label htmlFor="chat-input" className="muted" style={{ position: 'absolute', left: '-9999px' }}>
          Chat message
        </label>
        <input
          id="chat-input"
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'Type a message...' : 'Log in to chat'}
          maxLength={500}
        />
        <button type="submit" className="btn" disabled={sending}>
          Send
        </button>
      </form>
      {error && <p className="error-text" role="alert">{error}</p>}
    </section>
  );
}
