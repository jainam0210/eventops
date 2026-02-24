const express = require('express');
const { exportSingleEvent, exportBatchEvents } = require('../controllers/calendarController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/registration/:registrationId', protect, authorize('participant'), exportSingleEvent);

router.post('/batch', protect, authorize('participant'), exportBatchEvents);

module.exports = router;
