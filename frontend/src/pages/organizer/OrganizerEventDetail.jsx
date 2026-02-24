/**
 * Organizer Event Detail Page
 *
 * Allows an organizer to view full details of one of their events,
 * including the list of registered participants and event stats.
 *
 * Features:
 *   - Full event info display
 *   - Registrations list with participant info
 *   - Stats: total registrations, capacity usage
 *   - Delete event button
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { eventsAPI, registrationsAPI } from '../../services/api';
import '../../styles/OrganizerEventDetail.css';

/* ================================================================
   HELPERS
   ================================================================ */

const formatDate = (dateStr) => {
  if (!dateStr) return 'TBD';
  return new Date(dateStr).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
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

const OrganizerEventDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [regLoading, setRegLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  /* ── Fetch event & registrations ───────────────────────────────── */
  useEffect(() => {
    const fetchData = async () => {
      try {
        const eventRes = await eventsAPI.getById(id);
        if (eventRes.data.success) {
          setEvent(eventRes.data.data);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load event');
      } finally {
        setLoading(false);
      }

      try {
        const regRes = await registrationsAPI.getEventRegistrations(id);
        if (regRes.data.success) {
          setRegistrations(regRes.data.data);
        }
      } catch (err) {
        // Non-fatal — might fail if no registrations
        console.error('Failed to load registrations:', err);
      } finally {
        setRegLoading(false);
      }
    };
    fetchData();
  }, [id]);

  /* ── Delete handler ────────────────────────────────────────────── */
  const handleDelete = async () => {
    setDeleting(true);
    try {
      await eventsAPI.delete(id);
      navigate('/organizer');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete event');
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  /* ── Loading / Error ───────────────────────────────────────────── */
  if (loading) {
    return (
      <div className="org-event-detail__loading">
        <div className="spinner" /> Loading event…
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="org-event-detail__error">
        <p> {error || 'Event not found'}</p>
        <button className="btn-primary" onClick={() => navigate('/organizer')} type="button">
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  const activeRegs = registrations.filter((r) => r.status !== 'Cancelled');
  const cancelledRegs = registrations.filter((r) => r.status === 'Cancelled');

  return (
    <div className="org-event-detail">
      <div className="org-event-detail__container">
        {/* Back button */}
        <button
          className="org-event-detail__back"
          onClick={() => navigate('/organizer')}
          type="button"
        >
          ← Back to Dashboard
        </button>

        {/* ── Event Info Card ────────────────────────────────────── */}
        <div className="org-event-detail__card">
          <div className="org-event-detail__header">
            <span className={`event-card__type event-card__type--${event.type}`}>
              {event.type === 'merchandise' ? 'Merchandise' : 'Event'}
            </span>
            {event.price > 0 && (
              <span className="org-event-detail__price">₹{event.price}</span>
            )}
            {event.price === 0 && (
              <span className="org-event-detail__price org-event-detail__price--free">Free</span>
            )}
          </div>

          <h1 className="org-event-detail__title">{event.name}</h1>

          <div className="org-event-detail__desc">
            {event.description.split('\n').map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          {/* Meta Grid */}
          <div className="org-event-detail__meta-grid">
            {event.startDate && (
              <div className="org-event-detail__meta-item">
                <span className="org-event-detail__meta-label"> Start</span>
                <span>{formatDate(event.startDate)}</span>
                <span className="org-event-detail__meta-time">{formatTime(event.startDate)}</span>
              </div>
            )}
            {event.endDate && (
              <div className="org-event-detail__meta-item">
                <span className="org-event-detail__meta-label"> End</span>
                <span>{formatDate(event.endDate)}</span>
                <span className="org-event-detail__meta-time">{formatTime(event.endDate)}</span>
              </div>
            )}
            {event.registrationDeadline && (
              <div className="org-event-detail__meta-item">
                <span className="org-event-detail__meta-label">⏰ Deadline</span>
                <span>{formatDate(event.registrationDeadline)}</span>
              </div>
            )}
            <div className="org-event-detail__meta-item">
              <span className="org-event-detail__meta-label"> Capacity</span>
              <span>
                {event.registrationLimit
                  ? `${event.registrationLimit - (event.registrationCount || 0)} / ${event.registrationLimit} spots left`
                  : `${event.registrationCount || 0} registered`}
              </span>
            </div>
          </div>

          {/* Team event info */}
          {event.isTeamEvent && (
            <div className="org-event-detail__team-info">
              <span className="org-event-detail__meta-label"> Team Event</span>
              <span>Team size: {event.minTeamSize} – {event.maxTeamSize} members</span>
            </div>
          )}

          {/* Tags */}
          {event.tags?.length > 0 && (
            <div className="org-event-detail__tags">
              {event.tags.map((tag, i) => (
                <span key={i} className="tag-chip">{tag}</span>
              ))}
            </div>
          )}

          {/* Form Schema summary */}
          {event.type === 'normal' && event.formSchema?.length > 0 && (
            <div className="org-event-detail__section">
              <h3 className="org-event-detail__section-title"> Registration Form Fields</h3>
              <div className="org-event-detail__form-fields">
                {event.formSchema.map((field, i) => (
                  <div key={i} className="org-event-detail__form-field">
                    <span className="org-event-detail__field-label">{field.label}</span>
                    <span className="org-event-detail__field-type">{field.fieldType}</span>
                    {field.required && <span className="org-event-detail__field-req">Required</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Merchandise summary */}
          {event.type === 'merchandise' && event.merchandiseConfig?.items?.length > 0 && (
            <div className="org-event-detail__section">
              <h3 className="org-event-detail__section-title"> Merchandise Items</h3>
              <div className="org-event-detail__merch-list">
                {event.merchandiseConfig.items.map((item, i) => (
                  <div key={i} className="org-event-detail__merch-item">
                    <span className="org-event-detail__merch-name">{item.name}</span>
                    <span className="org-event-detail__merch-price">₹{item.price}</span>
                    <span className="org-event-detail__merch-stock">Stock: {item.stock}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Delete button */}
          <div className="org-event-detail__actions">
            {!showDeleteConfirm ? (
              <button
                className="btn-danger"
                onClick={() => setShowDeleteConfirm(true)}
                type="button"
              >
                 Delete Event
              </button>
            ) : (
              <div className="org-event-detail__delete-confirm">
                <p>Are you sure you want to delete this event? This cannot be undone.</p>
                <div className="org-event-detail__delete-btns">
                  <button
                    className="btn-danger"
                    onClick={handleDelete}
                    disabled={deleting}
                    type="button"
                  >
                    {deleting ? 'Deleting…' : 'Yes, Delete'}
                  </button>
                  <button
                    className="btn-secondary"
                    onClick={() => setShowDeleteConfirm(false)}
                    type="button"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Registrations List ─────────────────────────────────── */}
        <div className="org-event-detail__card">
          <h2 className="org-event-detail__section-title">
             Registrations ({activeRegs.length})
          </h2>

          {regLoading && (
            <div className="org-event-detail__reg-loading">
              <div className="spinner" /> Loading registrations…
            </div>
          )}

          {!regLoading && activeRegs.length === 0 && (
            <p className="org-event-detail__empty">No registrations yet.</p>
          )}

          {!regLoading && activeRegs.length > 0 && (
            <div className="org-event-detail__reg-table-wrap">
              <table className="org-event-detail__reg-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Ticket ID</th>
                    {event.isTeamEvent && <th>Team Name</th>}
                    {event.isTeamEvent && <th>Team Size</th>}
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {activeRegs.map((reg, i) => {
                    const u = reg.userId;
                    const name = u
                      ? `${u.firstName || ''}${u.lastName ? ' ' + u.lastName : ''}`
                      : 'Unknown';
                    return (
                      <tr key={reg._id}>
                        <td>{i + 1}</td>
                        <td>{name}</td>
                        <td>{u?.email || '—'}</td>
                        <td className="org-event-detail__ticket-id">{reg.ticketId?.slice(0, 8)}…</td>
                        {event.isTeamEvent && <td>{reg.teamName || '—'}</td>}
                        {event.isTeamEvent && <td>{reg.teamSize || '—'}</td>}
                        <td>
                          <span className={`org-event-detail__status org-event-detail__status--${reg.status?.toLowerCase()}`}>
                            {reg.status}
                          </span>
                        </td>
                        <td>{new Date(reg.createdAt).toLocaleDateString()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {cancelledRegs.length > 0 && (
            <details className="org-event-detail__cancelled">
              <summary>
                Cancelled Registrations ({cancelledRegs.length})
              </summary>
              <div className="org-event-detail__reg-table-wrap">
                <table className="org-event-detail__reg-table org-event-detail__reg-table--cancelled">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cancelledRegs.map((reg, i) => {
                      const u = reg.userId;
                      const name = u
                        ? `${u.firstName || ''}${u.lastName ? ' ' + u.lastName : ''}`
                        : 'Unknown';
                      return (
                        <tr key={reg._id}>
                          <td>{i + 1}</td>
                          <td>{name}</td>
                          <td>{u?.email || '—'}</td>
                          <td>{new Date(reg.createdAt).toLocaleDateString()}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrganizerEventDetail;
