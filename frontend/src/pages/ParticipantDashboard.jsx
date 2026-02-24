/**
 * ParticipantDashboard Page (Section 9.2)
 *
 * Features:
 *   - Tabs: "Upcoming", "Merchandise Orders", "Past Events"
 *   - Each tab shows relevant TicketCards
 *   - "View Ticket" opens a TicketModal with the QR code
 *   - "Cancel" button for active registrations
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { registrationsAPI } from '../services/api';
import TicketCard from '../components/TicketCard';
import TicketModal from '../components/TicketModal';
import AddToCalendar, { BatchExportCalendar } from '../components/AddToCalendar';
import '../styles/ParticipantDashboard.css';

/* ================================================================
   TABS CONFIG
   ================================================================ */

const TABS = [
  { id: 'upcoming', label: 'Upcoming', emoji: '' },
  { id: 'merchandise', label: 'Merchandise', emoji: '' },
  { id: 'past', label: 'Past Events', emoji: '' },
];

/* ================================================================
   COMPONENT
   ================================================================ */

const ParticipantDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('upcoming');
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [cancelling, setCancelling] = useState(null); // holds _id being cancelled
  const [alert, setAlert] = useState(null);

  /* ── Fetch registrations ───────────────────────────────────────── */
  useEffect(() => {
    fetchRegistrations();
  }, []);

  const fetchRegistrations = async () => {
    setLoading(true);
    try {
      const res = await registrationsAPI.getMyRegistrations();
      if (res.data.success) {
        setRegistrations(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch registrations:', err);
      setAlert({ type: 'error', message: 'Failed to load your events.' });
    } finally {
      setLoading(false);
    }
  };

  /* ── Cancel registration ───────────────────────────────────────── */
  const handleCancel = async (regId) => {
    const reg = registrations.find((r) => r._id === regId);
    const isTeam = reg?.teamId;
    const confirmMsg = isTeam
      ? 'Are you sure you want to cancel this team registration? This will cancel for ALL team members.'
      : 'Are you sure you want to cancel this registration?';
    if (!window.confirm(confirmMsg)) return;
    setCancelling(regId);
    try {
      const res = await registrationsAPI.cancel(regId);
      if (res.data.success) {
        // For team cancellations, refresh all registrations from server
        if (isTeam) {
          await fetchRegistrations();
        } else {
          // Update local state for individual cancellation
          setRegistrations((prev) =>
            prev.map((r) =>
              r._id === regId ? { ...r, status: 'Cancelled' } : r
            )
          );
        }
        setAlert({ type: 'success', message: res.data.message || 'Registration cancelled.' });
      }
    } catch (err) {
      setAlert({
        type: 'error',
        message: err.response?.data?.message || 'Failed to cancel.',
      });
    } finally {
      setCancelling(null);
    }
  };

  /* ── Filter registrations by tab ───────────────────────────────── */
  const now = new Date();

  const filtered = useMemo(() => {
    return registrations.filter((reg) => {
      const event = reg.eventId;
      if (!event) return false;
      const eventType = event.type;
      const eventEnd = event.endDate ? new Date(event.endDate) : null;
      const eventStart = event.startDate ? new Date(event.startDate) : null;
      const isUpcoming = eventStart ? eventStart >= now : true;
      const isPast = eventEnd ? eventEnd < now : (eventStart ? eventStart < now : false);

      switch (activeTab) {
        case 'upcoming':
          return eventType === 'normal' && !isPast && reg.status !== 'Cancelled';
        case 'merchandise':
          return eventType === 'merchandise';
        case 'past':
          return isPast || reg.status === 'Cancelled' || reg.status === 'Completed';
        default:
          return true;
      }
    });
  }, [registrations, activeTab]);

  /* ── Stats ─────────────────────────────────────────────────────── */
  const stats = useMemo(() => {
    const active = registrations.filter((r) => r.status === 'Registered');
    const merch = registrations.filter((r) => r.eventId?.type === 'merchandise');
    const totalSpent = registrations
      .filter((r) => r.status !== 'Cancelled')
      .reduce((s, r) => s + (r.totalAmount || 0), 0);
    return {
      total: registrations.length,
      active: active.length,
      merch: merch.length,
      totalSpent,
    };
  }, [registrations]);

  /* ── Render ────────────────────────────────────────────────────── */
  return (
    <div className="pdash">
      <div className="pdash__container">
        {/* Header */}
        <div className="pdash__header">
          <h1 className="pdash__title">
            My Events
          </h1>
          <p className="pdash__subtitle">
            Welcome back, {user?.firstName || user?.name}! Here are your event registrations.
          </p>
        </div>

        {/* Alert */}
        {alert && (
          <div className={`alert alert--${alert.type}`} style={{ marginBottom: 20 }}>
            {alert.message}
          </div>
        )}

        {/* Stats Row */}
        <div className="pdash__stats">
          <div className="pdash__stat">
            <span className="pdash__stat-value">{stats.total}</span>
            <span className="pdash__stat-label">Total</span>
          </div>
          <div className="pdash__stat">
            <span className="pdash__stat-value">{stats.active}</span>
            <span className="pdash__stat-label">Active</span>
          </div>
          <div className="pdash__stat">
            <span className="pdash__stat-value">{stats.merch}</span>
            <span className="pdash__stat-label">Orders</span>
          </div>
          <div className="pdash__stat">
            <span className="pdash__stat-value">₹{stats.totalSpent}</span>
            <span className="pdash__stat-label">Spent</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="pdash__tabs">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              className={`pdash__tab ${activeTab === tab.id ? 'pdash__tab--active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              type="button"
            >
              {tab.label}
            </button>
          ))}
          {/* Batch calendar export — shown on upcoming/past tabs */}
          {(activeTab === 'upcoming' || activeTab === 'past') && filtered.length > 0 && (
            <div style={{ marginLeft: 'auto', alignSelf: 'center' }}>
              <BatchExportCalendar
                registrations={filtered}
                label="Export All to Calendar"
              />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="pdash__content">
          {loading ? (
            <div className="pdash__loader">
              <div className="spinner" /> Loading your events…
            </div>
          ) : filtered.length === 0 ? (
            <div className="pdash__empty">
              <p className="pdash__empty-emoji">
                {activeTab === 'upcoming' ? '' : activeTab === 'merchandise' ? '' : ''}
              </p>
              <p className="pdash__empty-text">
                {activeTab === 'upcoming' && 'No upcoming events yet.'}
                {activeTab === 'merchandise' && 'No merchandise orders yet.'}
                {activeTab === 'past' && 'No past events yet.'}
              </p>
              <p className="pdash__empty-hint">
                Browse events to find something exciting!
              </p>
            </div>
          ) : (
            <div className="pdash__grid">
              {filtered.map((reg) => (
                <div key={reg._id} className="pdash__card-wrapper">
                  <TicketCard
                    registration={reg}
                    onViewTicket={(r) => setSelectedTicket(r)}
                    onCancel={cancelling === reg._id ? null : handleCancel}
                  />
                  {/* Add to Calendar — for normal/team events (not merchandise) */}
                  {activeTab !== 'merchandise' && reg.status !== 'Cancelled' && reg.eventId?.startDate && (
                    <div style={{ marginTop: 8 }}>
                      <AddToCalendar
                        event={reg.eventId}
                        registrationId={reg._id}
                        label="Add to Calendar"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Ticket Modal */}
      {selectedTicket && (
        <TicketModal
          registration={selectedTicket}
          onClose={() => setSelectedTicket(null)}
        />
      )}
    </div>
  );
};

export default ParticipantDashboard;
