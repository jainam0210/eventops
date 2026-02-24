/**
 * TicketCard Component
 *
 * A reusable card that displays:
 *   - Event Name, Date, Type badge
 *   - Registration Status
 *   - "View Ticket" button → opens TicketModal
 *   - "Cancel" button (if registration is active)
 *
 * Props:
 *   registration - Registration document (with populated eventId)
 *   onViewTicket - Function to open the QR ticket modal
 *   onCancel     - Function to cancel the registration (optional)
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import '../styles/TicketCard.css';

const TicketCard = ({ registration, onViewTicket, onCancel }) => {
  const { user } = useAuth();
  const event = registration.eventId || {};
  const eventName = typeof event === 'object' ? event.name : 'Unknown Event';
  const eventType = event.type || 'normal';
  const status = registration.status || 'Registered';
  const team = registration.teamId; // populated team data

  const startDate = event.startDate
    ? new Date(event.startDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'TBD';

  const organizer = event.organizerId;
  const organizerName = organizer
    ? `${organizer.firstName || ''}${organizer.lastName ? ' ' + organizer.lastName : ''}`
    : '';

  const isCancelled = status === 'Cancelled';
  const isCompleted = status === 'Completed';

  // For team events, only the leader can cancel
  const isTeamEvent = !!team;
  const isTeamLeader = isTeamEvent && team.leaderId &&
    (team.leaderId === user?._id || team.leaderId?._id === user?._id);
  const canCancel = !isCancelled && !isCompleted && onCancel &&
    (!isTeamEvent || isTeamLeader);

  // Paid normal event
  const isPaidNormal = eventType === 'normal' && (event.price || 0) > 0;

  return (
    <div className={`ticket-card ${isCancelled ? 'ticket-card--cancelled' : ''}`}>
      <div className="ticket-card__top">
        <div className="ticket-card__info">
          <h3 className="ticket-card__name">{eventName}</h3>
          {organizerName && (
            <p className="ticket-card__organizer">by {organizerName}</p>
          )}
          <p className="ticket-card__date"> {startDate}</p>
        </div>
        <div className="ticket-card__badges">
          <span className={`ticket-card__type ticket-card__type--${eventType}`}>
            {eventType === 'merchandise' ? 'Merch' : 'Event'}
          </span>
          <span className={`ticket-card__status ticket-card__status--${status.toLowerCase()}`}>
            {status}
          </span>
        </div>
      </div>

      {registration.teamName && (
        <div className="ticket-card__team-info" style={{ marginTop: 6, padding: '6px 10px', background: '#ebf8ff', borderRadius: 8, fontSize: 13 }}>
          <span style={{ fontWeight: 600 }}> Team:</span> {registration.teamName}
          {registration.teamSize && (
            <span style={{ marginLeft: 8, color: '#4a5568' }}>({registration.teamSize} members)</span>
          )}
        </div>
      )}

      {/* Populated team info from teamId */}
      {team && typeof team === 'object' && (
        <div className="ticket-card__team-detail" style={{ marginTop: 8, padding: '10px 12px', background: '#ebf8ff', borderRadius: 8, fontSize: 13 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontWeight: 700, color: '#2b6cb0' }}>👥 {team.name}</span>
            <span style={{ fontSize: 12, color: '#4a5568' }}>
              {team.members?.length || 0}/{team.targetSize || '?'} members
              {team.isComplete ? ' ✅' : ' ⏳'}
            </span>
          </div>
          {team.members?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
              {team.members.map((m, i) => (
                <span key={i} style={{ padding: '2px 8px', background: '#bee3f8', borderRadius: 4, fontSize: 12 }}>
                  {m.firstName || m.email || `Member ${i + 1}`}
                  {(m._id === team.leaderId || m._id === team.leaderId?._id) ? ' ⭐' : ''}
                </span>
              ))}
            </div>
          )}
          {isTeamLeader && (
            <p style={{ fontSize: 11, color: '#718096', margin: 0 }}>You are the team leader</p>
          )}
        </div>
      )}

      {registration.merchandiseSelections?.length > 0 && (
        <div className="ticket-card__merch-summary">
          {registration.merchandiseSelections.map((sel, i) => (
            <span key={i} className="ticket-card__merch-item">
              {sel.itemName}{sel.variant ? ` (${sel.variant})` : ''} × {sel.quantity}
            </span>
          ))}
        </div>
      )}

      {/* Payment status badge for merchandise orders and paid normal events */}
      {(eventType === 'merchandise' || isPaidNormal) && registration.paymentStatus && (
        <div className="ticket-card__payment-status" style={{ marginTop: 8 }}>
          <span
            className={`ticket-card__status ticket-card__status--${registration.paymentStatus.toLowerCase()}`}
            style={{
              padding: '4px 12px',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              ...(registration.paymentStatus === 'Approved'
                ? { background: '#c6f6d5', color: '#276749' }
                : registration.paymentStatus === 'Rejected'
                  ? { background: '#fed7d7', color: '#c53030' }
                  : { background: '#fefcbf', color: '#b7791f' }),
            }}
          >
            {registration.paymentStatus === 'Approved' && ' '}
            {registration.paymentStatus === 'Rejected' && ' '}
            {registration.paymentStatus === 'Pending' && '⏳ '}
            Payment: {registration.paymentStatus}
          </span>
        </div>
      )}

      {registration.totalAmount > 0 && (
        <p className="ticket-card__amount">Total: ₹{registration.totalAmount}</p>
      )}

      <div className="ticket-card__actions">
        {/* View Event Details */}
        {event._id && (
          <Link
            to={`/events/${event._id}`}
            className="ticket-card__btn ticket-card__btn--view"
            style={{ textDecoration: 'none', textAlign: 'center' }}
          >
            📋 View Event
          </Link>
        )}

        <button
          className="ticket-card__btn ticket-card__btn--view"
          onClick={() => onViewTicket(registration)}
          type="button"
        >
           View Ticket
        </button>

        {/* Team Chat link */}
        {isTeamEvent && event._id && !isCancelled && (
          <Link
            to={`/events/${event._id}/team-chat`}
            className="ticket-card__btn ticket-card__btn--view"
            style={{ textDecoration: 'none', textAlign: 'center', background: '#ebf8ff', color: '#2b6cb0' }}
          >
            💬 Team Chat
          </Link>
        )}

        {canCancel && (
          <button
            className="ticket-card__btn ticket-card__btn--cancel"
            onClick={() => onCancel(registration._id)}
            type="button"
          >
            Cancel{isTeamEvent ? ' (Team)' : ''}
          </button>
        )}
      </div>
    </div>
  );
};

export default TicketCard;
