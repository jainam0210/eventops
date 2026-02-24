/**
 * Login Page
 *
 * Used by ALL roles: Participant, Organizer, Admin.
 * Form: Email + Password only — no role selection.
 * After login the user is redirected based on their role.
 */

import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../services/api';
import '../styles/LoginPage.css';

/* ================================================================
   HELPERS
   ================================================================ */

const getRedirectPath = (role) => {
  switch (role) {
    case 'admin':       return '/admin';
    case 'organizer':   return '/organizer';
    case 'participant': return '/events';
    default:            return '/events';
  }
};

/* ================================================================
   COMPONENT
   ================================================================ */

const LoginPage = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [formData, setFormData] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    setAlert(null);
  };

  const validate = () => {
    const errs = {};
    if (!formData.email) errs.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(formData.email)) errs.email = 'Email is invalid';
    if (!formData.password) errs.password = 'Password is required';
    else if (formData.password.length < 6) errs.password = 'Min 6 characters';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAlert(null);
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await authAPI.login({
        email: formData.email,
        password: formData.password,
      });

      if (res.data.success) {
        const { token, data: userData } = res.data;
        login(token, userData);
        setAlert({ type: 'success', message: 'Login successful! Redirecting…' });
        setTimeout(() => navigate(getRedirectPath(userData.role)), 800);
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        (err.request
          ? 'Cannot connect to server. Is the backend running?'
          : 'Login failed. Please try again.');
      setAlert({ type: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-card__title">Welcome Back</h1>
        <p className="login-card__subtitle">Sign in to your account</p>

        {alert && (
          <div className={`alert alert--${alert.type}`}>{alert.message}</div>
        )}

        <form className="form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="email">Email Address</label>
            <input
              className={`form-input ${errors.email ? 'form-input--error' : ''}`}
              type="email"
              id="email"
              name="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.email && <span className="form-error">{errors.email}</span>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password">Password</label>
            <input
              className={`form-input ${errors.password ? 'form-input--error' : ''}`}
              type="password"
              id="password"
              name="password"
              placeholder="Enter your password"
              value={formData.password}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.password && <span className="form-error">{errors.password}</span>}
          </div>

          <button className="btn-primary" type="submit" disabled={loading}>
            {loading ? <><span className="spinner" /> Logging in…</> : 'Login'}
          </button>
        </form>

        <p className="login-card__link-text">
          New here? <Link to="/register">Register here</Link>
        </p>

        <p className="login-card__role-hint">
          Admins &amp; Organizers also log in here.
          <br />
          Organizer accounts are created by the Admin.
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
