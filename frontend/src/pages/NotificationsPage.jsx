

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { notificationsAPI } from '../services/api';
import '../styles/Notifications.css';

// Converts a date string to a short human-readable relative time label
const formatRelativeTime = (dateStr) => {
  const now = new Date();
  const then = new Date(dateStr);
  const diffMs = now - then;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay === 1) return 'yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return then.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

// Page that lists all notifications grouped by team, with mark-read and delete actions
const NotificationsPage = () => {
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount]   = useState(0);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState('');
  const [markingAll, setMarkingAll]     = useState(false);

  
  // Fetches all notifications from the server and updates local state
  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await notificationsAPI.getAll();
      if (res.data.success) {
        setNotifications(res.data.data);
        setUnreadCount(res.data.unreadCount);
      }
    } catch (err) {
      setError('Failed to load notifications.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  
  // Marks a notification as read and navigates to the related chat if it has an event link
  const handleClick = async (notif) => {
    
    if (!notif.read) {
      setNotifications((prev) =>
        prev.map((n) => (n._id === notif._id ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await notificationsAPI.markRead(notif._id);
      } catch {
        
      }
    }
    
    if (notif.eventId) {
      navigate(`/events/${notif.eventId}/team-chat`);
    }
  };

  
  // Marks every notification as read in one request and resets the unread counter
  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await notificationsAPI.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      setError('Failed to mark all as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  
  // Deletes a single notification and removes it from the displayed list
  const handleDelete = async (e, notifId) => {
    e.stopPropagation();
    try {
      await notificationsAPI.remove(notifId);
      const deleted = notifications.find((n) => n._id === notifId);
      setNotifications((prev) => prev.filter((n) => n._id !== notifId));
      if (deleted && !deleted.read) setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      setError('Failed to delete notification.');
    }
  };

  
  const grouped = notifications.reduce((acc, notif) => {
    const key = notif.teamId || 'unknown';
    if (!acc[key]) {
      acc[key] = {
        teamId: key,
        teamName: notif.teamName || 'Team',
        eventName: notif.eventName || '',
        eventId: notif.eventId,
        items: [],
      };
    }
    acc[key].items.push(notif);
    return acc;
  }, {});

  const groups = Object.values(grouped);

  
  return (
    <div className="notifs__page">
      <div className="notifs__container">
        {}
        <div className="notifs__header">
          <div className="notifs__header-left">
            <h1 className="notifs__title">
              🔔 Notifications
              {unreadCount > 0 && (
                <span className="notifs__badge">{unreadCount}</span>
              )}
            </h1>
            <p className="notifs__subtitle">Team chat messages while you were away</p>
          </div>
          {unreadCount > 0 && (
            <button
              className="notifs__mark-all-btn"
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll}
            >
              {markingAll ? 'Marking…' : '✓ Mark all as read'}
            </button>
          )}
        </div>

        {}
        {error && (
          <div className="alert alert--error" style={{ marginBottom: 20 }}>
            {error}
          </div>
        )}

        {}
        {loading ? (
          <div className="notifs__loader">
            <div className="spinner" /> Loading notifications…
          </div>
        ) : notifications.length === 0 ? (
          <div className="notifs__empty">
            <p className="notifs__empty-icon">🔕</p>
            <p className="notifs__empty-text">No notifications yet</p>
            <p className="notifs__empty-sub">
              New team chat messages will appear here
            </p>
          </div>
        ) : (
          <div className="notifs__groups">
            {groups.map((group) => (
              <div key={group.teamId} className="notifs__group">
                {}
                <div className="notifs__group-header">
                  <span className="notifs__group-icon">💬</span>
                  <div>
                    <span className="notifs__group-team">{group.teamName}</span>
                    {group.eventName && (
                      <span className="notifs__group-event">{group.eventName}</span>
                    )}
                  </div>
                  {group.eventId && (
                    <button
                      className="notifs__group-chat-btn"
                      type="button"
                      onClick={() => navigate(`/events/${group.eventId}/team-chat`)}
                    >
                      Open Chat →
                    </button>
                  )}
                </div>

                {}
                <ul className="notifs__list">
                  {group.items.map((notif) => (
                    <li
                      key={notif._id}
                      className={`notifs__item ${notif.read ? 'notifs__item--read' : 'notifs__item--unread'}`}
                      onClick={() => handleClick(notif)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && handleClick(notif)}
                    >
                      {}
                      {!notif.read && <span className="notifs__dot" />}

                      <div className="notifs__item-body">
                        <p className="notifs__item-sender">
                          <strong>{notif.senderName}</strong>
                        </p>
                        <p className="notifs__item-preview">{notif.preview || '(no preview)'}</p>
                      </div>

                      <div className="notifs__item-meta">
                        <span className="notifs__item-time">
                          {formatRelativeTime(notif.createdAt)}
                        </span>
                        <button
                          className="notifs__item-delete"
                          type="button"
                          onClick={(e) => handleDelete(e, notif._id)}
                          title="Dismiss"
                        >
                          ×
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default NotificationsPage;
