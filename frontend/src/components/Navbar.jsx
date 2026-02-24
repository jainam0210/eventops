/**
 * Navbar Component
 *
 * Responsive navigation bar with role-based links.
 * - Participant: Dashboard, Browse Events, Clubs, Profile, Logout
 * - Organizer:   Dashboard, Create Event, Profile, Logout
 * - Admin:       Admin Panel, Profile, Logout
 * - Guest:       Login, Register
 */

import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { notificationsAPI } from '../services/api';
import '../styles/Navbar.css';

const Navbar = () => {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Fetch unread notification count whenever route changes (participant only)
  useEffect(() => {
    if (!isAuthenticated || user?.role !== 'participant') return;
    let cancelled = false;
    notificationsAPI.getAll(true)
      .then((res) => {
        if (!cancelled && res.data?.success) {
          setUnreadCount(res.data.unreadCount ?? 0);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated, user?.role, location.pathname]);

  const handleLogout = () => {
    logout();
    window.location.href = '/login';
  };

  const toggleMenu = () => setMenuOpen((prev) => !prev);
  const closeMenu = () => setMenuOpen(false);

  const isActive = (path) => location.pathname === path;

  return (
    <nav className="navbar">
      <div className="navbar__container">
        <Link to="/" className="navbar__logo" onClick={closeMenu}>
           Felicity
        </Link>

        {/* Hamburger (mobile) */}
        <button
          className={`navbar__hamburger ${menuOpen ? 'navbar__hamburger--open' : ''}`}
          onClick={toggleMenu}
          aria-label="Toggle navigation"
          type="button"
        >
          <span />
          <span />
          <span />
        </button>

        {/* Links */}
        <div className={`navbar__menu ${menuOpen ? 'navbar__menu--open' : ''}`}>
          {isAuthenticated ? (
            <>
              {/* ── Participant Links ──────────────────────────── */}
              {user?.role === 'participant' && (
                <>
                  <Link
                    to="/my-events"
                    className={`navbar__link ${isActive('/my-events') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                     Dashboard
                  </Link>
                  <Link
                    to="/events"
                    className={`navbar__link ${isActive('/events') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                     Browse Events
                  </Link>
                  <Link
                    to="/clubs"
                    className={`navbar__link ${isActive('/clubs') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                     Clubs
                  </Link>
                  <Link
                    to="/notifications"
                    className={`navbar__link navbar__notif-link ${isActive('/notifications') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                    🔔
                    {unreadCount > 0 && (
                      <span className="navbar__notif-badge">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </Link>
                </>
              )}

              {/* ── Organizer Links ────────────────────────────── */}
              {user?.role === 'organizer' && (
                <>
                  <Link
                    to="/organizer"
                    className={`navbar__link ${isActive('/organizer') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                     Dashboard
                  </Link>
                  <Link
                    to="/organizer/create-event"
                    className={`navbar__link ${isActive('/organizer/create-event') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                     Create Event
                  </Link>
                  <Link
                    to="/organizer/ongoing"
                    className={`navbar__link ${isActive('/organizer/ongoing') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                     Ongoing Events
                  </Link>
                </>
              )}

              {/* ── Admin Links ────────────────────────────────── */}
              {user?.role === 'admin' && (
                <>
                  <Link
                    to="/admin"
                    className={`navbar__link ${isActive('/admin') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                     Dashboard
                  </Link>
                  <Link
                    to="/admin/organizers"
                    className={`navbar__link ${isActive('/admin/organizers') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                     Manage Clubs
                  </Link>
                  <Link
                    to="/admin/password-resets"
                    className={`navbar__link ${isActive('/admin/password-resets') ? 'navbar__link--active' : ''}`}
                    onClick={closeMenu}
                  >
                     Password Resets
                  </Link>
                </>
              )}

              {/* ── Common Auth Links ─────────────────────────── */}
              <Link
                to={user?.role === 'organizer' ? '/organizer/profile' : '/profile'}
                className={`navbar__link ${
                  isActive('/profile') || isActive('/organizer/profile')
                    ? 'navbar__link--active'
                    : ''
                }`}
                onClick={closeMenu}
              >
                 Profile
              </Link>

              <div className="navbar__user-section">
                <span className="navbar__user-chip">
                  {user?.firstName || user?.name}
                </span>
                <button
                  className="navbar__logout-btn"
                  onClick={() => { handleLogout(); closeMenu(); }}
                  type="button"
                >
                  Logout
                </button>
              </div>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className={`navbar__link ${isActive('/login') ? 'navbar__link--active' : ''}`}
                onClick={closeMenu}
              >
                Login
              </Link>
              <Link
                to="/register"
                className={`navbar__link navbar__link--register ${isActive('/register') ? 'navbar__link--active' : ''}`}
                onClick={closeMenu}
              >
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
