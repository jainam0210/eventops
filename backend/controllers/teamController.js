const Team = require('../models/Team');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Message = require('../models/Message');
const { Participant } = require('../utils/userLookup');
const { v4: uuidv4 } = require('uuid');
const { generateTicketQR } = require('../utils/qrService');
const { sendTicketEmail } = require('../utils/emailService');

// =========================================================================
// createTeam  –  POST /api/teams/create
// =========================================================================

/**
 * @desc    Create a new team for a team event
 * @route   POST /api/teams/create
 * @access  Private – Participant
 *
 * @body    { eventId, teamName }
 *
 * Flow:
 *   1. Validate the event exists and is a team event
 *   2. Ensure the user is not already in a team for this event
 *   3. Generate a unique 6-char joinCode
 *   4. Create the Team document with the user as leader + first member
 *   5. Return the team with joinCode
 */
const createTeam = async (req, res) => {
  try {
    const { eventId, teamName, targetSize, formResponses } = req.body;
    const userId = req.user._id;

    // ── 1. Validate required fields ──────────────────────────────────
    if (!eventId || !teamName || !teamName.trim()) {
      return res.status(400).json({
        success: false,
        message: 'eventId and teamName are required',
      });
    }

    // ── 2. Validate event exists and is a team event ─────────────────
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // ── 2b. Block team creation for Completed/Closed events ─────────
    if (event.status === 'Completed' || event.status === 'Closed') {
      return res.status(400).json({
        success: false,
        message: 'Registration is closed.',
      });
    }

    if (!event.isTeamEvent) {
      return res.status(400).json({
        success: false,
        message: 'This event does not support team registration',
      });
    }

    // ── 3. Check the user is not already in a team for this event ────
    const existingTeam = await Team.findOne({
      eventId,
      members: userId,
    });
    if (existingTeam) {
      return res.status(400).json({
        success: false,
        message: `You are already in team "${existingTeam.name}" for this event`,
      });
    }

    // ── 3b. Validate targetSize ──────────────────────────────────────
    const resolvedTargetSize = Number(targetSize);
    if (!resolvedTargetSize || resolvedTargetSize < event.minTeamSize || resolvedTargetSize > event.maxTeamSize) {
      return res.status(400).json({
        success: false,
        message: `Target team size must be between ${event.minTeamSize} and ${event.maxTeamSize}`,
      });
    }

    // ── 4. Generate a unique joinCode ────────────────────────────────
    let joinCode;
    let codeExists = true;
    while (codeExists) {
      joinCode = Team.generateJoinCode();
      codeExists = await Team.findOne({ joinCode });
    }

    // ── 5. Create team (NO registrations/tickets yet) ──────────────
    const team = await Team.create({
      name: teamName.trim(),
      eventId,
      leaderId: userId,
      members: [userId],
      targetSize: resolvedTargetSize,
      joinCode,
      formResponses: formResponses || {},
    });

    // Check if team is immediately complete (targetSize === 1)
    if (team.members.length === team.targetSize) {
      await completeTeamRegistration(team, event);
    }

    // Populate for the response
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
    console.error('Create Team Error:', error);

    // Handle duplicate team name within same event
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'A team with this name already exists for this event',
      });
    }

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while creating team',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// joinTeam  –  POST /api/teams/join
// =========================================================================

/**
 * @desc    Join an existing team using a join code
 * @route   POST /api/teams/join
 * @access  Private – Participant
 *
 * @body    { eventId, joinCode }
 *
 * Validations:
 *   - Team exists for the given event + joinCode
 *   - Team is not already full (members.length < event.maxTeamSize)
 *   - User is not already in a team for this event
 */
const joinTeam = async (req, res) => {
  try {
    const { eventId, joinCode } = req.body;
    const userId = req.user._id;

    // ── 1. Validate required fields ──────────────────────────────────
    if (!eventId || !joinCode) {
      return res.status(400).json({
        success: false,
        message: 'eventId and joinCode are required',
      });
    }

    // ── 2. Validate event ────────────────────────────────────────────
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // ── 2b. Block team joining for Completed/Closed events ──────────
    if (event.status === 'Completed' || event.status === 'Closed') {
      return res.status(400).json({
        success: false,
        message: 'Registration is closed.',
      });
    }

    if (!event.isTeamEvent) {
      return res.status(400).json({
        success: false,
        message: 'This event does not support team registration',
      });
    }

    // ── 3. Find team by joinCode + eventId ───────────────────────────
    const team = await Team.findOne({ eventId, joinCode });
    if (!team) {
      return res.status(404).json({
        success: false,
        message: 'No team found with this join code for the specified event',
      });
    }

    // ── 4. Check if user is already in a team for this event ─────────
    const existingTeam = await Team.findOne({
      eventId,
      members: userId,
    });
    if (existingTeam) {
      return res.status(400).json({
        success: false,
        message: `You are already in team "${existingTeam.name}" for this event`,
      });
    }

    // ── 5. Check team capacity ───────────────────────────────────────
    if (team.members.length >= event.maxTeamSize) {
      return res.status(400).json({
        success: false,
        message: `Team "${team.name}" is full (max ${event.maxTeamSize} members)`,
      });
    }

    // ── 5b. Check if team is already complete ────────────────────────
    if (team.isComplete) {
      return res.status(400).json({
        success: false,
        message: `Team "${team.name}" is already fully registered`,
      });
    }

    // ── 6. Add user to team ──────────────────────────────────────────
    team.members.push(userId);
    await team.save();

    // ── 7. Completion trigger: mass registration if team is full ─────
    let teamCompleted = false;
    if (team.members.length === team.targetSize) {
      await completeTeamRegistration(team, event);
      teamCompleted = true;
    }

    // Populate for the response
    const populated = await Team.findById(team._id)
      .populate('leaderId', 'firstName lastName email')
      .populate('members', 'firstName lastName email')
      .populate('eventId', 'name minTeamSize maxTeamSize');

    res.status(200).json({
      success: true,
      message: teamCompleted
        ? `Team "${team.name}" is now complete! Tickets have been generated for all ${team.targetSize} members.`
        : `You have joined team "${team.name}" successfully! (${team.members.length}/${team.targetSize} members)`,
      data: populated,
      teamCompleted,
    });
  } catch (error) {
    console.error('Join Team Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while joining team',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getMyTeam  –  GET /api/teams/event/:eventId
// =========================================================================

/**
 * @desc    Get the logged-in user's team for a specific event
 * @route   GET /api/teams/event/:eventId
 * @access  Private – Participant
 *
 * Returns the team document with populated member details,
 * or 404 if the user is not in any team for this event.
 */
const getMyTeam = async (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user._id;

    // Validate event exists
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // Find team where user is a member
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

// =========================================================================
// getTeamMessages  –  GET /api/teams/:teamId/messages
// =========================================================================

/**
 * @desc    Fetch the last 50 chat messages for a team
 * @route   GET /api/teams/:teamId/messages
 * @access  Private – Participant (must be a member of the team)
 *
 * Returns messages sorted by timestamp ascending (oldest → newest)
 * so the UI can render them in natural chat order.
 */
const getTeamMessages = async (req, res) => {
  try {
    const { teamId } = req.params;
    const userId = req.user._id;

    // ── 1. Verify the team exists ────────────────────────────────────
    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({
        success: false,
        message: 'Team not found',
      });
    }

    // ── 2. Verify the user is a member ───────────────────────────────
    const isMember = team.members.some(
      (memberId) => memberId.toString() === userId.toString()
    );
    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: 'You are not a member of this team',
      });
    }

    // ── 3. Fetch the last 50 messages ────────────────────────────────
    const messages = await Message.find({ teamId })
      .sort({ timestamp: -1 })
      .limit(50)
      .populate('senderId', 'firstName lastName email')
      .lean();

    // Reverse so the array is oldest-first (natural chat order)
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

// =========================================================================
// completeTeamRegistration  –  INTERNAL HELPER
// =========================================================================

/**
 * Triggered when team.members.length === team.targetSize.
 * Generates Registration documents, QR codes, and sends ticket emails
 * for EVERY member in the team.
 *
 * @param {Object} team  – Team document (must have members populated or as ObjectIds)
 * @param {Object} event – Event document
 */
const completeTeamRegistration = async (team, event) => {
  // Mark team as complete
  team.isComplete = true;
  await team.save();

  const memberNames = [];

  // Fetch all member user docs
  const members = await Participant.find({ _id: { $in: team.members } }).select(
    'firstName lastName email'
  );

  for (const member of members) {
    memberNames.push(
      `${member.firstName || ''}${member.lastName ? ' ' + member.lastName : ''}`.trim()
    );
  }

  // Generate a Registration for each member
  for (const member of members) {
    // Skip if this member already has a registration for this event
    const existing = await Registration.findOne({
      userId: member._id,
      eventId: event._id,
      status: { $ne: 'Cancelled' },
    });
    if (existing) continue;

    const ticketId = uuidv4();
    const qrDataUrl = await generateTicketQR({
      ticketId,
      userId: member._id.toString(),
      eventId: event._id.toString(),
    });

    await Registration.create({
      ticketId,
      userId: member._id,
      eventId: event._id,
      qrCode: qrDataUrl,
      status: 'Registered',
      totalAmount: event.price || 0,
      teamName: team.name,
      teamMembers: memberNames,
      teamSize: team.targetSize,
      teamId: team._id,
      formResponses: team.formResponses || {},
    });

    // Send ticket email (MUST await — Vercel rule)
    const eventDateStr = event.startDate
      ? new Date(event.startDate).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : 'TBD';

    const userName = `${member.firstName || ''}${member.lastName ? ' ' + member.lastName : ''}`.trim();

    await sendTicketEmail(
      member.email,
      { name: event.name, startDate: event.startDate, type: event.type },
      ticketId,
      qrDataUrl,
      {
        userName,
        eventDate: eventDateStr,
        totalAmount: event.price || 0,
      }
    );
  }

  // Increment event registrationCount by the number of members + teamsFormed
  const updateFields = { $inc: { registrationCount: team.targetSize, teamsFormed: 1 } };
  if (event.status === 'Published' && (event.registrationCount || 0) === 0) {
    updateFields.$set = { formLocked: true };
  }
  await Event.findByIdAndUpdate(event._id, updateFields);
};

// =========================================================================
// getEventTeams  –  GET /api/teams/event/:eventId/all
// =========================================================================

/**
 * @desc    Get all teams for a specific event (organizer dashboard)
 * @route   GET /api/teams/event/:eventId/all
 * @access  Private – Organizer (must own the event)
 *
 * Returns all teams with populated member details, sorted by creation date.
 */
const getEventTeams = async (req, res) => {
  try {
    const { eventId } = req.params;
    const organizerId = req.user._id;

    // Verify event exists and belongs to this organizer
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

    // Fetch all teams for the event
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
