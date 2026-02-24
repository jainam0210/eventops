/**
 * TeamChat Component (Tier B)
 *
 * Real-time team chat using Socket.io.
 *
 * Props:
 *   - teamId  {string}  The team's ObjectId (used for room + REST fetch)
 *
 * Features:
 *   1. Real-time messaging via Socket.io
 *   2. Message history via REST
 *   3. Typing indicators
 *   4. Online member status
 *   5. Link sharing
 *   6. Auto-scroll to latest message
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { teamsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import '../styles/TeamChat.css';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

const TeamChat = ({ teamId }) => {
  const { user } = useAuth();

  /* ── State ────────────────────────────────────────────────────── */
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  /* ── Typing & online state ────────────────────────────────────── */
  const [typingUsers, setTypingUsers] = useState([]); // [{ userId, userName }]
  const [onlineUsers, setOnlineUsers] = useState([]); // [{ userId, userName }]
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');

  /* ── Refs ──────────────────────────────────────────────────────── */
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const chatBodyRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  /* ── Auto-scroll to bottom ────────────────────────────────────── */
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  /* ── Socket connection + message history ──────────────────────── */
  useEffect(() => {
    if (!teamId) return;

    const token = localStorage.getItem('token');
    if (!token) {
      setError('Authentication required');
      setLoading(false);
      return;
    }

    // 1. Create socket connection with JWT auth
    const socket = io(API_BASE_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    // 2. Connection events
    socket.on('connect', () => {
      setConnected(true);
      setError(null);
      // Join the team's room
      socket.emit('joinTeamRoom', { teamId });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('connect_error', (err) => {
      console.error('Socket connection error:', err.message);
      setConnected(false);
      setError('Failed to connect to chat');
    });

    // 3. Listen for incoming messages
    socket.on('newMessage', (messageData) => {
      setMessages((prev) => [...prev, messageData]);
    });

    // 4. Listen for user-joined notifications
    socket.on('userJoined', (data) => {
      setMessages((prev) => [
        ...prev,
        {
          _id: `system-${Date.now()}`,
          text: data.message,
          isSystem: true,
          timestamp: new Date().toISOString(),
        },
      ]);
    });

    // 5. Listen for user-left notifications
    socket.on('userLeft', (data) => {
      setMessages((prev) => [
        ...prev,
        {
          _id: `system-left-${Date.now()}`,
          text: data.message,
          isSystem: true,
          timestamp: new Date().toISOString(),
        },
      ]);
    });

    // 6. Listen for typing indicators
    socket.on('userTyping', ({ userId: typerId, userName: typerName, isTyping }) => {
      setTypingUsers((prev) => {
        if (isTyping) {
          if (prev.some((t) => t.userId === typerId)) return prev;
          return [...prev, { userId: typerId, userName: typerName }];
        }
        return prev.filter((t) => t.userId !== typerId);
      });
    });

    // 7. Listen for online users list
    socket.on('onlineUsers', (users) => {
      setOnlineUsers(users);
    });

    // 8. Listen for errors
    socket.on('error', (data) => {
      console.error('Socket error:', data.message);
      setError(data.message);
    });

    // 9. Fetch message history via REST
    const fetchHistory = async () => {
      try {
        setLoading(true);
        const res = await teamsAPI.getTeamMessages(teamId);
        if (res.data.success) {
          setMessages(res.data.data);
        }
      } catch (err) {
        console.error('Failed to load message history:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();

    // 10. Cleanup on unmount
    return () => {
      socket.emit('leaveTeamRoom', { teamId });
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('newMessage');
      socket.off('userJoined');
      socket.off('userLeft');
      socket.off('userTyping');
      socket.off('onlineUsers');
      socket.off('error');
      socket.disconnect();
      socketRef.current = null;
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, [teamId]);

  /* ── Typing indicator emit ────────────────────────────────────── */
  const emitTyping = useCallback(() => {
    if (!socketRef.current || !connected) return;
    socketRef.current.emit('typing', { teamId, isTyping: true });

    // Clear previous timeout
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    // Stop typing after 2 seconds of inactivity
    typingTimeoutRef.current = setTimeout(() => {
      if (socketRef.current && connected) {
        socketRef.current.emit('typing', { teamId, isTyping: false });
      }
    }, 2000);
  }, [teamId, connected]);

  /* ── Send message ─────────────────────────────────────────────── */
  const handleSend = (e) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || !socketRef.current || !connected) return;

    socketRef.current.emit('sendMessage', { teamId, text });
    socketRef.current.emit('typing', { teamId, isTyping: false });
    setInputText('');
  };

  /* ── Share link ───────────────────────────────────────────────── */
  const handleShareLink = (e) => {
    e.preventDefault();
    const url = linkUrl.trim();
    if (!url || !socketRef.current || !connected) return;

    socketRef.current.emit('shareLink', { teamId, url, text: linkText.trim() || url });
    setLinkUrl('');
    setLinkText('');
    setShowLinkInput(false);
  };

  /* ── Input change with typing emit ────────────────────────────── */
  const handleInputChange = (e) => {
    setInputText(e.target.value);
    emitTyping();
  };

  /* ── Format timestamp ─────────────────────────────────────────── */
  const formatTime = (ts) => {
    if (!ts) return '';
    const date = new Date(ts);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  /* ── Render typing text ───────────────────────────────────────── */
  const typingText = (() => {
    const others = typingUsers.filter((t) => t.userId !== user?._id);
    if (others.length === 0) return null;
    if (others.length === 1) return `${others[0].userName} is typing…`;
    if (others.length === 2) return `${others[0].userName} and ${others[1].userName} are typing…`;
    return `${others.length} people are typing…`;
  })();

  /* ── Render ───────────────────────────────────────────────────── */
  return (
    <div className="team-chat">
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="team-chat__header">
        <div className="team-chat__header-left">
          <h4 className="team-chat__title">Team Chat</h4>
          {onlineUsers.length > 0 && (
            <span className="team-chat__online-count">
              {onlineUsers.length} online
            </span>
          )}
        </div>
        <span
          className={`team-chat__status ${
            connected ? 'team-chat__status--online' : 'team-chat__status--offline'
          }`}
        >
          {connected ? '● Connected' : '○ Disconnected'}
        </span>
      </div>

      {/* ── Online members bar ─────────────────────────────────── */}
      {onlineUsers.length > 0 && (
        <div className="team-chat__online-bar">
          {onlineUsers.map((u) => (
            <span
              key={u.userId}
              className={`team-chat__online-user ${u.userId === user?._id ? 'team-chat__online-user--self' : ''}`}
              title={u.userName}
            >
              <span className="team-chat__online-dot" />
              {u.userName}
            </span>
          ))}
        </div>
      )}

      {/* ── Error banner ───────────────────────────────────────── */}
      {error && (
        <div className="team-chat__error">
          {error}
        </div>
      )}

      {/* ── Messages body ──────────────────────────────────────── */}
      <div className="team-chat__body" ref={chatBodyRef}>
        {loading ? (
          <div className="team-chat__loading">
            <span className="spinner spinner--sm" /> Loading messages…
          </div>
        ) : messages.length === 0 ? (
          <div className="team-chat__empty">
            No messages yet. Start the conversation!
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.isSystem) {
              return (
                <div key={msg._id} className="team-chat__system">
                  {msg.text}
                </div>
              );
            }

            const isOwn =
              msg.senderId?._id === user?._id ||
              msg.senderId === user?._id;

            return (
              <div
                key={msg._id}
                className={`team-chat__msg ${
                  isOwn ? 'team-chat__msg--own' : 'team-chat__msg--other'
                }`}
              >
                <span className="team-chat__sender">
                  {isOwn ? 'You' : (msg.senderId?.firstName || 'Unknown')}
                </span>
                <div className="team-chat__bubble">
                  {msg.messageType === 'link' ? (
                    <p className="team-chat__text">
                      <a
                        href={msg.fileUrl || msg.text}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="team-chat__link"
                      >
                        {msg.text || msg.fileUrl}
                      </a>
                    </p>
                  ) : (
                    <p className="team-chat__text">{msg.text}</p>
                  )}
                  <span className="team-chat__time">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* ── Typing indicator ───────────────────────────────────── */}
      {typingText && (
        <div className="team-chat__typing">
          <span className="team-chat__typing-dots">
            <span />
            <span />
            <span />
          </span>
          {typingText}
        </div>
      )}

      {/* ── Link share panel ───────────────────────────────────── */}
      {showLinkInput && (
        <form className="team-chat__link-panel" onSubmit={handleShareLink}>
          <input
            className="team-chat__link-input"
            type="url"
            placeholder="Paste URL here…"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            required
          />
          <input
            className="team-chat__link-input"
            type="text"
            placeholder="Description (optional)"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
          />
          <div className="team-chat__link-actions">
            <button
              className="team-chat__link-send"
              type="submit"
              disabled={!connected || !linkUrl.trim()}
            >
              Share
            </button>
            <button
              className="team-chat__link-cancel"
              type="button"
              onClick={() => { setShowLinkInput(false); setLinkUrl(''); setLinkText(''); }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* ── Input bar ──────────────────────────────────────────── */}
      <form className="team-chat__input-bar" onSubmit={handleSend}>
        <button
          className="team-chat__attach-btn"
          type="button"
          onClick={() => setShowLinkInput(!showLinkInput)}
          title="Share a link"
          disabled={!connected}
        >
          🔗
        </button>
        <input
          className="team-chat__input"
          type="text"
          placeholder={connected ? 'Type a message…' : 'Connecting…'}
          value={inputText}
          onChange={handleInputChange}
          disabled={!connected}
          maxLength={2000}
        />
        <button
          className="team-chat__send-btn"
          type="submit"
          disabled={!connected || !inputText.trim()}
          title="Send message"
        >
          ➤
        </button>
      </form>
    </div>
  );
};

export default TeamChat;
