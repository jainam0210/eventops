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

router.post('/', protect, authorize('organizer'), createEvent);

router.get('/', protect, getEvents);

router.get('/trending', protect, getTrendingEvents);

router.get('/:id', protect, getEventById);

router.put('/:id', protect, authorize('organizer'), updateEvent);

router.delete('/:id', protect, authorize('organizer', 'admin'), deleteEvent);

module.exports = router;
