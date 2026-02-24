const jwt = require('jsonwebtoken');
const { findUserAcross, findUserById, getModelForRole, Participant, Organizer, Admin } = require('../utils/userLookup');

/**
 * Generate JWT Token
 * @param {string} id - User ID to encode in the token
 * @returns {string} - Signed JWT token
 */
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET || 'your-secret-key-here', {
    expiresIn: '30d',
  });
};

/**
 * IIIT Email Regex
 * Matches emails ending with @iiit.ac.in (with optional sub-domain)
 * Examples: user@iiit.ac.in, user@students.iiit.ac.in
 */
const IIIT_EMAIL_REGEX = /@(.+\.)?iiit\.ac\.in$/i;

// =========================================================================
// register  –  PUBLIC  –  Participants ONLY
// =========================================================================

/**
 * @desc    Register a new Participant
 * @route   POST /api/auth/register
 * @access  Public
 *
 * STRICT RULES:
 *  1. This endpoint is ONLY for creating Participant accounts.
 *  2. The role is hardcoded to "participant" – no role field accepted.
 *  3. IIIT participants: email MUST match @iiit.ac.in.
 *     External participants: any valid email, but collegeName is required.
 *  4. Admin & Organizer accounts CANNOT be created through this endpoint.
 */
const register = async (req, res) => {
  try {
    const { name, firstName, lastName, email, password, contact, contactNumber, participantType, collegeName } = req.body;

    // Support both legacy 'name' field and new firstName/lastName fields
    const resolvedFirstName = firstName || (name ? name.split(' ')[0] : undefined);
    const resolvedLastName = lastName || (name ? name.split(' ').slice(1).join(' ') : '');

    // ── 1. Validate required fields ──────────────────────────────────
    if (!resolvedFirstName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, and password',
      });
    }

    // ── 2. Enforce IIIT email for IIIT participants ─────────────────
    const resolvedParticipantType = participantType || 'IIIT User';

    if (resolvedParticipantType === 'IIIT User') {
      // IIIT Users must use an @iiit.ac.in email
      if (!IIIT_EMAIL_REGEX.test(email)) {
        return res.status(400).json({
          success: false,
          message:
            'IIIT participants must use an @iiit.ac.in email address.',
        });
      }
    } else if (resolvedParticipantType === 'External') {
      // External participants need a valid email (basic check) + college name
      const basicEmailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!basicEmailRegex.test(email)) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid email address.',
        });
      }
      if (!collegeName || !collegeName.trim()) {
        return res.status(400).json({
          success: false,
          message: 'External participants must provide a college/organization name.',
        });
      }
    }

    // ── 3. Check duplicate (search all collections) ────────────────
    const existing = await findUserAcross({ email });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    // ── 4. Create participant (collection determines role) ───────────
    const userData = {
      firstName: resolvedFirstName,
      lastName: resolvedLastName,
      email,
      password,
      participantType: resolvedParticipantType,
    };
    if (contact || contactNumber) userData.contactNumber = contactNumber || contact;
    if (collegeName) userData.collegeName = collegeName;

    const user = await Participant.create(userData);

    // ── 5. Return token + user data ──────────────────────────────────
    const token = generateToken(user._id, 'participant');

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      data: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        name: user.name,
        email: user.email,
        role: user.role,
        contactNumber: user.contactNumber || null,
        participantType: user.participantType,
        collegeName: user.collegeName || '',
        createdAt: user.createdAt,
      },
      token,
    });
  } catch (error) {
    console.error('Register Error:', error);

    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(', ') });
    }

    res.status(500).json({
      success: false,
      message: 'Server error during registration',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// login  –  PUBLIC  –  ALL roles
// =========================================================================

/**
 * @desc    Authenticate any existing user (Participant, Organizer, Admin)
 * @route   POST /api/auth/login
 * @access  Public
 *
 * Returns the user's role so the frontend can redirect accordingly:
 *   participant → /events
 *   organizer   → /organizer
 *   admin       → /admin
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // ── 1. Validate input ────────────────────────────────────────────
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    // ── 2. Find user across all collections (include password) ─────
    const result = await findUserAcross({ email }, '+password');
    if (!result) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }
    const user = result.user;
    const userRole = result.role;

    // ── 3. Verify password ───────────────────────────────────────────
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // ── 3b. Block disabled organizers ──────────────────────────────
    if (userRole === 'organizer') {
      if (user.accountStatus !== 'Active') {
        return res.status(403).json({
          success: false,
          message: 'Your account has been disabled by an admin. Please contact the administrator.',
        });
      }
    }

    // ── 4. Generate token (with role for efficient lookup) ─────────
    const token = generateToken(user._id, userRole);

    // ── 5. Return token + user data + role ───────────────────────────
    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        name: user.name,
        email: user.email,
        role: user.role,
        contactNumber: user.contactNumber || null,
        participantType: user.participantType,
        collegeName: user.collegeName || '',
        category: user.category || '',
        description: user.description || '',
        contactEmail: user.contactEmail || '',
        interests: user.interests,
        followedOrganizers: user.followedOrganizers,
        createdAt: user.createdAt,
      },
      token,
    });
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during authentication',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getMe  –  PRIVATE  –  any authenticated user
// =========================================================================

/**
 * @desc    Get current logged-in user's profile
 * @route   GET /api/auth/me
 * @access  Private (requires JWT)
 */
const getMe = async (req, res) => {
  try {
    // req.user is already set by protect middleware with the correct model
    const Model = getModelForRole(req.user.role);
    const user = await Model.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({
      success: true,
      data: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        name: user.name,
        email: user.email,
        role: user.role,
        contactNumber: user.contactNumber || null,
        participantType: user.participantType,
        collegeName: user.collegeName || '',
        category: user.category || '',
        description: user.description || '',
        contactEmail: user.contactEmail || '',
        interests: user.interests,
        followedOrganizers: user.followedOrganizers,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    console.error('GetMe Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving user profile',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

module.exports = { register, login, getMe };
