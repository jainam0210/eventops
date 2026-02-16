const express = require('express');
const { register, login, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * @route   POST /api/auth/register
 * @desc    Register a new Participant (IIIT students only)
 * @access  Public
 * @body    { name, email, password, contact? }
 * @note    Role is hardcoded to "participant" – no role field accepted
 */
router.post('/register', register);

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate any user (Participant, Organizer, Admin)
 * @access  Public
 * @body    { email, password }
 */
router.post('/login', login);

/**
 * @route   GET /api/auth/me
 * @desc    Get current logged in user profile
 * @access  Private (requires JWT token)
 */
router.get('/me', protect, getMe);

module.exports = router;
