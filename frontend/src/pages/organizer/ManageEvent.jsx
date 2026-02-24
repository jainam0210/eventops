/**
 * ManageEvent Page (Section 10.3)
 *
 * Tabbed interface for managing a single event:
 *   Tab 1 — Overview:  Name, Type, Status, Dates, Pricing + status-change buttons
 *   Tab 2 — Analytics: Revenue, Registrations, Attendance (visual bars)
 *   Tab 3 — Participants: Data table with Search, Filter, Export CSV
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { eventsAPI, organizerAPI, teamsAPI } from '../../services/api';
import '../../styles/ManageEvent.css';

/* ================================================================
   HELPERS
   ================================================================ */

const fmtDate = (d) => {
  if (!d) return 'TBD';
  return new Date(d).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  });
};

const fmtTime = (d) => {
  if (!d) return '';
  return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
};

const STATUS_CONFIG = {
  Draft:     { emoji: '', label: 'Draft' },
  Published: { emoji: '', label: 'Published' },
  Ongoing:   { emoji: '', label: 'Ongoing' },
  Completed: { emoji: '', label: 'Completed' },
  Closed:    { emoji: '', label: 'Closed' },
};

const VALID_TRANSITIONS = {
  Draft:     ['Published'],
  Published: ['Closed'],
  Ongoing:   ['Completed', 'Closed'],
  Completed: ['Closed'],
  Closed:    [],
};

/* ================================================================
   COMPONENT
   ================================================================ */

const ManageEvent = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [partLoading, setPartLoading] = useState(false);
  const [error, setError] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  /* ── Participant filters ───────────────────────────────────────── */
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [partPage, setPartPage] = useState(1);
  const [partTotal, setPartTotal] = useState(0);
  const [partPages, setPartPages] = useState(1);

  /* ── Payment approvals (Tier A) ────────────────────────────────── */
  const [pendingPayments, setPendingPayments] = useState([]);
  const [allPayments, setAllPayments] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [allPaymentsLoading, setAllPaymentsLoading] = useState(false);
  const [allPaymentsAnalytics, setAllPaymentsAnalytics] = useState(null);
  const [reviewModal, setReviewModal] = useState(null); // registration object
  const [approvalLoading, setApprovalLoading] = useState(false);

  /* ── Teams management (team events) ────────────────────────────── */
  const [teamsData, setTeamsData] = useState(null);
  const [teamsLoading, setTeamsLoading] = useState(false);

  /* ── Fetch event ───────────────────────────────────────────────── */
  useEffect(() => {
    const fetchEvent = async () => {
      try {
        const res = await eventsAPI.getById(id);
        if (res.data.success) setEvent(res.data.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load event');
      } finally {
        setLoading(false);
      }
    };
    fetchEvent();
  }, [id]);

  /* ── Fetch analytics when tab switches ─────────────────────────── */
  useEffect(() => {
    if (activeTab !== 'analytics' || analytics) return;
    const fetchAnalytics = async () => {
      setAnalyticsLoading(true);
      try {
        const res = await organizerAPI.getEventAnalytics(id);
        if (res.data.success) setAnalytics(res.data.data);
      } catch (err) {
        console.error('Analytics error:', err);
      } finally {
        setAnalyticsLoading(false);
      }
    };
    fetchAnalytics();
  }, [activeTab, id, analytics]);

  /* ── Fetch participants when tab switches or filters change ─────── */
  const fetchParticipants = useCallback(async () => {
    setPartLoading(true);
    try {
      const params = { page: partPage, limit: 15 };
      if (searchTerm) params.search = searchTerm;
      if (filterStatus) params.status = filterStatus;
      const res = await organizerAPI.getParticipants(id, params);
      if (res.data.success) {
        setParticipants(res.data.data);
        setPartTotal(res.data.total);
        setPartPages(res.data.pages);
      }
    } catch (err) {
      console.error('Participants error:', err);
    } finally {
      setPartLoading(false);
    }
  }, [id, partPage, searchTerm, filterStatus]);

  useEffect(() => {
    if (activeTab === 'participants') fetchParticipants();
  }, [activeTab, fetchParticipants]);

  /* ── Fetch pending payments when approvals tab is active ────────── */
  const fetchPendingPayments = useCallback(async () => {
    setPaymentsLoading(true);
    try {
      const res = await organizerAPI.getPayments(id);
      if (res.data.success) {
        setPendingPayments(res.data.data);
      }
    } catch (err) {
      console.error('Payments error:', err);
    } finally {
      setPaymentsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (activeTab === 'approvals') fetchPendingPayments();
  }, [activeTab, fetchPendingPayments]);

  /* ── Fetch all payment requests when requests tab is active ────── */
  const [allPaymentsError, setAllPaymentsError] = useState(null);
  const fetchAllPayments = useCallback(async () => {
    setAllPaymentsLoading(true);
    setAllPaymentsError(null);
    try {
      const res = await organizerAPI.getPayments(id, { all: true });
      if (res.data.success) {
        const data = res.data.data;
        setAllPayments(data);
        // Compute merchandise analytics
        const purchased = data.filter(r => r.paymentStatus === 'Approved').length;
        const pending   = data.filter(r => r.paymentStatus === 'Pending').length;
        const rejected  = data.filter(r => r.paymentStatus === 'Rejected').length;
        setAllPaymentsAnalytics({ purchased, pending, rejected });
      }
    } catch (err) {
      console.error('All payments error:', err);
      setAllPaymentsError(err.response?.data?.message || 'Failed to fetch purchase requests');
    } finally {
      setAllPaymentsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (activeTab === 'requests') fetchAllPayments();
    if (activeTab === 'analytics' && (event?.type === 'merchandise' || (event?.type === 'normal' && (event?.price || 0) > 0)) && !allPaymentsAnalytics) fetchAllPayments();
  }, [activeTab, fetchAllPayments, event?.type, allPaymentsAnalytics]);

  /* ── Fetch teams when tab switches ─────────────────────────────── */
  useEffect(() => {
    if (activeTab !== 'teams' || teamsData) return;
    const fetchTeams = async () => {
      setTeamsLoading(true);
      try {
        const res = await teamsAPI.getEventTeams(id);
        if (res.data.success) {
          setTeamsData({
            summary: res.data.summary,
            teams: res.data.data,
          });
        }
      } catch (err) {
        console.error('Teams error:', err);
      } finally {
        setTeamsLoading(false);
      }
    };
    fetchTeams();
  }, [activeTab, id, teamsData]);

  /* ── Approve / Reject payment handler ──────────────────────────── */
  const handlePaymentAction = async (registrationId, status) => {
    const action = status === 'Approved' ? 'approve' : 'reject';
    if (!window.confirm(`Are you sure you want to ${action} this payment?`)) return;
    setApprovalLoading(true);
    try {
      await organizerAPI.approveRejectPayment(id, registrationId, { status });
      // Remove from pending list (optimistic UI)
      setPendingPayments((prev) => prev.filter((p) => p._id !== registrationId));
      setReviewModal(null);
    } catch (err) {
      alert(err.response?.data?.message || `Failed to ${action} payment`);
    } finally {
      setApprovalLoading(false);
    }
  };

  /* ── Status change handler ─────────────────────────────────────── */
  const handleStatusChange = async (newStatus) => {
    if (!window.confirm(`Change event status to "${newStatus}"?`)) return;
    setStatusUpdating(true);
    try {
      const res = await eventsAPI.update(id, { status: newStatus });
      if (res.data.success) {
        setEvent(res.data.data);
        // Refresh analytics if available
        setAnalytics(null);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update status');
    } finally {
      setStatusUpdating(false);
    }
  };

  /* ── Delete event handler ──────────────────────────────────────── */
  const [deleting, setDeleting] = useState(false);

  const handleDeleteEvent = async () => {
    const confirmed = window.confirm(
      `⚠️ Delete "${event?.name}"?\n\nThis will permanently delete the event along with ALL registrations, teams, and chat messages. This cannot be undone.`
    );
    if (!confirmed) return;
    setDeleting(true);
    try {
      await eventsAPI.delete(id);
      navigate('/organizer/dashboard');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete event');
      setDeleting(false);
    }
  };

  /* ── CSV Export handler ────────────────────────────────────────── */
  const handleExportCSV = async () => {
    try {
      const res = await organizerAPI.exportCSV(id);
      const blob = new Blob([res.data], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(event?.name || 'event').replace(/[^a-zA-Z0-9_-]/g, '_')}_participants.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to export CSV');
    }
  };

  /* ── Loading / Error ───────────────────────────────────────────── */
  if (loading) {
    return (
      <div className="manage__loading">
        <div className="spinner" /> Loading event…
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="manage__error">
        <p> {error || 'Event not found'}</p>
        <button className="btn-primary" onClick={() => navigate('/organizer')} type="button">
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  const status = event.computedStatus || event.status || 'Draft';
  const storedStatus = event.status || 'Draft';
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.Draft;
  const transitions = VALID_TRANSITIONS[storedStatus] || [];

  /* ================================================================
     RENDER
     ================================================================ */
  return (
    <div className="manage">
      <div className="manage__container">
        {/* ── Back + Title ──────────────────────────────────────── */}
        <button
          className="manage__back"
          onClick={() => navigate('/organizer')}
          type="button"
        >
          ← Back to Dashboard
        </button>

        <div className="manage__title-row">
          <div>
            <h1 className="manage__title">{event.name}</h1>
            <div className="manage__title-meta">
              <span className={`event-card__type event-card__type--${event.type}`}>
                {event.type === 'merchandise' ? 'Merchandise' : 'Event'}
              </span>
              <span className={`manage__status manage__status--${status.toLowerCase()}`}>
                {cfg.emoji} {cfg.label}
              </span>
              {status !== storedStatus && (
                <span className="manage__status-hint" style={{ fontSize: 12, color: '#888', marginLeft: 6 }}>
                  (auto-detected from timestamps, stored: {storedStatus})
                </span>
              )}
            </div>
          </div>
          <button
            className="btn-primary manage__edit-btn"
            onClick={() => navigate(`/organizer/edit/${event._id}`)}
            type="button"
          >
             Edit Event
          </button>
        </div>

        {/* ── Tabs ──────────────────────────────────────────────── */}
        <div className="manage__tabs">
          {[
            'overview',
            'analytics',
            ...(event.type === 'merchandise' ? ['requests'] : ['participants']),
            ...(event.isTeamEvent ? ['teams'] : []),
            ...(event.type === 'merchandise' ? ['stock', 'approvals'] : []),
            ...(event.type === 'normal' && (event.price || 0) > 0 ? ['approvals'] : []),
          ].map((tab) => (
            <button
              key={tab}
              className={`manage__tab ${activeTab === tab ? 'manage__tab--active' : ''}`}
              onClick={() => setActiveTab(tab)}
              type="button"
            >
              {tab === 'overview' && 'Overview'}
              {tab === 'analytics' && 'Analytics'}
              {tab === 'participants' && 'Participants'}
              {tab === 'requests' && 'Requests'}
              {tab === 'teams' && 'Teams'}
              {tab === 'stock' && 'Stock'}
              {tab === 'approvals' && 'Pending Approvals'}
            </button>
          ))}
        </div>

        {/* ══════════════════════════════════════════════════════════
            TAB 1 — OVERVIEW
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <div className="manage__card">
            {/* Status Actions */}
            {transitions.length > 0 && (
              <div className="manage__status-actions">
                <h3 className="manage__mini-title">Change Status</h3>
                <div className="manage__status-btns">
                  {transitions.map((t) => (
                    <button
                      key={t}
                      className={`manage__status-btn manage__status-btn--${t.toLowerCase()}`}
                      onClick={() => handleStatusChange(t)}
                      disabled={statusUpdating}
                      type="button"
                    >
                      {statusUpdating ? 'Updating…' : `${STATUS_CONFIG[t]?.emoji || ''} ${t === 'Published' ? 'Publish Event' : t === 'Completed' ? 'Mark Completed' : t === 'Closed' ? 'Close Event' : t}`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Info grid */}
            <div className="manage__info-grid">
              <div className="manage__info-item">
                <span className="manage__info-label"> Start Date</span>
                <span className="manage__info-value">
                  {fmtDate(event.startDate)} {fmtTime(event.startDate) && `at ${fmtTime(event.startDate)}`}
                </span>
              </div>
              <div className="manage__info-item">
                <span className="manage__info-label"> End Date</span>
                <span className="manage__info-value">
                  {fmtDate(event.endDate)} {fmtTime(event.endDate) && `at ${fmtTime(event.endDate)}`}
                </span>
              </div>
              <div className="manage__info-item">
                <span className="manage__info-label">⏰ Deadline</span>
                <span className="manage__info-value">{fmtDate(event.registrationDeadline)}</span>
              </div>
              <div className="manage__info-item">
                <span className="manage__info-label"> Price</span>
                <span className="manage__info-value">
                  {event.price > 0 ? `₹${event.price}` : 'Free'}
                </span>
              </div>
              <div className="manage__info-item">
                <span className="manage__info-label"> Max Registrations</span>
                <span className="manage__info-value">
                  {event.registrationLimit
                    ? event.registrationLimit
                    : 'Unlimited'}
                </span>
              </div>
              <div className="manage__info-item">
                <span className="manage__info-label"> Registered</span>
                <span className="manage__info-value">
                  {event.registrationCount || 0}
                  {event.registrationLimit
                    ? ` / ${event.registrationLimit} (${event.registrationLimit - (event.registrationCount || 0)} spots left)`
                    : ''}
                </span>
              </div>
              {event.isTeamEvent && (
                <div className="manage__info-item">
                  <span className="manage__info-label"> Teams</span>
                  <span className="manage__info-value">
                    {event.teamsFormed || 0} team{(event.teamsFormed || 0) !== 1 ? 's' : ''} · {event.registrationCount || 0} individual seat{(event.registrationCount || 0) !== 1 ? 's' : ''}
                  </span>
                </div>
              )}
              <div className="manage__info-item">
                <span className="manage__info-label"> Form Locked</span>
                <span className="manage__info-value">
                  {event.formLocked ? 'Yes' : 'No'}
                </span>
              </div>
            </div>

            {/* Eligibility */}
            {event.eligibility?.length > 0 && (
              <div className="manage__section">
                <h3 className="manage__mini-title">Eligibility</h3>
                <div className="manage__pills">
                  {event.eligibility.map((e, i) => (
                    <span key={i} className="tag-chip">{e}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Tags */}
            {event.tags?.length > 0 && (
              <div className="manage__section">
                <h3 className="manage__mini-title">Tags</h3>
                <div className="manage__pills">
                  {event.tags.map((t, i) => (
                    <span key={i} className="tag-chip">{t}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Description */}
            <div className="manage__section">
              <h3 className="manage__mini-title">Description</h3>
              <div className="manage__desc">
                {event.description?.split('\n').map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </div>

            {/* Team info */}
            {event.isTeamEvent && (
              <div className="manage__section">
                <h3 className="manage__mini-title"> Team Event</h3>
                <p>Team size: {event.minTeamSize} – {event.maxTeamSize} members</p>
              </div>
            )}

            {/* Form fields summary */}
            {event.type === 'normal' && event.formSchema?.length > 0 && (
              <div className="manage__section">
                <h3 className="manage__mini-title"> Form Fields</h3>
                <div className="manage__form-fields">
                  {event.formSchema.map((f, i) => (
                    <div key={i} className="manage__form-field">
                      <span className="manage__field-num">{i + 1}</span>
                      <span className="manage__field-label">{f.label}</span>
                      <span className="manage__field-type">{f.fieldType}</span>
                      {f.required && <span className="manage__field-req">Required</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Danger zone — Delete Event */}
            <div className="manage__section manage__danger-zone">
              <h3 className="manage__mini-title" style={{ color: '#dc2626' }}>⚠️ Danger Zone</h3>
              <p style={{ fontSize: '0.875rem', color: '#6b7280', marginBottom: '0.75rem' }}>
                Permanently delete this event and all associated registrations, teams, and chat messages. This action cannot be undone.
              </p>
              <button
                className="manage__delete-btn"
                onClick={handleDeleteEvent}
                disabled={deleting}
                type="button"
              >
                {deleting ? 'Deleting…' : '🗑️ Delete Event'}
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 2 — ANALYTICS
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'analytics' && (
          <div className="manage__card">
            {analyticsLoading ? (
              <div className="manage__loader">
                <div className="spinner" /> Loading analytics…
              </div>
            ) : analytics ? (
              <>
                {/* Summary cards */}
                {event.type === 'merchandise' ? (
                  /* ── Merchandise-specific analytics ── */
                  <>
                    <div className="manage__analytics-grid">
                      <div className="manage__analytics-card manage__analytics-card--purple">
                        <div className="manage__analytics-value">
                          ₹{(analytics.revenue || 0).toLocaleString()}
                        </div>
                        <div className="manage__analytics-label">Revenue</div>
                      </div>
                      <div className="manage__analytics-card manage__analytics-card--green">
                        <div className="manage__analytics-value">
                          {allPaymentsAnalytics?.purchased ?? (analytics.registrations?.active || 0)}
                        </div>
                        <div className="manage__analytics-label">Purchased</div>
                      </div>
                      <div className="manage__analytics-card manage__analytics-card--yellow">
                        <div className="manage__analytics-value">
                          {allPaymentsAnalytics?.pending ?? 0}
                        </div>
                        <div className="manage__analytics-label">Pending</div>
                      </div>
                      <div className="manage__analytics-card manage__analytics-card--red">
                        <div className="manage__analytics-value">
                          {allPaymentsAnalytics?.rejected ?? 0}
                        </div>
                        <div className="manage__analytics-label">Rejected</div>
                      </div>
                    </div>

                    {/* Visual bars */}
                    {(() => {
                      const purchased = allPaymentsAnalytics?.purchased ?? 0;
                      const pending   = allPaymentsAnalytics?.pending ?? 0;
                      const rejected  = allPaymentsAnalytics?.rejected ?? 0;
                      const total     = purchased + pending + rejected || 1;
                      return (
                        <div className="manage__bars-section">
                          <h3 className="manage__mini-title">Order Breakdown</h3>
                          <div className="manage__bars">
                            <div className="manage__bar-row">
                              <span className="manage__bar-label">Purchased</span>
                              <div className="manage__bar-track">
                                <div className="manage__bar-fill manage__bar-fill--green"
                                  style={{ width: `${Math.round((purchased / total) * 100)}%` }} />
                              </div>
                              <span className="manage__bar-value">{purchased}</span>
                            </div>
                            <div className="manage__bar-row">
                              <span className="manage__bar-label">Pending</span>
                              <div className="manage__bar-track">
                                <div className="manage__bar-fill manage__bar-fill--yellow"
                                  style={{ width: `${Math.round((pending / total) * 100)}%` }} />
                              </div>
                              <span className="manage__bar-value">{pending}</span>
                            </div>
                            <div className="manage__bar-row">
                              <span className="manage__bar-label">Rejected</span>
                              <div className="manage__bar-track">
                                <div className="manage__bar-fill manage__bar-fill--red"
                                  style={{ width: `${Math.round((rejected / total) * 100)}%` }} />
                              </div>
                              <span className="manage__bar-value">{rejected}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </>
                ) : (
                  /* ── Normal event analytics ── */
                  <>
                    <div className="manage__analytics-grid">
                      <div className="manage__analytics-card manage__analytics-card--purple">
                        <div className="manage__analytics-value">
                          ₹{(analytics.revenue || 0).toLocaleString()}
                        </div>
                        <div className="manage__analytics-label">Revenue</div>
                      </div>
                      <div className="manage__analytics-card manage__analytics-card--blue">
                        <div className="manage__analytics-value">
                          {analytics.registrations?.active || 0}
                        </div>
                        <div className="manage__analytics-label">
                          {event.isTeamEvent ? 'Individual Seats' : 'Active Registrations'}
                        </div>
                      </div>
                      {event.isTeamEvent && (
                        <div className="manage__analytics-card manage__analytics-card--green">
                          <div className="manage__analytics-value">
                            {event.teamsFormed || 0}
                          </div>
                          <div className="manage__analytics-label">Teams Formed</div>
                        </div>
                      )}
                      <div className="manage__analytics-card manage__analytics-card--red">
                        <div className="manage__analytics-value">
                          {analytics.registrations?.cancelled || 0}
                        </div>
                        <div className="manage__analytics-label">Cancelled</div>
                      </div>
                    </div>

                    {/* Visual bars */}
                    <div className="manage__bars-section">
                      <h3 className="manage__mini-title">Registration Breakdown</h3>
                      <div className="manage__bars">
                        <div className="manage__bar-row">
                          <span className="manage__bar-label">Active</span>
                          <div className="manage__bar-track">
                            <div
                              className="manage__bar-fill manage__bar-fill--blue"
                              style={{
                                width: `${analytics.registrations?.total
                                  ? Math.round((analytics.registrations.active / analytics.registrations.total) * 100)
                                  : 0}%`,
                              }}
                            />
                          </div>
                          <span className="manage__bar-value">{analytics.registrations?.active || 0}</span>
                        </div>
                        <div className="manage__bar-row">
                          <span className="manage__bar-label">Cancelled</span>
                          <div className="manage__bar-track">
                            <div
                              className="manage__bar-fill manage__bar-fill--red"
                              style={{
                                width: `${analytics.registrations?.total
                                  ? Math.round((analytics.registrations.cancelled / analytics.registrations.total) * 100)
                                  : 0}%`,
                              }}
                            />
                          </div>
                          <span className="manage__bar-value">{analytics.registrations?.cancelled || 0}</span>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Capacity */}
                {analytics.capacity?.limit && (
                  <div className="manage__bars-section">
                    <h3 className="manage__mini-title">Capacity</h3>
                    <div className="manage__bar-row">
                      <span className="manage__bar-label">Filled</span>
                      <div className="manage__bar-track">
                        <div
                          className="manage__bar-fill manage__bar-fill--purple"
                          style={{
                            width: `${Math.round((analytics.capacity.filled / analytics.capacity.limit) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="manage__bar-value">
                        {analytics.capacity.limit - analytics.capacity.filled} / {analytics.capacity.limit} spots left
                      </span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="manage__empty-text">No analytics data available.</p>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 3 — PARTICIPANTS
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'participants' && (
          <div className="manage__card">
            {/* Controls */}
            <div className="manage__part-controls">
              <input
                className="form-input manage__search-input"
                type="text"
                placeholder=" Search by name or email…"
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setPartPage(1); }}
              />
              <select
                className="form-select manage__filter-select"
                value={filterStatus}
                onChange={(e) => { setFilterStatus(e.target.value); setPartPage(1); }}
              >
                <option value="">All Statuses</option>
                <option value="Registered">Registered</option>
                <option value="Cancelled">Cancelled</option>
              </select>
              <button
                className="btn-primary manage__export-btn"
                onClick={handleExportCSV}
                type="button"
              >
                 Export CSV
              </button>
            </div>

            {/* Table */}
            {partLoading ? (
              <div className="manage__loader">
                <div className="spinner" /> Loading participants…
              </div>
            ) : participants.length === 0 ? (
              <div className="manage__empty">
                <p className="manage__empty-text">No participants found.</p>
              </div>
            ) : (
              <>
                <div className="manage__table-wrap">
                  <table className="manage__table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Reg Date</th>
                        {event.type === 'merchandise' && <th>Payment</th>}
                        <th>Team</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {participants.map((reg) => {
                        const u = reg.userId || {};
                        const name = `${u.firstName || ''}${u.lastName ? ' ' + u.lastName : ''}`.trim() || 'Unknown';
                        return (
                          <tr key={reg._id}>
                            <td>{name}</td>
                            <td>{u.email || '—'}</td>
                            <td>{new Date(reg.createdAt).toLocaleDateString()}</td>
                            {event.type === 'merchandise' && <td>₹{reg.totalAmount || 0}</td>}
                            <td>{reg.teamName || '—'}</td>
                            <td>
                              <span className={`manage__reg-status manage__reg-status--${reg.status === 'Cancelled' ? 'cancelled' : 'registered'}`}>
                                {reg.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {partPages > 1 && (
                  <div className="manage__pagination">
                    <button
                      className="manage__page-btn"
                      disabled={partPage <= 1}
                      onClick={() => setPartPage((p) => p - 1)}
                      type="button"
                    >
                      ← Prev
                    </button>
                    <span className="manage__page-info">
                      Page {partPage} of {partPages} ({partTotal} total)
                    </span>
                    <button
                      className="manage__page-btn"
                      disabled={partPage >= partPages}
                      onClick={() => setPartPage((p) => p + 1)}
                      type="button"
                    >
                      Next →
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB — STOCK MANAGEMENT (Merchandise events only)
            ══════════════════════════════════════════════════════════ */}

        {/* ══════════════════════════════════════════════════════════
            TAB — REQUESTS (Merchandise events — all payment requests)
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'requests' && event.type === 'merchandise' && (
          <div className="manage__card">
            <h3 className="manage__mini-title" style={{ marginBottom: 16 }}>
              All Purchase Requests
            </h3>

            {allPaymentsLoading ? (
              <div className="manage__loader">
                <div className="spinner" /> Loading requests…
              </div>
            ) : allPaymentsError ? (
              <div className="manage__empty">
                <p className="manage__empty-text"> {allPaymentsError}</p>
                <button className="btn-primary" onClick={fetchAllPayments} type="button" style={{ marginTop: 8 }}>
                  Retry
                </button>
              </div>
            ) : allPayments.length === 0 ? (
              <div className="manage__empty">
                <p className="manage__empty-text">No purchase requests yet.</p>
              </div>
            ) : (
              <div className="manage__table-wrap">
                <table className="manage__table">
                  <thead>
                    <tr>
                      <th>Participant</th>
                      <th>Email</th>
                      <th>Items</th>
                      <th>Amount</th>
                      <th>Payment Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allPayments.map((reg) => {
                      const u = reg.userId || {};
                      const name = `${u.firstName || ''}${u.lastName ? ' ' + u.lastName : ''}`.trim() || 'Unknown';
                      const itemCount = reg.merchandiseSelections?.reduce((sum, s) => sum + (s.quantity || 0), 0) || 0;
                      const pStatus = reg.paymentStatus || 'Pending';
                      return (
                        <tr key={reg._id}>
                          <td>{name}</td>
                          <td>{u.email || '—'}</td>
                          <td>{itemCount} item{itemCount !== 1 ? 's' : ''}</td>
                          <td>₹{reg.totalAmount || 0}</td>
                          <td>
                            <span className={`manage__reg-status manage__reg-status--${pStatus === 'Approved' ? 'completed' : pStatus === 'Rejected' ? 'cancelled' : 'registered'}`}
                              style={pStatus === 'Rejected' ? { background: '#fed7d7', color: '#c53030' } : pStatus === 'Approved' ? { background: '#c6f6d5', color: '#276749' } : { background: '#fefcbf', color: '#975a16' }}>
                              {pStatus === 'Approved' ? 'Purchased' : pStatus}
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
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB — STOCK MANAGEMENT (Merchandise events only) — original
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'stock' && event.type === 'merchandise' && (
          <div className="manage__card">
            <h3 className="manage__mini-title" style={{ marginBottom: 16 }}>
               Stock Management
            </h3>
            {event.merchandiseConfig?.items?.length > 0 ? (
              <div className="manage__table-wrap">
                <table className="manage__table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Variants</th>
                      <th>Price</th>
                      <th>Stock Remaining</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {event.merchandiseConfig.items.map((item, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 600 }}>{item.name}</td>
                        <td>{item.variants?.length > 0 ? item.variants.join(', ') : '—'}</td>
                        <td>₹{item.price}</td>
                        <td>
                          <span style={{
                            fontWeight: 700,
                            color: item.stock <= 0 ? '#e53e3e' : item.stock <= 5 ? '#dd6b20' : '#38a169',
                          }}>
                            {item.stock}
                          </span>
                        </td>
                        <td>
                          {item.stock <= 0 ? (
                            <span className="manage__reg-status manage__reg-status--completed" style={{ background: '#fed7d7', color: '#c53030' }}>
                              Out of Stock
                            </span>
                          ) : item.stock <= 5 ? (
                            <span className="manage__reg-status" style={{ background: '#fefcbf', color: '#b7791f' }}>
                              Low Stock
                            </span>
                          ) : (
                            <span className="manage__reg-status manage__reg-status--registered" style={{ background: '#c6f6d5', color: '#276749' }}>
                              In Stock
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="manage__empty">
                <p className="manage__empty-text">No merchandise items configured.</p>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 4 — APPROVALS (Merchandise + Paid normal events)
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'approvals' && (
          <div className="manage__card">
            <h3 className="manage__mini-title" style={{ marginBottom: 16 }}>
               Pending Payment Approvals
            </h3>

            {paymentsLoading ? (
              <div className="manage__loader">
                <div className="spinner" /> Loading pending payments…
              </div>
            ) : pendingPayments.length === 0 ? (
              <div className="manage__empty">
                <p className="manage__empty-text"> No pending payments to review.</p>
              </div>
            ) : (
              <div className="manage__table-wrap">
                <table className="manage__table">
                  <thead>
                    <tr>
                      <th>Participant</th>
                      <th>Email</th>
                      {event.type === 'merchandise' ? <th>Items</th> : <th>Proof</th>}
                      <th>Amount</th>
                      <th>Date</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingPayments.map((reg) => {
                      const u = reg.userId || {};
                      const name = `${u.firstName || ''}${u.lastName ? ' ' + u.lastName : ''}`.trim() || 'Unknown';
                      const itemCount = reg.merchandiseSelections?.reduce((sum, s) => sum + (s.quantity || 0), 0) || 0;
                      return (
                        <tr key={reg._id}>
                          <td>{name}</td>
                          <td>{u.email || '—'}</td>
                          {event.type === 'merchandise' ? (
                            <td>{itemCount} item{itemCount !== 1 ? 's' : ''}</td>
                          ) : (
                            <td>{reg.paymentProof ? '✅ Uploaded' : '❌ None'}</td>
                          )}
                          <td>₹{reg.totalAmount || 0}</td>
                          <td>{new Date(reg.createdAt).toLocaleDateString()}</td>
                          <td>
                            <button
                              type="button"
                              className="btn-primary btn-primary--sm"
                              onClick={() => setReviewModal(reg)}
                              style={{ fontSize: 13, padding: '6px 14px' }}
                            >
                               Review
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB — TEAMS (Team events only)
            ══════════════════════════════════════════════════════════ */}
        {activeTab === 'teams' && (
          <div className="manage__card">
            <h2 className="manage__card-title">Team Management</h2>

            {teamsLoading ? (
              <div className="manage__tab-loader">
                <div className="spinner" /> Loading teams…
              </div>
            ) : !teamsData || teamsData.teams.length === 0 ? (
              <div className="manage__empty">
                <p className="manage__empty-text">No teams have been formed yet.</p>
              </div>
            ) : (
              <>
                {/* Summary stats */}
                <div className="manage__feedback-summary" style={{ marginBottom: 24 }}>
                  <div className="manage__feedback-stat">
                    <span className="manage__feedback-stat-value">{teamsData.summary.totalTeams}</span>
                    <span className="manage__feedback-stat-sub">Total Teams</span>
                  </div>
                  <div className="manage__feedback-stat">
                    <span className="manage__feedback-stat-value">{teamsData.summary.completeTeams}</span>
                    <span className="manage__feedback-stat-sub">Complete</span>
                  </div>
                  <div className="manage__feedback-stat">
                    <span className="manage__feedback-stat-value">{teamsData.summary.incompleteTeams}</span>
                    <span className="manage__feedback-stat-sub">Incomplete</span>
                  </div>
                  <div className="manage__feedback-stat">
                    <span className="manage__feedback-stat-value">{teamsData.summary.totalMembers}</span>
                    <span className="manage__feedback-stat-sub">Total Members</span>
                  </div>
                </div>

                {/* Teams list */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {teamsData.teams.map((team) => (
                    <div
                      key={team._id}
                      style={{
                        border: '1px solid #eee',
                        borderRadius: 6,
                        padding: 20,
                        background: team.isComplete ? '#f0fdf4' : '#fffbeb',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <div>
                          <strong style={{ fontSize: 16, color: '#222' }}>{team.name}</strong>
                          <span style={{ marginLeft: 10, fontSize: 13, color: '#888' }}>
                            ({team.members.length}/{team.targetSize} members)
                          </span>
                        </div>
                        <span
                          style={{
                            padding: '3px 10px',
                            borderRadius: 4,
                            fontSize: 12,
                            fontWeight: 700,
                            background: team.isComplete ? '#d4edda' : '#fff3cd',
                            color: team.isComplete ? '#155724' : '#856404',
                          }}
                        >
                          {team.isComplete ? 'Complete' : 'Incomplete'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, color: '#666', marginBottom: 10 }}>
                        <span>Join Code: <code style={{ fontFamily: "'Courier New', monospace", fontWeight: 700, color: '#222' }}>{team.joinCode}</code></span>
                        <span>Leader: {team.leaderId?.firstName || 'Unknown'} {team.leaderId?.lastName || ''}</span>
                      </div>

                      <div>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#444' }}>Members:</span>
                        <ul style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: 13, color: '#444' }}>
                          {team.members.map((m, i) => (
                            <li key={i}>
                              {m.firstName || 'Unknown'} {m.lastName || ''} — {m.email}
                              {m._id === (team.leaderId?._id || team.leaderId) && (
                                <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: '#666' }}>(Leader)</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ── Payment Review Modal ───────────────────────────────── */}
        {reviewModal && (
          <div className="review-modal__overlay" onClick={() => setReviewModal(null)}>
            <div className="review-modal" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="review-modal__close"
                onClick={() => setReviewModal(null)}
              >
                x
              </button>

              <h3 className="review-modal__title">Review Payment</h3>

              {/* Participant info */}
              <div className="review-modal__info">
                <div className="review-modal__info-row">
                  <span className="review-modal__label">Participant:</span>
                  <span className="review-modal__value">
                    {`${reviewModal.userId?.firstName || ''}${reviewModal.userId?.lastName ? ' ' + reviewModal.userId.lastName : ''}`.trim() || 'Unknown'}
                  </span>
                </div>
                <div className="review-modal__info-row">
                  <span className="review-modal__label">Email:</span>
                  <span className="review-modal__value">{reviewModal.userId?.email || '—'}</span>
                </div>
                <div className="review-modal__info-row">
                  <span className="review-modal__label">Total:</span>
                  <span className="review-modal__value review-modal__value--highlight">
                    ₹{reviewModal.totalAmount || 0}
                  </span>
                </div>
                <div className="review-modal__info-row">
                  <span className="review-modal__label">Date:</span>
                  <span className="review-modal__value">
                    {new Date(reviewModal.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Items — only for merchandise */}
              {event?.type === 'merchandise' && (
                <div className="review-modal__section">
                  <h4 className="review-modal__section-title"> Items Ordered</h4>
                  <div className="review-modal__items">
                    {reviewModal.merchandiseSelections?.map((sel, i) => (
                      <div key={i} className="review-modal__item">
                        <span>{sel.itemName}</span>
                        {sel.variant && <span className="review-modal__variant">{sel.variant}</span>}
                        <span className="review-modal__qty">×{sel.quantity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Receipt image — merchandise events */}
              {event?.type === 'merchandise' && (
                <div className="review-modal__section">
                  <h4 className="review-modal__section-title"> Payment Receipt</h4>
                  {reviewModal.paymentReceipt ? (
                    <div className="review-modal__receipt">
                      <img
                        src={reviewModal.paymentReceipt}
                        alt="Payment Receipt"
                        className="review-modal__receipt-img"
                      />
                    </div>
                  ) : (
                    <p className="review-modal__no-receipt"> No receipt uploaded by participant.</p>
                  )}
                </div>
              )}

              {/* Payment Proof — paid normal events */}
              {event?.type === 'normal' && (
                <div className="review-modal__section">
                  <h4 className="review-modal__section-title">💳 Payment Proof</h4>
                  {reviewModal.paymentProof ? (
                    <div className="review-modal__receipt">
                      <img
                        src={reviewModal.paymentProof}
                        alt="Payment Proof"
                        className="review-modal__receipt-img"
                      />
                    </div>
                  ) : (
                    <p className="review-modal__no-receipt"> No payment proof uploaded by participant.</p>
                  )}
                </div>
              )}

              {/* Action buttons */}
              <div className="review-modal__actions">
                <button
                  type="button"
                  className="btn-primary review-modal__approve-btn"
                  disabled={approvalLoading}
                  onClick={() => handlePaymentAction(reviewModal._id, 'Approved')}
                >
                  {approvalLoading ? (
                    <><span className="spinner spinner--sm" /> Processing…</>
                  ) : (
                    'Approve'
                  )}
                </button>
                <button
                  type="button"
                  className="review-modal__reject-btn"
                  disabled={approvalLoading}
                  onClick={() => handlePaymentAction(reviewModal._id, 'Rejected')}
                >
                  {approvalLoading ? 'Processing…' : 'Reject'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ManageEvent;
