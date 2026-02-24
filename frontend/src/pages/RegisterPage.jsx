/**
 * Register Page
 *
 * Registration is open to both IIIT-H students and external participants.
 * Users choose their participant type first:
 *   - IIIT-H → email must end with @iiit.ac.in
 *   - Non-IIIT-H → any valid email, college name required
 *
 * Role is always hardcoded to "participant".
 */

import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../services/api';
import '../styles/RegisterPage.css';

/* ================================================================
   CONSTANTS
   ================================================================ */

const IIIT_EMAIL_REGEX = /@(.+\.)?iiit\.ac\.in$/i;

/* ================================================================
   COMPONENT
   ================================================================ */

const RegisterPage = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [participantType, setParticipantType] = useState('IIIT User');
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    contactNumber: '',
    collegeName: '',
  });

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);

  /* ---- handlers ------------------------------------------------ */

  const handleTypeChange = (type) => {
    setParticipantType(type);
    // Clear email error when switching type
    if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
    setAlert(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    setAlert(null);
  };

  const validate = () => {
    const errs = {};

    // First Name
    if (!formData.firstName.trim()) errs.firstName = 'First name is required';
    else if (formData.firstName.trim().length < 2) errs.firstName = 'Min 2 characters';

    // Email
    if (!formData.email) {
      errs.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      errs.email = 'Invalid email format';
    } else if (participantType === 'IIIT User' && !IIIT_EMAIL_REGEX.test(formData.email)) {
      errs.email = 'IIIT-H students must use their @iiit.ac.in email address';
    }

    // Password
    if (!formData.password) errs.password = 'Password is required';
    else if (formData.password.length < 6) errs.password = 'Min 6 characters';

    // Confirm
    if (!formData.confirmPassword) errs.confirmPassword = 'Please confirm your password';
    else if (formData.password !== formData.confirmPassword)
      errs.confirmPassword = 'Passwords do not match';

    // Contact (optional)
    if (formData.contactNumber && !/^[0-9]{10}$/.test(formData.contactNumber))
      errs.contactNumber = 'Must be exactly 10 digits';

    // College name required for external participants
    if (participantType === 'External' && !formData.collegeName.trim())
      errs.collegeName = 'College / Institution name is required for external participants';

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAlert(null);
    if (!validate()) return;

    setLoading(true);
    try {
      const payload = {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.toLowerCase(),
        password: formData.password,
        participantType,
      };
      if (formData.contactNumber) payload.contactNumber = formData.contactNumber;
      if (formData.collegeName.trim()) payload.collegeName = formData.collegeName.trim();

      const res = await authAPI.register(payload);

      if (res.data.success) {
        const { token, data: userData } = res.data;
        login(token, userData);

        setAlert({
          type: 'success',
          message: 'Registration successful! Setting up your profile…',
        });

        setTimeout(() => navigate('/onboarding'), 1200);
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        (err.request
          ? 'Cannot connect to server. Is the backend running?'
          : 'Registration failed. Please try again.');
      setAlert({ type: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  };

  /* ---- render -------------------------------------------------- */

  const isIIIT = participantType === 'IIIT User';

  return (
    <div className="register-page">
      <div className="register-card">
        <h1 className="register-card__title">Participant Registration</h1>
        <p className="register-card__subtitle">Create your participant account</p>
        <div className="register-card__role-badge">
          <span>
            {isIIIT ? 'IIIT-H Student' : '�� External Participant'}
          </span>
        </div>

        {alert && (
          <div className={`alert alert--${alert.type}`}>{alert.message}</div>
        )}

        <form className="form form--gap-sm" onSubmit={handleSubmit}>
          {/* ── Participant Type Toggle ──────────────────────────── */}
          <div className="form-group">
            <label className="form-label">I am a *</label>
            <div className="participant-type-toggle">
              <button
                type="button"
                className={`participant-type-toggle__btn ${isIIIT ? 'participant-type-toggle__btn--active' : ''}`}
                onClick={() => handleTypeChange('IIIT User')}
              >
                 IIIT-H Student
              </button>
              <button
                type="button"
                className={`participant-type-toggle__btn ${!isIIIT ? 'participant-type-toggle__btn--active' : ''}`}
                onClick={() => handleTypeChange('External')}
              >
                 Non-IIIT-H
              </button>
            </div>
          </div>

          {/* ── First Name ──────────────────────────────────────── */}
          <div className="form-group">
            <label className="form-label" htmlFor="firstName">First Name *</label>
            <input
              className={`form-input ${errors.firstName ? 'form-input--error' : ''}`}
              id="firstName"
              name="firstName"
              placeholder="John"
              value={formData.firstName}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.firstName && <span className="form-error">{errors.firstName}</span>}
          </div>

          {/* ── Last Name ───────────────────────────────────────── */}
          <div className="form-group">
            <label className="form-label" htmlFor="lastName">Last Name</label>
            <input
              className="form-input"
              id="lastName"
              name="lastName"
              placeholder="Doe"
              value={formData.lastName}
              onChange={handleChange}
              disabled={loading}
            />
          </div>

          {/* ── Email ───────────────────────────────────────────── */}
          <div className="form-group">
            <label className="form-label" htmlFor="email">
              {isIIIT ? 'IIIT Email Address *' : 'Email Address *'}
            </label>
            <input
              className={`form-input ${errors.email ? 'form-input--error' : ''}`}
              type="email"
              id="email"
              name="email"
              placeholder={isIIIT ? 'yourname@iiit.ac.in' : 'yourname@example.com'}
              value={formData.email}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.email && <span className="form-error">{errors.email}</span>}
            {!errors.email && isIIIT && (
              <div className="form-info-box">
                ℹ Only <strong>@iiit.ac.in</strong> emails are accepted
                (e.g. you@students.iiit.ac.in).
              </div>
            )}
            {!errors.email && !isIIIT && (
              <div className="form-info-box">
                ℹ Any valid email address is accepted for external participants.
              </div>
            )}
          </div>

          {/* ── College Name (External only) ────────────────────── */}
          {!isIIIT && (
            <div className="form-group">
              <label className="form-label" htmlFor="collegeName">College / Institution *</label>
              <input
                className={`form-input ${errors.collegeName ? 'form-input--error' : ''}`}
                id="collegeName"
                name="collegeName"
                placeholder="e.g. IIT Hyderabad"
                value={formData.collegeName}
                onChange={handleChange}
                disabled={loading}
              />
              {errors.collegeName && <span className="form-error">{errors.collegeName}</span>}
            </div>
          )}

          {/* ── Password ────────────────────────────────────────── */}
          <div className="form-group">
            <label className="form-label" htmlFor="password">Password *</label>
            <input
              className={`form-input ${errors.password ? 'form-input--error' : ''}`}
              type="password"
              id="password"
              name="password"
              placeholder="At least 6 characters"
              value={formData.password}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.password && <span className="form-error">{errors.password}</span>}
          </div>

          {/* ── Confirm Password ────────────────────────────────── */}
          <div className="form-group">
            <label className="form-label" htmlFor="confirmPassword">Confirm Password *</label>
            <input
              className={`form-input ${errors.confirmPassword ? 'form-input--error' : ''}`}
              type="password"
              id="confirmPassword"
              name="confirmPassword"
              placeholder="Re-enter your password"
              value={formData.confirmPassword}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.confirmPassword && <span className="form-error">{errors.confirmPassword}</span>}
          </div>

          {/* ── Contact ─────────────────────────────────────────── */}
          <div className="form-group">
            <label className="form-label" htmlFor="contactNumber">Contact Number (optional)</label>
            <input
              className={`form-input ${errors.contactNumber ? 'form-input--error' : ''}`}
              type="tel"
              id="contactNumber"
              name="contactNumber"
              placeholder="9876543210"
              value={formData.contactNumber}
              onChange={handleChange}
              disabled={loading}
              maxLength="10"
            />
            {errors.contactNumber && <span className="form-error">{errors.contactNumber}</span>}
          </div>

          <button className="btn-primary" type="submit" disabled={loading}>
            {loading ? <><span className="spinner" /> Creating Account…</> : 'Register'}
          </button>
        </form>

        <p className="register-card__link-text">
          Already have an account? <Link to="/login">Login here</Link>
        </p>
      </div>
    </div>
  );
};

export default RegisterPage;
