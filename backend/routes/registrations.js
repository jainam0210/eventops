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

/**
 * All registration routes require a valid JWT (protect middleware).
 */

/**
 * @route   GET /api/registrations/me
 * @desc    Get all registrations for the logged-in user
 * @access  Private
 */
router.get('/me', protect, getMyRegistrations);

/**
 * @route   GET /api/registrations/event/:eventId
 * @desc    Get all registrations for a specific event (organizer-owner or admin)
 * @access  Private – Organizer (event owner) or Admin
 */
router.get('/event/:eventId', protect, authorize('organizer', 'admin'), getEventRegistrations);

/**
 * @route   GET /api/registrations/:id
 * @desc    Get a single registration by ID (owner or admin)
 * @access  Private
 */
router.get('/:id', protect, getRegistrationById);

/**
 * @route   POST /api/registrations/:eventId
 * @desc    Register for an event / purchase merchandise
 * @access  Private – Participant
 */
router.post('/:eventId', protect, authorize('participant'), registerForEvent);

/**
 * @route   PUT /api/registrations/:id/cancel
 * @desc    Cancel a registration (owner or admin)
 * @access  Private
 */
router.put('/:id/cancel', protect, cancelRegistration);

module.exports = router;
