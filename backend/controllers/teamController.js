const Team = require('../models/Team');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Message = require('../models/Message');
const { Participant } = require('../utils/userLookup');
const { v4: uuidv4 } = require('uuid');
const { generateTicketQR } = require('../utils/qrService');
const { sendTicketEmailSafe } = require('../utils/emailService');
const { HttpError, runInTransaction } = require('../utils/transaction');
const {
  PAID_TEAM_EVENT_MESSAGE,
  isPaidTeamEvent,
  assertRegistrationOpen,
  reserveSeats,
  validateFormResponses,
  lockParticipant,
} = require('../utils/registrationRules');

// Applies the registration rules shared by team creation and joining. Returns the event.
const loadTeamEvent = async (eventId) => {
  const event = await Event.findById(eventId);
  if (!event) throw new HttpError(404, 'Event not found');
  if (!event.isTeamEvent) throw new HttpError(400, 'This event does not support team registration');
  assertRegistrationOpen(event);
  if (isPaidTeamEvent(event)) throw new HttpError(400, PAID_TEAM_EVENT_MESSAGE);
  return event;
};

// Rejects a participant who is already in a team, or already registered, for the event
// When given a session (inside a transaction, after lockParticipant) this is the authoritative check;
// without one it only gives early feedback.
const assertNotAlreadyParticipating = async (eventId, userId, session = null) => {
  const existingTeam = await Team.findOne({ eventId, members: userId }).session(session);
  if (existingTeam) {
    throw new HttpError(400, `You are already in team "${existingTeam.name}" for this event`);
  }
  const existingRegistration = await Registration.findOne({
    userId,
    eventId,
    status: { $ne: 'Cancelled' },
  }).session(session);
  if (existingRegistration) {
    throw new HttpError(400, 'You are already registered for this event');
  }
};

// Sends ticket emails after a team registration has been committed; failures are logged only
const sendTeamTicketEmails = async (tickets, event) => {
  const eventDateStr = event.startDate
    ? new Date(event.startDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'TBD';
  for (const t of tickets) {
    await sendTicketEmailSafe(
      t.email,
      { name: event.name, startDate: event.startDate, type: event.type },
      t.ticketId,
      t.qrDataUrl,
      { userName: t.userName, eventDate: eventDateStr, totalAmount: event.price || 0 }
    );
  }
};

const sendTeamError = (res, error, label) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  console.error(`${label} Error:`, error);
  if (error.code === 11000) {
    return res.status(400).json({
      success: false,
      message: 'A team with this name already exists for this event',
    });
  }
  if (error.kind === 'ObjectId' || error.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Invalid event ID format' });
  }
  return res.status(500).json({
    success: false,
    message: `Server error while ${label === 'Create Team' ? 'creating' : 'joining'} team`,
    error: process.env.NODE_ENV === 'development' ? error.message : undefined,
  });
};

// Creates a new team for a team event and returns the join code to share with members
const createTeam = async (req, res) => {
  try {
    const { eventId, teamName, targetSize, formResponses } = req.body;
    const userId = req.user._id;

    if (!eventId || !teamName || typeof teamName !== 'string' || !teamName.trim()) {
      throw new HttpError(400, 'eventId and teamName are required');
    }

    const event = await loadTeamEvent(eventId);
    await assertNotAlreadyParticipating(event._id, userId);

    const resolvedTargetSize = Number(targetSize);
    if (
      !Number.isInteger(resolvedTargetSize) ||
      resolvedTargetSize < event.minTeamSize ||
      resolvedTargetSize > event.maxTeamSize
    ) {
      throw new HttpError(
        400,
        `Target team size must be between ${event.minTeamSize} and ${event.maxTeamSize}`
      );
    }

    // Early feedback only; seats are reserved atomically when the team completes
    if (
      event.registrationLimit &&
      (event.registrationCount || 0) + resolvedTargetSize > event.registrationLimit
    ) {
      throw new HttpError(
        400,
        `Not enough spots for a team of ${resolvedTargetSize}. Only ${Math.max(0, event.registrationLimit - (event.registrationCount || 0))} spot(s) remaining.`
      );
    }

    const cleanFormResponses = validateFormResponses(event.formSchema, formResponses);

    let joinCode;
    let codeExists = true;
    while (codeExists) {
      joinCode = Team.generateJoinCode();
      codeExists = await Team.findOne({ joinCode });
    }

    const { team, tickets } = await runInTransaction(async (session) => {
      // Serializes this participant's concurrent team requests, then re-checks one team per event
      await lockParticipant(userId, session);
      await assertNotAlreadyParticipating(event._id, userId, session);
      const [created] = await Team.create(
        [
          {
            name: teamName.trim(),
            eventId: event._id,
            leaderId: userId,
            members: [userId],
            targetSize: resolvedTargetSize,
            joinCode,
            formResponses: cleanFormResponses,
          },
        ],
        { session }
      );
      let issued = [];
      if (created.members.length === created.targetSize) {
        issued = await completeTeamRegistration(created, event, session);
      }
      return { team: created, tickets: issued };
    });

    await sendTeamTicketEmails(tickets, event);

    const populated = await Team.findById(team._id)
      .populate('leaderId', 'firstName lastName email')
      .populate('members', 'firstName lastName email')
      .populate('eventId', 'name minTeamSize maxTeamSize');

    res.status(201).json({
      success: true,
      message: `Team "${team.name}" created! Share this join code with your teammates.`,
      data: populated,
      joinCode: team.joinCode,
    });
  } catch (error) {
    return sendTeamError(res, error, 'Create Team');
  }
};

// Adds the logged-in user to a team by join code and triggers completion if the team is full
const joinTeam = async (req, res) => {
  try {
    const { eventId, joinCode } = req.body;
    const userId = req.user._id;

    if (!eventId || !joinCode) {
      throw new HttpError(400, 'eventId and joinCode are required');
    }

    const event = await loadTeamEvent(eventId);

    const team = await Team.findOne({ eventId: event._id, joinCode });
    if (!team) {
      throw new HttpError(404, 'No team found with this join code for the specified event');
    }

    await assertNotAlreadyParticipating(event._id, userId);

    if (team.isComplete) {
      throw new HttpError(400, `Team "${team.name}" is already fully registered`);
    }

    const { updatedTeam, tickets } = await runInTransaction(async (session) => {
      await lockParticipant(userId, session);
      await assertNotAlreadyParticipating(event._id, userId, session);
      // Conditional push: concurrent joins cannot take the team past its target size
      const joined = await Team.findOneAndUpdate(
        {
          _id: team._id,
          isComplete: false,
          members: { $ne: userId },
          $expr: { $lt: [{ $size: '$members' }, '$targetSize'] },
        },
        { $push: { members: userId } },
        { new: true, session }
      );
      if (!joined) {
        throw new HttpError(400, `Team "${team.name}" is full`);
      }
      let issued = [];
      if (joined.members.length === joined.targetSize) {
        issued = await completeTeamRegistration(joined, event, session);
      }
      return { updatedTeam: joined, tickets: issued };
    });

    await sendTeamTicketEmails(tickets, event);
    const teamCompleted = tickets.length > 0 || updatedTeam.members.length === updatedTeam.targetSize;

    const populated = await Team.findById(updatedTeam._id)
      .populate('leaderId', 'firstName lastName email')
      .populate('members', 'firstName lastName email')
      .populate('eventId', 'name minTeamSize maxTeamSize');

    res.status(200).json({
      success: true,
      message: teamCompleted
        ? `Team "${updatedTeam.name}" is now complete! Tickets have been generated for all ${updatedTeam.targetSize} members.`
        : `You have joined team "${updatedTeam.name}" successfully! (${updatedTeam.members.length}/${updatedTeam.targetSize} members)`,
      data: populated,
      teamCompleted,
    });
  } catch (error) {
    return sendTeamError(res, error, 'Join Team');
  }
};

// Returns the team the logged-in user belongs to for a given event
const getMyTeam = async (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user._id;

    
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    
    const team = await Team.findOne({
      eventId,
      members: userId,
    })
      .populate('leaderId', 'firstName lastName email')
      .populate('members', 'firstName lastName email')
      .populate('eventId', 'name minTeamSize maxTeamSize');

    if (!team) {
      return res.status(404).json({
        success: false,
        message: 'You are not in any team for this event',
      });
    }

    res.status(200).json({
      success: true,
      data: team,
    });
  } catch (error) {
    console.error('Get My Team Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while fetching team',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// Returns the last 50 chat messages for a team in oldest-first order
const getTeamMessages = async (req, res) => {
  try {
    const { teamId } = req.params;
    const userId = req.user._id;

    
    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({
        success: false,
        message: 'Team not found',
      });
    }

    
    const isMember = team.members.some(
      (memberId) => memberId.toString() === userId.toString()
    );
    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: 'You are not a member of this team',
      });
    }

    
    const messages = await Message.find({ teamId })
      .sort({ timestamp: -1 })
      .limit(50)
      .populate('senderId', 'firstName lastName email')
      .lean();

    
    messages.reverse();

    res.status(200).json({
      success: true,
      count: messages.length,
      data: messages,
    });
  } catch (error) {
    console.error('Get Team Messages Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid team ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while fetching messages',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// Creates a registration and QR code for every member and reserves their seats, inside the caller's
// transaction. If the event lacks capacity the whole team completion (including the last join) is rolled back.
// Returns ticket details for emails to be sent after the transaction commits.
const completeTeamRegistration = async (team, event, session) => {
  const marked = await Team.updateOne(
    { _id: team._id, isComplete: false },
    { $set: { isComplete: true } },
    { session }
  );
  if (marked.modifiedCount !== 1) {
    throw new HttpError(409, 'Team registration is already complete');
  }

  const members = await Participant.find({ _id: { $in: team.members } })
    .select('firstName lastName email')
    .session(session);

  const fullName = (m) => `${m.firstName || ''}${m.lastName ? ' ' + m.lastName : ''}`.trim();
  const memberNames = members.map(fullName);

  const docs = [];
  const tickets = [];
  for (const member of members) {
    const existing = await Registration.findOne({
      userId: member._id,
      eventId: event._id,
      status: { $ne: 'Cancelled' },
    }).session(session);
    if (existing) continue;

    const ticketId = uuidv4();
    const qrDataUrl = await generateTicketQR({
      ticketId,
      userId: member._id.toString(),
      eventId: event._id.toString(),
    });

    docs.push({
      ticketId,
      userId: member._id,
      eventId: event._id,
      registrationType: 'normal',
      qrCode: qrDataUrl,
      status: 'Registered',
      totalAmount: event.price || 0,
      teamName: team.name,
      teamMembers: memberNames,
      teamSize: team.targetSize,
      teamId: team._id,
      formResponses: team.formResponses || {},
    });
    tickets.push({ email: member.email, userName: fullName(member), ticketId, qrDataUrl });
  }

  if (docs.length > 0) {
    await Registration.insertMany(docs, { session });
  }

  const reserved = await reserveSeats(event._id, docs.length, session);
  if (!reserved) {
    throw new HttpError(400, `Not enough spots left for a team of ${docs.length}. The event is full.`);
  }
  await Event.updateOne({ _id: event._id }, { $inc: { teamsFormed: 1 } }, { session });

  return tickets;
};

// Returns all teams for an event with member details for the organizer dashboard
const getEventTeams = async (req, res) => {
  try {
    const { eventId } = req.params;
    const organizerId = req.user._id;

    
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    if (event.organizerId.toString() !== organizerId.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not the organizer of this event',
      });
    }

    
    const teams = await Team.find({ eventId })
      .populate('leaderId', 'firstName lastName email')
      .populate('members', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .lean();

    const summary = {
      totalTeams: teams.length,
      completeTeams: teams.filter((t) => t.isComplete).length,
      incompleteTeams: teams.filter((t) => !t.isComplete).length,
      totalMembers: teams.reduce((acc, t) => acc + t.members.length, 0),
    };

    res.status(200).json({
      success: true,
      summary,
      data: teams,
    });
  } catch (error) {
    console.error('Get Event Teams Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while fetching teams',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

module.exports = {
  createTeam,
  joinTeam,
  getMyTeam,
  getTeamMessages,
  getEventTeams,
};
