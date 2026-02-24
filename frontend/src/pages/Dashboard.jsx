/**
 * Organizer Dashboard
 *
 * Landing page for Organizer users after login.
 * Displays:
 *   - Welcome header with quick stats
 *   - List of organizer's own events with status, registrations, dates
 *   - "Create Event" CTA
 *   - Click-through to event detail view
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { eventsAPI } from '../services/api';
import '../styles/Dashboard.css';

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

const getEventStatus = (event) => {
  const now = new Date();
  if (event.endDate && new Date(event.endDate) < now) return 'completed';
  if (event.startDate && new Date(event.startDate) <= now) return 'ongoing';
  if (event.registrationDeadline && new Date(event.registrationDeadline) < now) return 'reg-closed';
  return 'upcoming';
};

const STATUS_LABELS = {
  upcoming: 'Upcoming',
  ongoing: 'Ongoing',
  'reg-closed': 'Reg. Closed',
  completed: 'Completed',
};

/* ================================================================
   COMPONENT
   ================================================================ */

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  /* ── Fetch organizer's events ─────────────────────────────────── */
  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const res = await eventsAPI.getAll({ organizerId: user._id });
        if (res.data.success) {
          setEvents(res.data.data);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load events');
      } finally {
        setLoading(false);
      }
    };
    if (user?._id) fetchEvents();
  }, [user]);

  /* ── Compute stats ─────────────────────────────────────────────── */
  const totalEvents = events.length;
  const totalRegistrations = events.reduce((sum, e) => sum + (e.registrationCount || 0), 0);
  const upcomingCount = events.filter((e) => getEventStatus(e) === 'upcoming').length;
  const ongoingCount = events.filter((e) => getEventStatus(e) === 'ongoing').length;

  /* ── Loading state ─────────────────────────────────────────────── */
  if (!user) {
    return (
      <div className="dashboard">
        <div className="dashboard__content">
          <div className="dashboard__card">
            <h1 className="dashboard__title">Loading…</h1>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard">
      <div className="dashboard__content">
        {/* ── Welcome Card ──────────────────────────────────────── */}
        <div className="dashboard__card">
          <div className="dashboard__header-row">
            <div>
              <h1 className="dashboard__title">Welcome, {user.firstName || user.name}! </h1>
              <p className="dashboard__subtitle">
                Manage your events and engage with participants.
              </p>
            </div>
            <button
              className="btn-primary dashboard__create-btn"
              onClick={() => navigate('/organizer/create-event')}
            >
               Create Event
            </button>
          </div>

          {/* Stats Grid */}
          <div className="info-grid">
            <div className="info-card">
              <div className="info-card__label">Total Events</div>
              <div className="info-card__value">{totalEvents}</div>
            </div>
            <div className="info-card info-card--accent-orange">
              <div className="info-card__label">Total Registrations</div>
              <div className="info-card__value">{totalRegistrations}</div>
            </div>
            <div className="info-card">
              <div className="info-card__label">Upcoming</div>
              <div className="info-card__value">{upcomingCount}</div>
            </div>
            <div className="info-card info-card--accent-green">
              <div className="info-card__label">Ongoing</div>
              <div className="info-card__value">{ongoingCount}</div>
            </div>
          </div>
        </div>

        {/* ── Events List ───────────────────────────────────────── */}
        <div className="dashboard__card">
          <h2 className="dashboard__title dashboard__title--sm"> Your Events</h2>

          {loading && (
            <div className="dashboard__loading">
              <div className="spinner" /> Loading events…
            </div>
          )}

          {error && (
            <div className="alert alert--error">{error}</div>
          )}

          {!loading && !error && events.length === 0 && (
            <div className="dashboard__empty">
              <p className="dashboard__empty-text">
                You haven't created any events yet.
              </p>
              <button
                className="btn-primary"
                onClick={() => navigate('/organizer/create-event')}
              >
                 Create Your First Event
              </button>
            </div>
          )}

          {!loading && events.length > 0 && (
            <div className="dashboard__events-grid">
              {events.map((event) => {
                const status = getEventStatus(event);
                return (
                  <div
                    key={event._id}
                    className="dashboard__event-card"
                    onClick={() => navigate(`/organizer/events/${event._id}`)}
                  >
                    <div className="dashboard__event-header">
                      <span className={`event-card__type event-card__type--${event.type}`}>
                        {event.type === 'merchandise' ? 'Merch' : 'Event'}
                      </span>
                      <span className={`dashboard__status dashboard__status--${status}`}>
                        {STATUS_LABELS[status]}
                      </span>
                    </div>

                    <h3 className="dashboard__event-name">{event.name}</h3>

                    <div className="dashboard__event-meta">
                      <div className="dashboard__event-meta-item">
                        <span className="dashboard__meta-label">� Start</span>
                        <span>{formatDate(event.startDate)}</span>
                      </div>
                      <div className="dashboard__event-meta-item">
                        <span className="dashboard__meta-label"> Capacity</span>
                        <span>
                          {event.registrationLimit
                            ? `${event.registrationLimit - (event.registrationCount || 0)} / ${event.registrationLimit} spots left`
                            : `${event.registrationCount || 0} registered`}
                        </span>
                      </div>
                      {event.price > 0 && (
                        <div className="dashboard__event-meta-item">
                          <span className="dashboard__meta-label"> Price</span>
                          <span>₹{event.price}</span>
                        </div>
                      )}
                      {event.isTeamEvent && (
                        <div className="dashboard__event-meta-item">
                          <span className="dashboard__meta-label"> Team</span>
                          <span>{event.minTeamSize}–{event.maxTeamSize} members</span>
                        </div>
                      )}
                    </div>

                    {event.tags?.length > 0 && (
                      <div className="dashboard__event-tags">
                        {event.tags.slice(0, 3).map((tag, i) => (
                          <span key={i} className="tag-chip">{tag}</span>
                        ))}
                      </div>
                    )}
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

export default Dashboard;
