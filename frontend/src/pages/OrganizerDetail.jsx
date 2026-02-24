/**
 * OrganizerDetail Page (Section 9.8)
 *
 * Shows a specific organizer's profile and their events,
 * split into Upcoming | Past tabs.
 *
 * Info: Name, Category, Description, Contact Email
 * Events: Upcoming | Past
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { usersAPI, eventsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import '../styles/OrganizerDetail.css';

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

const formatTime = (dateStr) => {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

/* ================================================================
   COMPONENT
   ================================================================ */

const OrganizerDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();

  const [organizer, setOrganizer] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followSaving, setFollowSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('upcoming');

  /* ── Fetch organizer by ID ─────────────────────────────────────── */
  useEffect(() => {
    const fetchOrganizer = async () => {
      try {
        const res = await usersAPI.getOrganizerById(id);
        if (res.data.success) {
          setOrganizer(res.data.data);
        }
      } catch (err) {
        console.error('Failed to fetch organizer:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrganizer();
  }, [id]);

  /* ── Fetch organizer's events ──────────────────────────────────── */
  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const res = await eventsAPI.getAll({ organizerId: id, limit: 100 });
        if (res.data.success) {
          setEvents(res.data.data);
        }
      } catch (err) {
        console.error('Failed to fetch events:', err);
      } finally {
        setEventsLoading(false);
      }
    };
    fetchEvents();
  }, [id]);

  /* ── Check follow status ───────────────────────────────────────── */
  useEffect(() => {
    if (user?.followedOrganizers) {
      const followedIds = user.followedOrganizers.map((o) =>
        typeof o === 'object' ? o._id : o
      );
      setIsFollowing(followedIds.includes(id));
    }
  }, [user, id]);

  /* ── Toggle follow ─────────────────────────────────────────────── */
  const handleToggleFollow = async () => {
    const currentFollowed = (user?.followedOrganizers || []).map((o) =>
      typeof o === 'object' ? o._id : o
    );
    const newFollowed = isFollowing
      ? currentFollowed.filter((fid) => fid !== id)
      : [...currentFollowed, id];

    setFollowSaving(true);
    setIsFollowing(!isFollowing);
    try {
      const res = await usersAPI.updatePreferences({ followedOrganizers: newFollowed });
      if (res.data.success) {
        updateUser(res.data.data);
      }
    } catch (err) {
      setIsFollowing(isFollowing); // revert
      console.error('Follow toggle failed:', err);
    } finally {
      setFollowSaving(false);
    }
  };

  /* ── Categorize events: Upcoming vs Past ───────────────────────── */
  const now = new Date();
  const upcomingEvents = events.filter((e) => {
    // An event is "upcoming" if it hasn't ended yet (or has no end date and start is in the future)
    if (e.endDate) return new Date(e.endDate) >= now;
    if (e.startDate) return new Date(e.startDate) >= now;
    return true; // no dates = upcoming by default
  });
  const pastEvents = events.filter((e) => {
    if (e.endDate) return new Date(e.endDate) < now;
    if (e.startDate) return new Date(e.startDate) < now;
    return false;
  });

  const displayedEvents = activeTab === 'upcoming' ? upcomingEvents : pastEvents;

  /* ── Loading ───────────────────────────────────────────────────── */
  if (loading) {
    return (
      <div className="orgdetail__loading">
        <div className="spinner" /> Loading…
      </div>
    );
  }

  if (!organizer) {
    return (
      <div className="orgdetail__error">
        <p>Organizer not found.</p>
        <button className="btn-primary" onClick={() => navigate('/clubs')} type="button">
          ← Back to Clubs
        </button>
      </div>
    );
  }

  const orgName = `${organizer.firstName || ''}${organizer.lastName ? ' ' + organizer.lastName : ''}`;

  /* ── Render ────────────────────────────────────────────────────── */
  return (
    <div className="orgdetail">
      <div className="orgdetail__container">
        {/* Back */}
        <button
          className="orgdetail__back"
          onClick={() => navigate('/clubs')}
          type="button"
        >
          ← Back to Clubs
        </button>

        {/* Profile Card */}
        <div className="orgdetail__profile">
          <div className="orgdetail__avatar">
            {(organizer.firstName || '?').charAt(0).toUpperCase()}
          </div>
          <div className="orgdetail__info">
            <h1 className="orgdetail__name">{orgName}</h1>
            {organizer.category && (
              <span className="orgdetail__category">{organizer.category}</span>
            )}
            {organizer.description && (
              <p className="orgdetail__desc">{organizer.description}</p>
            )}
            <div className="orgdetail__contact-grid">
              <p className="orgdetail__email"> {organizer.email}</p>
              {organizer.contactEmail && organizer.contactEmail !== organizer.email && (
                <p className="orgdetail__email"> Contact: {organizer.contactEmail}</p>
              )}
              {organizer.contactNumber && (
                <p className="orgdetail__email"> {organizer.contactNumber}</p>
              )}
            </div>
          </div>
          {user?.role === 'participant' && (
            <button
              className={`orgdetail__follow-btn ${isFollowing ? 'orgdetail__follow-btn--following' : ''}`}
              onClick={handleToggleFollow}
              disabled={followSaving}
              type="button"
            >
              {isFollowing ? 'Following' : '+ Follow'}
            </button>
          )}
        </div>

        {/* Events Section */}
        <div className="orgdetail__events-section">
          <h2 className="orgdetail__events-title">
            Events by {orgName}
          </h2>

          {/* Tabs */}
          <div className="orgdetail__tabs">
            <button
              className={`orgdetail__tab ${activeTab === 'upcoming' ? 'orgdetail__tab--active' : ''}`}
              onClick={() => setActiveTab('upcoming')}
              type="button"
            >
               Upcoming ({upcomingEvents.length})
            </button>
            <button
              className={`orgdetail__tab ${activeTab === 'past' ? 'orgdetail__tab--active' : ''}`}
              onClick={() => setActiveTab('past')}
              type="button"
            >
               Past ({pastEvents.length})
            </button>
          </div>

          {eventsLoading ? (
            <div className="orgdetail__loader">
              <div className="spinner" /> Loading events…
            </div>
          ) : displayedEvents.length === 0 ? (
            <div className="orgdetail__empty">
              <p>
                {activeTab === 'upcoming'
                  ? 'No upcoming events from this organizer.'
                  : 'No past events from this organizer.'}
              </p>
            </div>
          ) : (
            <div className="orgdetail__events-grid">
              {displayedEvents.map((event) => (
                <div
                  key={event._id}
                  className={`orgdetail__event-card ${activeTab === 'past' ? 'orgdetail__event-card--past' : ''}`}
                  onClick={() => navigate(`/events/${event._id}`)}
                >
                  <div className="orgdetail__event-header">
                    <span className={`event-card__type event-card__type--${event.type}`}>
                      {event.type === 'merchandise' ? 'Merch' : 'Event'}
                    </span>
                    {event.price > 0 && (
                      <span className="orgdetail__event-price">₹{event.price}</span>
                    )}
                    {event.price === 0 && (
                      <span className="orgdetail__event-price orgdetail__event-price--free">Free</span>
                    )}
                  </div>
                  <h3 className="orgdetail__event-name">{event.name}</h3>
                  <div className="orgdetail__event-dates">
                    {event.startDate && (
                      <p className="orgdetail__event-date">
                         {formatDate(event.startDate)} {formatTime(event.startDate) && `at ${formatTime(event.startDate)}`}
                      </p>
                    )}
                    {event.endDate && event.endDate !== event.startDate && (
                      <p className="orgdetail__event-date orgdetail__event-date--end">
                        → {formatDate(event.endDate)}
                      </p>
                    )}
                  </div>
                  {event.description && (
                    <p className="orgdetail__event-desc">
                      {event.description.length > 100
                        ? event.description.slice(0, 100) + '…'
                        : event.description}
                    </p>
                  )}
                  {event.registrationLimit && (
                    <p className="orgdetail__event-capacity">
                       {event.registrationLimit - (event.registrationCount || 0)} / {event.registrationLimit} spots left
                    </p>
                  )}
                  {event.isTeamEvent && (
                    <p className="orgdetail__event-team">
                       Team event ({event.minTeamSize}–{event.maxTeamSize} members)
                    </p>
                  )}
                  {event.tags?.length > 0 && (
                    <div className="orgdetail__event-tags">
                      {event.tags.slice(0, 3).map((tag, i) => (
                        <span key={i} className="tag-chip">{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrganizerDetail;
