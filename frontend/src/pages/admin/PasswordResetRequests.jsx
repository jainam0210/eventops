/**
 * PasswordResetRequests Page
 *
 * Admin-only page to:
 *   1. View all organizer password reset requests
 *   2. Filter by status (All, Pending, Approved, Rejected)
 *   3. Approve a request → auto-generates new password shown once
 *   4. Reject a request with admin comments
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import '../../styles/PasswordResetRequests.css';

const PasswordResetRequests = () => {
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState(null);

  /* ── Action modals ──────────────────────────────────────────────── */
  const [actionTarget, setActionTarget] = useState(null); // request object
  const [actionType, setActionType] = useState(''); // 'approve' | 'reject'
  const [adminComments, setAdminComments] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  /* ── Credential modal (after approve) ───────────────────────────── */
  const [credModal, setCredModal] = useState(null); // { name, email, password }

  /* ── Fetch requests ─────────────────────────────────────────────── */
  const fetchRequests = async () => {
    try {
      setLoading(true);
      const params = {};
      if (statusFilter) params.status = statusFilter;
      const res = await adminAPI.getPasswordResetRequests(params);
      if (res.data.success) setRequests(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Open action modal ──────────────────────────────────────────── */
  const openAction = (req, type) => {
    setActionTarget(req);
    setActionType(type);
    setAdminComments('');
  };

  /* ── Process (approve / reject) ─────────────────────────────────── */
  const handleProcess = async () => {
    if (!actionTarget) return;
    setActionLoading(true);
    try {
      const payload = {
        status: actionType === 'approve' ? 'Approved' : 'Rejected',
        comments: adminComments.trim() || undefined,
      };
      const res = await adminAPI.processPasswordResetRequest(actionTarget._id, payload);
      if (res.data.success) {
        if (actionType === 'approve' && res.data.credentials) {
          setCredModal({
            name: actionTarget.organizerId?.firstName || 'Organizer',
            email: res.data.credentials.email,
            password: res.data.credentials.password,
          });
        }
        fetchRequests();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to process request');
    } finally {
      setActionLoading(false);
      setActionTarget(null);
      setActionType('');
    }
  };

  /* ── Copy helper ────────────────────────────────────────────────── */
  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
  };

  /* ── Format date ────────────────────────────────────────────────── */
  const fmtDate = (d) =>
    new Date(d).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
    });

  const fmtDateTime = (d) =>
    new Date(d).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

  /* ── Status badge class ─────────────────────────────────────────── */
  const statusClass = (status) => {
    switch (status) {
      case 'Pending':  return 'pwd-reset__badge--pending';
      case 'Approved': return 'pwd-reset__badge--approved';
      case 'Rejected': return 'pwd-reset__badge--rejected';
      default: return '';
    }
  };

  /* ── Render ─────────────────────────────────────────────────────── */
  return (
    <div className="pwd-reset">
      <div className="pwd-reset__content">
        {/* ── Header ──────────────────────────────────────────────── */}
        <div className="pwd-reset__header">
          <button
            className="pwd-reset__back"
            onClick={() => navigate('/admin')}
            type="button"
          >
            ← Back to Dashboard
          </button>
          <h1 className="pwd-reset__title">Password Reset Requests</h1>
          <p className="pwd-reset__subtitle">
            Review and process organizer password reset requests.
          </p>
        </div>

        {/* ── Error ───────────────────────────────────────────────── */}
        {error && (
          <div className="alert alert--error" style={{ marginBottom: 20 }}>
            {error}
            <button
              type="button"
              style={{ marginLeft: 12, background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
              onClick={() => setError(null)}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ── Filter tabs ─────────────────────────────────────────── */}
        <div className="pwd-reset__filters">
          {['', 'Pending', 'Approved', 'Rejected'].map((s) => (
            <button
              key={s}
              className={`pwd-reset__filter-btn ${statusFilter === s ? 'pwd-reset__filter-btn--active' : ''}`}
              onClick={() => setStatusFilter(s)}
              type="button"
            >
              {s || 'All'}
            </button>
          ))}
        </div>

        {/* ── Requests list ───────────────────────────────────────── */}
        <div className="pwd-reset__card">
          {loading ? (
            <div className="pwd-reset__empty">
              <div className="spinner" /> Loading requests…
            </div>
          ) : requests.length === 0 ? (
            <div className="pwd-reset__empty">
              No {statusFilter ? statusFilter.toLowerCase() : ''} password reset requests found.
            </div>
          ) : (
            <div className="pwd-reset__list">
              {requests.map((req) => (
                <div key={req._id} className="pwd-reset__item">
                  <div className="pwd-reset__item-header">
                    <div className="pwd-reset__item-info">
                      <span className="pwd-reset__item-name">
                        {req.organizerId?.firstName || 'Unknown Organizer'}
                      </span>
                      {req.organizerId?.category && (
                        <span className="pwd-reset__item-category">
                          {req.organizerId.category}
                        </span>
                      )}
                      <span className="pwd-reset__item-email">
                        {req.organizerId?.email || ''}
                      </span>
                    </div>
                    <div className="pwd-reset__item-meta">
                      <span className={`pwd-reset__badge ${statusClass(req.status)}`}>
                        {req.status}
                      </span>
                      <span className="pwd-reset__item-date">
                        {fmtDate(req.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="pwd-reset__item-reason">
                    <span className="pwd-reset__reason-label">Reason:</span>
                    {req.reason}
                  </div>

                  {req.adminComments && (
                    <div className="pwd-reset__item-comments">
                      <span className="pwd-reset__reason-label">Admin Notes:</span>
                      {req.adminComments}
                    </div>
                  )}

                  {req.processedAt && (
                    <div className="pwd-reset__item-processed">
                      Processed: {fmtDateTime(req.processedAt)}
                    </div>
                  )}

                  {req.status === 'Pending' && (
                    <div className="pwd-reset__item-actions">
                      <button
                        className="btn-primary pwd-reset__approve-btn"
                        onClick={() => openAction(req, 'approve')}
                        type="button"
                      >
                        Approve
                      </button>
                      <button
                        className="pwd-reset__reject-btn"
                        onClick={() => openAction(req, 'reject')}
                        type="button"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Action Confirmation Modal ─────────────────────────────── */}
      {actionTarget && (
        <div className="modal-overlay" onClick={() => { setActionTarget(null); setActionType(''); }}>
          <div
            className={`modal-box ${actionType === 'reject' ? 'modal-box--danger' : ''}`}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="modal-box__title">
              {actionType === 'approve' ? 'Approve Reset' : 'Reject Request'}
            </h3>
            <p className="modal-box__body">
              {actionType === 'approve'
                ? `Approve password reset for ${actionTarget.organizerId?.firstName || 'this organizer'}? A new password will be auto-generated.`
                : `Reject the request from ${actionTarget.organizerId?.firstName || 'this organizer'}?`
              }
            </p>

            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label">Admin Comments (optional)</label>
              <textarea
                className="form-textarea"
                rows={3}
                placeholder="Add any notes for this decision…"
                value={adminComments}
                onChange={(e) => setAdminComments(e.target.value)}
                disabled={actionLoading}
              />
            </div>

            <div className="modal-box__actions">
              <button
                className="modal-box__cancel-btn"
                onClick={() => { setActionTarget(null); setActionType(''); }}
                disabled={actionLoading}
                type="button"
              >
                Cancel
              </button>
              <button
                className={actionType === 'approve' ? 'btn-primary' : 'manage-org__remove-btn manage-org__remove-btn--confirm'}
                onClick={handleProcess}
                disabled={actionLoading}
                type="button"
              >
                {actionLoading ? (
                  <><span className="spinner spinner--sm" /> Processing…</>
                ) : actionType === 'approve' ? 'Approve & Generate Password' : 'Reject Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Credential Display Modal (after approve) ──────────────── */}
      {credModal && (
        <div className="modal-overlay" onClick={() => setCredModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-box__title">New Password Generated</h3>
            <p className="modal-box__body">
              A new password has been generated for <strong>{credModal.name}</strong>.
              Please share these credentials securely — the password will not be shown again.
            </p>

            <div className="modal-box__field">
              <span className="modal-box__label">Email</span>
              <span className="modal-box__value">{credModal.email}</span>
              <button className="modal-box__copy" onClick={() => copyToClipboard(credModal.email)} type="button">
                Copy
              </button>
            </div>

            <div className="modal-box__field">
              <span className="modal-box__label">Password</span>
              <span className="modal-box__value modal-box__value--mono">{credModal.password}</span>
              <button className="modal-box__copy" onClick={() => copyToClipboard(credModal.password)} type="button">
                Copy
              </button>
            </div>

            <p className="modal-box__body modal-box__body--sm" style={{ marginTop: 12 }}>
              This password is shown only once. Make sure to copy it now.
            </p>

            <button
              className="btn-primary modal-box__close-btn"
              onClick={() => setCredModal(null)}
              type="button"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PasswordResetRequests;
