const express = require('express');
const {
  createTeam,
  joinTeam,
  getMyTeam,
  getTeamMessages,
  getEventTeams,
} = require('../controllers/teamController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * All team routes require a valid JWT and participant role.
 */

/**
 * @route   POST /api/teams/create
 * @desc    Create a new team for a team event
 * @access  Private – Participant
 * @body    { eventId, teamName }
 */
router.post('/create', protect, authorize('participant'), createTeam);

/**
 * @route   POST /api/teams/join
 * @desc    Join an existing team using a join code
 * @access  Private – Participant
 * @body    { eventId, joinCode }
 */
router.post('/join', protect, authorize('participant'), joinTeam);

/**
 * @route   GET /api/teams/event/:eventId
 * @desc    Get the logged-in user's team for a specific event
 * @access  Private – Participant
 */
router.get('/event/:eventId', protect, authorize('participant'), getMyTeam);

/**
 * @route   GET /api/teams/event/:eventId/all
 * @desc    Get all teams for an event (organizer dashboard)
 * @access  Private – Organizer (must own the event)
 */
router.get('/event/:eventId/all', protect, authorize('organizer'), getEventTeams);

/**
 * @route   GET /api/teams/:teamId/messages
 * @desc    Fetch the last 50 chat messages for a team
 * @access  Private – Participant (must be a team member)
 */
router.get('/:teamId/messages', protect, authorize('participant'), getTeamMessages);

module.exports = router;
