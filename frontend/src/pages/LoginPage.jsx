/**
 * Login Page
 *
 * Used by ALL roles: Participant, Organizer, Admin.
 * Form: Email + Password only — no role selection.
 * After login the user is redirected based on their role:
 *   participant → /events
 *   organizer   → /organizer
 *   admin       → /admin
 *
 * Styled-components only — NO CSS files.
 */

import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../services/api';

/* ================================================================
   STYLED COMPONENTS
   ================================================================ */

const PageContainer = styled.div`
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 20px;
`;

const LoginCard = styled.div`
  background: white;
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  padding: 48px;
  width: 100%;
  max-width: 450px;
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
  margin-bottom: 32px;
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 24px;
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

  &:disabled {
    background-color: #f7fafc;
    cursor: not-allowed;
  }
`;

const ErrorMessage = styled.span`
  font-size: 14px;
  color: #e53e3e;
  display: flex;
  align-items: center;
  gap: 4px;
  &::before { content: '⚠️'; }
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

const RoleHint = styled.p`
  font-size: 13px;
  color: #a0aec0;
  text-align: center;
  margin-top: 12px;
  line-height: 1.6;
`;

/* ================================================================
   HELPERS
   ================================================================ */

/** Decide where to send the user after login based on their role */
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

  /* ---- handlers ------------------------------------------------ */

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

        // Role-based redirect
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

  /* ---- render -------------------------------------------------- */

  return (
    <PageContainer>
      <LoginCard>
        <Title>Welcome Back</Title>
        <Subtitle>Sign in to your account</Subtitle>

        {alert && <AlertBox $type={alert.type}>{alert.message}</AlertBox>}

        <Form onSubmit={handleSubmit}>
          <FormGroup>
            <Label htmlFor="email">Email Address</Label>
            <Input
              type="email"
              id="email"
              name="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={handleChange}
              $error={!!errors.email}
              disabled={loading}
            />
            {errors.email && <ErrorMessage>{errors.email}</ErrorMessage>}
          </FormGroup>

          <FormGroup>
            <Label htmlFor="password">Password</Label>
            <Input
              type="password"
              id="password"
              name="password"
              placeholder="Enter your password"
              value={formData.password}
              onChange={handleChange}
              $error={!!errors.password}
              disabled={loading}
            />
            {errors.password && <ErrorMessage>{errors.password}</ErrorMessage>}
          </FormGroup>

          <Button type="submit" disabled={loading}>
            {loading ? <><Spinner /> Logging in…</> : 'Login'}
          </Button>
        </Form>

        <LinkText>
          New IIIT student? <Link to="/register">Register here</Link>
        </LinkText>

        <RoleHint>
          Admins &amp; Organizers also log in here.
          <br />
          Organizer accounts are created by the Admin.
        </RoleHint>
      </LoginCard>
    </PageContainer>
  );
};

export default LoginPage;
