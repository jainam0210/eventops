/**
 * Admin Dashboard
 *
 * Only accessible by users with role "admin".
 * Shows admin profile overview and quick stats.
 * Organizer management is handled in ManageOrganizers page.
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { adminAPI } from '../services/api';
import '../styles/AdminDashboard.css';

const AdminDashboard = () => {
  const { user } = useAuth();

  /* ---- Organizers count ---------------------------------------- */
  const [organizerCount, setOrganizerCount] = useState(0);

  useEffect(() => {
    const fetchCount = async () => {
      try {
        const res = await adminAPI.listOrganizers();
        if (res.data.success) setOrganizerCount(res.data.data.length);
      } catch (err) {
        console.error('Failed to fetch organizers:', err);
      }
    };
    fetchCount();
  }, []);

  return (
    <div className="admin">
      <div className="admin__content">
        {/* Profile Card */}
        <div className="admin__card">
          <h1 className="admin__page-title"> Admin Dashboard</h1>
          <p className="admin__page-subtitle">Welcome, {user?.firstName || user?.name}. You have full system access.</p>

          <div className="info-grid info-grid--sm">
            <div className="info-card info-card--accent-red">
              <div className="info-card__label info-card__label--sm">Email</div>
              <div className="info-card__value info-card__value--sm">{user?.email}</div>
            </div>
            <div className="info-card info-card--accent-red">
              <div className="info-card__label info-card__label--sm">Role</div>
              <div className="info-card__value info-card__value--sm">System Admin</div>
            </div>
            <div className="info-card info-card--accent-red">
              <div className="info-card__label info-card__label--sm">Total Organizers</div>
              <div className="info-card__value info-card__value--sm">{organizerCount}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
