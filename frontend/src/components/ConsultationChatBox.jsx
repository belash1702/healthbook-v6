import React, { useEffect, useRef, useState } from 'react';
import api from '../api/client';

export default function ConsultationChatBox({
  consultationId,
  paymentStatus,
  currentRole,
  otherPartyName
}) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);

  const isPaid = paymentStatus === 'paid';

  const fetchMessages = async (silent = false) => {
    if (!isPaid) return;
    try {
      if (!silent) setLoading(true);
      const res = await api.get(`/doctors/consultations/${consultationId}/messages`);
      setMessages(res.data?.messages || []);
      setError('');
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.error || 'Unable to load chat messages.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isPaid) return;
    fetchMessages(false);
    const interval = setInterval(() => fetchMessages(true), 6000);
    return () => clearInterval(interval);
  }, [consultationId, isPaid]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !isPaid) return;

    setSending(true);
    setError('');
    try {
      const res = await api.post(`/doctors/consultations/${consultationId}/messages`, {
        message_text: text
      });
      if (res.data?.chat_message) {
        setMessages((prev) => [...prev, res.data.chat_message]);
      } else {
        await fetchMessages(true);
      }
      setDraft('');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  if (!isPaid) {
    return (
      <div className="hb-chat-locked">
        <span>🔒</span>
        <div>
          <strong>1-to-1 Consultation Chat Locked</strong>
          <p>
            Direct messaging between patient and doctor unlocks automatically as soon as the consultation fee is verified.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="hb-consult-chat">
      <div className="hb-consult-chat-header">
        <div>
          <strong>💬 1-to-1 Direct Consultation Chat</strong>
          <small>Private session with {otherPartyName}</small>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => fetchMessages(false)}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </div>

      {error && <div className="hb-message hb-error">{error}</div>}

      <div className="hb-consult-chat-messages" ref={listRef}>
        {loading ? (
          <p className="hb-muted">Loading conversation...</p>
        ) : messages.length === 0 ? (
          <p className="hb-muted">
            No messages yet. Start your 1-to-1 consultation conversation below!
          </p>
        ) : (
          messages.map((m) => {
            const isMine = m.sender_role === currentRole;
            const timeLabel = m.created_at
              ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '';
            return (
              <div
                key={m.id}
                className={`hb-chat-bubble-row ${isMine ? 'mine' : 'theirs'}`}
              >
                <div className={`hb-chat-bubble ${isMine ? 'mine' : 'theirs'}`}>
                  <div className="hb-chat-meta">
                    <strong>{isMine ? 'You' : (m.sender_name || otherPartyName)}</strong>
                    <span>{timeLabel}</span>
                  </div>
                  <p>{m.message_text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form className="hb-consult-chat-form" onSubmit={handleSend}>
        <input
          className="form-input"
          type="text"
          maxLength={2000}
          placeholder={`Write a message to ${otherPartyName}...`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={sending}
        />
        <button
          className="btn btn-primary"
          type="submit"
          disabled={sending || !draft.trim()}
        >
          {sending ? 'Sending...' : 'Send ➤'}
        </button>
      </form>
    </div>
  );
}
