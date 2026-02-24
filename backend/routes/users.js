const express = require('express');
const {
  updatePreferences,
  getAllOrganizers,
  getOrganizerById,
  getMyEvents,
  updateProfile,
  changePassword,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/me/events', protect, getMyEvents);

router.put('/preferences', protect, updatePreferences);

router.put('/profile', protect, updateProfile);

router.put('/change-password', protect, changePassword);

router.get('/organizers', protect, getAllOrganizers);

router.get('/organizers/:id', protect, getOrganizerById);

module.exports = router;
