/**
 * Onboarding Page
 *
 * Two-step flow for new Participants:
 *   Step 1 – Select areas of interest (toggle tags)
 *   Step 2 – Follow organizers (cards with Follow/Unfollow)
 *
 * Buttons:
 *   "Skip"           → go straight to /events without saving
 *   "Save & Continue" → PUT /api/users/preferences then redirect
 *
 * Access: participant role only.
 * Styled-components only — NO CSS files.
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { usersAPI } from '../services/api';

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
   STYLED COMPONENTS
   ================================================================ */

const PageContainer = styled.div`
  min-height: 100vh;
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
  padding: 40px 20px;
`;

const Content = styled.div`
  max-width: 800px;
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

const PageTitle = styled.h1`
  font-size: 36px;
  font-weight: 700;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin-bottom: 8px;
  text-align: center;
`;

const PageSubtitle = styled.p`
  font-size: 16px;
  color: #718096;
  text-align: center;
  margin-bottom: 40px;
`;

/* ── Progress Indicator ───────────────────────────────────────── */

const StepIndicator = styled.div`
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-bottom: 36px;
`;

const StepDot = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 16px;
  transition: all 0.3s;
  background: ${(p) =>
    p.$active
      ? 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
      : p.$completed
        ? '#48bb78'
        : '#e2e8f0'};
  color: ${(p) => (p.$active || p.$completed ? 'white' : '#a0aec0')};
  cursor: ${(p) => (p.$completed ? 'pointer' : 'default')};
`;

const StepLine = styled.div`
  width: 60px;
  height: 3px;
  align-self: center;
  background: ${(p) => (p.$completed ? '#48bb78' : '#e2e8f0')};
  border-radius: 2px;
  transition: background 0.3s;
`;

/* ── Section Titles ───────────────────────────────────────────── */

const SectionTitle = styled.h2`
  font-size: 24px;
  font-weight: 700;
  color: #2d3748;
  margin-bottom: 8px;
`;

const SectionSubtitle = styled.p`
  font-size: 14px;
  color: #718096;
  margin-bottom: 24px;
`;

/* ── Interest Tags ────────────────────────────────────────────── */

const TagGrid = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;

const Tag = styled.button`
  padding: 10px 20px;
  border-radius: 24px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s;
  border: 2px solid
    ${(p) => (p.$selected ? '#667eea' : '#e2e8f0')};
  background: ${(p) =>
    p.$selected
      ? 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
      : 'white'};
  color: ${(p) => (p.$selected ? 'white' : '#4a5568')};
  box-shadow: ${(p) =>
    p.$selected ? '0 4px 12px rgba(102,126,234,0.35)' : 'none'};

  &:hover {
    transform: translateY(-2px);
    border-color: #667eea;
  }
`;

/* ── Organizer Cards ──────────────────────────────────────────── */

const OrgGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 20px;
`;

const OrgCard = styled.div`
  background: ${(p) =>
    p.$followed
      ? 'linear-gradient(135deg, #667eea08 0%, #764ba208 100%)'
      : '#fafafa'};
  border: 2px solid
    ${(p) => (p.$followed ? '#667eea' : '#e2e8f0')};
  border-radius: 12px;
  padding: 24px;
  text-align: center;
  transition: all 0.25s;

  &:hover {
    transform: translateY(-4px);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
  }
`;

const OrgAvatar = styled.div`
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: linear-gradient(135deg, #ed8936 0%, #dd6b20 100%);
  color: white;
  font-size: 22px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 14px;
`;

const OrgName = styled.h3`
  font-size: 16px;
  font-weight: 700;
  color: #2d3748;
  margin-bottom: 4px;
`;

const OrgEmail = styled.p`
  font-size: 13px;
  color: #a0aec0;
  margin-bottom: 14px;
  word-break: break-all;
`;

const FollowBtn = styled.button`
  padding: 8px 24px;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  border: 2px solid
    ${(p) => (p.$followed ? '#e53e3e' : '#667eea')};
  background: ${(p) => (p.$followed ? 'white' : '#667eea')};
  color: ${(p) => (p.$followed ? '#e53e3e' : 'white')};

  &:hover {
    transform: scale(1.05);
  }
`;

/* ── Bottom Buttons ───────────────────────────────────────────── */

const ButtonRow = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-top: 32px;
`;

const PrimaryBtn = styled.button`
  padding: 14px 32px;
  border: none;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
  display: flex;
  align-items: center;
  gap: 8px;

  &:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 6px 20px rgba(102, 126, 234, 0.6);
  }
  &:disabled {
    background: #cbd5e0;
    cursor: not-allowed;
    box-shadow: none;
  }
`;

const SecondaryBtn = styled.button`
  padding: 14px 32px;
  border: 2px solid #e2e8f0;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  background: white;
  color: #718096;

  &:hover {
    border-color: #a0aec0;
    color: #4a5568;
  }
`;

const GhostBtn = styled.button`
  padding: 14px 24px;
  border: none;
  background: transparent;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
  color: #a0aec0;
  transition: color 0.2s;

  &:hover { color: #4a5568; }
`;

/* ── Alerts & Misc ────────────────────────────────────────────── */

const AlertBox = styled.div`
  padding: 12px 16px;
  border-radius: 8px;
  background-color: ${(p) => (p.$type === 'error' ? '#fff5f5' : '#f0fff4')};
  border-left: 4px solid ${(p) => (p.$type === 'error' ? '#fc8181' : '#68d391')};
  color: ${(p) => (p.$type === 'error' ? '#c53030' : '#2f855a')};
  font-size: 14px;
  margin-bottom: 20px;
`;

const EmptyText = styled.p`
  font-size: 15px;
  color: #a0aec0;
  text-align: center;
  padding: 32px 0;
`;

const SelectedCount = styled.span`
  font-size: 13px;
  color: #667eea;
  font-weight: 600;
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

const OnboardingPage = () => {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();

  /* ── state ──────────────────────────────────────────────────── */
  const [step, setStep] = useState(1); // 1 = Interests, 2 = Organizers
  const [selectedInterests, setSelectedInterests] = useState([]);
  const [followedIds, setFollowedIds] = useState([]);
  const [organizers, setOrganizers] = useState([]);
  const [orgLoading, setOrgLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [alert, setAlert] = useState(null);

  /* ── fetch organizers when entering step 2 ──────────────────── */
  useEffect(() => {
    if (step === 2) {
      fetchOrganizers();
    }
  }, [step]);

  const fetchOrganizers = async () => {
    setOrgLoading(true);
    try {
      const res = await usersAPI.getOrganizers();
      if (res.data.success) {
        setOrganizers(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch organizers:', err);
    } finally {
      setOrgLoading(false);
    }
  };

  /* ── toggle handlers ────────────────────────────────────────── */

  const toggleInterest = (interest) => {
    setSelectedInterests((prev) =>
      prev.includes(interest)
        ? prev.filter((i) => i !== interest)
        : [...prev, interest]
    );
  };

  const toggleFollow = (orgId) => {
    setFollowedIds((prev) =>
      prev.includes(orgId)
        ? prev.filter((id) => id !== orgId)
        : [...prev, orgId]
    );
  };

  /* ── save & continue ────────────────────────────────────────── */

  const handleSave = async () => {
    setSaving(true);
    setAlert(null);
    try {
      const res = await usersAPI.updatePreferences({
        interests: selectedInterests,
        followedOrganizers: followedIds,
      });

      if (res.data.success) {
        // Update the AuthContext so the rest of the app has fresh data
        updateUser(res.data.data);
        navigate('/events');
      }
    } catch (err) {
      const msg =
        err.response?.data?.message || 'Failed to save preferences. Try again.';
      setAlert({ type: 'error', message: msg });
    } finally {
      setSaving(false);
    }
  };

  /* ── render ─────────────────────────────────────────────────── */

  return (
    <PageContainer>
      <Content>
        <PageTitle>Welcome, {user?.name}! 🎉</PageTitle>
        <PageSubtitle>
          Let's personalise your experience. You can always update these later.
        </PageSubtitle>

        {/* ── Step Indicator ────────────────────────────────────── */}
        <StepIndicator>
          <StepDot
            $active={step === 1}
            $completed={step > 1}
            onClick={() => step > 1 && setStep(1)}
          >
            1
          </StepDot>
          <StepLine $completed={step > 1} />
          <StepDot $active={step === 2} $completed={false}>
            2
          </StepDot>
        </StepIndicator>

        {alert && <AlertBox $type={alert.type}>{alert.message}</AlertBox>}

        {/* ── STEP 1: Interests ─────────────────────────────────── */}
        {step === 1 && (
          <Card>
            <SectionTitle>🎯 Areas of Interest</SectionTitle>
            <SectionSubtitle>
              Select the topics you care about.{' '}
              <SelectedCount>
                {selectedInterests.length} selected
              </SelectedCount>
            </SectionSubtitle>

            <TagGrid>
              {PREDEFINED_INTERESTS.map((interest) => (
                <Tag
                  key={interest}
                  $selected={selectedInterests.includes(interest)}
                  onClick={() => toggleInterest(interest)}
                  type="button"
                >
                  {selectedInterests.includes(interest) ? '✓ ' : ''}
                  {interest}
                </Tag>
              ))}
            </TagGrid>

            <ButtonRow>
              <GhostBtn onClick={() => navigate('/events')}>
                Skip for now →
              </GhostBtn>
              <PrimaryBtn onClick={() => setStep(2)}>
                Next: Follow Clubs →
              </PrimaryBtn>
            </ButtonRow>
          </Card>
        )}

        {/* ── STEP 2: Follow Organizers ─────────────────────────── */}
        {step === 2 && (
          <Card>
            <SectionTitle>🏛️ Follow Clubs &amp; Organizers</SectionTitle>
            <SectionSubtitle>
              Follow organizers to get notified about their events.{' '}
              <SelectedCount>{followedIds.length} following</SelectedCount>
            </SectionSubtitle>

            {orgLoading ? (
              <EmptyText>Loading organizers…</EmptyText>
            ) : organizers.length === 0 ? (
              <EmptyText>
                No organizers registered yet. The admin can create them.
              </EmptyText>
            ) : (
              <OrgGrid>
                {organizers.map((org) => (
                  <OrgCard
                    key={org._id}
                    $followed={followedIds.includes(org._id)}
                  >
                    <OrgAvatar>
                      {org.name.charAt(0).toUpperCase()}
                    </OrgAvatar>
                    <OrgName>{org.name}</OrgName>
                    <OrgEmail>{org.email}</OrgEmail>
                    <FollowBtn
                      $followed={followedIds.includes(org._id)}
                      onClick={() => toggleFollow(org._id)}
                      type="button"
                    >
                      {followedIds.includes(org._id) ? 'Unfollow' : 'Follow'}
                    </FollowBtn>
                  </OrgCard>
                ))}
              </OrgGrid>
            )}

            <ButtonRow>
              <SecondaryBtn onClick={() => setStep(1)}>
                ← Back
              </SecondaryBtn>
              <div style={{ display: 'flex', gap: '12px' }}>
                <GhostBtn onClick={() => navigate('/events')}>
                  Skip
                </GhostBtn>
                <PrimaryBtn onClick={handleSave} disabled={saving}>
                  {saving ? (
                    <>
                      <Spinner /> Saving…
                    </>
                  ) : (
                    'Save & Continue'
                  )}
                </PrimaryBtn>
              </div>
            </ButtonRow>
          </Card>
        )}
      </Content>
    </PageContainer>
  );
};

export default OnboardingPage;
