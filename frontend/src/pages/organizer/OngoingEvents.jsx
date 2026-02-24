/**
 * OngoingEvents Page (Section 10.1)
 *
 * Displays a filtered list of the organizer's events
 * that have status === 'Ongoing'. Each card links to the
 * ManageEvent page for that event.
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { organizerAPI } from '../../services/api';
import '../../styles/OngoingEvents.css';

const OngoingEvents = () => {
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchOngoing = async () => {
      try {
        const res = await organizerAPI.getMyEvents({ status: 'Ongoing' });
        if (res.data.success) {
          setEvents(res.data.data);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load ongoing events');
      } finally {
        setLoading(false);
      }
    };
    fetchOngoing();
  }, []);

  if (loading) {
    return (
      <div className="ongoing__loading">
        <div className="spinner" /> Loading ongoing events…
      </div>
    );
  }

  if (error) {
    return (
      <div className="ongoing__error">
        <p> {error}</p>
        <button className="btn-primary" onClick={() => navigate('/organizer')} type="button">
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="ongoing">
      <div className="ongoing__container">
        <h1 className="ongoing__title"> Ongoing Events</h1>
        <p className="ongoing__subtitle">
          Events that are currently active and in progress.
        </p>

        {events.length === 0 ? (
          <div className="ongoing__empty">
            <p className="ongoing__empty-text">No ongoing events right now.</p>
            <button
              className="btn-primary"
              onClick={() => navigate('/organizer')}
              type="button"
            >
              ← Back to Dashboard
            </button>
          </div>
        ) : (
          <div className="ongoing__grid">
            {events.map((ev) => (
              <div className="ongoing__card" key={ev._id}>
                <div className="ongoing__card-header">
                  <h3 className="ongoing__card-name">{ev.name}</h3>
                  <span className="ongoing__card-type">
                    {ev.type === 'merchandise' ? 'Merchandise' : 'Event'}
                  </span>
                </div>
                <div className="ongoing__card-body">
                  <p className="ongoing__card-desc">
                    {ev.description?.slice(0, 120)}
                    {ev.description?.length > 120 ? '…' : ''}
                  </p>
                  <div className="ongoing__card-stats">
                    {ev.registrationLimit ? (
                      <span> {ev.registrationLimit - (ev.registrationCount || 0)} / {ev.registrationLimit} spots left</span>
                    ) : (
                      <span> {ev.registrationCount || 0} registered</span>
                    )}
                  </div>
                  {ev.startDate && (
                    <div className="ongoing__card-date">
                       Started{' '}
                      {new Date(ev.startDate).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </div>
                  )}
                </div>
                <button
                  className="btn-primary ongoing__manage-btn"
                  onClick={() => navigate(`/organizer/manage/${ev._id}`)}
                  type="button"
                >
                   Manage Event
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default OngoingEvents;
