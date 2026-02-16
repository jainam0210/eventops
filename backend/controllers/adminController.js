const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Generate JWT Token (same helper used by auth controller)
 */
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'your-secret-key-here', {
    expiresIn: '30d',
  });
};

// =========================================================================
// createOrganizer  –  ADMIN ONLY
// =========================================================================

/**
 * @desc    Create a new Organizer account (Admin-only action)
 * @route   POST /api/admin/create-organizer
 * @access  Private – Admin
 *
 * Why this exists:
 *   Organizers (Clubs, Councils, Fest Teams) cannot self-register.
 *   Only the system Admin can provision Organizer credentials.
 *   Once created, the Organizer uses the normal /api/auth/login endpoint.
 *
 * @body { name, email, password, contact? }
 */
const createOrganizer = async (req, res) => {
  try {
    const { name, email, password, contact } = req.body;

    // ── 1. Validate required fields ──────────────────────────────────
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, and password for the organizer',
      });
    }

    // ── 2. Password strength check ───────────────────────────────────
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters',
      });
    }

    // ── 3. Check duplicate ───────────────────────────────────────────
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    // ── 4. Create organizer account ──────────────────────────────────
    const organizerData = {
      name,
      email,
      password,
      role: 'organizer', // HARDCODED
    };
    if (contact) organizerData.contact = contact;

    const organizer = await User.create(organizerData);

    // ── 5. Return created organizer data (no token – they login separately)
    res.status(201).json({
      success: true,
      message: `Organizer "${organizer.name}" created successfully. They can now login at /api/auth/login.`,
      data: {
        _id: organizer._id,
        name: organizer.name,
        email: organizer.email,
        role: organizer.role,
        contact: organizer.contact || null,
        createdAt: organizer.createdAt,
      },
    });
  } catch (error) {
    console.error('Create Organizer Error:', error);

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
      message: 'Server error while creating organizer',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// listOrganizers  –  ADMIN ONLY
// =========================================================================

/**
 * @desc    List all organizer accounts
 * @route   GET /api/admin/organizers
 * @access  Private – Admin
 */
const listOrganizers = async (req, res) => {
  try {
    const organizers = await User.find({ role: 'organizer' }).select('-password');

    res.status(200).json({
      success: true,
      count: organizers.length,
      data: organizers,
    });
  } catch (error) {
    console.error('List Organizers Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

module.exports = { createOrganizer, listOrganizers };
