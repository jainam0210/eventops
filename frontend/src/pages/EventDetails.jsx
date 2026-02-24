

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { eventsAPI, registrationsAPI, teamsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import TicketModal from '../components/TicketModal';
import '../styles/EventDetails.css';

// Formats a date string to a long human-readable weekday, month, day, year format
const formatDate = (dateStr) => {
  if (!dateStr) return 'TBD';
  return new Date(dateStr).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
};

// Formats a date string to a 12-hour time string
const formatTime = (dateStr) => {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

// Full event detail page with registration, merchandise ordering, and team management
const EventDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  
  const [registering, setRegistering] = useState(false);
  const [regError, setRegError] = useState(null);
  const [ticketData, setTicketData] = useState(null); 

  
  const [formResponses, setFormResponses] = useState({});

  
  const [teamName, setTeamName] = useState('');
  const [teamMembers, setTeamMembers] = useState(['']);

  
  const [merchSelections, setMerchSelections] = useState([]);

  
  const [teamTab, setTeamTab] = useState('create'); 
  const [teamData, setTeamData] = useState(null);   
  const [teamLoading, setTeamLoading] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [targetSize, setTargetSize] = useState('');
  const [teamError, setTeamError] = useState(null);
  const [teamActionLoading, setTeamActionLoading] = useState(false);

  
  const [paymentReceipt, setPaymentReceipt] = useState(null); 

  
  useEffect(() => {
    const codeFromUrl = searchParams.get('joinCode');
    if (codeFromUrl) {
      setJoinCode(codeFromUrl);
      setTeamTab('join');
    }
  }, [searchParams]);

  
  useEffect(() => {
    // Fetches event data and checks if the user is already registered
    const fetchEvent = async () => {
      try {
        const res = await eventsAPI.getById(id);
        if (res.data.success) {
          const ev = res.data.data;
          setEvent(ev);

          
          if (ev.type === 'merchandise' && ev.merchandiseConfig?.items) {
            setMerchSelections(
              ev.merchandiseConfig.items.map((item) => ({
                itemName: item.name,
                variant: item.variants?.[0] || '',
                quantity: 0,
              }))
            );
          }
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load event');
      } finally {
        setLoading(false);
      }
    };
    fetchEvent();
  }, [id]);

  
  useEffect(() => {
    if (!event?.isTeamEvent || user?.role !== 'participant') return;
    // Checks whether the current user already belongs to a team for this event
    const fetchTeam = async () => {
      setTeamLoading(true);
      try {
        const res = await teamsAPI.getMyTeam(id);
        if (res.data.success) {
          setTeamData(res.data.data);
        }
      } catch {
        
        setTeamData(null);
      } finally {
        setTeamLoading(false);
      }
    };
    fetchTeam();
  }, [event?.isTeamEvent, id, user?.role]);

  
  const isDeadlinePassed = event?.registrationDeadline
    ? new Date() > new Date(event.registrationDeadline)
    : false;

  const isFull = event?.registrationLimit
    ? event.registrationCount >= event.registrationLimit
    : false;

  const isClosedOrCompleted =
    event?.status === 'Completed' || event?.status === 'Closed';

  const isDraft = event?.status === 'Draft';

  const canRegister = !isDeadlinePassed && !isFull && !isClosedOrCompleted && !isDraft && user?.role === 'participant';

  const organizer = event?.organizerId;
  const organizerName = organizer
    ? `${organizer.firstName || ''}${organizer.lastName ? ' ' + organizer.lastName : ''}`
    : 'Unknown';

  
  // Creates a new team and shows the join code returned by the server
  const handleCreateTeam = async () => {
    if (!newTeamName.trim()) {
      setTeamError('Team name is required');
      return;
    }
    const size = parseInt(targetSize);
    if (!size || size < (event?.minTeamSize || 1) || size > (event?.maxTeamSize || 10)) {
      setTeamError(`Team size must be between ${event?.minTeamSize || 1} and ${event?.maxTeamSize || 10}`);
      return;
    }
    setTeamActionLoading(true);
    setTeamError(null);
    try {
      const res = await teamsAPI.createTeam({
        eventId: id,
        teamName: newTeamName.trim(),
        targetSize: size,
        formResponses: Object.keys(formResponses).length > 0 ? formResponses : undefined,
      });
      if (res.data.success) {
        setTeamData(res.data.data);
        setNewTeamName('');
        setTargetSize('');
      }
    } catch (err) {
      setTeamError(err.response?.data?.message || 'Failed to create team');
    } finally {
      setTeamActionLoading(false);
    }
  };

  
  // Joins an existing team by join code and reflects the updated team state
  const handleJoinTeam = async () => {
    if (!joinCode.trim()) {
      setTeamError('Join code is required');
      return;
    }
    setTeamActionLoading(true);
    setTeamError(null);
    try {
      const res = await teamsAPI.joinTeam({ eventId: id, joinCode: joinCode.trim() });
      if (res.data.success) {
        setTeamData(res.data.data);
        setJoinCode('');
      }
    } catch (err) {
      setTeamError(err.response?.data?.message || 'Failed to join team');
    } finally {
      setTeamActionLoading(false);
    }
  };

  
  // Reads the selected image file as a base64 data-URL for the payment receipt field
  const handleReceiptChange = (file) => {
    if (!file) {
      setPaymentReceipt(null);
      return;
    }
    const MAX_FILE_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      setRegError(`Receipt file "${file.name}" exceeds the 5 MB size limit.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPaymentReceipt(reader.result); 
    };
    reader.onerror = () => {
      setRegError(`Failed to read receipt file "${file.name}".`);
    };
    reader.readAsDataURL(file);
  };

  
  // Submits a normal event registration with optional form responses and payment proof
  const handleRegisterNormal = async () => {
    setRegistering(true);
    setRegError(null);

    
    const payload = { formResponses };

    
    const isPaidNormal = event.type === 'normal' && (event.price || 0) > 0 && !event.isTeamEvent;
    if (isPaidNormal) {
      if (!paymentReceipt) {
        setRegError('Please upload a payment proof image before registering');
        setRegistering(false);
        return;
      }
      payload.paymentProof = paymentReceipt;
    }

    
    if (event.isTeamEvent) {
      if (!teamData) {
        setRegError('Please create or join a team first');
        setRegistering(false);
        return;
      }
      payload.teamName = teamData.name || teamData.teamName;
      payload.teamMembers = teamData.members?.map(
        (m) => m.firstName || m.email || m._id || m
      ) || [];
    }

    try {
      const res = await registrationsAPI.register(id, payload);
      if (res.data.success) {
        
        if (isPaidNormal) {
          setPaymentReceipt(null);
          alert(res.data.message || 'Registration submitted! Your payment proof is pending organizer approval.');
          return;
        }

        
        const incrementBy = event.isTeamEvent ? (payload.teamMembers?.length || 1) : 1;
        setEvent((prev) => prev ? {
          ...prev,
          registrationCount: (prev.registrationCount || 0) + incrementBy,
        } : prev);

        setTicketData({
          ...res.data.data,
          eventId: event,
        });
      }
    } catch (err) {
      setRegError(err.response?.data?.message || 'Registration failed');
    } finally {
      setRegistering(false);
    }
  };

  
  // Submits a merchandise order with selected items, variants, and the payment receipt
  const handleBuyMerch = async () => {
    const selected = merchSelections.filter((s) => s.quantity > 0);
    if (selected.length === 0) {
      setRegError('Please select at least one item');
      return;
    }
    setRegistering(true);
    setRegError(null);
    try {
      const payload = { merchandiseSelections: selected };
      if (paymentReceipt) payload.paymentReceipt = paymentReceipt;
      const res = await registrationsAPI.register(id, payload);
      if (res.data.success) {
        
        

        
        setMerchSelections((prev) => prev.map((s) => ({ ...s, quantity: 0 })));
        setPaymentReceipt(null);

        setTicketData({
          ...res.data.data,
          eventId: event,
        });

        
        alert(res.data.message || 'Order placed! Your payment is pending organizer approval.');
      }
    } catch (err) {
      setRegError(err.response?.data?.message || 'Purchase failed');
    } finally {
      setRegistering(false);
    }
  };

  
  // Updates the selected variant for a given merchandise item in the cart
  const updateMerchVariant = (index, variant) => {
    setMerchSelections((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], variant };
      return updated;
    });
  };

  // Updates the quantity for a given merchandise item in the cart
  const updateMerchQuantity = (index, quantity) => {
    setMerchSelections((prev) => {
      const updated = [...prev];
      const maxStock = event?.merchandiseConfig?.items?.[index]?.stock ?? Infinity;
      const clamped = Math.max(0, Math.min(parseInt(quantity) || 0, maxStock));
      updated[index] = { ...updated[index], quantity: clamped };
      return updated;
    });
  };

  
  const merchTotal = event?.merchandiseConfig?.items
    ? merchSelections.reduce((sum, sel, i) => {
        const item = event.merchandiseConfig.items[i];
        return sum + (item?.price || 0) * (sel.quantity || 0);
      }, 0)
    : 0;

  
  // Updates a single custom form field response by its label
  const handleFormChange = (label, value) => {
    setFormResponses((prev) => ({ ...prev, [label]: value }));
  };

  

  // Reads an uploaded file as a base64 data-URL and stores it in the form responses
  const handleFileChange = (label, file) => {
    if (!file) {
      setFormResponses((prev) => ({ ...prev, [label]: '' }));
      return;
    }

    
    const MAX_FILE_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      setRegError(`File "${file.name}" exceeds the 5 MB size limit.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      
      setFormResponses((prev) => ({
        ...prev,
        [label]: {
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
          base64: reader.result,
        },
      }));
    };
    reader.onerror = () => {
      setRegError(`Failed to read file "${file.name}".`);
    };
    reader.readAsDataURL(file);
  };

  
  // Appends an empty row to the team members list
  const addTeamMember = () => {
    if (teamMembers.length < (event?.maxTeamSize || 10)) {
      setTeamMembers((prev) => [...prev, '']);
    }
  };

  // Updates the name at a given index in the team members list
  const updateTeamMember = (index, value) => {
    setTeamMembers((prev) => {
      const updated = [...prev];
      updated[index] = value;
      return updated;
    });
  };

  // Removes a team member row at a given index
  const removeTeamMember = (index) => {
    if (teamMembers.length > 1) {
      setTeamMembers((prev) => prev.filter((_, i) => i !== index));
    }
  };

  
  if (loading) {
    return (
      <div className="event-details__loading">
        <div className="spinner" /> Loading event…
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="event-details__error">
        <p> {error || 'Event not found'}</p>
        <button className="btn-primary" onClick={() => navigate('/events')} type="button">
          ← Back to Events
        </button>
      </div>
    );
  }

  
  return (
    <div className="event-details">
      <div className="event-details__container">
        {}
        <button
          className="event-details__back"
          onClick={() => navigate('/events')}
          type="button"
        >
          ← Back to Events
        </button>

        <div className="event-details__grid">
          {}
          <div className="event-details__info">
            <div className="event-details__card">
              <div className="event-details__header">
                <span className={`event-card__type event-card__type--${event.type}`}>
                  {event.type === 'merchandise' ? 'Merchandise' : 'Event'}
                </span>
                {event.price > 0 && event.type === 'normal' && (
                  <span className="event-details__price">₹{event.price}</span>
                )}
              </div>

              <h1 className="event-details__title">{event.name}</h1>

              <div className="event-details__organizer">
                <span className="event-details__organizer-label">Organized by</span>
                <span className="event-details__organizer-name">{organizerName}</span>
                {organizer?.category && (
                  <span className="event-details__organizer-cat">({organizer.category})</span>
                )}
              </div>

              <div className="event-details__desc">
                {event.description.split('\n').map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>

              {}
              <div className="event-details__meta-grid">
                {event.startDate && (
                  <div className="event-details__meta-item">
                    <span className="event-details__meta-label"> Start</span>
                    <span>{formatDate(event.startDate)}</span>
                    <span className="event-details__meta-time">{formatTime(event.startDate)}</span>
                  </div>
                )}
                {event.endDate && (
                  <div className="event-details__meta-item">
                    <span className="event-details__meta-label"> End</span>
                    <span>{formatDate(event.endDate)}</span>
                    <span className="event-details__meta-time">{formatTime(event.endDate)}</span>
                  </div>
                )}
                {event.registrationDeadline && (
                  <div className={`event-details__meta-item ${isDeadlinePassed ? 'event-details__meta-item--expired' : ''}`}>
                    <span className="event-details__meta-label">⏰ Deadline</span>
                    <span>{formatDate(event.registrationDeadline)}</span>
                    <span className="event-details__meta-time">{formatTime(event.registrationDeadline)}</span>
                  </div>
                )}
                {event.registrationLimit && (
                  <div className="event-details__meta-item">
                    <span className="event-details__meta-label"> Capacity</span>
                    <span>{event.registrationLimit - (event.registrationCount || 0)} / {event.registrationLimit} spots left</span>
                  </div>
                )}
                {event.isTeamEvent && event.registrationCount > 0 && (
                  <div className="event-details__meta-item">
                    <span className="event-details__meta-label"> Registrations</span>
                    <span>
                      {event.teamsFormed || 0} team{(event.teamsFormed || 0) !== 1 ? 's' : ''} · {event.registrationCount || 0} individual seat{(event.registrationCount || 0) !== 1 ? 's' : ''}
                    </span>
                  </div>
                )}
              </div>

              {event.tags?.length > 0 && (
                <div className="event-details__tags">
                  {event.tags.map((tag, i) => (
                    <span key={i} className="event-card__tag">{tag}</span>
                  ))}
                </div>
              )}

              {event.isTeamEvent && (
                <div className="event-details__meta-item" style={{ marginTop: 12, padding: '12px 16px', background: '#ebf8ff', borderRadius: 10 }}>
                  <span className="event-details__meta-label"> Team Event</span>
                  <span>Team size: {event.minTeamSize} – {event.maxTeamSize} members</span>
                </div>
              )}
            </div>
          </div>

          {}
          <div className="event-details__action-panel">
            <div className="event-details__card">
              {}
              {isDraft && (
                <div className="alert alert--error" style={{ marginBottom: 16 }}>
                   This event is still a draft — registration is not open yet.
                </div>
              )}
              {isClosedOrCompleted && (
                <div className="alert alert--error" style={{ marginBottom: 16 }}>
                   Registration Closed — this event is {event.status.toLowerCase()}.
                </div>
              )}
              {isDeadlinePassed && !isClosedOrCompleted && (
                <div className="alert alert--error" style={{ marginBottom: 16 }}>
                   Registration Closed — the deadline has passed.
                </div>
              )}
              {isFull && !isDeadlinePassed && (
                <div className="alert alert--error" style={{ marginBottom: 16 }}>
                   This event is full — no spots remaining.
                </div>
              )}
              {user?.role !== 'participant' && (
                <div className="alert alert--error" style={{ marginBottom: 16 }}>
                  Only participants can register for events.
                </div>
              )}

              {regError && (
                <div className="alert alert--error" style={{ marginBottom: 16 }}>
                  {regError}
                </div>
              )}

              {}
              {event.type === 'normal' && (
                <>
                  <h3 className="event-details__action-title"> Register for Event</h3>

                  {}
                  {event.isTeamEvent && (
                    <div className="alert alert--info" style={{ marginBottom: 16 }}>
                       Team Event — Team size: {event.minTeamSize}–{event.maxTeamSize} members.
                    </div>
                  )}

                  {}
                  {event.isTeamEvent && canRegister && (
                    <div className="team-panel">
                      {teamLoading ? (
                        <div className="team-panel__loading">
                          <div className="spinner spinner--sm" /> Loading team…
                        </div>
                      ) : teamData ? (
                        
                        <>
                        <div className="team-panel__status">
                          <h4 className="team-panel__name"> {teamData.name || teamData.teamName}</h4>
                          {teamData.isComplete && (
                            <div className="alert alert--success" style={{ marginBottom: 12, padding: '8px 12px', fontSize: 13 }}>
                               Team is complete! Tickets have been generated for all members.
                            </div>
                          )}
                          {!teamData.isComplete && (
                            <div className="alert alert--info" style={{ marginBottom: 12, padding: '8px 12px', fontSize: 13 }}>
                              ⏳ Waiting for members ({teamData.members?.length || 0}/{teamData.targetSize}) — share the join code!
                            </div>
                          )}
                          <div className="team-panel__code-row">
                            <span className="team-panel__code-label">Join Code:</span>
                            <code className="team-panel__code">{teamData.joinCode}</code>
                            <button
                              type="button"
                              className="team-panel__copy-btn"
                              onClick={() => {
                                navigator.clipboard.writeText(teamData.joinCode);
                              }}
                            >
                               Copy
                            </button>
                            <button
                              type="button"
                              className="team-panel__copy-btn"
                              onClick={() => {
                                const link = `${window.location.origin}/events/${event._id}?joinCode=${teamData.joinCode}`;
                                navigator.clipboard.writeText(link);
                              }}
                            >
                               Copy Invite Link
                            </button>
                          </div>
                          <div className="team-panel__members">
                            <span className="team-panel__members-label">
                              Members ({teamData.members?.length || 0}/{teamData.targetSize || event.maxTeamSize}):
                            </span>
                            <ul className="team-panel__member-list">
                              {teamData.members?.map((m, i) => (
                                <li key={i} className="team-panel__member">
                                  {m.firstName || m.email || `Member ${i + 1}`}
                                  {m._id === teamData.leader && (
                                    <span className="team-panel__leader-badge"> Leader</span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        {}
                        <Link
                          to={`/events/${id}/team-chat`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-primary"
                          style={{ display: 'inline-block', marginTop: 12, textDecoration: 'none' }}
                        >
                          💬 Open Team Chat
                        </Link>
                        </>
                      ) : (
                        
                        <>
                          <div className="team-panel__tabs">
                            <button
                              type="button"
                              className={`team-panel__tab ${teamTab === 'create' ? 'team-panel__tab--active' : ''}`}
                              onClick={() => { setTeamTab('create'); setTeamError(null); }}
                            >
                               Create Team
                            </button>
                            <button
                              type="button"
                              className={`team-panel__tab ${teamTab === 'join' ? 'team-panel__tab--active' : ''}`}
                              onClick={() => { setTeamTab('join'); setTeamError(null); }}
                            >
                               Join Team
                            </button>
                          </div>

                          {teamError && (
                            <div className="alert alert--error" style={{ marginBottom: 12, fontSize: 13 }}>
                              {teamError}
                            </div>
                          )}

                          {teamTab === 'create' && (
                            <div className="team-panel__form">
                              <div className="form-group form-group--gap-sm">
                                <label className="form-label">
                                  Team Name <span style={{ color: '#e53e3e' }}>*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-input form-input--sm"
                                  placeholder="Enter your team name"
                                  value={newTeamName}
                                  onChange={(e) => setNewTeamName(e.target.value)}
                                />
                              </div>
                              <div className="form-group form-group--gap-sm">
                                <label className="form-label">
                                  Team Size <span style={{ color: '#e53e3e' }}>*</span>
                                </label>
                                <input
                                  type="number"
                                  className="form-input form-input--sm"
                                  placeholder={`${event?.minTeamSize || 1} – ${event?.maxTeamSize || 10}`}
                                  value={targetSize}
                                  onChange={(e) => setTargetSize(e.target.value)}
                                  min={event?.minTeamSize || 1}
                                  max={event?.maxTeamSize || 10}
                                />
                                <p className="form-help" style={{ marginTop: 2, fontSize: 12 }}>
                                  Between {event?.minTeamSize || 1} and {event?.maxTeamSize || 10} members.
                                  Tickets are generated once all members join.
                                </p>
                              </div>

                              {}
                              {event.formSchema?.length > 0 && (
                                <>
                                  <h4 style={{ color: '#94a3b8', fontSize: '0.85rem', marginTop: 12, marginBottom: 8 }}>
                                    Registration Form (filled by team leader)
                                  </h4>
                                  {event.formSchema.map((field, i) => (
                                    <div key={i} className="form-group form-group--gap-sm">
                                      <label className="form-label">
                                        {field.label}
                                        {field.required && <span style={{ color: '#e53e3e' }}> *</span>}
                                      </label>

                                      {field.fieldType === 'dropdown' && (
                                        <select
                                          className="form-select"
                                          value={formResponses[field.label] || ''}
                                          onChange={(e) => handleFormChange(field.label, e.target.value)}
                                        >
                                          <option value="">Select…</option>
                                          {field.options?.map((opt, j) => (
                                            <option key={j} value={opt}>{opt}</option>
                                          ))}
                                        </select>
                                      )}

                                      {field.fieldType === 'checkbox' && (
                                        <label className="field-checkbox" style={{ fontWeight: 400 }}>
                                          <input
                                            type="checkbox"
                                            checked={!!formResponses[field.label]}
                                            onChange={(e) => handleFormChange(field.label, e.target.checked)}
                                          />
                                          {field.label}
                                        </label>
                                      )}

                                      {field.fieldType === 'file' && (
                                        <div className="event-details__file-upload">
                                          <input
                                            type="file"
                                            className="form-input form-input--sm"
                                            onChange={(e) => handleFileChange(field.label, e.target.files?.[0])}
                                            accept="image/*,.pdf,.doc,.docx,.txt"
                                          />
                                          {formResponses[field.label]?.fileName && (
                                            <p className="form-help" style={{ marginTop: 4 }}>
                                              ✅ {formResponses[field.label].fileName}
                                            </p>
                                          )}
                                          <p className="form-help">Max file size: 5 MB</p>
                                        </div>
                                      )}

                                      {!['dropdown', 'checkbox', 'file'].includes(field.fieldType) && (
                                        <input
                                          type={field.fieldType === 'number' ? 'number' : 'text'}
                                          className="form-input form-input--sm"
                                          placeholder={`Enter ${field.label.toLowerCase()}`}
                                          value={formResponses[field.label] || ''}
                                          onChange={(e) => handleFormChange(field.label, e.target.value)}
                                        />
                                      )}
                                    </div>
                                  ))}
                                </>
                              )}

                              <button
                                type="button"
                                className="btn-primary btn-primary--sm"
                                disabled={teamActionLoading || !newTeamName.trim() || !targetSize}
                                onClick={handleCreateTeam}
                              >
                                {teamActionLoading ? (
                                  <><span className="spinner spinner--sm" /> Creating…</>
                                ) : (
                                  'Create Team'
                                )}
                              </button>
                            </div>
                          )}

                          {teamTab === 'join' && (
                            <div className="team-panel__form">
                              <div className="form-group form-group--gap-sm">
                                <label className="form-label">
                                  Join Code <span style={{ color: '#e53e3e' }}>*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-input form-input--sm"
                                  placeholder="Enter 6-character join code"
                                  value={joinCode}
                                  onChange={(e) => setJoinCode(e.target.value)}
                                  maxLength={6}
                                  style={{ fontFamily: "'Courier New', monospace", letterSpacing: 3, textAlign: 'center' }}
                                />
                              </div>
                              <button
                                type="button"
                                className="btn-primary btn-primary--sm"
                                disabled={teamActionLoading || !joinCode.trim()}
                                onClick={handleJoinTeam}
                              >
                                {teamActionLoading ? (
                                  <><span className="spinner spinner--sm" /> Joining…</>
                                ) : (
                                  'Join Team'
                                )}
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {
}
                  {event.formSchema?.length > 0 && canRegister && !event.isTeamEvent && (
                    <div className="event-details__form">
                      {event.formSchema.map((field, i) => (
                        <div key={i} className="form-group form-group--gap-sm">
                          <label className="form-label">
                            {field.label}
                            {field.required && <span style={{ color: '#e53e3e' }}> *</span>}
                          </label>

                          {}
                          {field.fieldType === 'dropdown' && (
                            <select
                              className="form-select"
                              value={formResponses[field.label] || ''}
                              onChange={(e) => handleFormChange(field.label, e.target.value)}
                            >
                              <option value="">Select…</option>
                              {field.options?.map((opt, j) => (
                                <option key={j} value={opt}>{opt}</option>
                              ))}
                            </select>
                          )}

                          {}
                          {field.fieldType === 'checkbox' && (
                            <label className="field-checkbox" style={{ fontWeight: 400 }}>
                              <input
                                type="checkbox"
                                checked={!!formResponses[field.label]}
                                onChange={(e) => handleFormChange(field.label, e.target.checked)}
                              />
                              {field.label}
                            </label>
                          )}

                          {}
                          {field.fieldType === 'file' && (
                            <div className="event-details__file-upload">
                              <input
                                type="file"
                                className="form-input form-input--sm"
                                onChange={(e) => handleFileChange(field.label, e.target.files?.[0])}
                                accept="image/*,.pdf,.doc,.docx,.txt"
                              />
                              {formResponses[field.label]?.fileName && (
                                <p className="form-help" style={{ marginTop: 4 }}>
                                   {formResponses[field.label].fileName} ({(formResponses[field.label].fileSize / 1024).toFixed(1)} KB)
                                </p>
                              )}
                              <p className="form-help">Max file size: 5 MB</p>
                            </div>
                          )}

                          {}
                          {!['dropdown', 'checkbox', 'file'].includes(field.fieldType) && (
                            <input
                              type={field.fieldType === 'number' ? 'number' : 'text'}
                              className="form-input form-input--sm"
                              placeholder={`Enter ${field.label.toLowerCase()}`}
                              value={formResponses[field.label] || ''}
                              onChange={(e) => handleFormChange(field.label, e.target.value)}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {event.price > 0 && !event.isTeamEvent && (
                    <p className="event-details__total">
                      Registration Fee: <strong>₹{event.price}</strong>
                    </p>
                  )}

                  {}
                  {event.price > 0 && !event.isTeamEvent && canRegister && (
                    <div className="payment-receipt">
                      <h4 className="payment-receipt__title">💳 Payment Proof</h4>
                      {event.upiId && (
                        <div className="payment-receipt__upi">
                          <span className="payment-receipt__upi-label">Pay to UPI ID:</span>
                          <strong className="payment-receipt__upi-id">{event.upiId}</strong>
                        </div>
                      )}
                      <p className="payment-receipt__hint">
                        Upload a screenshot/photo of your payment (UPI, bank transfer, etc.).
                        Your registration will be approved after the organizer verifies the payment.
                      </p>
                      <div className="event-details__file-upload">
                        <input
                          type="file"
                          className="form-input form-input--sm"
                          onChange={(e) => handleReceiptChange(e.target.files?.[0])}
                          accept="image/*,.pdf"
                        />
                        {paymentReceipt && (
                          <p className="form-help" style={{ marginTop: 4, color: '#38a169' }}>
                            ✅ Payment proof attached
                          </p>
                        )}
                        <p className="form-help">Max file size: 5 MB • Images or PDF</p>
                      </div>
                    </div>
                  )}

                  {!event.isTeamEvent && (
                    <button
                      className="btn-primary btn-primary--lg event-details__action-btn"
                      disabled={!canRegister || registering}
                      onClick={handleRegisterNormal}
                      type="button"
                    >
                      {registering ? (
                        <><span className="spinner spinner--sm" /> Registering…</>
                      ) : (
                        'Register Now'
                      )}
                    </button>
                  )}
                </>
              )}

              {}
              {event.type === 'merchandise' && (
                <>
                  <h3 className="event-details__action-title"> Select Merchandise</h3>

                  {event.merchandiseConfig?.items?.map((item, i) => (
                    <div key={i} className="merch-item">
                      <div className="merch-item__header">
                        <h4 className="merch-item__name">{item.name}</h4>
                        <span className="merch-item__price">₹{item.price}</span>
                      </div>
                      <p className="merch-item__stock">
                        {item.stock > 0
                          ? `${item.stock} in stock`
                          : 'Out of stock'}
                      </p>

                      <div className="merch-item__controls">
                        {item.variants?.length > 0 && (
                          <select
                            className="merch-item__variant"
                            value={merchSelections[i]?.variant || ''}
                            onChange={(e) => updateMerchVariant(i, e.target.value)}
                            disabled={!canRegister || item.stock <= 0}
                          >
                            {item.variants.map((v, j) => (
                              <option key={j} value={v}>{v}</option>
                            ))}
                          </select>
                        )}
                        <div className="merch-item__qty">
                          <button
                            type="button"
                            className="merch-item__qty-btn"
                            disabled={!canRegister || (merchSelections[i]?.quantity || 0) <= 0}
                            onClick={() => updateMerchQuantity(i, (merchSelections[i]?.quantity || 0) - 1)}
                          >
                            −
                          </button>
                          <span className="merch-item__qty-value">
                            {merchSelections[i]?.quantity || 0}
                          </span>
                          <button
                            type="button"
                            className="merch-item__qty-btn"
                            disabled={!canRegister || item.stock <= 0}
                            onClick={() => updateMerchQuantity(i, (merchSelections[i]?.quantity || 0) + 1)}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {merchTotal > 0 && (
                    <>
                      {}
                      {canRegister && (
                        <div className="payment-receipt">
                          <h4 className="payment-receipt__title"> Payment Receipt</h4>
                          {event.upiId && (
                            <div className="payment-receipt__upi">
                              <span className="payment-receipt__upi-label">Pay to UPI ID:</span>
                              <strong className="payment-receipt__upi-id">{event.upiId}</strong>
                            </div>
                          )}
                          <p className="payment-receipt__hint">
                            Upload a screenshot/photo of your payment (UPI, bank transfer, etc.)
                          </p>
                          <div className="event-details__file-upload">
                            <input
                              type="file"
                              className="form-input form-input--sm"
                              onChange={(e) => handleReceiptChange(e.target.files?.[0])}
                              accept="image/*,.pdf"
                            />
                            {paymentReceipt && (
                              <p className="form-help" style={{ marginTop: 4, color: '#38a169' }}>
                                 Receipt attached
                              </p>
                            )}
                            <p className="form-help">Max file size: 5 MB • Images or PDF</p>
                          </div>
                        </div>
                      )}

                      <p className="event-details__total">
                        Total: <strong>₹{merchTotal}</strong>
                      </p>
                    </>
                  )}

                  <button
                    className="btn-primary btn-primary--lg event-details__action-btn"
                    disabled={!canRegister || registering || merchTotal <= 0}
                    onClick={handleBuyMerch}
                    type="button"
                  >
                    {registering ? (
                      <><span className="spinner spinner--sm" /> Processing…</>
                    ) : (
                      'Buy Now'
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {}
      {ticketData && (
        <TicketModal
          registration={ticketData}
          onClose={() => {
            setTicketData(null);
            navigate('/my-events');
          }}
        />
      )}
    </div>
  );
};

export default EventDetails;
