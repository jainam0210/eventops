

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { teamsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import '../styles/TeamChat.css';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

// Only http(s) links are rendered as clickable; anything else is shown as plain text
const isSafeHttpUrl = (value) => {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
};

// Real-time team chat component backed by Socket.io with typing indicators and online presence
const TeamChat = ({ teamId }) => {
  const { user } = useAuth();

  
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  
  const [typingUsers, setTypingUsers] = useState([]); 
  const [onlineUsers, setOnlineUsers] = useState([]); 
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');

  
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const chatBodyRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  
  // Scrolls the chat window to show the most recent message
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  
  useEffect(() => {
    if (!teamId) return;

    const token = localStorage.getItem('token');
    if (!token) {
      setError('Authentication required');
      setLoading(false);
      return;
    }

    
    const socket = io(API_BASE_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    
    socket.on('connect', () => {
      setConnected(true);
      setError(null);
      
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

    
    socket.on('newMessage', (messageData) => {
      setMessages((prev) => [...prev, messageData]);
    });

    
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

    
    socket.on('userTyping', ({ userId: typerId, userName: typerName, isTyping }) => {
      setTypingUsers((prev) => {
        if (isTyping) {
          if (prev.some((t) => t.userId === typerId)) return prev;
          return [...prev, { userId: typerId, userName: typerName }];
        }
        return prev.filter((t) => t.userId !== typerId);
      });
    });

    
    socket.on('onlineUsers', (users) => {
      setOnlineUsers(users);
    });

    
    socket.on('error', (data) => {
      console.error('Socket error:', data.message);
      setError(data.message);
    });

    
    // Loads the last 50 messages from the server on first mount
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

  
  // Emits a typing indicator and auto-clears it after 2 seconds
  const emitTyping = useCallback(() => {
    if (!socketRef.current || !connected) return;
    socketRef.current.emit('typing', { teamId, isTyping: true });

    
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    
    typingTimeoutRef.current = setTimeout(() => {
      if (socketRef.current && connected) {
        socketRef.current.emit('typing', { teamId, isTyping: false });
      }
    }, 2000);
  }, [teamId, connected]);

  
  // Sends a text message to the team room via the socket
  const handleSend = (e) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || !socketRef.current || !connected) return;

    socketRef.current.emit('sendMessage', { teamId, text });
    socketRef.current.emit('typing', { teamId, isTyping: false });
    setInputText('');
  };

  
  // Sends a link message with optional display text to the team room
  const handleShareLink = (e) => {
    e.preventDefault();
    const url = linkUrl.trim();
    if (!url || !socketRef.current || !connected) return;
    if (!isSafeHttpUrl(url)) {
      setError('Only http:// or https:// links can be shared');
      return;
    }

    socketRef.current.emit('shareLink', { teamId, url, text: linkText.trim() || url });
    setLinkUrl('');
    setLinkText('');
    setShowLinkInput(false);
  };

  
  const handleInputChange = (e) => {
    setInputText(e.target.value);
    emitTyping();
  };

  
  const formatTime = (ts) => {
    if (!ts) return '';
    const date = new Date(ts);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  
  const typingText = (() => {
    const others = typingUsers.filter((t) => t.userId !== user?._id);
    if (others.length === 0) return null;
    if (others.length === 1) return `${others[0].userName} is typing…`;
    if (others.length === 2) return `${others[0].userName} and ${others[1].userName} are typing…`;
    return `${others.length} people are typing…`;
  })();

  
  return (
    <div className="team-chat">
      {}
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

      {}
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

      {}
      {error && (
        <div className="team-chat__error">
          {error}
        </div>
      )}

      {}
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
                  {msg.messageType === 'link' && isSafeHttpUrl(msg.fileUrl || msg.text) ? (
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

      {}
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

      {}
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

      {}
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
