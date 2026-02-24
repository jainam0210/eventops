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

/**
 * All routes below require a valid JWT (protect middleware).
 */

/**
 * @route   GET /api/users/me/events
 * @desc    Get all event registrations for the logged-in user
 * @access  Private
 */
router.get('/me/events', protect, getMyEvents);

/**
 * @route   PUT /api/users/preferences
 * @desc    Update the logged-in user's interests and followed organizers
 * @access  Private
 * @body    { interests?: string[], followedOrganizers?: string[] }
 */
router.put('/preferences', protect, updatePreferences);

/**
 * @route   PUT /api/users/profile
 * @desc    Update the logged-in user's profile (firstName, lastName, contactNumber, collegeName)
 * @access  Private
 */
router.put('/profile', protect, updateProfile);

/**
 * @route   PUT /api/users/change-password
 * @desc    Change the logged-in user's password (requires currentPassword)
 * @access  Private
 */
router.put('/change-password', protect, changePassword);

/**
 * @route   GET /api/users/organizers
 * @desc    Get all organizer accounts (for follow-organizers UI)
 * @access  Private
 */
router.get('/organizers', protect, getAllOrganizers);

/**
 * @route   GET /api/users/organizers/:id
 * @desc    Get a single organizer account by ID
 * @access  Private
 */
router.get('/organizers/:id', protect, getOrganizerById);

module.exports = router;
