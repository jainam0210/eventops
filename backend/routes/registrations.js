const express = require('express');
const {
  registerForEvent,
  getMyRegistrations,
  getRegistrationById,
  cancelRegistration,
  getEventRegistrations,
} = require('../controllers/registrationController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/me', protect, getMyRegistrations);

router.get('/event/:eventId', protect, authorize('organizer', 'admin'), getEventRegistrations);

router.get('/:id', protect, getRegistrationById);

router.post('/:eventId', protect, authorize('participant'), registerForEvent);

router.put('/:id/cancel', protect, cancelRegistration);

module.exports = router;
