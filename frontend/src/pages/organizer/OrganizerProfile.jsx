/**
 * OrganizerProfile Page (Section 10.5)
 *
 * Organizer profile management form:
 *   - Read-only login email (greyed-out)
 *   - Editable: Name, Category, Description, Contact Email, Contact Number
 *   - Discord Webhook URL input with helper text
 *   - Submit → PUT /api/organizer/profile
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { organizerAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import '../../styles/OrganizerProfile.css';

const OrganizerProfile = () => {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  /* ── Password reset request ─────────────────────────────────────── */
  const [resetReason, setResetReason] = useState('');
  const [resetRequests, setResetRequests] = useState([]);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetAlert, setResetAlert] = useState(null);
  const [formData, setFormData] = useState({
    loginEmail: '',
    firstName: '',
    category: '',
    description: '',
    contactEmail: '',
    contactNumber: '',
    discordWebhookUrl: '',
  });
  const [errors, setErrors] = useState({});

  /* ── Load profile on mount ─────────────────────────────────────── */
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await organizerAPI.getProfile();
        if (res.data.success) {
          const p = res.data.data;
          setFormData({
            loginEmail: p.email || '',
            firstName: p.firstName || '',
            category: p.category || '',
            description: p.description || '',
            contactEmail: p.contactEmail || '',
            contactNumber: p.contactNumber || '',
            discordWebhookUrl: p.discordWebhookUrl || '',
          });
        }
      } catch (err) {
        addToast(
          err.response?.data?.message || 'Failed to load profile',
          'error'
        );
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Fetch password reset request history ──────────────────────── */
  useEffect(() => {
    const fetchResetRequests = async () => {
      setResetLoading(true);
      try {
        const res = await organizerAPI.getMyResetRequests();
        if (res.data.success) setResetRequests(res.data.data);
      } catch (err) {
        // Non-critical — silently fail
        console.error('Failed to load reset requests:', err);
      } finally {
        setResetLoading(false);
      }
    };
    fetchResetRequests();
  }, []);

  /* ── Submit password reset request ──────────────────────────────── */
  const handleResetRequest = async (e) => {
    e.preventDefault();
    if (!resetReason.trim()) {
      setResetAlert({ type: 'error', message: 'Please provide a reason for the reset.' });
      return;
    }
    setResetSubmitting(true);
    setResetAlert(null);
    try {
      const res = await organizerAPI.requestPasswordReset({ reason: resetReason.trim() });
      if (res.data.success) {
        setResetAlert({ type: 'success', message: res.data.message || 'Request submitted! The admin will review it.' });
        setResetReason('');
        // Refresh list
        const listRes = await organizerAPI.getMyResetRequests();
        if (listRes.data.success) setResetRequests(listRes.data.data);
      }
    } catch (err) {
      setResetAlert({
        type: 'error',
        message: err.response?.data?.message || 'Failed to submit request',
      });
    } finally {
      setResetSubmitting(false);
    }
  };

  const hasPendingReset = resetRequests.some((r) => r.status === 'Pending');

  /* ── Handlers ──────────────────────────────────────────────────── */
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const validate = () => {
    const errs = {};
    if (!formData.firstName.trim()) errs.firstName = 'Name is required';

    if (formData.contactNumber && !/^[0-9]{10}$/.test(formData.contactNumber)) {
      errs.contactNumber = 'Must be a valid 10-digit number';
    }

    if (
      formData.contactEmail &&
      !/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/.test(formData.contactEmail)
    ) {
      errs.contactEmail = 'Must be a valid email address';
    }

    if (
      formData.discordWebhookUrl.trim() &&
      !/^https:\/\/discord\.com\/api\/webhooks\/\d+\/.+$/.test(formData.discordWebhookUrl.trim())
    ) {
      errs.discordWebhookUrl =
        'Must be a valid Discord Webhook URL (https://discord.com/api/webhooks/...)';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      const payload = {
        firstName: formData.firstName.trim(),
        category: formData.category.trim(),
        description: formData.description.trim(),
        contactEmail: formData.contactEmail.trim(),
        contactNumber: formData.contactNumber.trim(),
        discordWebhookUrl: formData.discordWebhookUrl.trim(),
      };

      const res = await organizerAPI.updateProfile(payload);

      if (res.data.success) {
        addToast('Profile updated successfully!', 'success');
        // Update auth context so Navbar etc. reflect new name
        if (updateUser && res.data.data) {
          updateUser(res.data.data);
        }
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Failed to update profile. Please try again.';
      addToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  /* ── Loading state ─────────────────────────────────────────────── */
  if (loading) {
    return (
      <div className="org-profile__loading">
        <div className="spinner" /> Loading profile…
      </div>
    );
  }

  /* ── Render ────────────────────────────────────────────────────── */
  return (
    <div className="org-profile">
      <div className="org-profile__container">
        <button
          className="org-profile__back"
          onClick={() => navigate('/organizer')}
          type="button"
        >
          ← Back to Dashboard
        </button>

        <div className="org-profile__card">
          <h1 className="org-profile__title"> Organizer Profile</h1>
          <p className="org-profile__subtitle">
            Manage your organization's details and integrations.
          </p>

          <form className="org-profile__form" onSubmit={handleSubmit}>
            {/* ── Login Email (non-editable) ────────────────────── */}
            <div className="form-group">
              <label className="form-label" htmlFor="loginEmail">
                Login Email (Non-editable)
              </label>
              <input
                className="form-input org-profile__readonly"
                id="loginEmail"
                value={formData.loginEmail}
                disabled
                readOnly
              />
              <p className="form-help">
                This is your login credential and cannot be changed.
              </p>
            </div>

            {/* ── Name ──────────────────────────────────────────── */}
            <div className="form-group">
              <label className="form-label" htmlFor="firstName">
                Organization Name *
              </label>
              <input
                className={`form-input ${errors.firstName ? 'form-input--error' : ''}`}
                id="firstName"
                name="firstName"
                placeholder="e.g. Felicity Core Team"
                value={formData.firstName}
                onChange={handleChange}
                disabled={saving}
              />
              {errors.firstName && (
                <span className="form-error">{errors.firstName}</span>
              )}
            </div>

            {/* ── Category ──────────────────────────────────────── */}
            <div className="form-group">
              <label className="form-label" htmlFor="category">
                Category
              </label>
              <input
                className="form-input"
                id="category"
                name="category"
                placeholder="e.g. Technical Club, Cultural Council"
                value={formData.category}
                onChange={handleChange}
                disabled={saving}
              />
            </div>

            {/* ── Description ───────────────────────────────────── */}
            <div className="form-group">
              <label className="form-label" htmlFor="description">
                Description
              </label>
              <textarea
                className="form-textarea"
                id="description"
                name="description"
                placeholder="Tell participants about your organization…"
                value={formData.description}
                onChange={handleChange}
                disabled={saving}
                rows={4}
              />
            </div>

            {/* ── Contact Email ──────────────────────────────────── */}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="contactEmail">
                  Contact Email
                </label>
                <input
                  className={`form-input ${errors.contactEmail ? 'form-input--error' : ''}`}
                  id="contactEmail"
                  name="contactEmail"
                  type="email"
                  placeholder="public-facing@example.com"
                  value={formData.contactEmail}
                  onChange={handleChange}
                  disabled={saving}
                />
                {errors.contactEmail && (
                  <span className="form-error">{errors.contactEmail}</span>
                )}
                <p className="form-help">
                  Visible to participants (different from login email).
                </p>
              </div>

              {/* ── Contact Number ─────────────────────────────── */}
              <div className="form-group">
                <label className="form-label" htmlFor="contactNumber">
                  Contact Number
                </label>
                <input
                  className={`form-input ${errors.contactNumber ? 'form-input--error' : ''}`}
                  id="contactNumber"
                  name="contactNumber"
                  placeholder="9876543210"
                  value={formData.contactNumber}
                  onChange={handleChange}
                  disabled={saving}
                  maxLength={10}
                />
                {errors.contactNumber && (
                  <span className="form-error">{errors.contactNumber}</span>
                )}
              </div>
            </div>

            {/* ── Discord Webhook Section ────────────────────────── */}
            <div className="org-profile__discord-section">
              <h2 className="org-profile__section-title">
                 Discord Integration
              </h2>
              <p className="org-profile__section-desc">
                Connect a Discord webhook to automatically post event
                announcements when you publish an event.
              </p>

              <div className="form-group">
                <label className="form-label" htmlFor="discordWebhookUrl">
                  Discord Webhook URL
                </label>
                <input
                  className={`form-input ${errors.discordWebhookUrl ? 'form-input--error' : ''}`}
                  id="discordWebhookUrl"
                  name="discordWebhookUrl"
                  placeholder="https://discord.com/api/webhooks/..."
                  value={formData.discordWebhookUrl}
                  onChange={handleChange}
                  disabled={saving}
                />
                {errors.discordWebhookUrl && (
                  <span className="form-error">{errors.discordWebhookUrl}</span>
                )}
                <p className="form-help">
                  <strong>How to get it:</strong> Open your Discord server →
                  Server Settings → Integrations → Webhooks → New Webhook →
                  Copy Webhook URL.
                </p>
              </div>
            </div>

            {/* ── Submit ─────────────────────────────────────────── */}
            <button
              className="btn-primary org-profile__submit"
              type="submit"
              disabled={saving}
            >
              {saving ? (
                <>
                  <span className="spinner" /> Saving…
                </>
              ) : (
                'Save Profile'
              )}
            </button>
          </form>
        </div>

        {/* ── Password Reset Request Section ──────────────────────── */}
        <div className="org-profile__card" style={{ marginTop: 32 }}>
          <h2 className="org-profile__section-title">
            Password Reset
          </h2>
          <p className="org-profile__section-desc">
            Submit a request to the admin to reset your password. Once approved,
            new credentials will be shared with you.
          </p>

          {resetAlert && (
            <div className={`alert alert--${resetAlert.type}`} style={{ marginBottom: 16 }}>
              {resetAlert.message}
            </div>
          )}

          {hasPendingReset ? (
            <div className="form-info-box" style={{ marginBottom: 16 }}>
              You already have a pending password reset request. Please wait for
              admin approval.
            </div>
          ) : (
            <form onSubmit={handleResetRequest} style={{ marginBottom: 20 }}>
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label className="form-label" htmlFor="resetReason">
                  Reason for Reset *
                </label>
                <textarea
                  className="form-textarea"
                  id="resetReason"
                  placeholder="Explain why you need your password reset…"
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  rows={3}
                  maxLength={500}
                  disabled={resetSubmitting}
                />
                <p className="form-help">Max 500 characters.</p>
              </div>
              <button
                className="btn-primary"
                type="submit"
                disabled={resetSubmitting || !resetReason.trim()}
              >
                {resetSubmitting ? (
                  <><span className="spinner spinner--sm" /> Submitting…</>
                ) : (
                  'Request Password Reset'
                )}
              </button>
            </form>
          )}

          {/* ── Request History ─────────────────────────────────── */}
          {resetLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#999', fontSize: 14 }}>
              <span className="spinner spinner--sm" /> Loading history…
            </div>
          ) : resetRequests.length > 0 && (
            <div>
              <h3 className="org-profile__section-title" style={{ fontSize: 16, marginBottom: 12 }}>
                Request History
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {resetRequests.map((req) => (
                  <div
                    key={req._id}
                    style={{
                      padding: '12px 16px',
                      background: '#f9f9f9',
                      border: '1px solid #eee',
                      borderRadius: 6,
                      fontSize: 14,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span
                        style={{
                          padding: '3px 10px',
                          borderRadius: 4,
                          fontSize: 12,
                          fontWeight: 700,
                          background: req.status === 'Pending' ? '#fff3cd' : req.status === 'Approved' ? '#d4edda' : '#f8d7da',
                          color: req.status === 'Pending' ? '#856404' : req.status === 'Approved' ? '#155724' : '#721c24',
                        }}
                      >
                        {req.status}
                      </span>
                      <span style={{ fontSize: 12, color: '#999' }}>
                        {new Date(req.createdAt).toLocaleDateString('en-US', {
                          month: 'short', day: 'numeric', year: 'numeric',
                        })}
                      </span>
                    </div>
                    <p style={{ margin: 0, color: '#444' }}>{req.reason}</p>
                    {req.adminComments && (
                      <p style={{ margin: '8px 0 0', fontSize: 13, color: '#555', fontStyle: 'italic' }}>
                        Admin: {req.adminComments}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrganizerProfile;
