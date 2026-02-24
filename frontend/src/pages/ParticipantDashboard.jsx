

import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { registrationsAPI } from '../services/api';
import TicketCard from '../components/TicketCard';
import TicketModal from '../components/TicketModal';
import AddToCalendar, { BatchExportCalendar } from '../components/AddToCalendar';
import '../styles/ParticipantDashboard.css';

const TABS = [
  { id: 'upcoming', label: 'Upcoming', emoji: '' },
  { id: 'merchandise', label: 'Merchandise', emoji: '' },
  { id: 'past', label: 'Past Events', emoji: '' },
];

// Participant dashboard showing registered events with ticket view and cancel actions
const ParticipantDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('upcoming');
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [cancelling, setCancelling] = useState(null); 
  const [alert, setAlert] = useState(null);

  
  useEffect(() => {
    fetchRegistrations();
  }, []);

  // Loads the current user's registrations from the server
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

  
  // Cancels a registration and refreshes the list on success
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
        
        if (isTeam) {
          await fetchRegistrations();
        } else {
          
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

  
  return (
    <div className="pdash">
      <div className="pdash__container">
        {}
        <div className="pdash__header">
          <h1 className="pdash__title">
            My Events
          </h1>
          <p className="pdash__subtitle">
            Welcome back, {user?.firstName || user?.name}! Here are your event registrations.
          </p>
        </div>

        {}
        {alert && (
          <div className={`alert alert--${alert.type}`} style={{ marginBottom: 20 }}>
            {alert.message}
          </div>
        )}

        {}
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

        {}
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
          {}
          {(activeTab === 'upcoming' || activeTab === 'past') && filtered.length > 0 && (
            <div style={{ marginLeft: 'auto', alignSelf: 'center' }}>
              <BatchExportCalendar
                registrations={filtered}
                label="Export All to Calendar"
              />
            </div>
          )}
        </div>

        {}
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
                  {}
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

      {}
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
