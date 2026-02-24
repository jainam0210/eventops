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

router.post('/create', protect, authorize('participant'), createTeam);

router.post('/join', protect, authorize('participant'), joinTeam);

router.get('/event/:eventId', protect, authorize('participant'), getMyTeam);

router.get('/event/:eventId/all', protect, authorize('organizer'), getEventTeams);

router.get('/:teamId/messages', protect, authorize('participant'), getTeamMessages);

module.exports = router;
