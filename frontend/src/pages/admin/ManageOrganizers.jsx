/**
 * ManageOrganizers Page
 *
 * Admin-only page to:
 *   1. View all existing organizer accounts in a table
 *   2. Add a new organizer (Name, Category, Description)
 *      → email & password are auto-generated
 *   3. View generated credentials in a modal (shown ONCE)
 *   4. Remove an organizer (with confirmation + cascade delete)
 */

import React, { useState, useEffect, useRef } from 'react';
import { adminAPI } from '../../services/api';
import '../../styles/ManageOrganizers.css';

const ManageOrganizers = () => {
  /* ── Organizer list ─────────────────────────────────────────────── */
  const [organizers, setOrganizers] = useState([]);
  const [listLoading, setListLoading] = useState(true);

  /* ── Add form ───────────────────────────────────────────────────── */
  const [form, setForm] = useState({ name: '', category: '', description: '' });
  const [formErrors, setFormErrors] = useState({});
  const [addLoading, setAddLoading] = useState(false);
  const [alert, setAlert] = useState(null);

  /* ── Credential modal ───────────────────────────────────────────── */
  const [credModal, setCredModal] = useState(null); // { name, email, password }

  /* ── Reset password ─────────────────────────────────────────────── */
  const [resetTarget, setResetTarget] = useState(null); // organizer obj
  const [resetLoading, setResetLoading] = useState(false);

  /* ── Disable / Permanent Delete ──────────────────────────────── */
  const [disableTarget, setDisableTarget] = useState(null);
  const [disableLoading, setDisableLoading] = useState(false);
  const [permDeleteTarget, setPermDeleteTarget] = useState(null);
  const [permDeleteLoading, setPermDeleteLoading] = useState(false);

  const nameInputRef = useRef(null);

  /* ── Fetch organizers on mount ──────────────────────────────────── */
  useEffect(() => {
    fetchOrganizers();
  }, []);

  const fetchOrganizers = async () => {
    try {
      setListLoading(true);
      const res = await adminAPI.listOrganizers();
      if (res.data.success) setOrganizers(res.data.data);
    } catch (err) {
      console.error('Failed to fetch organizers:', err);
    } finally {
      setListLoading(false);
    }
  };

  /* ── Form handlers ──────────────────────────────────────────────── */
  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) setFormErrors((prev) => ({ ...prev, [name]: '' }));
    setAlert(null);
  };

  const validate = () => {
    const errs = {};
    if (!form.name.trim()) errs.name = 'Organization name is required';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    setAlert(null);
    if (!validate()) return;

    setAddLoading(true);
    try {
      const payload = { name: form.name.trim() };
      if (form.category.trim()) payload.category = form.category.trim();
      if (form.description.trim()) payload.description = form.description.trim();

      const res = await adminAPI.addOrganizer(payload);

      if (res.data.success) {
        // Show credential modal
        setCredModal({
          name: res.data.data.firstName || res.data.data.name,
          email: res.data.credentials.email,
          password: res.data.credentials.password,
        });

        // Reset form and refresh list
        setForm({ name: '', category: '', description: '' });
        fetchOrganizers();
      }
    } catch (err) {
      setAlert({
        type: 'error',
        message: err.response?.data?.message || 'Failed to add organizer',
      });
    } finally {
      setAddLoading(false);
    }
  };

  /* ── Copy to clipboard helper ───────────────────────────────────── */
  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      // brief visual feedback handled by CSS :active state
    });
  };

  /* ── Reset password handler ─────────────────────────────────────── */
  const handleResetClick = (org) => {
    setResetTarget(org);
  };

  const confirmReset = async () => {
    if (!resetTarget) return;
    setResetLoading(true);
    try {
      const res = await adminAPI.resetOrganizerPassword(resetTarget._id);
      if (res.data.success) {
        setAlert({ type: 'success', message: res.data.message });
        // Show new credentials in the credential modal
        setCredModal({
          name: res.data.data.firstName || resetTarget.firstName || resetTarget.name,
          email: res.data.credentials.email,
          password: res.data.credentials.password,
          isReset: true,
        });
      }
    } catch (err) {
      setAlert({
        type: 'error',
        message: err.response?.data?.message || 'Failed to reset password',
      });
    } finally {
      setResetLoading(false);
      setResetTarget(null);
    }
  };

  /* ── Disable / Enable handler ───────────────────────────────────── */
  const confirmToggleDisable = async () => {
    if (!disableTarget) return;
    setDisableLoading(true);
    try {
      const newStatus = disableTarget.accountStatus === 'Disabled' ? 'Active' : 'Disabled';
      const res = await adminAPI.setOrganizerAccountStatus(disableTarget._id, newStatus);
      if (res.data.success) {
        setAlert({ type: 'success', message: res.data.message });
        fetchOrganizers();
      }
    } catch (err) {
      setAlert({ type: 'error', message: err.response?.data?.message || 'Failed to update status' });
    } finally {
      setDisableLoading(false);
      setDisableTarget(null);
    }
  };

  /* ── Permanent Delete handler ───────────────────────────────────── */
  const confirmPermDelete = async () => {
    if (!permDeleteTarget) return;
    setPermDeleteLoading(true);
    try {
      const res = await adminAPI.permanentlyDeleteOrganizer(permDeleteTarget._id);
      if (res.data.success) {
        setAlert({ type: 'success', message: res.data.message });
        fetchOrganizers();
      }
    } catch (err) {
      setAlert({ type: 'error', message: err.response?.data?.message || 'Failed to delete organizer' });
    } finally {
      setPermDeleteLoading(false);
      setPermDeleteTarget(null);
    }
  };

  /* ── Render ─────────────────────────────────────────────────────── */
  return (
    <div className="manage-org">
      <div className="manage-org__content">
        {/* ── Header ──────────────────────────────────────────────── */}
        <div className="manage-org__header">
          <h1 className="manage-org__title"> Manage Clubs & Organizers</h1>
          <p className="manage-org__subtitle">
            Add, view, or remove organizer accounts. Credentials are auto-generated.
          </p>
        </div>

        {/* ── Alert ───────────────────────────────────────────────── */}
        {alert && (
          <div className={`alert alert--${alert.type}`}>{alert.message}</div>
        )}

        {/* ── Add Organizer Card ──────────────────────────────────── */}
        <div className="manage-org__card">
          <h2 className="manage-org__section-title"> Add New Organizer</h2>
          <p className="manage-org__hint">
            Only a <strong>Name</strong> is required. Email &amp; password will be
            auto-generated and displayed once.
          </p>

          <form className="form form--gap-sm" onSubmit={handleAdd}>
            <div className="form-row">
              <div className="form-group form-group--gap-sm">
                <label className="form-label">Organization / Club Name *</label>
                <input
                  ref={nameInputRef}
                  className={`form-input form-input--sm ${formErrors.name ? 'form-input--error' : ''}`}
                  name="name"
                  placeholder="e.g. Coding Club"
                  value={form.name}
                  onChange={handleChange}
                  disabled={addLoading}
                />
                {formErrors.name && (
                  <span className="form-error form-error--sm">{formErrors.name}</span>
                )}
              </div>
              <div className="form-group form-group--gap-sm">
                <label className="form-label">Category (optional)</label>
                <input
                  className="form-input form-input--sm"
                  name="category"
                  placeholder="e.g. Technical, Cultural, Sports"
                  value={form.category}
                  onChange={handleChange}
                  disabled={addLoading}
                />
              </div>
            </div>

            <div className="form-group form-group--gap-sm">
              <label className="form-label">Description (optional)</label>
              <textarea
                className="form-input form-input--sm manage-org__textarea"
                name="description"
                placeholder="Brief description of the club or organizing body"
                value={form.description}
                onChange={handleChange}
                disabled={addLoading}
                rows={3}
              />
            </div>

            <button className="btn-admin" type="submit" disabled={addLoading}>
              {addLoading ? (
                <>
                  <span className="spinner" /> Creating…
                </>
              ) : (
                'Add Organizer'
              )}
            </button>
          </form>
        </div>

        {/* ── Organizers Table Card ────────────────────────────────── */}
        <div className="manage-org__card">
          <h2 className="manage-org__section-title">
             Existing Organizers
            <span className="manage-org__count">{organizers.length}</span>
          </h2>

          {listLoading ? (
            <p className="manage-org__empty">Loading organizers…</p>
          ) : organizers.length === 0 ? (
            <p className="manage-org__empty">
              No organizers created yet. Use the form above to add one.
            </p>
          ) : (
            <div className="manage-org__table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th style={{ textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {organizers.map((org) => (
                    <tr key={org._id} style={{ opacity: org.accountStatus === 'Disabled' ? 0.6 : 1 }}>
                      <td className="manage-org__name-cell">
                        {org.firstName || org.name}
                      </td>
                      <td>{org.email}</td>
                      <td>{org.category || '—'}</td>
                      <td>
                        {org.accountStatus === 'Disabled' ? (
                          <span style={{ color: '#e53e3e', fontWeight: 600, fontSize: 12 }}>Disabled</span>
                        ) : (
                          <span style={{ color: '#38a169', fontWeight: 600, fontSize: 12 }}>Active</span>
                        )}
                      </td>
                      <td>
                        {new Date(org.createdAt).toLocaleDateString('en-US', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="manage-org__actions">
                          <button
                            className="manage-org__reset-btn"
                            onClick={() => handleResetClick(org)}
                            title="Reset password"
                          >
                             Reset Password
                          </button>
                          <button
                            className="manage-org__remove-btn"
                            onClick={() => setDisableTarget(org)}
                            title={org.accountStatus === 'Disabled' ? 'Enable account' : 'Disable account'}
                            style={{ background: org.accountStatus === 'Disabled' ? '#c6f6d5' : '#fed7d7', color: org.accountStatus === 'Disabled' ? '#276749' : '#c53030' }}
                          >
                            {org.accountStatus === 'Disabled' ? 'Enable' : 'Disable'}
                          </button>
                          <button
                            className="manage-org__remove-btn"
                            onClick={() => setPermDeleteTarget(org)}
                            title="Permanently delete"
                            style={{ background: '#c53030', color: '#fff' }}
                          >
                            Delete Forever
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════
         CREDENTIAL MODAL  –  shown once after organizer creation
         ════════════════════════════════════════════════════════════ */}
      {credModal && (
        <div className="modal-overlay" onClick={() => setCredModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2 className="modal-box__title">
              {credModal.isReset ? 'Password Reset!' : 'Organizer Created!'}
            </h2>
            <p className="modal-box__warning">
               Copy these credentials now. The password will <strong>not</strong> be
              shown again.
            </p>

            <div className="modal-box__field">
              <span className="modal-box__label">Name</span>
              <span className="modal-box__value">{credModal.name}</span>
            </div>

            <div className="modal-box__field">
              <span className="modal-box__label">Email</span>
              <span className="modal-box__value">{credModal.email}</span>
              <button
                className="modal-box__copy"
                onClick={() => copyToClipboard(credModal.email)}
                title="Copy email"
              >
                
              </button>
            </div>

            <div className="modal-box__field">
              <span className="modal-box__label">Password</span>
              <code className="modal-box__value modal-box__value--mono">
                {credModal.password}
              </code>
              <button
                className="modal-box__copy"
                onClick={() => copyToClipboard(credModal.password)}
                title="Copy password"
              >
                
              </button>
            </div>

            <button
              className="btn-admin modal-box__close-btn"
              onClick={() => setCredModal(null)}
            >
              I've Saved the Credentials
            </button>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════
         RESET PASSWORD CONFIRMATION DIALOG
         ════════════════════════════════════════════════════════════ */}
      {resetTarget && (
        <div className="modal-overlay" onClick={() => !resetLoading && setResetTarget(null)}>
          <div className="modal-box modal-box--danger" onClick={(e) => e.stopPropagation()}>
            <h2 className="modal-box__title modal-box__title--danger">
               Confirm Password Reset
            </h2>
            <p className="modal-box__body">
              Are you sure you want to reset the password for{' '}
              <strong>{resetTarget.firstName || resetTarget.name}</strong>?
            </p>
            <p className="modal-box__body modal-box__body--sm">
              A new random password will be generated. The organizer's current password
              will stop working immediately. The new password will be shown <strong>once</strong>.
            </p>

            <div className="modal-box__actions">
              <button
                className="modal-box__cancel-btn"
                onClick={() => setResetTarget(null)}
                disabled={resetLoading}
              >
                Cancel
              </button>
              <button
                className="manage-org__reset-btn manage-org__reset-btn--confirm"
                onClick={confirmReset}
                disabled={resetLoading}
              >
                {resetLoading ? (
                  <>
                    <span className="spinner" /> Resetting…
                  </>
                ) : (
                  'Yes, Reset Password'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════
         DISABLE / ENABLE CONFIRMATION DIALOG
         ════════════════════════════════════════════════════════════ */}
      {disableTarget && (
        <div className="modal-overlay" onClick={() => !disableLoading && setDisableTarget(null)}>
          <div className="modal-box modal-box--danger" onClick={(e) => e.stopPropagation()}>
            <h2 className="modal-box__title modal-box__title--danger">
              {disableTarget.accountStatus === 'Disabled' ? 'Enable Account' : 'Disable Account'}
            </h2>
            <p className="modal-box__body">
              {disableTarget.accountStatus === 'Disabled'
                ? <>Re-enable <strong>{disableTarget.firstName || disableTarget.name}</strong>'s account? They will be able to log in again.</>
                : <>Disable <strong>{disableTarget.firstName || disableTarget.name}</strong>'s account? They will not be able to log in.</>}
            </p>
            <div className="modal-box__actions">
              <button className="modal-box__cancel-btn" onClick={() => setDisableTarget(null)} disabled={disableLoading}>Cancel</button>
              <button className="manage-org__remove-btn manage-org__remove-btn--confirm" onClick={confirmToggleDisable} disabled={disableLoading}>
                {disableLoading ? <><span className="spinner" /> Processing…</> : disableTarget.accountStatus === 'Disabled' ? 'Yes, Enable' : 'Yes, Disable'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════
         PERMANENT DELETE CONFIRMATION DIALOG
         ════════════════════════════════════════════════════════════ */}
      {permDeleteTarget && (
        <div className="modal-overlay" onClick={() => !permDeleteLoading && setPermDeleteTarget(null)}>
          <div className="modal-box modal-box--danger" onClick={(e) => e.stopPropagation()}>
            <h2 className="modal-box__title modal-box__title--danger">
              ⚠️ Permanently Delete Account
            </h2>
            <p className="modal-box__body">
              Are you sure you want to <strong>permanently delete</strong>{' '}
              <strong>{permDeleteTarget.firstName || permDeleteTarget.name}</strong>?
            </p>
            <p className="modal-box__body modal-box__body--sm">
              This will irreversibly delete the organizer account, <strong>all</strong> their events,
              registrations, and password reset requests. This action <strong>cannot</strong> be undone.
            </p>
            <div className="modal-box__actions">
              <button className="modal-box__cancel-btn" onClick={() => setPermDeleteTarget(null)} disabled={permDeleteLoading}>Cancel</button>
              <button className="manage-org__remove-btn manage-org__remove-btn--confirm" style={{ background: '#c53030' }} onClick={confirmPermDelete} disabled={permDeleteLoading}>
                {permDeleteLoading ? <><span className="spinner" /> Deleting…</> : 'Yes, Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageOrganizers;
