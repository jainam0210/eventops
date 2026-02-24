/**
 * TeamChatPage — Full-page wrapper for TeamChat component
 *
 * Route: /events/:eventId/team-chat
 *
 * Fetches the user's team for the given event, then renders
 * the TeamChat component in a dedicated full-page layout.
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { teamsAPI, eventsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import TeamChat from '../components/TeamChat';
import '../styles/TeamChatPage.css';

const TeamChatPage = () => {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [team, setTeam] = useState(null);
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [teamRes, eventRes] = await Promise.all([
          teamsAPI.getMyTeam(eventId),
          eventsAPI.getById(eventId),
        ]);

        if (teamRes.data.success && teamRes.data.data) {
          setTeam(teamRes.data.data);
        } else {
          setError('You are not part of a team for this event.');
        }

        if (eventRes.data.success) {
          setEvent(eventRes.data.data);
        }
      } catch (err) {
        console.error('TeamChatPage error:', err);
        setError(err.response?.data?.message || 'Failed to load team data.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [eventId]);

  if (loading) {
    return (
      <div className="team-chat-page">
        <div className="team-chat-page__loader">
          <div className="spinner" /> Loading team chat…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="team-chat-page">
        <div className="team-chat-page__error">
          <p>{error}</p>
          <Link to={`/events/${eventId}`} className="btn-primary">
            ← Back to Event
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="team-chat-page">
      <div className="team-chat-page__header">
        <Link to={`/events/${eventId}`} className="team-chat-page__back">
          ← Back to Event
        </Link>
        <div className="team-chat-page__info">
          <h1 className="team-chat-page__title">
            {team.name || 'Team Chat'}
          </h1>
          {event && (
            <span className="team-chat-page__event-name">{event.name}</span>
          )}
        </div>
        <div className="team-chat-page__members-count">
          {team.members?.length || 0}/{team.targetSize} members
        </div>
      </div>

      <div className="team-chat-page__body">
        <TeamChat teamId={team._id} />
      </div>
    </div>
  );
};

export default TeamChatPage;
