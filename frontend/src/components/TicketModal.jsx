/**
 * TicketModal Component
 *
 * Displays a modal overlay with:
 * - QR Code image (rendered from Base64 data-URL)
 * - Ticket ID
 * - Event details
 * - Status badge
 *
 * Used by: EventDetails (post-registration), ParticipantDashboard (view ticket)
 */

import React from 'react';
import AddToCalendar from './AddToCalendar';
import '../styles/TicketModal.css';

const TicketModal = ({ registration, onClose }) => {
  if (!registration) return null;

  const event = registration.eventId || {};
  const eventName = typeof event === 'object' ? event.name : 'Event';
  const eventDate = event.startDate
    ? new Date(event.startDate).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Date TBD';

  return (
    <div className="ticket-modal__overlay" onClick={onClose}>
      <div className="ticket-modal" onClick={(e) => e.stopPropagation()}>
        <button className="ticket-modal__close" onClick={onClose} type="button">
          x
        </button>

        <div className="ticket-modal__header">
          <h2 className="ticket-modal__title"> Your Ticket</h2>
          <p className="ticket-modal__event-name">{eventName}</p>
        </div>

        <div className="ticket-modal__qr-container">
          {registration.qrCode ? (
            <img
              src={registration.qrCode}
              alt="Ticket QR Code"
              className="ticket-modal__qr-image"
            />
          ) : (
            <div className="ticket-modal__qr-placeholder">QR Unavailable</div>
          )}
        </div>

        <div className="ticket-modal__details">
          <div className="ticket-modal__detail-row">
            <span className="ticket-modal__label">Ticket ID</span>
            <span className="ticket-modal__value ticket-modal__value--mono">
              {registration.ticketId}
            </span>
          </div>
          <div className="ticket-modal__detail-row">
            <span className="ticket-modal__label">Date</span>
            <span className="ticket-modal__value">{eventDate}</span>
          </div>
          <div className="ticket-modal__detail-row">
            <span className="ticket-modal__label">Status</span>
            <span className={`ticket-modal__status ticket-modal__status--${(registration.status || 'registered').toLowerCase()}`}>
              {registration.status || 'Registered'}
            </span>
          </div>
          {registration.totalAmount > 0 && (
            <div className="ticket-modal__detail-row">
              <span className="ticket-modal__label">Amount Paid</span>
              <span className="ticket-modal__value">₹{registration.totalAmount}</span>
            </div>
          )}
          {registration.merchandiseSelections?.length > 0 && (
            <div className="ticket-modal__merch">
              <span className="ticket-modal__label">Items</span>
              <ul className="ticket-modal__merch-list">
                {registration.merchandiseSelections.map((sel, i) => (
                  <li key={i}>
                    {sel.itemName}{sel.variant ? ` (${sel.variant})` : ''} × {sel.quantity}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <p className="ticket-modal__hint">Show this QR code at the venue for entry</p>

        {/* Add to Calendar */}
        {registration._id && typeof event === 'object' && event.startDate && (
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'center' }}>
            <AddToCalendar
              event={event}
              registrationId={registration._id}
              label="Add to Calendar"
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default TicketModal;
