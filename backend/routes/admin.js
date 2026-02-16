const express = require('express');
const { createOrganizer, listOrganizers } = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * All routes below require:
 *   1. A valid JWT (protect middleware)
 *   2. The user's role to be "admin" (authorize middleware)
 */

/**
 * @route   POST /api/admin/create-organizer
 * @desc    Create a new Organizer account
 * @access  Private – Admin only
 * @body    { name, email, password, contact? }
 */
router.post('/create-organizer', protect, authorize('admin'), createOrganizer);

/**
 * @route   GET /api/admin/organizers
 * @desc    List all organizer accounts
 * @access  Private – Admin only
 */
router.get('/organizers', protect, authorize('admin'), listOrganizers);

module.exports = router;
