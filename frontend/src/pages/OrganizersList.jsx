/**
 * OrganizersList Page (Section 9.8 — Clubs List)
 *
 * Displays all organizer (club) accounts with:
 *   - Avatar, Name, Category, Email
 *   - "Follow" / "Unfollow" toggle
 *   - Click to view organizer's events (OrganizerDetail)
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usersAPI } from '../services/api';
import '../styles/OrganizersList.css';

const OrganizersList = () => {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();

  const [organizers, setOrganizers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [followedIds, setFollowedIds] = useState(
    (user?.followedOrganizers || []).map((o) =>
      typeof o === 'object' ? o._id : o
    )
  );
  const [saving, setSaving] = useState(false);

  /* ── Fetch organizers ──────────────────────────────────────────── */
  useEffect(() => {
    const fetchOrganizers = async () => {
      try {
        const res = await usersAPI.getOrganizers();
        if (res.data.success) setOrganizers(res.data.data);
      } catch (err) {
        console.error('Failed to fetch organizers:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrganizers();
  }, []);

  /* ── Toggle follow and save ────────────────────────────────────── */
  const handleToggleFollow = async (orgId) => {
    const newFollowed = followedIds.includes(orgId)
      ? followedIds.filter((id) => id !== orgId)
      : [...followedIds, orgId];

    setFollowedIds(newFollowed);
    setSaving(true);
    try {
      const res = await usersAPI.updatePreferences({ followedOrganizers: newFollowed });
      if (res.data.success) {
        updateUser(res.data.data);
      }
    } catch (err) {
      // Revert on error
      setFollowedIds(followedIds);
      console.error('Failed to update follow:', err);
    } finally {
      setSaving(false);
    }
  };

  /* ── Render ────────────────────────────────────────────────────── */
  return (
    <div className="clubs">
      <div className="clubs__container">
        <div className="clubs__header">
          <h1 className="clubs__title"> Clubs & Organizers</h1>
          <p className="clubs__subtitle">
            Discover clubs and follow your favorites to stay updated on their events.
          </p>
        </div>

        {loading ? (
          <div className="clubs__loader">
            <div className="spinner" /> Loading clubs…
          </div>
        ) : organizers.length === 0 ? (
          <div className="clubs__empty">
            <p className="clubs__empty-text">No organizers registered yet.</p>
          </div>
        ) : (
          <div className="clubs__grid">
            {organizers.map((org) => (
              <div key={org._id} className="club-card">
                <div
                  className="club-card__body"
                  onClick={() => navigate(`/clubs/${org._id}`)}
                >
                  <div className="club-card__avatar">
                    {(org.firstName || '?').charAt(0).toUpperCase()}
                  </div>
                  <h3 className="club-card__name">
                    {org.firstName || ''}{org.lastName ? ` ${org.lastName}` : ''}
                  </h3>
                  {org.category && (
                    <p className="club-card__category">{org.category}</p>
                  )}
                  {org.description && (
                    <p className="club-card__description">
                      {org.description.length > 80
                        ? org.description.slice(0, 80) + '…'
                        : org.description}
                    </p>
                  )}
                  <p className="club-card__email">{org.email}</p>
                </div>

                {user?.role === 'participant' && (
                  <button
                    className={`club-card__follow-btn ${followedIds.includes(org._id) ? 'club-card__follow-btn--following' : ''}`}
                    onClick={(e) => { e.stopPropagation(); handleToggleFollow(org._id); }}
                    disabled={saving}
                    type="button"
                  >
                    {followedIds.includes(org._id) ? 'Following' : '+ Follow'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default OrganizersList;
