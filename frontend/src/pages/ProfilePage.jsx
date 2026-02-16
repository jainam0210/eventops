/**
 * Profile Page
 *
 * Displays the current user's information and allows participants
 * to edit their interests and followed organizers (reuses the same
 * tag-toggle and organizer-card patterns from OnboardingPage).
 *
 * Access: any authenticated user.
 * Styled-components only — NO CSS files.
 */

import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import { useAuth } from '../context/AuthContext';
import { usersAPI } from '../services/api';

/* ================================================================
   CONSTANTS  (same set used on OnboardingPage)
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
  min-height: calc(100vh - 70px);
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
  padding: 40px 20px;
`;

const Content = styled.div`
  max-width: 900px;
  margin: 0 auto;
`;

const Card = styled.div`
  background: white;
  border-radius: 16px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
  padding: 40px 48px;
  margin-bottom: 28px;
  animation: fadeIn 0.4s ease-out;

  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(16px); }
    to   { opacity: 1; transform: translateY(0); }
  }
`;

const PageTitle = styled.h1`
  font-size: 32px;
  font-weight: 700;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin-bottom: 32px;
`;

const SectionTitle = styled.h2`
  font-size: 20px;
  font-weight: 700;
  color: #2d3748;
  margin-bottom: 16px;
`;

const InfoRow = styled.div`
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
  font-size: 15px;
  color: #4a5568;
`;

const InfoLabel = styled.span`
  font-weight: 600;
  color: #2d3748;
  min-width: 130px;
`;

const RoleBadge = styled.span`
  display: inline-block;
  padding: 4px 14px;
  border-radius: 20px;
  font-size: 13px;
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

/* ── Interest Tags ────────────────────────────────────────────── */

const TagGrid = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
`;

const Tag = styled.button`
  padding: 8px 18px;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  border: 2px solid ${(p) => (p.$selected ? '#667eea' : '#e2e8f0')};
  background: ${(p) =>
    p.$selected
      ? 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
      : 'white'};
  color: ${(p) => (p.$selected ? 'white' : '#4a5568')};

  &:hover {
    transform: translateY(-2px);
    border-color: #667eea;
  }
`;

/* ── Organizer Cards ──────────────────────────────────────────── */

const OrgGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
  margin-bottom: 16px;
`;

const OrgCard = styled.div`
  background: ${(p) => (p.$followed ? '#667eea08' : '#fafafa')};
  border: 2px solid ${(p) => (p.$followed ? '#667eea' : '#e2e8f0')};
  border-radius: 12px;
  padding: 20px;
  text-align: center;
  transition: all 0.2s;

  &:hover {
    transform: translateY(-3px);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.06);
  }
`;

const OrgAvatar = styled.div`
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: linear-gradient(135deg, #ed8936 0%, #dd6b20 100%);
  color: white;
  font-size: 20px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 10px;
`;

const OrgName = styled.h4`
  font-size: 15px;
  font-weight: 700;
  color: #2d3748;
  margin-bottom: 4px;
`;

const OrgEmail = styled.p`
  font-size: 12px;
  color: #a0aec0;
  margin-bottom: 12px;
  word-break: break-all;
`;

const FollowBtn = styled.button`
  padding: 6px 20px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  border: 2px solid ${(p) => (p.$followed ? '#e53e3e' : '#667eea')};
  background: ${(p) => (p.$followed ? 'white' : '#667eea')};
  color: ${(p) => (p.$followed ? '#e53e3e' : 'white')};

  &:hover { transform: scale(1.05); }
`;

/* ── Buttons ──────────────────────────────────────────────────── */

const SaveBtn = styled.button`
  padding: 12px 28px;
  border: none;
  border-radius: 8px;
  font-size: 15px;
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
  &:disabled { background: #cbd5e0; cursor: not-allowed; box-shadow: none; }
`;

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
  font-size: 14px;
  color: #a0aec0;
  text-align: center;
  padding: 24px 0;
`;

const Spinner = styled.div`
  width: 14px;
  height: 14px;
  border: 3px solid rgba(255, 255, 255, 0.3);
  border-radius: 50%;
  border-top-color: white;
  animation: spin 0.8s linear infinite;
  @keyframes spin { to { transform: rotate(360deg); } }
`;

/* ================================================================
   COMPONENT
   ================================================================ */

const ProfilePage = () => {
  const { user, updateUser } = useAuth();

  const isParticipant = user?.role === 'participant';

  /* ── editable state (participants only) ─────────────────────── */
  const [selectedInterests, setSelectedInterests] = useState(
    user?.interests || []
  );
  const [followedIds, setFollowedIds] = useState(
    (user?.followedOrganizers || []).map((o) =>
      typeof o === 'object' ? o._id : o
    )
  );
  const [organizers, setOrganizers] = useState([]);
  const [orgLoading, setOrgLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [alert, setAlert] = useState(null);

  /* ── fetch organizers list on mount (participants) ──────────── */
  useEffect(() => {
    if (isParticipant) {
      fetchOrganizers();
    }
  }, [isParticipant]);

  const fetchOrganizers = async () => {
    setOrgLoading(true);
    try {
      const res = await usersAPI.getOrganizers();
      if (res.data.success) setOrganizers(res.data.data);
    } catch (err) {
      console.error('Failed to fetch organizers:', err);
    } finally {
      setOrgLoading(false);
    }
  };

  /* ── toggle helpers ─────────────────────────────────────────── */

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

  /* ── save preferences ───────────────────────────────────────── */

  const handleSave = async () => {
    setSaving(true);
    setAlert(null);
    try {
      const res = await usersAPI.updatePreferences({
        interests: selectedInterests,
        followedOrganizers: followedIds,
      });
      if (res.data.success) {
        updateUser(res.data.data);
        setAlert({ type: 'success', message: 'Preferences saved!' });
      }
    } catch (err) {
      const msg =
        err.response?.data?.message || 'Failed to save preferences.';
      setAlert({ type: 'error', message: msg });
    } finally {
      setSaving(false);
    }
  };

  /* ── render ─────────────────────────────────────────────────── */

  if (!user) return null;

  return (
    <PageContainer>
      <Content>
        <PageTitle>My Profile</PageTitle>

        {alert && <AlertBox $type={alert.type}>{alert.message}</AlertBox>}

        {/* ── Basic Info ──────────────────────────────────────── */}
        <Card>
          <SectionTitle>👤 Account Information</SectionTitle>
          <InfoRow>
            <InfoLabel>Name</InfoLabel>
            <span>{user.name}</span>
          </InfoRow>
          <InfoRow>
            <InfoLabel>Email</InfoLabel>
            <span>{user.email}</span>
          </InfoRow>
          <InfoRow>
            <InfoLabel>Role</InfoLabel>
            <RoleBadge $role={user.role}>
              {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
            </RoleBadge>
          </InfoRow>
          {user.contact && (
            <InfoRow>
              <InfoLabel>Contact</InfoLabel>
              <span>{user.contact}</span>
            </InfoRow>
          )}
          <InfoRow>
            <InfoLabel>Member Since</InfoLabel>
            <span>
              {new Date(user.createdAt).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          </InfoRow>
        </Card>

        {/* ── Preferences (participants only) ─────────────────── */}
        {isParticipant && (
          <>
            {/* Interests */}
            <Card>
              <SectionTitle>🎯 My Interests</SectionTitle>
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
            </Card>

            {/* Followed Organizers */}
            <Card>
              <SectionTitle>🏛️ Followed Organizers</SectionTitle>
              {orgLoading ? (
                <EmptyText>Loading organizers…</EmptyText>
              ) : organizers.length === 0 ? (
                <EmptyText>No organizers available yet.</EmptyText>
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
            </Card>

            {/* Save Button */}
            <SaveBtn onClick={handleSave} disabled={saving}>
              {saving ? (
                <>
                  <Spinner /> Saving…
                </>
              ) : (
                '💾 Save Preferences'
              )}
            </SaveBtn>
          </>
        )}
      </Content>
    </PageContainer>
  );
};

export default ProfilePage;
