/**
 * Admin Dashboard
 *
 * Only accessible by users with role "admin".
 * Allows the admin to:
 *   1. View their own profile
 *   2. Create new Organizer accounts
 *   3. View list of existing Organizers
 *
 * Styled-components only — NO CSS files.
 */

import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { adminAPI } from '../services/api';

/* ================================================================
   STYLED COMPONENTS
   ================================================================ */

const Container = styled.div`
  min-height: calc(100vh - 70px);
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
  padding: 40px 20px;
`;

const Content = styled.div`
  max-width: 1000px;
  margin: 0 auto;
`;

const Card = styled.div`
  background: white;
  border-radius: 16px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
  padding: 40px;
  margin-bottom: 32px;
  animation: fadeIn 0.4s ease-out;

  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(15px); }
    to   { opacity: 1; transform: translateY(0); }
  }
`;

const PageTitle = styled.h1`
  font-size: 32px;
  font-weight: 700;
  background: linear-gradient(135deg, #e53e3e 0%, #c53030 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin-bottom: 8px;
`;

const PageSubtitle = styled.p`
  font-size: 16px;
  color: #718096;
  margin-bottom: 24px;
`;

const SectionTitle = styled.h2`
  font-size: 22px;
  font-weight: 700;
  color: #1a202c;
  margin-bottom: 20px;
  display: flex;
  align-items: center;
  gap: 10px;
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 18px;
`;

const FormRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Label = styled.label`
  font-size: 14px;
  font-weight: 600;
  color: #2d3748;
`;

const Input = styled.input`
  padding: 10px 14px;
  font-size: 15px;
  border: 2px solid ${(p) => (p.$error ? '#fc8181' : '#e2e8f0')};
  border-radius: 8px;
  outline: none;
  transition: all 0.2s;

  &:focus {
    border-color: ${(p) => (p.$error ? '#fc8181' : '#e53e3e')};
    box-shadow: 0 0 0 3px
      ${(p) => (p.$error ? 'rgba(252,129,129,0.1)' : 'rgba(229,62,62,0.1)')};
  }
  &::placeholder { color: #a0aec0; }
  &:disabled { background: #f7fafc; cursor: not-allowed; }
`;

const ErrorMsg = styled.span`
  font-size: 13px;
  color: #e53e3e;
  &::before { content: '⚠️ '; }
`;

const SubmitButton = styled.button`
  padding: 12px 24px;
  font-size: 15px;
  font-weight: 600;
  color: white;
  background: linear-gradient(135deg, #e53e3e 0%, #c53030 100%);
  border: none;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.3s;
  box-shadow: 0 4px 12px rgba(229, 62, 62, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  align-self: flex-start;

  &:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 6px 20px rgba(229, 62, 62, 0.5);
  }
  &:disabled { background: #cbd5e0; cursor: not-allowed; box-shadow: none; }
`;

const AlertBox = styled.div`
  padding: 12px 16px;
  border-radius: 8px;
  font-size: 14px;
  margin-bottom: 16px;
  background: ${(p) => (p.$type === 'error' ? '#fff5f5' : '#f0fff4')};
  border-left: 4px solid ${(p) => (p.$type === 'error' ? '#fc8181' : '#68d391')};
  color: ${(p) => (p.$type === 'error' ? '#c53030' : '#2f855a')};
`;

const Table = styled.table`
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  margin-top: 16px;
`;

const Th = styled.th`
  text-align: left;
  padding: 12px 16px;
  font-size: 13px;
  font-weight: 700;
  color: #4a5568;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  border-bottom: 2px solid #e2e8f0;
`;

const Td = styled.td`
  padding: 12px 16px;
  font-size: 14px;
  color: #2d3748;
  border-bottom: 1px solid #edf2f7;
`;

const EmptyState = styled.p`
  text-align: center;
  color: #a0aec0;
  padding: 32px 16px;
  font-size: 15px;
`;

const Badge = styled.span`
  display: inline-block;
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  background: ${(p) => (p.$color || '#edf2f7')};
  color: white;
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

const InfoGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
  margin-top: 16px;
`;

const InfoCard = styled.div`
  background: linear-gradient(135deg, #e53e3e 0%, #c53030 100%);
  border-radius: 12px;
  padding: 20px;
  color: white;
`;

const InfoLabel = styled.div`
  font-size: 13px;
  opacity: 0.85;
  margin-bottom: 4px;
`;

const InfoValue = styled.div`
  font-size: 18px;
  font-weight: 700;
`;

/* ================================================================
   COMPONENT
   ================================================================ */

const AdminDashboard = () => {
  const { user } = useAuth();

  /* ---- Create Organizer form state ----------------------------- */
  const [orgForm, setOrgForm] = useState({
    name: '',
    email: '',
    password: '',
    contact: '',
  });
  const [orgErrors, setOrgErrors] = useState({});
  const [orgLoading, setOrgLoading] = useState(false);
  const [orgAlert, setOrgAlert] = useState(null);

  /* ---- Organizers list state ----------------------------------- */
  const [organizers, setOrganizers] = useState([]);
  const [listLoading, setListLoading] = useState(true);

  /* ---- Fetch organizers on mount ------------------------------- */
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

  /* ---- Create Organizer handlers ------------------------------- */

  const handleOrgChange = (e) => {
    const { name, value } = e.target;
    setOrgForm((prev) => ({ ...prev, [name]: value }));
    if (orgErrors[name]) setOrgErrors((prev) => ({ ...prev, [name]: '' }));
    setOrgAlert(null);
  };

  const validateOrg = () => {
    const errs = {};
    if (!orgForm.name.trim()) errs.name = 'Name is required';
    if (!orgForm.email) errs.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(orgForm.email)) errs.email = 'Invalid email';
    if (!orgForm.password) errs.password = 'Password is required';
    else if (orgForm.password.length < 6) errs.password = 'Min 6 characters';
    if (orgForm.contact && !/^[0-9]{10}$/.test(orgForm.contact))
      errs.contact = 'Must be 10 digits';
    setOrgErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleCreateOrganizer = async (e) => {
    e.preventDefault();
    setOrgAlert(null);
    if (!validateOrg()) return;

    setOrgLoading(true);
    try {
      const payload = {
        name: orgForm.name.trim(),
        email: orgForm.email.toLowerCase(),
        password: orgForm.password,
      };
      if (orgForm.contact) payload.contact = orgForm.contact;

      const res = await adminAPI.createOrganizer(payload);

      if (res.data.success) {
        setOrgAlert({
          type: 'success',
          message: `Organizer "${res.data.data.name}" created! They can now login with email: ${res.data.data.email}`,
        });
        setOrgForm({ name: '', email: '', password: '', contact: '' });
        fetchOrganizers(); // refresh list
      }
    } catch (err) {
      setOrgAlert({
        type: 'error',
        message: err.response?.data?.message || 'Failed to create organizer',
      });
    } finally {
      setOrgLoading(false);
    }
  };

  /* ---- render -------------------------------------------------- */

  return (
    <Container>
      <Content>
        {/* Profile Card */}
        <Card>
          <PageTitle>🛡️ Admin Dashboard</PageTitle>
          <PageSubtitle>Welcome, {user?.name}. You have full system access.</PageSubtitle>

          <InfoGrid>
            <InfoCard>
              <InfoLabel>Email</InfoLabel>
              <InfoValue>{user?.email}</InfoValue>
            </InfoCard>
            <InfoCard>
              <InfoLabel>Role</InfoLabel>
              <InfoValue>System Admin</InfoValue>
            </InfoCard>
            <InfoCard>
              <InfoLabel>Total Organizers</InfoLabel>
              <InfoValue>{organizers.length}</InfoValue>
            </InfoCard>
          </InfoGrid>
        </Card>

        {/* Create Organizer Card */}
        <Card>
          <SectionTitle>➕ Create Organizer Account</SectionTitle>
          <PageSubtitle>
            Organizers (Clubs, Councils, Fest Teams) cannot self-register.
            Use this form to provision their login credentials.
          </PageSubtitle>

          {orgAlert && <AlertBox $type={orgAlert.type}>{orgAlert.message}</AlertBox>}

          <Form onSubmit={handleCreateOrganizer}>
            <FormRow>
              <FormGroup>
                <Label>Organization / Club Name *</Label>
                <Input
                  name="name"
                  placeholder="e.g. Felicity Fest Team"
                  value={orgForm.name}
                  onChange={handleOrgChange}
                  $error={!!orgErrors.name}
                  disabled={orgLoading}
                />
                {orgErrors.name && <ErrorMsg>{orgErrors.name}</ErrorMsg>}
              </FormGroup>
              <FormGroup>
                <Label>Email *</Label>
                <Input
                  type="email"
                  name="email"
                  placeholder="club@example.com"
                  value={orgForm.email}
                  onChange={handleOrgChange}
                  $error={!!orgErrors.email}
                  disabled={orgLoading}
                />
                {orgErrors.email && <ErrorMsg>{orgErrors.email}</ErrorMsg>}
              </FormGroup>
            </FormRow>

            <FormRow>
              <FormGroup>
                <Label>Password *</Label>
                <Input
                  type="password"
                  name="password"
                  placeholder="Min 6 characters"
                  value={orgForm.password}
                  onChange={handleOrgChange}
                  $error={!!orgErrors.password}
                  disabled={orgLoading}
                />
                {orgErrors.password && <ErrorMsg>{orgErrors.password}</ErrorMsg>}
              </FormGroup>
              <FormGroup>
                <Label>Contact (optional)</Label>
                <Input
                  type="tel"
                  name="contact"
                  placeholder="9876543210"
                  value={orgForm.contact}
                  onChange={handleOrgChange}
                  $error={!!orgErrors.contact}
                  disabled={orgLoading}
                  maxLength="10"
                />
                {orgErrors.contact && <ErrorMsg>{orgErrors.contact}</ErrorMsg>}
              </FormGroup>
            </FormRow>

            <SubmitButton type="submit" disabled={orgLoading}>
              {orgLoading ? <><Spinner /> Creating…</> : 'Create Organizer'}
            </SubmitButton>
          </Form>
        </Card>

        {/* Organizers List Card */}
        <Card>
          <SectionTitle>📋 Existing Organizers</SectionTitle>

          {listLoading ? (
            <EmptyState>Loading organizers…</EmptyState>
          ) : organizers.length === 0 ? (
            <EmptyState>No organizers created yet. Use the form above to add one.</EmptyState>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Email</Th>
                  <Th>Contact</Th>
                  <Th>Created</Th>
                </tr>
              </thead>
              <tbody>
                {organizers.map((org) => (
                  <tr key={org._id}>
                    <Td>{org.name}</Td>
                    <Td>{org.email}</Td>
                    <Td>{org.contact || '—'}</Td>
                    <Td>
                      {new Date(org.createdAt).toLocaleDateString('en-US', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </Content>
    </Container>
  );
};

export default AdminDashboard;
