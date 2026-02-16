const express = require('express');
const { updatePreferences, getAllOrganizers } = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * All routes below require a valid JWT (protect middleware).
 */

/**
 * @route   PUT /api/users/preferences
 * @desc    Update the logged-in user's interests and followed organizers
 * @access  Private
 * @body    { interests?: string[], followedOrganizers?: string[] }
 */
router.put('/preferences', protect, updatePreferences);

/**
 * @route   GET /api/users/organizers
 * @desc    Get all organizer accounts (for follow-organizers UI)
 * @access  Private
 */
router.get('/organizers', protect, getAllOrganizers);

module.exports = router;
