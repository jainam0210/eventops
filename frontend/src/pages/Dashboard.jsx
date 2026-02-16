/**
 * Dashboard / Events Page
 *
 * Shared landing page for Participants and Organizers after login.
 * Admin users are redirected to /admin instead.
 *
 * Styled-components only — NO CSS files.
 */

import React from 'react';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';

/* ================================================================
   STYLED COMPONENTS
   ================================================================ */

const Container = styled.div`
  min-height: calc(100vh - 70px);
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
  padding: 40px 20px;
`;

const Content = styled.div`
  max-width: 1200px;
  margin: 0 auto;
`;

const Card = styled.div`
  background: white;
  border-radius: 16px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
  padding: 48px;
  margin-bottom: 32px;
  animation: fadeIn 0.5s ease-out;

  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(20px); }
    to   { opacity: 1; transform: translateY(0); }
  }
`;

const Title = styled.h1`
  font-size: 36px;
  font-weight: 700;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin-bottom: 16px;
`;

const Subtitle = styled.p`
  font-size: 18px;
  color: #718096;
  margin-bottom: 32px;
`;

const InfoGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 20px;
  margin-top: 32px;
`;

const InfoCard = styled.div`
  background: linear-gradient(
    135deg,
    ${(p) => (p.$accent === 'orange' ? '#ed8936, #dd6b20' : '#667eea, #764ba2')}
  );
  border-radius: 12px;
  padding: 24px;
  color: white;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  transition: transform 0.3s;
  &:hover { transform: translateY(-4px); }
`;

const InfoLabel = styled.div`
  font-size: 14px;
  opacity: 0.9;
  margin-bottom: 8px;
  font-weight: 500;
`;

const InfoValue = styled.div`
  font-size: 20px;
  font-weight: 700;
`;

const RoleBadge = styled.span`
  display: inline-block;
  padding: 6px 14px;
  border-radius: 20px;
  font-size: 14px;
  font-weight: 600;
  color: white;
  background: ${(p) => {
    switch (p.$role) {
      case 'admin':       return '#e53e3e';
      case 'organizer':   return '#ed8936';
      case 'participant': return '#48bb78';
      default:            return '#718096';
    }
  }};
`;

const ROLE_LABELS = {
  admin: 'Admin',
  organizer: 'Organizer',
  participant: 'Participant',
};

/* ================================================================
   COMPONENT
   ================================================================ */

const Dashboard = () => {
  const { user } = useAuth();

  if (!user) {
    return (
      <Container>
        <Content>
          <Card><Title>Loading…</Title></Card>
        </Content>
      </Container>
    );
  }

  const isOrganizer = user.role === 'organizer';

  return (
    <Container>
      <Content>
        <Card>
          <Title>Welcome, {user.name}! 🎉</Title>
          <Subtitle>
            {isOrganizer
              ? 'Manage your events and engage with participants.'
              : 'Browse upcoming events and register for activities.'}
          </Subtitle>

          <div>
            <strong>Role: </strong>
            <RoleBadge $role={user.role}>
              {ROLE_LABELS[user.role] || user.role}
            </RoleBadge>
          </div>

          <InfoGrid>
            <InfoCard>
              <InfoLabel>Email Address</InfoLabel>
              <InfoValue>{user.email}</InfoValue>
            </InfoCard>

            <InfoCard $accent={isOrganizer ? 'orange' : undefined}>
              <InfoLabel>Account Type</InfoLabel>
              <InfoValue>{ROLE_LABELS[user.role] || user.role}</InfoValue>
            </InfoCard>

            {user.contact && (
              <InfoCard>
                <InfoLabel>Contact Number</InfoLabel>
                <InfoValue>{user.contact}</InfoValue>
              </InfoCard>
            )}

            <InfoCard>
              <InfoLabel>Member Since</InfoLabel>
              <InfoValue>
                {new Date(user.createdAt).toLocaleDateString('en-US', {
                  month: 'short',
                  year: 'numeric',
                })}
              </InfoValue>
            </InfoCard>
          </InfoGrid>
        </Card>

        <Card>
          <Title style={{ fontSize: '24px' }}>🚀 Coming Soon</Title>
          <Subtitle>
            {isOrganizer
              ? 'Event creation, management, and analytics will be available here.'
              : 'Event listing, registration, and activity feed will be available here.'}
          </Subtitle>
        </Card>
      </Content>
    </Container>
  );
};

export default Dashboard;
