/**
 * Profile Page (Section 9.6)
 *
 * Displays the current user's information and allows:
 *   - Editing personal details (firstName, lastName, contactNumber, collegeName)
 *   - Changing password (currentPassword + newPassword)
 *   - Managing interests & followed organizers (participants only)
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { usersAPI } from '../services/api';
import '../styles/ProfilePage.css';

/* ================================================================
   CONSTANTS  (same set used on OnboardingPage)
   ================================================================ */

const PREDEFINED_INTERESTS = [
  'Competitive Programming',
  'Web Development',
  'AI / Machine Learning',
  'Cybersecurity',
  'Robotics',
  'Music',
  'Dance',
  'Drama',
  'Debate',
  'Photography',
  'Gaming',
  'Literature',
  'Art & Design',
  'Sports',
  'Finance & Trading',
  'Entrepreneurship',
];

/* ================================================================
   COMPONENT
   ================================================================ */

const ProfilePage = () => {
  const { user, updateUser } = useAuth();

  const isParticipant = user?.role === 'participant';

  /* ── Profile edit state ─────────────────────────────────────── */
  const [editMode, setEditMode] = useState(false);
  const [profileForm, setProfileForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    contactNumber: user?.contactNumber || user?.contact || '',
    collegeName: user?.collegeName || '',
  });
  const [profileSaving, setProfileSaving] = useState(false);

  /* ── Password change state ──────────────────────────────────── */
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordSaving, setPasswordSaving] = useState(false);

  /* ── editable state (participants only) ─────────────────────── */
  const [selectedInterests, setSelectedInterests] = useState(
    user?.interests || []
  );
  const [followedIds, setFollowedIds] = useState(
    (user?.followedOrganizers || []).map((o) =>
      typeof o === 'object' ? o._id : o
    )
  );
  const [organizers, setOrganizers] = useState([]);
  const [orgLoading, setOrgLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [alertMsg, setAlertMsg] = useState(null);

  /* ── fetch organizers list on mount (participants) ──────────── */
  useEffect(() => {
    if (isParticipant) fetchOrganizers();
  }, [isParticipant]);

  const fetchOrganizers = async () => {
    setOrgLoading(true);
    try {
      const res = await usersAPI.getOrganizers();
      if (res.data.success) setOrganizers(res.data.data);
    } catch (err) {
      console.error('Failed to fetch organizers:', err);
    } finally {
      setOrgLoading(false);
    }
  };

  /* ── toggle helpers ─────────────────────────────────────────── */

  const toggleInterest = (interest) => {
    setSelectedInterests((prev) =>
      prev.includes(interest) ? prev.filter((i) => i !== interest) : [...prev, interest]
    );
  };

  const toggleFollow = (orgId) => {
    setFollowedIds((prev) =>
      prev.includes(orgId) ? prev.filter((id) => id !== orgId) : [...prev, orgId]
    );
  };

  /* ── save profile edits ─────────────────────────────────────── */

  const handleProfileSave = async () => {
    setProfileSaving(true);
    setAlertMsg(null);
    try {
      const res = await usersAPI.updateProfile(profileForm);
      if (res.data.success) {
        updateUser(res.data.data);
        setAlertMsg({ type: 'success', message: 'Profile updated!' });
        setEditMode(false);
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update profile.';
      setAlertMsg({ type: 'error', message: msg });
    } finally {
      setProfileSaving(false);
    }
  };

  /* ── change password ────────────────────────────────────────── */

  const handlePasswordChange = async () => {
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setAlertMsg({ type: 'error', message: 'New passwords do not match.' });
      return;
    }
    if (passwordForm.newPassword.length < 6) {
      setAlertMsg({ type: 'error', message: 'New password must be at least 6 characters.' });
      return;
    }
    setPasswordSaving(true);
    setAlertMsg(null);
    try {
      await usersAPI.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setAlertMsg({ type: 'success', message: 'Password changed successfully!' });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to change password.';
      setAlertMsg({ type: 'error', message: msg });
    } finally {
      setPasswordSaving(false);
    }
  };

  /* ── save preferences ───────────────────────────────────────── */

  const handleSave = async () => {
    setSaving(true);
    setAlertMsg(null);
    try {
      const res = await usersAPI.updatePreferences({
        interests: selectedInterests,
        followedOrganizers: followedIds,
      });
      if (res.data.success) {
        updateUser(res.data.data);
        setAlertMsg({ type: 'success', message: 'Preferences saved!' });
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to save preferences.';
      setAlertMsg({ type: 'error', message: msg });
    } finally {
      setSaving(false);
    }
  };

  /* ── render ─────────────────────────────────────────────────── */

  if (!user) return null;

  return (
    <div className="profile">
      <div className="profile__content">
        <h1 className="profile__title">My Profile</h1>

        {alertMsg && (
          <div className={`alert alert--${alertMsg.type}`}>{alertMsg.message}</div>
        )}

        {/* ── Basic Info / Edit Form ────────────────────────────── */}
        <div className="profile__card">
          <div className="profile__card-header">
            <h2 className="profile__section-title"> Account Information</h2>
            {!editMode && (
              <button
                className="profile__edit-btn"
                onClick={() => setEditMode(true)}
                type="button"
              >
                 Edit
              </button>
            )}
          </div>

          {editMode ? (
            <div className="profile__edit-form">
              <div className="form-row">
                <div className="form-group form-group--gap-sm">
                  <label className="form-label">First Name</label>
                  <input
                    type="text"
                    className="form-input form-input--sm"
                    value={profileForm.firstName}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, firstName: e.target.value }))
                    }
                  />
                </div>
                <div className="form-group form-group--gap-sm">
                  <label className="form-label">Last Name</label>
                  <input
                    type="text"
                    className="form-input form-input--sm"
                    value={profileForm.lastName}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, lastName: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group form-group--gap-sm">
                  <label className="form-label">Contact Number</label>
                  <input
                    type="text"
                    className="form-input form-input--sm"
                    value={profileForm.contactNumber}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, contactNumber: e.target.value }))
                    }
                  />
                </div>
                <div className="form-group form-group--gap-sm">
                  <label className="form-label">College Name</label>
                  <input
                    type="text"
                    className="form-input form-input--sm"
                    value={profileForm.collegeName}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, collegeName: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="profile__edit-actions">
                <button
                  className="btn-primary"
                  onClick={handleProfileSave}
                  disabled={profileSaving}
                  type="button"
                >
                  {profileSaving ? 'Saving…' : 'Save Changes'}
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setEditMode(false);
                    setProfileForm({
                      firstName: user?.firstName || '',
                      lastName: user?.lastName || '',
                      contactNumber: user?.contactNumber || user?.contact || '',
                      collegeName: user?.collegeName || '',
                    });
                  }}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="profile__info-row">
                <span className="profile__info-label">Name</span>
                <span>{user.firstName || user.name}{user.lastName ? ` ${user.lastName}` : ''}</span>
              </div>
              <div className="profile__info-row">
                <span className="profile__info-label">Email</span>
                <span>{user.email}</span>
              </div>
              <div className="profile__info-row">
                <span className="profile__info-label">Role</span>
                <span className={`role-badge role-badge--${user.role}`}>
                  {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
                </span>
              </div>
              {(user.contactNumber || user.contact) && (
                <div className="profile__info-row">
                  <span className="profile__info-label">Contact</span>
                  <span>{user.contactNumber || user.contact}</span>
                </div>
              )}
              {user.collegeName && (
                <div className="profile__info-row">
                  <span className="profile__info-label">College</span>
                  <span>{user.collegeName}</span>
                </div>
              )}
              <div className="profile__info-row">
                <span className="profile__info-label">Member Since</span>
                <span>
                  {new Date(user.createdAt).toLocaleDateString('en-US', {
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
              </div>
            </>
          )}
        </div>

        {/* ── Change Password ─────────────────────────────────── */}
        <div className="profile__card">
          <h2 className="profile__section-title"> Change Password</h2>
          <div className="profile__password-form">
            <div className="form-group form-group--gap-sm">
              <label className="form-label">Current Password</label>
              <input
                type="password"
                className="form-input form-input--sm"
                placeholder="Enter current password"
                value={passwordForm.currentPassword}
                onChange={(e) =>
                  setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))
                }
              />
            </div>
            <div className="form-row">
              <div className="form-group form-group--gap-sm">
                <label className="form-label">New Password</label>
                <input
                  type="password"
                  className="form-input form-input--sm"
                  placeholder="Min 6 characters"
                  value={passwordForm.newPassword}
                  onChange={(e) =>
                    setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
                  }
                />
              </div>
              <div className="form-group form-group--gap-sm">
                <label className="form-label">Confirm New Password</label>
                <input
                  type="password"
                  className="form-input form-input--sm"
                  placeholder="Re-enter new password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                />
              </div>
            </div>
            <button
              className="btn-primary"
              onClick={handlePasswordChange}
              disabled={
                passwordSaving ||
                !passwordForm.currentPassword ||
                !passwordForm.newPassword
              }
              type="button"
            >
              {passwordSaving ? 'Changing…' : 'Change Password'}
            </button>
          </div>
        </div>

        {/* ── Preferences (participants only) ─────────────────── */}
        {isParticipant && (
          <>
            {/* Interests */}
            <div className="profile__card">
              <h2 className="profile__section-title"> My Interests</h2>
              <div className="tag-grid">
                {PREDEFINED_INTERESTS.map((interest) => (
                  <button
                    key={interest}
                    className={`tag-btn ${selectedInterests.includes(interest) ? 'tag-btn--selected' : ''}`}
                    onClick={() => toggleInterest(interest)}
                    type="button"
                  >
                    {selectedInterests.includes(interest) ? ' ' : ''}{interest}
                  </button>
                ))}
              </div>
            </div>

            {/* Followed Organizers */}
            <div className="profile__card">
              <h2 className="profile__section-title"> Followed Organizers</h2>
              {orgLoading ? (
                <p className="empty-text">Loading organizers…</p>
              ) : organizers.length === 0 ? (
                <p className="empty-text">No organizers available yet.</p>
              ) : (
                <div className="org-grid">
                  {organizers.map((org) => (
                    <div
                      key={org._id}
                      className={`org-card ${followedIds.includes(org._id) ? 'org-card--followed' : ''}`}
                    >
                      <div className="org-avatar">
                        {(org.firstName || org.name || '?').charAt(0).toUpperCase()}
                      </div>
                      <h3 className="org-name">{org.firstName || org.name}</h3>
                      {org.category && <p className="org-category">{org.category}</p>}
                      <p className="org-email">{org.email}</p>
                      <button
                        className={`follow-btn ${followedIds.includes(org._id) ? 'follow-btn--followed' : ''}`}
                        onClick={() => toggleFollow(org._id)}
                        type="button"
                      >
                        {followedIds.includes(org._id) ? 'Unfollow' : 'Follow'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Save Button */}
            <button className="profile__save-btn" onClick={handleSave} disabled={saving}>
              {saving ? <><span className="spinner" /> Saving…</> : 'Save Preferences'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default ProfilePage;
