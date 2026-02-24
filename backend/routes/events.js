const express = require('express');
const {
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  getTrendingEvents,
} = require('../controllers/eventController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * All event routes require a valid JWT (protect middleware).
 * Creation / update / delete additionally require the 'organizer' role.
 */

/**
 * @route   POST /api/events
 * @desc    Create a new event (normal or merchandise)
 * @access  Private – Organizer only
 * @body    See eventController.createEvent for full payload docs
 */
router.post('/', protect, authorize('organizer'), createEvent);

/**
 * @route   GET /api/events
 * @desc    Get all events (supports search, type, date range, organizerId, tag filters)
 * @access  Private
 */
router.get('/', protect, getEvents);

/**
 * @route   GET /api/events/trending
 * @desc    Get top 5 trending events by registration count
 * @access  Private
 */
router.get('/trending', protect, getTrendingEvents);

/**
 * @route   GET /api/events/:id
 * @desc    Get a single event by ID (full details including formSchema / merchandiseConfig)
 * @access  Private
 */
router.get('/:id', protect, getEventById);

/**
 * @route   PUT /api/events/:id
 * @desc    Update an existing event (organizer-owner only)
 * @access  Private – Organizer (owner)
 */
router.put('/:id', protect, authorize('organizer'), updateEvent);

/**
 * @route   DELETE /api/events/:id
 * @desc    Delete an event (organizer-owner or admin)
 * @access  Private – Organizer (owner) or Admin
 */
router.delete('/:id', protect, authorize('organizer', 'admin'), deleteEvent);

module.exports = router;
