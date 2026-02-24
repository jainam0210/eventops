/**
 * OrganizerDashboard (Section 10.2)
 *
 * Main landing page for organizers. Features:
 *   1. Event Analytics — summary cards (Revenue, Registrations, Attendance)
 *      fetched from GET /api/organizer/analytics
 *   2. Events Carousel — horizontal scrollable event cards with
 *      Name, Type, Status and a "Manage Event" link
 */

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { organizerAPI } from '../../services/api';
import '../../styles/OrganizerDashboard.css';

/* ================================================================
   HELPERS
   ================================================================ */

const formatDate = (dateStr) => {
  if (!dateStr) return 'TBD';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const STATUS_CONFIG = {
  Draft:     { emoji: '', color: '#718096', bg: 'rgba(113,128,150,0.1)' },
  Published: { emoji: '', color: '#38a169', bg: 'rgba(56,161,105,0.1)' },
  Ongoing:   { emoji: '', color: '#3182ce', bg: 'rgba(49,130,206,0.1)' },
  Completed: { emoji: '', color: '#a0aec0', bg: 'rgba(160,174,192,0.1)' },
  Closed:    { emoji: '', color: '#e53e3e', bg: 'rgba(229,62,62,0.1)' },
};

/* ================================================================
   COMPONENT
   ================================================================ */

const OrganizerDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const carouselRef = useRef(null);

  const [events, setEvents] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  /* ── Fetch data ────────────────────────────────────────────────── */
  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [eventsRes, analyticsRes] = await Promise.all([
          organizerAPI.getMyEvents(),
          organizerAPI.getGlobalAnalytics(),
        ]);
        if (eventsRes.data.success) setEvents(eventsRes.data.data);
        if (analyticsRes.data.success) setAnalytics(analyticsRes.data.data);
      } catch (err) {
        console.error('Dashboard load error:', err);
      } finally {
        setLoading(false);
        setAnalyticsLoading(false);
      }
    };
    fetchAll();
  }, []);

  /* ── Carousel scroll ───────────────────────────────────────────── */
  const scroll = (direction) => {
    if (!carouselRef.current) return;
    const amount = 340;
    carouselRef.current.scrollBy({
      left: direction === 'left' ? -amount : amount,
      behavior: 'smooth',
    });
  };

  /* ── Loading ───────────────────────────────────────────────────── */
  if (!user) {
    return (
      <div className="org-dash__loading">
        <div className="spinner" /> Loading…
      </div>
    );
  }

  return (
    <div className="org-dash">
      <div className="org-dash__container">
        {/* ── Header ────────────────────────────────────────────── */}
        <div className="org-dash__header">
          <div>
            <h1 className="org-dash__title">
              Welcome, {user.firstName || user.name}! 
            </h1>
            <p className="org-dash__subtitle">
              Manage your events, track analytics, and engage with participants.
            </p>
          </div>
          <button
            className="btn-primary org-dash__create-btn"
            onClick={() => navigate('/organizer/create-event')}
            type="button"
          >
             Create Event
          </button>
        </div>

        {/* ── Analytics Cards ───────────────────────────────────── */}
        <div className="org-dash__card">
          <h2 className="org-dash__section-title"> Global Analytics</h2>

          {analyticsLoading ? (
            <div className="org-dash__loader">
              <div className="spinner" /> Loading analytics…
            </div>
          ) : analytics ? (
            <div className="org-dash__analytics-grid">
              <div className="org-dash__stat-card org-dash__stat-card--purple">
                <div className="org-dash__stat-value">
                  ₹{(analytics.totalRevenue || 0).toLocaleString()}
                </div>
                <div className="org-dash__stat-label">Total Revenue</div>
              </div>
              <div className="org-dash__stat-card org-dash__stat-card--orange">
                <div className="org-dash__stat-value">
                  {analytics.totalRegistrations || 0}
                </div>
                <div className="org-dash__stat-label">Total Registrations</div>
              </div>
              <div className="org-dash__stat-card org-dash__stat-card--green">
                <div className="org-dash__stat-value">
                  {analytics.attendance?.attendanceRate || 0}%
                </div>
                <div className="org-dash__stat-label">Avg Attendance</div>
              </div>
              <div className="org-dash__stat-card org-dash__stat-card--blue">
                <div className="org-dash__stat-value">
                  {analytics.totalEvents || 0}
                </div>
                <div className="org-dash__stat-label">Total Events</div>
              </div>
              <div className="org-dash__stat-card org-dash__stat-card--red">
                <div className="org-dash__stat-value">
                  {analytics.totalCancelled || 0}
                </div>
                <div className="org-dash__stat-label">Cancellations</div>
              </div>
            </div>
          ) : (
            <p className="org-dash__empty-text">No analytics data available.</p>
          )}

          {/* Status breakdown */}
          {analytics?.eventsByStatus && Object.keys(analytics.eventsByStatus).length > 0 && (
            <div className="org-dash__status-breakdown">
              <h3 className="org-dash__mini-title">Events by Status</h3>
              <div className="org-dash__status-pills">
                {Object.entries(analytics.eventsByStatus).map(([status, count]) => {
                  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.Draft;
                  return (
                    <span
                      key={status}
                      className="org-dash__status-pill"
                      style={{ background: cfg.bg, color: cfg.color }}
                    >
                      {cfg.emoji} {status}: {count}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ── Events Carousel ───────────────────────────────────── */}
        <div className="org-dash__card">
          <div className="org-dash__carousel-header">
            <h2 className="org-dash__section-title"> Your Events</h2>
            {events.length > 3 && (
              <div className="org-dash__carousel-btns">
                <button
                  className="org-dash__carousel-btn"
                  onClick={() => scroll('left')}
                  type="button"
                  aria-label="Scroll left"
                >
                  ◀
                </button>
                <button
                  className="org-dash__carousel-btn"
                  onClick={() => scroll('right')}
                  type="button"
                  aria-label="Scroll right"
                >
                  ▶
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="org-dash__loader">
              <div className="spinner" /> Loading events…
            </div>
          ) : events.length === 0 ? (
            <div className="org-dash__empty">
              <p className="org-dash__empty-text">
                You haven't created any events yet.
              </p>
              <button
                className="btn-primary"
                onClick={() => navigate('/organizer/create-event')}
                type="button"
              >
                 Create Your First Event
              </button>
            </div>
          ) : (
            <div className="org-dash__carousel" ref={carouselRef}>
              {events.map((event) => {
                const cfg = STATUS_CONFIG[event.status] || STATUS_CONFIG.Draft;
                return (
                  <div key={event._id} className="org-dash__event-card">
                    <div className="org-dash__event-top">
                      <span className={`event-card__type event-card__type--${event.type}`}>
                        {event.type === 'merchandise' ? 'Merch' : 'Event'}
                      </span>
                      <span
                        className="org-dash__event-status"
                        style={{ background: cfg.bg, color: cfg.color }}
                      >
                        {cfg.emoji} {event.status || 'Draft'}
                      </span>
                    </div>

                    <h3 className="org-dash__event-name">{event.name}</h3>

                    <div className="org-dash__event-meta">
                      <span> {formatDate(event.startDate)}</span>
                      <span>
                        {event.registrationLimit
                          ? ` ${event.registrationLimit - (event.registrationCount || 0)} / ${event.registrationLimit} spots left`
                          : ` ${event.registrationCount || 0} registered`}
                      </span>
                      {event.price > 0 && <span> ₹{event.price}</span>}
                      {event.price === 0 && <span> Free</span>}
                    </div>

                    <button
                      className="org-dash__manage-btn"
                      onClick={() => navigate(`/organizer/manage/${event._id}`)}
                      type="button"
                    >
                       Manage Event
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrganizerDashboard;
