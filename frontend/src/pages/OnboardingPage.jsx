/**
 * Onboarding Page
 *
 * Two-step flow for new Participants:
 *   Step 1 – Select areas of interest (toggle tags)
 *   Step 2 – Follow organizers (cards with Follow/Unfollow)
 *
 * Access: participant role only.
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usersAPI } from '../services/api';
import '../styles/OnboardingPage.css';

/* ================================================================
   CONSTANTS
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

const OnboardingPage = () => {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();

  const [step, setStep] = useState(1);
  const [selectedInterests, setSelectedInterests] = useState([]);
  const [followedIds, setFollowedIds] = useState([]);
  const [organizers, setOrganizers] = useState([]);
  const [orgLoading, setOrgLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [alert, setAlert] = useState(null);

  useEffect(() => {
    if (step === 2) fetchOrganizers();
  }, [step]);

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

  const handleSave = async () => {
    setSaving(true);
    setAlert(null);
    try {
      const res = await usersAPI.updatePreferences({
        interests: selectedInterests,
        followedOrganizers: followedIds,
      });
      if (res.data.success) {
        updateUser(res.data.data);
        navigate('/events');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to save preferences. Try again.';
      setAlert({ type: 'error', message: msg });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="onboarding">
      <div className="onboarding__content">
        <h1 className="onboarding__page-title">Welcome, {user?.firstName || user?.name}! </h1>
        <p className="onboarding__page-subtitle">
          Let's personalise your experience. You can always update these later.
        </p>

        {/* Step Indicator */}
        <div className="step-indicator">
          <div
            className={`step-dot ${step === 1 ? 'step-dot--active' : ''} ${step > 1 ? 'step-dot--completed' : ''}`}
            onClick={() => step > 1 && setStep(1)}
          >
            1
          </div>
          <div className={`step-line ${step > 1 ? 'step-line--completed' : ''}`} />
          <div className={`step-dot ${step === 2 ? 'step-dot--active' : ''}`}>
            2
          </div>
        </div>

        {alert && <div className={`alert alert--${alert.type}`}>{alert.message}</div>}

        {/* STEP 1: Interests */}
        {step === 1 && (
          <div className="onboarding__card">
            <h2 className="onboarding__section-title"> Areas of Interest</h2>
            <p className="onboarding__section-subtitle">
              Select the topics you care about.{' '}
              <span className="onboarding__selected-count">{selectedInterests.length} selected</span>
            </p>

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

            <div className="button-row">
              <button className="btn-ghost" onClick={() => navigate('/events')}>
                Skip for now →
              </button>
              <button className="btn-primary btn-primary--lg" onClick={() => setStep(2)}>
                Next: Follow Clubs →
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Follow Organizers */}
        {step === 2 && (
          <div className="onboarding__card">
            <h2 className="onboarding__section-title"> Follow Clubs &amp; Organizers</h2>
            <p className="onboarding__section-subtitle">
              Follow organizers to get notified about their events.{' '}
              <span className="onboarding__selected-count">{followedIds.length} following</span>
            </p>

            {orgLoading ? (
              <p className="empty-text">Loading organizers…</p>
            ) : organizers.length === 0 ? (
              <p className="empty-text">No organizers registered yet. The admin can create them.</p>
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

            <div className="button-row">
              <button className="btn-secondary" onClick={() => setStep(1)}>
                ← Back
              </button>
              <div className="button-row__right">
                <button className="btn-ghost" onClick={() => navigate('/events')}>
                  Skip
                </button>
                <button className="btn-primary btn-primary--lg" onClick={handleSave} disabled={saving}>
                  {saving ? <><span className="spinner" /> Saving…</> : 'Save & Continue'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OnboardingPage;
