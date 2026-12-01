import React, { useEffect, useRef, useState } from 'react';
import api, { API_BASE_URL } from '../api/client';

export default function AiChatbot({ user, setActiveTab }) {
  const [messages, setMessages] = useState(() => {
    if (user) return [];
    try {
      const saved = JSON.parse(localStorage.getItem('healthbook_guest_chat_v1') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const chatBottomRef = useRef(null);
  const inputRef = useRef(null);

  const isLoggedIn = Boolean(user);
  const guestStorageKey = 'healthbook_guest_chat_v1';
  const previousLoginState = useRef(isLoggedIn);

  // Guest history is browser-local. Account conversations are stored in MySQL.
  useEffect(() => {
    if (previousLoginState.current !== isLoggedIn) {
      previousLoginState.current = isLoggedIn;
      return;
    }
    if (!isLoggedIn) {
      const guestMessages = messages.filter(item => item.message).slice(-80);
      localStorage.setItem(guestStorageKey, JSON.stringify(guestMessages));
    }
  }, [messages, isLoggedIn]);

  // Load saved conversations for registered users only
  const loadConversations = async () => {
    if (!isLoggedIn) {
      setConversations([]);
      return;
    }

    try {
      const res = await api.get('/ai/conversations');
      setConversations(res.data || []);
    } catch (error) {
      console.error('History loading error:', error);
    }
  };

  // Reset chat when login status or user changes
  useEffect(() => {
    if (user) {
      setMessages([]);
    } else {
      try {
        const saved = JSON.parse(localStorage.getItem(guestStorageKey) || '[]');
        setMessages(Array.isArray(saved) ? saved : []);
      } catch {
        setMessages([]);
      }
    }
    setActiveConversation(null);
    setInput('');

    if (user) {
      api.get('/ai/conversations')
        .then(res => setConversations(res.data || []))
        .catch(error => {
          console.error('History loading error:', error);
          setConversations([]);
        });
    } else {
      setConversations([]);
    }
  }, [user?.id]);

  // Automatically scroll to the latest message
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({
      behavior: 'smooth'
    });
  }, [messages]);

  // Start a new conversation
  const startNewChat = () => {
    if (streaming) return;

    setMessages([]);
    if (!isLoggedIn) localStorage.removeItem(guestStorageKey);
    setActiveConversation(null);
    setInput('');
  };

  // Open a saved conversation
  const openConversation = async (id) => {
    if (streaming || !isLoggedIn) return;

    setHistoryLoading(true);

    try {
      const res = await api.get(`/ai/history/${id}`);

      setMessages(res.data || []);
      setActiveConversation(id);
    } catch (error) {
      console.error('Conversation loading error:', error);
      alert('Unable to open this conversation.');
    } finally {
      setHistoryLoading(false);
    }
  };

  // Delete one saved conversation
  const deleteConversation = async (id) => {
    if (!isLoggedIn) return;

    if (!window.confirm(
      'Are you sure you want to delete this conversation permanently?'
    )) {
      return;
    }

    try {
      await api.delete(`/ai/conversations/${id}`);

      setConversations(prev =>
        prev.filter(chat => String(chat.id) !== String(id))
      );

      if (String(activeConversation) === String(id)) {
        setMessages([]);
        setActiveConversation(null);
      }
    } catch (error) {
      console.error('Delete conversation error:', error);
      alert('Unable to delete conversation.');
    }
  };

  // Delete all saved conversations
  const deleteAllHistory = async () => {
    if (!isLoggedIn || !conversations.length) return;

    if (!window.confirm(
      'Delete ALL your saved conversations permanently?'
    )) {
      return;
    }

    try {
      await api.delete('/ai/history');

      setConversations([]);
      setMessages([]);
      setActiveConversation(null);

      alert('All chat history deleted successfully.');
    } catch (error) {
      console.error('Delete history error:', error);
      alert('Unable to delete chat history.');
    }
  };

  // Process one Server-Sent Event
  const processEvent = (event, aiMsgId, updateConversationId) => {
    const dataLines = event
      .split(/\r?\n/)
      .filter(line => line.startsWith('data:'));

    if (!dataLines.length) return;

    for (const line of dataLines) {
      const rawData = line.slice(5).trim();
      if (!rawData || rawData === '[DONE]') continue;

      let payload;
      try {
        payload = JSON.parse(rawData);
      } catch {
        continue;
      }

      if (payload.meta?.conversation_id) {
        updateConversationId(payload.meta.conversation_id);
      }

      if (payload.token) {
        setMessages(prev =>
          prev.map(message =>
            message.id === aiMsgId
              ? {
                  ...message,
                  message: message.message + payload.token
                }
              : message
          )
        );
      }

      if (payload.error) {
        throw new Error(payload.error);
      }
    }
  };

  // Send a message and receive the AI response
  const sendMessage = async (textToSend) => {
    const trimmed = (textToSend || input).trim();

    if (!trimmed || streaming || historyLoading) return;

    const token = isLoggedIn
      ? localStorage.getItem('wellness_token')
      : null;

    if (isLoggedIn && !token) {
      alert('Your login session has expired. Please log in again.');
      return;
    }

    setInput('');

    const userMsgId = `user-${Date.now()}`;
    const aiMsgId = `ai-${Date.now()}`;

    const guestHistory = !isLoggedIn
      ? messages
          .filter(message => message.message)
          .map(message => ({
            role: message.sender === 'user' ? 'user' : 'assistant',
            content: message.message
          }))
      : [];

    setMessages(prev => [
      ...prev,
      {
        id: userMsgId,
        sender: 'user',
        message: trimmed
      },
      {
        id: aiMsgId,
        sender: 'ai',
        message: ''
      }
    ]);

    setStreaming(true);

    let conversationId = activeConversation;

    try {
      const baseUrl = (api.defaults?.baseURL || API_BASE_URL || '').replace(/\/+$/, '');

      const response = await fetch(
        `${baseUrl}/ai/chat/stream`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {})
          },
          body: JSON.stringify({
            message: trimmed,
            conversation_id: isLoggedIn ? conversationId : null,
            guest_history: guestHistory
          })
        }
      );

      if (!response.ok) {
        let serverError = `AI service error (HTTP ${response.status}). Please try again.`;
        try {
          const errData = await response.json();
          if (errData?.error) serverError = errData.error;
        } catch {
          // Response body was not JSON
        }
        throw new Error(serverError);
      }

      if (!response.body) {
        throw new Error('Streaming response is not supported by this browser or server.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = '';

      const updateConversationId = (id) => {
        conversationId = id;

        if (isLoggedIn) {
          setActiveConversation(id);
        }
      };

      while (true) {
        const { value, done } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || '';

        for (const event of events) {
          processEvent(event, aiMsgId, updateConversationId);
        }
      }

      buffer += decoder.decode();

      if (buffer.trim()) {
        processEvent(buffer, aiMsgId, updateConversationId);
      }

      if (isLoggedIn && conversationId) {
        await loadConversations();

        const res = await api.get(
          `/ai/history/${conversationId}`
        );

        setMessages(res.data || []);
      }
    } catch (error) {
      console.error('AI chatbot error:', error);

      setMessages(prev =>
        prev.map(message =>
          message.id === aiMsgId
            ? {
                ...message,
                message: message.message
                  ? `${message.message}\n\n[${error.message || 'Connection interrupted.'}]`
                  : error.message || 'Unable to connect to AI service. Please check that the backend is running.'
              }
            : message
        )
      );
    } finally {
      setStreaming(false);
      inputRef.current?.focus();
    }
  };

  // Copy an AI response
  const copyMessage = async (message, id) => {
    try {
      await navigator.clipboard.writeText(message);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      alert('Unable to copy message.');
    }
  };

  const quickPrompts = [
    {
      icon: '🥗',
      title: 'Healthy eating',
      subtitle: 'Balanced meals & daily nutrition',
      prompt: 'Give me simple healthy eating tips.'
    },
    {
      icon: '😴',
      title: 'Better sleep',
      subtitle: 'Wind-down habits & rest quality',
      prompt: 'How can I improve my sleep routine?'
    },
    {
      icon: '🚶',
      title: 'Daily activity',
      subtitle: 'Sustainable movement & walking',
      prompt: 'Help me create a daily walking plan.'
    },
    {
      icon: '💧',
      title: 'Hydration',
      subtitle: 'Daily water intake & energy',
      prompt: 'How much water should I drink daily?'
    }
  ];

  return (
    <section className="ai-page">
      <style>{`
        .ai-page {
          --ai-ink: #eaf3fa;
          --ai-muted: #93aab9;
          --ai-cyan: #45e6d0;
          --ai-blue: #54a8ff;
          --ai-purple: #9c7cff;
          --ai-danger: #ff7b96;

          position: relative;
          isolation: isolate;
          overflow: hidden;
          padding: 2.25rem 1.25rem 2.75rem;
          color: var(--ai-ink);
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          background:
            radial-gradient(circle at 82% 8%, rgba(84, 168, 255, 0.2), transparent 28rem),
            radial-gradient(circle at 12% 90%, rgba(156, 124, 255, 0.18), transparent 26rem),
            radial-gradient(circle at 50% 35%, rgba(69, 230, 208, 0.08), transparent 34rem),
            linear-gradient(155deg, #040a14 0%, #091529 50%, #0f122b 100%);
          border-radius: 1.65rem;
          border-top: 1px solid rgba(175, 225, 255, 0.22);
          border-left: 1px solid rgba(130, 195, 255, 0.14);
          border-right: 1px solid rgba(130, 195, 255, 0.1);
          border-bottom: 1px solid rgba(2, 6, 18, 0.8);
          box-shadow:
            0 30px 75px rgba(1, 5, 16, 0.65),
            inset 0 1px 1px rgba(255, 255, 255, 0.1);
          perspective: 1200px;
        }

        .ai-page * {
          box-sizing: border-box;
        }

        /* 3D Header */
        .ai-page .ai-heading {
          width: min(100%, 86rem);
          margin: 0 auto 2rem;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }

        .ai-page .ai-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.42rem 0.95rem;
          border-radius: 999px;
          border-top: 1px solid rgba(125, 250, 234, 0.45);
          border-bottom: 1px solid rgba(69, 230, 208, 0.15);
          background: linear-gradient(180deg, rgba(69, 230, 208, 0.16), rgba(69, 230, 208, 0.05));
          box-shadow:
            0 8px 20px rgba(3, 12, 26, 0.4),
            inset 0 1px 0 rgba(255, 255, 255, 0.18);
          color: var(--ai-cyan);
          font-size: 0.7rem;
          font-weight: 800;
          letter-spacing: 0.16em;
          text-transform: uppercase;
        }

        .ai-page .ai-eyebrow::before {
          content: '';
          width: 0.45rem;
          height: 0.45rem;
          border-radius: 50%;
          background: radial-gradient(circle at 30% 30%, #ffffff, var(--ai-cyan));
          box-shadow: 0 0 10px var(--ai-cyan);
        }

        .ai-page .ai-heading h1 {
          margin: 0.9rem 0 0.45rem;
          font-size: clamp(1.9rem, 3.3vw, 2.75rem);
          font-weight: 800;
          letter-spacing: -0.035em;
          background: linear-gradient(180deg, #ffffff 25%, #b2e2f7 75%, #67e6d6 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          filter: drop-shadow(0 6px 14px rgba(2, 10, 24, 0.65));
        }

        .ai-page .ai-heading p {
          max-width: 38rem;
          margin: 0;
          color: var(--ai-muted);
          font-size: 0.98rem;
          line-height: 1.6;
        }

        .ai-page .ai-status {
          display: none;
        }

        /* 3D Stage Grid */
        .ai-page .ai-layout {
          width: min(100%, 86rem);
          margin: 0 auto;
          display: grid;
          grid-template-columns: 18.75rem minmax(0, 1fr);
          gap: 1.4rem;
          align-items: stretch;
        }

        /* 3D Elevated Sidebar */
        .ai-page .ai-sidebar {
          display: flex;
          flex-direction: column;
          gap: 1.05rem;
          padding: 1.2rem;
          border-radius: 1.4rem;
          background: linear-gradient(165deg, rgba(18, 36, 64, 0.88) 0%, rgba(9, 20, 38, 0.92) 100%);
          border-top: 1px solid rgba(165, 215, 255, 0.25);
          border-left: 1px solid rgba(130, 195, 255, 0.14);
          border-right: 1px solid rgba(130, 195, 255, 0.08);
          border-bottom: 2px solid rgba(2, 7, 18, 0.85);
          box-shadow:
            0 20px 45px rgba(1, 6, 18, 0.55),
            0 6px 14px rgba(0, 0, 0, 0.35),
            inset 0 1px 1px rgba(255, 255, 255, 0.12);
          backdrop-filter: blur(18px);
        }

        /* Tactile 3D Push Button */
        .ai-page .ai-new-chat {
          width: 100%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          padding: 0.85rem 1rem;
          border: 0;
          border-top: 1px solid rgba(255, 255, 255, 0.65);
          border-radius: 0.9rem;
          font-size: 0.9rem;
          font-weight: 800;
          color: #041826;
          background: linear-gradient(180deg, #6df5e2 0%, #3ed9c4 52%, #4da8f5 100%);
          box-shadow:
            0 6px 0 #1b6b7a,
            0 14px 26px rgba(69, 230, 208, 0.28),
            inset 0 1px 1px rgba(255, 255, 255, 0.6);
          cursor: pointer;
          transition: transform 0.12s ease, box-shadow 0.12s ease, filter 0.15s ease;
        }

        .ai-page .ai-new-chat:hover:not(:disabled) {
          transform: translateY(-1px);
          filter: brightness(1.05);
          box-shadow:
            0 7px 0 #1b6b7a,
            0 18px 32px rgba(69, 230, 208, 0.36),
            inset 0 1px 1px rgba(255, 255, 255, 0.75);
        }

        .ai-page .ai-new-chat:active:not(:disabled) {
          transform: translateY(4px);
          box-shadow:
            0 2px 0 #1b6b7a,
            0 5px 12px rgba(69, 230, 208, 0.25),
            inset 0 1px 1px rgba(255, 255, 255, 0.5);
        }

        .ai-page .ai-new-chat:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .ai-page .ai-history-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0.25rem 0.25rem 0;
        }

        .ai-page .ai-history-heading h3,
        .ai-page .ai-topic-section h3 {
          margin: 0;
          font-size: 0.76rem;
          font-weight: 800;
          letter-spacing: 0.09em;
          text-transform: uppercase;
          color: #b8d5e8;
        }

        .ai-page .ai-history-heading span {
          padding: 0.16rem 0.55rem;
          border-radius: 999px;
          font-size: 0.74rem;
          font-weight: 800;
          color: var(--ai-cyan);
          background: linear-gradient(180deg, rgba(69, 230, 208, 0.2), rgba(69, 230, 208, 0.08));
          border-top: 1px solid rgba(135, 250, 234, 0.35);
          box-shadow: 0 3px 8px rgba(0, 0, 0, 0.3);
        }

        /* Recessed History Well */
        .ai-page .ai-history-list {
          display: flex;
          flex-direction: column;
          gap: 0.45rem;
          max-height: 15.5rem;
          overflow-y: auto;
          padding: 0.45rem;
          border-radius: 0.95rem;
          background: rgba(4, 11, 22, 0.52);
          box-shadow:
            inset 0 3px 8px rgba(1, 5, 14, 0.65),
            0 1px 0 rgba(255, 255, 255, 0.06);
        }

        .ai-page .ai-empty-history {
          margin: 0;
          padding: 0.75rem;
          border-radius: 0.7rem;
          color: var(--ai-muted);
          font-size: 0.81rem;
          line-height: 1.5;
        }

        .ai-page .ai-history-item {
          display: flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.25rem;
          border-radius: 0.75rem;
          border-top: 1px solid rgba(255, 255, 255, 0.07);
          border-bottom: 1px solid rgba(0, 0, 0, 0.45);
          background: linear-gradient(180deg, rgba(22, 43, 74, 0.65), rgba(14, 29, 52, 0.75));
          box-shadow: 0 4px 10px rgba(2, 7, 18, 0.35);
          transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
        }

        .ai-page .ai-history-item:hover {
          transform: translateY(-1px);
          background: linear-gradient(180deg, rgba(30, 56, 94, 0.8), rgba(18, 36, 64, 0.85));
          border-top-color: rgba(130, 195, 255, 0.28);
        }

        .ai-page .ai-history-item.active {
          background: linear-gradient(180deg, rgba(69, 230, 208, 0.22), rgba(45, 155, 165, 0.16));
          border-top-color: rgba(125, 250, 234, 0.48);
          box-shadow: 0 6px 14px rgba(69, 230, 208, 0.16);
        }

        .ai-page .ai-history-open {
          flex: 1;
          min-width: 0;
          display: flex;
          align-items: center;
          gap: 0.55rem;
          padding: 0.45rem 0.5rem;
          border: 0;
          background: transparent;
          color: var(--ai-ink);
          font-size: 0.84rem;
          text-align: left;
          cursor: pointer;
        }

        .ai-page .ai-history-title {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: #dcf0fc;
        }

        .ai-page .ai-history-delete {
          padding: 0.4rem 0.5rem;
          border: 0;
          border-radius: 0.55rem;
          background: transparent;
          color: var(--ai-muted);
          font-size: 0.8rem;
          cursor: pointer;
          opacity: 0.75;
          transition: all 0.16s ease;
        }

        .ai-page .ai-history-delete:hover {
          opacity: 1;
          color: var(--ai-danger);
          background: rgba(255, 105, 139, 0.18);
        }

        .ai-page .ai-delete-all {
          width: 100%;
          padding: 0.62rem 0.8rem;
          border: 0;
          border-top: 1px solid rgba(255, 155, 175, 0.3);
          border-radius: 0.78rem;
          background: linear-gradient(180deg, rgba(165, 55, 85, 0.38), rgba(105, 32, 55, 0.45));
          box-shadow: 0 4px 10px rgba(2, 6, 16, 0.4);
          color: #ffa6b8;
          font-size: 0.8rem;
          font-weight: 700;
          cursor: pointer;
          transition: transform 0.15s ease, filter 0.15s ease;
        }

        .ai-page .ai-delete-all:hover {
          transform: translateY(-1px);
          filter: brightness(1.1);
        }

        /* 3D Topic Cards */
        .ai-page .ai-topic-section {
          display: flex;
          flex-direction: column;
          gap: 0.55rem;
          padding: 0.95rem;
          border-radius: 1.05rem;
          background: linear-gradient(160deg, rgba(22, 46, 78, 0.65), rgba(26, 28, 64, 0.55));
          border-top: 1px solid rgba(145, 205, 255, 0.22);
          border-bottom: 1px solid rgba(3, 8, 20, 0.7);
          box-shadow: 0 10px 24px rgba(2, 7, 18, 0.35);
        }

        .ai-page .ai-topic-section h3 {
          margin-bottom: 0.15rem;
        }

        .ai-page .ai-topic {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 0.6rem;
          padding: 0.65rem 0.8rem;
          border: 0;
          border-top: 1px solid rgba(155, 210, 255, 0.2);
          border-bottom: 2px solid rgba(3, 9, 22, 0.75);
          border-radius: 0.8rem;
          background: linear-gradient(180deg, rgba(19, 41, 70, 0.9) 0%, rgba(11, 25, 46, 0.95) 100%);
          box-shadow: 0 5px 12px rgba(2, 7, 18, 0.4);
          color: #d7ebf8;
          font-size: 0.84rem;
          font-weight: 600;
          text-align: left;
          cursor: pointer;
          transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
        }

        .ai-page .ai-topic span:nth-child(2) {
          flex: 1;
        }

        .ai-page .ai-topic span:last-child {
          color: var(--ai-muted);
          transition: transform 0.15s ease, color 0.15s ease;
        }

        .ai-page .ai-topic:hover:not(:disabled) {
          transform: translateY(-2px);
          border-top-color: rgba(115, 245, 228, 0.5);
          box-shadow:
            0 8px 18px rgba(2, 7, 18, 0.5),
            0 0 14px rgba(69, 230, 208, 0.16);
        }

        .ai-page .ai-topic:active:not(:disabled) {
          transform: translateY(1px);
        }

        .ai-page .ai-topic:hover:not(:disabled) span:last-child {
          color: var(--ai-cyan);
          transform: translateX(2px);
        }

        /* Privacy Note Card */
        .ai-page .ai-privacy-note {
          margin-top: auto;
          display: flex;
          align-items: flex-start;
          gap: 0.65rem;
          padding: 0.9rem;
          border-radius: 1rem;
          border-top: 1px solid rgba(115, 245, 228, 0.28);
          border-bottom: 1px solid rgba(3, 10, 22, 0.65);
          background: linear-gradient(180deg, rgba(69, 230, 208, 0.1), rgba(24, 68, 76, 0.12));
          box-shadow: 0 8px 18px rgba(2, 7, 18, 0.3);
          font-size: 0.78rem;
          line-height: 1.5;
        }

        .ai-page .ai-privacy-note strong {
          display: block;
          margin-bottom: 0.2rem;
          color: var(--ai-cyan);
          font-size: 0.8rem;
        }

        .ai-page .ai-privacy-note p {
          margin: 0;
          color: #aecbd6;
        }

        .ai-page .ai-privacy-note button {
          margin-top: 0.45rem;
          padding: 0;
          border: 0;
          background: transparent;
          color: var(--ai-cyan);
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
        }

        .ai-page .ai-privacy-note button:hover {
          text-decoration: underline;
        }

        /* 3D Chat Stage Panel */
        .ai-page .ai-chat-panel {
          display: flex;
          flex-direction: column;
          min-height: 41rem;
          max-height: 48rem;
          border-radius: 1.4rem;
          background: linear-gradient(165deg, rgba(16, 33, 60, 0.9) 0%, rgba(8, 18, 35, 0.94) 100%);
          border-top: 1px solid rgba(175, 220, 255, 0.26);
          border-left: 1px solid rgba(130, 195, 255, 0.14);
          border-right: 1px solid rgba(130, 195, 255, 0.08);
          border-bottom: 2px solid rgba(2, 6, 16, 0.9);
          box-shadow:
            0 24px 55px rgba(1, 5, 16, 0.6),
            0 8px 18px rgba(0, 0, 0, 0.4),
            inset 0 1px 1px rgba(255, 255, 255, 0.12);
          backdrop-filter: blur(18px);
          overflow: hidden;
        }

        .ai-page .ai-chat-header {
          display: flex;
          align-items: center;
          gap: 0.9rem;
          padding: 1.05rem 1.4rem;
          background: linear-gradient(180deg, rgba(22, 44, 76, 0.65), rgba(11, 24, 46, 0.8));
          border-bottom: 1px solid rgba(130, 195, 255, 0.14);
          box-shadow: 0 6px 16px rgba(2, 7, 18, 0.35);
          z-index: 2;
        }

        /* 3D Glossy Gem Avatars */
        .ai-page .ai-chat-avatar,
        .ai-page .ai-small-avatar,
        .ai-page .ai-welcome-symbol {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: #041724;
          font-weight: 900;
          background:
            radial-gradient(circle at 28% 24%, rgba(255, 255, 255, 0.85) 0%, rgba(255, 255, 255, 0) 42%),
            linear-gradient(145deg, #64f7e4 0%, #48b2ff 55%, #9d7dff 100%);
          border-top: 1px solid rgba(255, 255, 255, 0.75);
          box-shadow:
            0 8px 18px rgba(3, 10, 24, 0.55),
            0 0 18px rgba(69, 230, 208, 0.32),
            inset 0 -3px 6px rgba(28, 35, 88, 0.45);
        }

        .ai-page .ai-chat-avatar {
          width: 2.65rem;
          height: 2.65rem;
          border-radius: 0.9rem;
          font-size: 1.15rem;
          flex-shrink: 0;
        }

        .ai-page .ai-chat-header > div:nth-child(2) {
          display: flex;
          flex-direction: column;
          gap: 0.18rem;
        }

        .ai-page .ai-chat-header strong {
          font-size: 1rem;
          color: #f0f9ff;
          text-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
        }

        .ai-page .ai-chat-header span {
          display: inline-flex;
          align-items: center;
          gap: 0.42rem;
          font-size: 0.78rem;
          color: var(--ai-muted);
        }

        .ai-page .ai-chat-header span::before {
          content: '';
          width: 0.45rem;
          height: 0.45rem;
          border-radius: 50%;
          background: radial-gradient(circle at 30% 30%, #ffffff, var(--ai-cyan));
          box-shadow: 0 0 8px var(--ai-cyan);
        }

        .ai-page .ai-clear-btn {
          margin-left: auto;
          padding: 0.48rem 0.9rem;
          border: 0;
          border-top: 1px solid rgba(135, 250, 234, 0.45);
          border-radius: 0.7rem;
          background: linear-gradient(180deg, rgba(69, 230, 208, 0.2), rgba(69, 230, 208, 0.08));
          box-shadow: 0 4px 10px rgba(2, 7, 18, 0.4);
          color: var(--ai-cyan);
          font-size: 0.8rem;
          font-weight: 700;
          cursor: pointer;
          transition: transform 0.15s ease, filter 0.15s ease;
        }

        .ai-page .ai-clear-btn:hover {
          transform: translateY(-1px);
          filter: brightness(1.12);
        }

        /* Recessed 3D Chat Well */
        .ai-page .ai-message-area {
          flex: 1;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 1.35rem;
          padding: 1.5rem;
          background:
            radial-gradient(circle at 50% 0%, rgba(69, 230, 208, 0.04), transparent 60%),
            rgba(3, 10, 22, 0.62);
          box-shadow: inset 0 6px 18px rgba(1, 4, 12, 0.65);
        }

        .ai-page .ai-loading {
          margin: auto;
          color: var(--ai-cyan);
          font-size: 0.9rem;
        }

        /* 3D Welcome Stage */
        .ai-page .ai-welcome {
          margin: auto;
          max-width: 35rem;
          text-align: center;
          padding: 1rem;
        }

        .ai-page .ai-welcome-symbol {
          width: 3.9rem;
          height: 3.9rem;
          margin: 0 auto 1.2rem;
          border-radius: 1.25rem;
          font-size: 1.65rem;
          transform: rotate(-4deg);
        }

        .ai-page .ai-welcome h2 {
          margin: 0 0 0.5rem;
          font-size: 1.6rem;
          font-weight: 800;
          color: #eef7fd;
          text-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
        }

        .ai-page .ai-welcome p {
          margin: 0 auto 1.55rem;
          max-width: 28rem;
          color: var(--ai-muted);
          font-size: 0.94rem;
          line-height: 1.65;
        }

        .ai-page .ai-welcome-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.75rem;
          text-align: left;
        }

        .ai-page .ai-welcome-card {
          display: flex;
          align-items: flex-start;
          gap: 0.75rem;
          padding: 0.9rem 1rem;
          border: 0;
          border-top: 1px solid rgba(165, 215, 255, 0.25);
          border-bottom: 2px solid rgba(2, 7, 18, 0.8);
          border-radius: 1rem;
          background: linear-gradient(170deg, rgba(24, 48, 82, 0.85) 0%, rgba(13, 28, 52, 0.92) 100%);
          box-shadow:
            0 10px 22px rgba(2, 7, 18, 0.45),
            inset 0 1px 0 rgba(255, 255, 255, 0.1);
          color: var(--ai-ink);
          cursor: pointer;
          transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        }

        .ai-page .ai-welcome-card:hover {
          transform: translateY(-3px);
          border-top-color: rgba(115, 245, 228, 0.55);
          box-shadow:
            0 14px 28px rgba(2, 7, 18, 0.55),
            0 0 18px rgba(69, 230, 208, 0.18);
        }

        .ai-page .ai-welcome-card:active {
          transform: translateY(1px);
        }

        .ai-page .ai-welcome-card-icon {
          font-size: 1.25rem;
          line-height: 1.2;
          filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.4));
        }

        .ai-page .ai-welcome-card strong {
          display: block;
          font-size: 0.88rem;
          color: #e8f5fd;
          margin-bottom: 0.15rem;
        }

        .ai-page .ai-welcome-card span {
          display: block;
          font-size: 0.75rem;
          color: var(--ai-muted);
          line-height: 1.35;
        }

        /* 3D Floating Message Bubbles */
        .ai-page .ai-message-row {
          display: flex;
          align-items: flex-start;
          gap: 0.8rem;
          width: 100%;
          animation: aiPop3D 0.24s cubic-bezier(0.2, 0.9, 0.3, 1.1);
        }

        @keyframes aiPop3D {
          from { opacity: 0; transform: translateY(8px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .ai-page .ai-small-avatar {
          width: 2.1rem;
          height: 2.1rem;
          border-radius: 0.7rem;
          font-size: 0.88rem;
          flex-shrink: 0;
          margin-top: 1.35rem;
        }

        .ai-page .ai-message-content {
          display: flex;
          flex-direction: column;
          max-width: min(78%, 44rem);
        }

        .ai-page .is-user {
          justify-content: flex-end;
        }

        .ai-page .is-user .ai-message-content {
          align-items: flex-end;
        }

        .ai-page .ai-message-label {
          font-size: 0.74rem;
          font-weight: 700;
          letter-spacing: 0.03em;
          color: var(--ai-muted);
          margin-bottom: 0.38rem;
          padding: 0 0.25rem;
        }

        .ai-page .ai-message-bubble {
          padding: 0.95rem 1.2rem;
          border-radius: 1.2rem;
          border-top-left-radius: 0.32rem;
          color: #e1eff7;
          background: linear-gradient(170deg, rgba(28, 53, 88, 0.95) 0%, rgba(16, 33, 58, 0.98) 100%);
          border-top: 1px solid rgba(165, 215, 255, 0.28);
          border-left: 1px solid rgba(130, 195, 255, 0.14);
          border-bottom: 2px solid rgba(2, 7, 18, 0.85);
          box-shadow:
            0 12px 26px rgba(2, 7, 18, 0.48),
            0 3px 6px rgba(0, 0, 0, 0.35),
            inset 0 1px 0 rgba(255, 255, 255, 0.12);
          font-size: 0.94rem;
          line-height: 1.65;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }

        .ai-page .is-user .ai-message-bubble {
          border-top-left-radius: 1.2rem;
          border-top-right-radius: 0.32rem;
          color: #041826;
          font-weight: 600;
          background: linear-gradient(165deg, #74f7e4 0%, #48dfcb 48%, #5ab4ff 100%);
          border-top: 1px solid rgba(255, 255, 255, 0.75);
          border-left: 1px solid rgba(255, 255, 255, 0.4);
          border-bottom: 2px solid #1b6b7a;
          box-shadow:
            0 12px 26px rgba(69, 230, 208, 0.24),
            0 4px 8px rgba(2, 8, 22, 0.35),
            inset 0 1px 1px rgba(255, 255, 255, 0.65);
        }

        /* Animated Thinking Dots */
        .ai-page .ai-typing-dots {
          display: inline-flex;
          align-items: center;
          gap: 0.34rem;
          padding: 0.25rem 0.15rem;
        }

        .ai-page .ai-typing-dots span {
          width: 0.45rem;
          height: 0.45rem;
          border-radius: 50%;
          background: radial-gradient(circle at 30% 30%, #ffffff, var(--ai-cyan));
          box-shadow: 0 0 8px var(--ai-cyan);
          animation: aiPulseDot 1.2s infinite ease-in-out;
        }

        .ai-page .ai-typing-dots span:nth-child(2) { animation-delay: 0.2s; }
        .ai-page .ai-typing-dots span:nth-child(3) { animation-delay: 0.4s; }

        @keyframes aiPulseDot {
          0%, 80%, 100% { opacity: 0.35; transform: scale(0.85); }
          40% { opacity: 1; transform: scale(1.2); }
        }

        .ai-page .ai-copy-btn {
          align-self: flex-start;
          margin-top: 0.45rem;
          padding: 0.28rem 0.65rem;
          border-radius: 0.55rem;
          border: 1px solid rgba(130, 195, 255, 0.14);
          background: rgba(16, 33, 58, 0.65);
          box-shadow: 0 3px 8px rgba(2, 7, 18, 0.35);
          color: var(--ai-muted);
          font-size: 0.74rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .ai-page .ai-copy-btn:hover {
          color: var(--ai-cyan);
          border-color: rgba(69, 230, 208, 0.38);
          transform: translateY(-1px);
        }

        /* Recessed 3D Input Dock */
        .ai-page .ai-composer-wrap {
          padding: 1rem 1.3rem 0.8rem;
          background: linear-gradient(180deg, rgba(11, 24, 46, 0.85), rgba(7, 16, 32, 0.96));
          border-top: 1px solid rgba(165, 215, 255, 0.16);
          box-shadow: 0 -6px 18px rgba(2, 7, 18, 0.3);
        }

        .ai-page .ai-input-area {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          padding: 0.42rem 0.48rem 0.42rem 1.15rem;
          border-radius: 999px;
          background: rgba(4, 11, 22, 0.85);
          border-top: 1px solid rgba(0, 0, 0, 0.75);
          border-bottom: 1px solid rgba(165, 215, 255, 0.22);
          box-shadow:
            inset 0 4px 10px rgba(1, 4, 12, 0.8),
            0 2px 6px rgba(255, 255, 255, 0.04);
          transition: box-shadow 0.2s ease, border-color 0.2s ease;
        }

        .ai-page .ai-input-area:focus-within {
          border-bottom-color: var(--ai-cyan);
          box-shadow:
            inset 0 4px 10px rgba(1, 4, 12, 0.8),
            0 0 0 3px rgba(69, 230, 208, 0.16);
        }

        .ai-page .ai-input-area input {
          flex: 1;
          min-width: 0;
          border: 0;
          outline: none;
          background: transparent;
          color: var(--ai-ink);
          font-size: 0.94rem;
        }

        .ai-page .ai-input-area input::placeholder {
          color: #6c8599;
        }

        /* 3D Sphere Send Button */
        .ai-page .ai-input-area button {
          width: 2.6rem;
          height: 2.6rem;
          border-radius: 50%;
          border: 0;
          border-top: 1px solid rgba(255, 255, 255, 0.75);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: #041826;
          background:
            radial-gradient(circle at 30% 25%, rgba(255, 255, 255, 0.75) 0%, rgba(255, 255, 255, 0) 45%),
            linear-gradient(180deg, #64f7e2 0%, #3ed9c4 55%, #4da8f5 100%);
          box-shadow:
            0 4px 0 #1b6b7a,
            0 8px 16px rgba(69, 230, 208, 0.32);
          cursor: pointer;
          flex-shrink: 0;
          transition: transform 0.12s ease, box-shadow 0.12s ease, opacity 0.15s ease;
        }

        .ai-page .ai-input-area button:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow:
            0 5px 0 #1b6b7a,
            0 10px 20px rgba(69, 230, 208, 0.42);
        }

        .ai-page .ai-input-area button:active:not(:disabled) {
          transform: translateY(3px);
          box-shadow:
            0 1px 0 #1b6b7a,
            0 3px 8px rgba(69, 230, 208, 0.25);
        }

        .ai-page .ai-input-area button:disabled {
          opacity: 0.42;
          cursor: not-allowed;
          box-shadow: none;
        }

        .ai-page .ai-disclaimer {
          margin-top: 0.65rem;
          text-align: center;
          font-size: 0.73rem;
          color: #748ca0;
        }

        /* Scrollbars */
        .ai-page .ai-history-list::-webkit-scrollbar,
        .ai-page .ai-message-area::-webkit-scrollbar {
          width: 5px;
        }

        .ai-page .ai-history-list::-webkit-scrollbar-thumb,
        .ai-page .ai-message-area::-webkit-scrollbar-thumb {
          background: rgba(130, 195, 255, 0.22);
          border-radius: 999px;
        }

        @media (max-width: 900px) {
          .ai-page .ai-layout {
            grid-template-columns: 1fr;
          }

          .ai-page .ai-chat-panel {
            min-height: 36rem;
            max-height: none;
          }
        }

        @media (max-width: 600px) {
          .ai-page {
            padding: 1.25rem 0.75rem 1.75rem;
            border-radius: 1.1rem;
          }

          .ai-page .ai-welcome-grid {
            grid-template-columns: 1fr;
          }

          .ai-page .ai-message-content {
            max-width: 88%;
          }
        }
      `}</style>

      <div className="ai-heading">
        <div className="ai-eyebrow">
          HEALTHBOOK INTELLIGENCE
        </div>

        <h1>Your AI Wellness Assistant</h1>

        <p>
          Thoughtful, everyday guidance to help you build healthier habits—one small step at a time.
        </p>

        <div className="ai-status">
          <span className="ai-status-dot"></span>
          AI Assistant
        </div>
      </div>

      <div className="ai-layout">

        {/* HISTORY SIDEBAR */}
        <aside className="ai-sidebar">

          <button
            type="button"
            className="ai-new-chat"
            onClick={startNewChat}
            disabled={streaming}
          >
            <span>+</span>
            <span>New Conversation</span>
          </button>

          <div className="ai-history-heading">
            <h3>
              {isLoggedIn ? 'Chat History' : 'Guest Chat'}
            </h3>

            {isLoggedIn && (
              <span>{conversations.length}</span>
            )}
          </div>

          <div className="ai-history-list">

            {!isLoggedIn && (
              <p className="ai-empty-history">
                Guest history stays in this browser only.
                Sign in to sync chat history to your account.
              </p>
            )}

            {isLoggedIn && !conversations.length && (
              <p className="ai-empty-history">
                Your saved conversations will appear here.
              </p>
            )}

            {isLoggedIn && conversations.map(chat => (
              <div
                key={chat.id}
                className={`ai-history-item ${
                  String(activeConversation) === String(chat.id)
                    ? 'active'
                    : ''
                }`}
              >
                <button
                  type="button"
                  className="ai-history-open"
                  onClick={() => openConversation(chat.id)}
                  disabled={streaming || historyLoading}
                >
                  <span>💬</span>

                  <span className="ai-history-title">
                    {chat.title || 'New Conversation'}
                  </span>
                </button>

                <button
                  type="button"
                  className="ai-history-delete"
                  title="Delete conversation"
                  onClick={() => deleteConversation(chat.id)}
                  disabled={streaming}
                >
                  🗑
                </button>
              </div>
            ))}

          </div>

          {isLoggedIn && conversations.length > 0 && (
            <button
              type="button"
              className="ai-delete-all"
              onClick={deleteAllHistory}
              disabled={streaming}
            >
              🗑 Delete All History
            </button>
          )}

          <div className="ai-topic-section">
            <h3>Explore Topics</h3>

            {quickPrompts.map(item => (
              <button
                type="button"
                className="ai-topic"
                key={item.title}
                onClick={() => sendMessage(item.prompt)}
                disabled={streaming || historyLoading}
              >
                <span>{item.icon}</span>
                <span>{item.title}</span>
                <span>→</span>
              </button>
            ))}
          </div>

          <div className="ai-privacy-note">
            <span>🔒</span>

            <div>
              <strong>Your privacy matters</strong>

              <p>
                {isLoggedIn
                  ? 'Your saved conversations are associated with your account.'
                  : 'Guest chat is saved only in this browser. Sign in to keep conversations in your account.'}
              </p>

              {isLoggedIn && (
                <button
                  type="button"
                  onClick={() => setActiveTab?.('privacy')}
                >
                  Privacy settings →
                </button>
              )}
            </div>
          </div>

        </aside>

        {/* CHAT PANEL */}
        <div className="ai-chat-panel">

          <div className="ai-chat-header">

            <div className="ai-chat-avatar">✦</div>

            <div>
              <strong>HealthBook AI</strong>

              <span>
                {isLoggedIn
                  ? activeConversation
                    ? 'Previous conversation'
                    : 'New conversation'
                  : 'Guest mode · Temporary chat'}
              </span>
            </div>

            {activeConversation && isLoggedIn && (
              <button
                className="ai-clear-btn"
                type="button"
                onClick={startNewChat}
                disabled={streaming}
              >
                New Chat
              </button>
            )}

          </div>

          <div className="ai-message-area">

            {historyLoading && (
              <p className="ai-loading">
                Loading conversation...
              </p>
            )}

            {!messages.length && !historyLoading && (
              <div className="ai-welcome">

                <div className="ai-welcome-symbol">✦</div>

                <h2>
                  Hello{user?.full_name
                    ? `, ${user.full_name}`
                    : ' there'}!
                </h2>

                <p>
                  I'm here to help you understand wellness habits and build a healthier routine. Choose a topic or ask a question below.
                </p>

                <div className="ai-welcome-grid">
                  {quickPrompts.map(item => (
                    <button
                      key={item.title}
                      type="button"
                      className="ai-welcome-card"
                      onClick={() => sendMessage(item.prompt)}
                      disabled={streaming || historyLoading}
                    >
                      <span className="ai-welcome-card-icon">{item.icon}</span>
                      <div>
                        <strong>{item.title}</strong>
                        <span>{item.subtitle}</span>
                      </div>
                    </button>
                  ))}
                </div>

              </div>
            )}

            {messages.map(message => (

              <div
                key={message.id}
                className={`ai-message-row ${
                  message.sender === 'user' ? 'is-user' : 'is-ai'
                }`}
              >

                {message.sender !== 'user' && (
                  <div className="ai-small-avatar">✦</div>
                )}

                <div className="ai-message-content">

                  <div className="ai-message-label">
                    {message.sender === 'user'
                      ? 'You'
                      : 'HealthBook AI'}
                  </div>

                  <div className="ai-message-bubble">
                    {message.message ? (
                      message.message
                    ) : streaming ? (
                      <span className="ai-typing-dots" aria-label="Thinking">
                        <span></span>
                        <span></span>
                        <span></span>
                      </span>
                    ) : (
                      ''
                    )}
                  </div>

                  {message.sender === 'ai' && message.message && (
                    <button
                      type="button"
                      className="ai-copy-btn"
                      onClick={() => copyMessage(message.message, message.id)}
                    >
                      {copiedId === message.id ? '✓ Copied' : 'Copy response'}
                    </button>
                  )}

                </div>

              </div>

            ))}

            <div ref={chatBottomRef}></div>

          </div>

          <div className="ai-composer-wrap">
            <form
              className="ai-input-area"
              onSubmit={event => {
                event.preventDefault();
                sendMessage();
              }}
            >

              <input
                ref={inputRef}
                value={input}
                onChange={event => setInput(event.target.value)}
                placeholder="Ask your wellness question..."
                disabled={streaming || historyLoading}
              />

              <button
                type="submit"
                aria-label="Send message"
                disabled={streaming || !input.trim() || historyLoading}
              >
                {streaming ? (
                  '...'
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13"></line>
                    <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                  </svg>
                )}
              </button>

            </form>

            <div className="ai-disclaimer">
              AI provides general wellness information, not medical diagnosis or treatment. Consult a qualified doctor for medical concerns.
            </div>
          </div>

        </div>

      </div>

    </section>
  );
}