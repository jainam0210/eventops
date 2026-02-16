/**
 * Register Page
 *
 * This page is EXCLUSIVELY for Participants (IIIT students).
 *  - There is NO role dropdown.
 *  - The role is hardcoded to "participant".
 *  - Email MUST match /@(.+\.)?iiit\.ac\.in$/i
 *
 * Organizers & Admins CANNOT register here.
 * Organizer accounts are created by the Admin via the Admin Dashboard.
 *
 * Styled-components only — NO CSS files.
 */

import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../services/api';

/* ================================================================
   CONSTANTS
   ================================================================ */

const IIIT_EMAIL_REGEX = /@(.+\.)?iiit\.ac\.in$/i;

/* ================================================================
   STYLED COMPONENTS
   ================================================================ */

const PageContainer = styled.div`
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 40px 20px;
`;

const RegisterCard = styled.div`
  background: white;
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  padding: 48px;
  width: 100%;
  max-width: 500px;
  animation: slideUp 0.5s ease-out;

  @keyframes slideUp {
    from { opacity: 0; transform: translateY(30px); }
    to   { opacity: 1; transform: translateY(0); }
  }
`;

const Title = styled.h1`
  font-size: 32px;
  font-weight: 700;
  color: #1a202c;
  margin-bottom: 8px;
  text-align: center;
`;

const Subtitle = styled.p`
  font-size: 16px;
  color: #718096;
  text-align: center;
  margin-bottom: 8px;
`;

const RoleBadge = styled.div`
  text-align: center;
  margin-bottom: 28px;

  span {
    display: inline-block;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 6px 18px;
    border-radius: 20px;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.5px;
  }
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Label = styled.label`
  font-size: 14px;
  font-weight: 600;
  color: #2d3748;
`;

const Input = styled.input`
  padding: 12px 16px;
  font-size: 16px;
  border: 2px solid ${(p) => (p.$error ? '#fc8181' : '#e2e8f0')};
  border-radius: 8px;
  transition: all 0.2s;
  outline: none;

  &:focus {
    border-color: ${(p) => (p.$error ? '#fc8181' : '#667eea')};
    box-shadow: 0 0 0 3px
      ${(p) => (p.$error ? 'rgba(252,129,129,0.1)' : 'rgba(102,126,234,0.1)')};
  }
  &::placeholder { color: #a0aec0; }
  &:disabled { background-color: #f7fafc; cursor: not-allowed; }
`;

const ErrorMessage = styled.span`
  font-size: 14px;
  color: #e53e3e;
  display: flex;
  align-items: center;
  gap: 4px;
  &::before { content: '⚠️'; }
`;

const InfoBox = styled.div`
  font-size: 13px;
  color: #2b6cb0;
  background: #ebf8ff;
  padding: 10px 14px;
  border-radius: 8px;
  border-left: 3px solid #3182ce;
  line-height: 1.5;
`;

const Button = styled.button`
  padding: 14px 24px;
  font-size: 16px;
  font-weight: 600;
  color: white;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border: none;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.3s;
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
  margin-top: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;

  &:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 6px 20px rgba(102, 126, 234, 0.6);
  }
  &:active:not(:disabled) { transform: translateY(0); }
  &:disabled {
    background: #cbd5e0;
    cursor: not-allowed;
    box-shadow: none;
  }
`;

const AlertBox = styled.div`
  padding: 12px 16px;
  border-radius: 8px;
  background-color: ${(p) => (p.$type === 'error' ? '#fff5f5' : '#f0fff4')};
  border-left: 4px solid ${(p) => (p.$type === 'error' ? '#fc8181' : '#68d391')};
  color: ${(p) => (p.$type === 'error' ? '#c53030' : '#2f855a')};
  font-size: 14px;
  margin-bottom: 16px;
`;

const LinkText = styled.p`
  text-align: center;
  margin-top: 24px;
  font-size: 14px;
  color: #718096;

  a {
    color: #667eea;
    font-weight: 600;
    text-decoration: none;
    &:hover { color: #764ba2; text-decoration: underline; }
  }
`;

const Spinner = styled.div`
  width: 16px;
  height: 16px;
  border: 3px solid rgba(255, 255, 255, 0.3);
  border-radius: 50%;
  border-top-color: white;
  animation: spin 0.8s linear infinite;
  @keyframes spin { to { transform: rotate(360deg); } }
`;

/* ================================================================
   COMPONENT
   ================================================================ */

const RegisterPage = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    contact: '',
  });

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);

  /* ---- handlers ------------------------------------------------ */

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    setAlert(null);
  };

  const validate = () => {
    const errs = {};

    // Name
    if (!formData.name.trim()) errs.name = 'Name is required';
    else if (formData.name.trim().length < 2) errs.name = 'Min 2 characters';

    // Email — IIIT check is mandatory
    if (!formData.email) {
      errs.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      errs.email = 'Invalid email format';
    } else if (!IIIT_EMAIL_REGEX.test(formData.email)) {
      errs.email = 'You must use your @iiit.ac.in email address';
    }

    // Password
    if (!formData.password) errs.password = 'Password is required';
    else if (formData.password.length < 6) errs.password = 'Min 6 characters';

    // Confirm
    if (!formData.confirmPassword) errs.confirmPassword = 'Please confirm your password';
    else if (formData.password !== formData.confirmPassword)
      errs.confirmPassword = 'Passwords do not match';

    // Contact (optional)
    if (formData.contact && !/^[0-9]{10}$/.test(formData.contact))
      errs.contact = 'Must be exactly 10 digits';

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
        name: formData.name.trim(),
        email: formData.email.toLowerCase(),
        password: formData.password,
      };
      if (formData.contact) payload.contact = formData.contact;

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

  return (
    <PageContainer>
      <RegisterCard>
        <Title>Student Registration</Title>
        <Subtitle>Create your participant account</Subtitle>
        <RoleBadge>
          <span>🎓 IIIT Student (Participant)</span>
        </RoleBadge>

        {alert && <AlertBox $type={alert.type}>{alert.message}</AlertBox>}

        <Form onSubmit={handleSubmit}>
          {/* Name */}
          <FormGroup>
            <Label htmlFor="name">Full Name *</Label>
            <Input
              id="name"
              name="name"
              placeholder="John Doe"
              value={formData.name}
              onChange={handleChange}
              $error={!!errors.name}
              disabled={loading}
            />
            {errors.name && <ErrorMessage>{errors.name}</ErrorMessage>}
          </FormGroup>

          {/* Email */}
          <FormGroup>
            <Label htmlFor="email">IIIT Email Address *</Label>
            <Input
              type="email"
              id="email"
              name="email"
              placeholder="yourname@iiit.ac.in"
              value={formData.email}
              onChange={handleChange}
              $error={!!errors.email}
              disabled={loading}
            />
            {errors.email && <ErrorMessage>{errors.email}</ErrorMessage>}
            {!errors.email && (
              <InfoBox>
                ℹ️ Only <strong>@iiit.ac.in</strong> emails are accepted
                (e.g. you@students.iiit.ac.in).
              </InfoBox>
            )}
          </FormGroup>

          {/* Password */}
          <FormGroup>
            <Label htmlFor="password">Password *</Label>
            <Input
              type="password"
              id="password"
              name="password"
              placeholder="At least 6 characters"
              value={formData.password}
              onChange={handleChange}
              $error={!!errors.password}
              disabled={loading}
            />
            {errors.password && <ErrorMessage>{errors.password}</ErrorMessage>}
          </FormGroup>

          {/* Confirm Password */}
          <FormGroup>
            <Label htmlFor="confirmPassword">Confirm Password *</Label>
            <Input
              type="password"
              id="confirmPassword"
              name="confirmPassword"
              placeholder="Re-enter your password"
              value={formData.confirmPassword}
              onChange={handleChange}
              $error={!!errors.confirmPassword}
              disabled={loading}
            />
            {errors.confirmPassword && (
              <ErrorMessage>{errors.confirmPassword}</ErrorMessage>
            )}
          </FormGroup>

          {/* Contact */}
          <FormGroup>
            <Label htmlFor="contact">Contact Number (optional)</Label>
            <Input
              type="tel"
              id="contact"
              name="contact"
              placeholder="9876543210"
              value={formData.contact}
              onChange={handleChange}
              $error={!!errors.contact}
              disabled={loading}
              maxLength="10"
            />
            {errors.contact && <ErrorMessage>{errors.contact}</ErrorMessage>}
          </FormGroup>

          <Button type="submit" disabled={loading}>
            {loading ? <><Spinner /> Creating Account…</> : 'Register'}
          </Button>
        </Form>

        <LinkText>
          Already have an account? <Link to="/login">Login here</Link>
        </LinkText>
      </RegisterCard>
    </PageContainer>
  );
};

export default RegisterPage;
