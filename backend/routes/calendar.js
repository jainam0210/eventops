const express = require('express');
const { exportSingleEvent, exportBatchEvents } = require('../controllers/calendarController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * @route   GET /api/calendar/registration/:registrationId
 * @desc    Download .ics file for a single registered event
 * @access  Private – Participant
 */
router.get('/registration/:registrationId', protect, authorize('participant'), exportSingleEvent);

/**
 * @route   POST /api/calendar/batch
 * @desc    Download combined .ics file for multiple registered events
 * @access  Private – Participant
 * @body    { registrationIds: ["id1", "id2", ...] }
 */
router.post('/batch', protect, authorize('participant'), exportBatchEvents);

module.exports = router;
