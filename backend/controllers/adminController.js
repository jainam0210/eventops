const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { findUserAcross, Organizer, Admin } = require('../utils/userLookup');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const PasswordResetRequest = require('../models/PasswordResetRequest');
const Team = require('../models/Team');
const Message = require('../models/Message');
const Notification = require('../models/Notification');

/**
 * Generate JWT Token (same helper used by auth controller)
 */
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET || 'your-secret-key-here', {
    expiresIn: '30d',
  });
};

// =========================================================================
// HELPERS
// =========================================================================

/**
 * Generate a secure random password (10 characters, alphanumeric + symbols)
 * Uses crypto.randomBytes for cryptographically secure randomness.
 * @returns {string} 10-character password
 */
const generateSecurePassword = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$!';
  const bytes = crypto.randomBytes(10);
  let password = '';
  for (let i = 0; i < 10; i++) {
    password += chars[bytes[i] % chars.length];
  }
  return password;
};

/**
 * Auto-generate an email address from the organizer name.
 * "Coding Club" → codingclub@fest.iiit.ac.in
 * @param {string} name - Organization name
 * @returns {string} Generated email
 */
const generateEmailFromName = (name) => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${slug}@fest.iiit.ac.in`;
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
    const { name, firstName, lastName, email, password, contact, contactNumber, category, description, contactEmail } = req.body;

    // Support both legacy 'name' field and new firstName/lastName
    const resolvedFirstName = firstName || (name ? name.split(' ')[0] : undefined);
    const resolvedLastName = lastName || (name ? name.split(' ').slice(1).join(' ') : '');

    // ── 1. Validate required fields ──────────────────────────────────
    if (!resolvedFirstName || !email || !password) {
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
    const existing = await findUserAcross({ email });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    // ── 4. Create organizer account ──────────────────────────────────
    const organizerData = {
      firstName: resolvedFirstName,
      lastName: resolvedLastName,
      email,
      password,
    };
    if (contact || contactNumber) organizerData.contactNumber = contactNumber || contact;
    if (category) organizerData.category = category;
    if (description) organizerData.description = description;
    if (contactEmail) organizerData.contactEmail = contactEmail;

    const organizer = await Organizer.create(organizerData);

    // ── 5. Return created organizer data (no token – they login separately)
    res.status(201).json({
      success: true,
      message: `Organizer "${organizer.name}" created successfully. They can now login at /api/auth/login.`,
      data: {
        _id: organizer._id,
        firstName: organizer.firstName,
        lastName: organizer.lastName,
        name: organizer.name,
        email: organizer.email,
        role: organizer.role,
        contactNumber: organizer.contactNumber || null,
        category: organizer.category || '',
        description: organizer.description || '',
        contactEmail: organizer.contactEmail || '',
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
    const organizers = await Organizer.find().select('-password');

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

// =========================================================================
// addOrganizer  –  ADMIN ONLY  (auto-generate email & password)
// =========================================================================

/**
 * @desc    Create an Organizer with auto-generated email + password
 * @route   POST /api/admin/organizers
 * @access  Private – Admin
 *
 * The admin only provides:  name, category (optional), description (optional)
 * Email is derived from name:  "Coding Club" → codingclub@fest.iiit.ac.in
 * Password is a 10-char cryptographically random string.
 * The plaintext password is returned ONCE in the response so the admin can
 * share it with the organizer.
 *
 * @body { name, category?, description? }
 */
const addOrganizer = async (req, res) => {
  try {
    const { name, category, description } = req.body;

    // ── 1. Validate name ─────────────────────────────────────────────
    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Organization / Club name is required',
      });
    }

    // ── 2. Auto-generate email ───────────────────────────────────────
    const email = generateEmailFromName(name);

    // ── 3. Check duplicate ───────────────────────────────────────────
    const existing = await findUserAcross({ email });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: `An account with email "${email}" already exists. Choose a different name.`,
      });
    }

    // ── 4. Auto-generate password ────────────────────────────────────
    const plainPassword = generateSecurePassword();

    // ── 5. Create organizer ──────────────────────────────────────────
    const organizerData = {
      firstName: name.trim(),
      lastName: '',
      email,
      password: plainPassword, // pre-save hook will hash it
    };
    if (category) organizerData.category = category.trim();
    if (description) organizerData.description = description.trim();

    const organizer = await Organizer.create(organizerData);

    // ── 6. Return with plaintext password (shown ONCE) ───────────────
    res.status(201).json({
      success: true,
      message: `Organizer "${organizer.firstName}" created successfully.`,
      data: {
        _id: organizer._id,
        firstName: organizer.firstName,
        name: organizer.firstName,
        email: organizer.email,
        role: organizer.role,
        category: organizer.category || '',
        description: organizer.description || '',
        createdAt: organizer.createdAt,
      },
      credentials: {
        email,
        password: plainPassword,
      },
    });
  } catch (error) {
    console.error('Add Organizer Error:', error);

    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'An organizer with this generated email already exists',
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
// removeOrganizer  –  ADMIN ONLY  (cascade delete events + registrations)
// =========================================================================

/**
 * @desc    Delete an organizer and all their events + registrations
 * @route   DELETE /api/admin/organizers/:id
 * @access  Private – Admin
 */
const removeOrganizer = async (req, res) => {
  try {
    const organizer = await Organizer.findById(req.params.id);

    if (!organizer) {
      return res.status(404).json({
        success: false,
        message: 'Organizer not found',
      });
    }

    // ── Cascade: delete registrations for organizer's events ─────────
    const orgEvents = await Event.find({ organizerId: organizer._id }).select('_id');
    const eventIds = orgEvents.map((e) => e._id);

    if (eventIds.length > 0) {
      await Registration.deleteMany({ eventId: { $in: eventIds } });
    }

    // ── Cascade: delete the organizer's events ───────────────────────
    await Event.deleteMany({ organizerId: organizer._id });

    // ── Delete the organizer account ─────────────────────────────────
    await Organizer.findByIdAndDelete(organizer._id);

    res.status(200).json({
      success: true,
      message: `Organizer "${organizer.firstName}" and ${eventIds.length} event(s) removed.`,
    });
  } catch (error) {
    console.error('Remove Organizer Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while removing organizer',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// resetOrganizerPassword  –  ADMIN ONLY
// =========================================================================

/**
 * @desc    Reset an organizer's password to a new random value
 * @route   POST /api/admin/organizers/:id/reset-password
 * @access  Private – Admin
 *
 * Flow:
 *   1. Find the organizer by ID and verify they are an organizer.
 *   2. Generate a cryptographically secure 10-character password.
 *   3. Set the new password on the User document (pre-save hook hashes it).
 *   4. Return the plaintext password ONCE so the admin can share it.
 */
const resetOrganizerPassword = async (req, res) => {
  try {
    const organizer = await Organizer.findById(req.params.id).select('+password');

    if (!organizer) {
      return res.status(404).json({
        success: false,
        message: 'Organizer not found',
      });
    }

    // Generate a new secure random password
    const newPassword = generateSecurePassword();

    // Set the password (the pre-save hook will hash it via bcrypt)
    organizer.password = newPassword;
    await organizer.save();

    res.status(200).json({
      success: true,
      message: `Password for organizer "${organizer.firstName}" has been reset successfully.`,
      data: {
        _id: organizer._id,
        firstName: organizer.firstName,
        email: organizer.email,
      },
      credentials: {
        email: organizer.email,
        password: newPassword, // plaintext — shown once
      },
    });
  } catch (error) {
    console.error('Reset Organizer Password Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid organizer ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while resetting password',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getPasswordResetRequests  –  GET /api/admin/password-reset-requests
// =========================================================================

/**
 * @desc    Get all password reset requests with organizer details
 * @route   GET /api/admin/password-reset-requests
 * @access  Private – Admin
 * @query   ?status=Pending  – optional filter by status
 */
const getPasswordResetRequests = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    const requests = await PasswordResetRequest.find(filter)
      .populate('organizerId', 'firstName lastName email category')
      .populate('processedBy', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: requests.length,
      data: requests,
    });
  } catch (error) {
    console.error('Get Password Reset Requests Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching password reset requests',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// processPasswordResetRequest  –  PUT /api/admin/password-reset-requests/:id
// =========================================================================

/**
 * @desc    Approve or reject a password reset request
 * @route   PUT /api/admin/password-reset-requests/:id
 * @access  Private – Admin
 *
 * @body    { status: 'Approved' | 'Rejected', comments?: String }
 *
 * On Approve: auto-generates a new password, returns it to admin.
 * On Reject: just updates status with admin comments.
 */
const processPasswordResetRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, comments } = req.body;

    if (!status || !['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'status must be "Approved" or "Rejected"',
      });
    }

    const request = await PasswordResetRequest.findById(id).populate(
      'organizerId',
      'firstName lastName email'
    );
    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'Password reset request not found',
      });
    }

    if (request.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: `Request has already been ${request.status.toLowerCase()}`,
      });
    }

    let newPassword = null;

    if (status === 'Approved') {
      // Generate new password and reset organizer's password
      const organizer = await Organizer.findById(request.organizerId._id).select('+password');
      if (!organizer) {
        return res.status(404).json({
          success: false,
          message: 'Organizer account not found',
        });
      }

      newPassword = generateSecurePassword();
      organizer.password = newPassword;
      await organizer.save();
    }

    // Update the request
    request.status = status;
    request.adminComments = comments ? String(comments).trim() : '';
    request.processedBy = req.user._id;
    request.processedAt = new Date();
    await request.save();

    const responseData = {
      success: true,
      message: `Password reset request ${status.toLowerCase()} successfully`,
      data: {
        _id: request._id,
        status: request.status,
        adminComments: request.adminComments,
        processedAt: request.processedAt,
      },
    };

    if (status === 'Approved') {
      responseData.credentials = {
        email: request.organizerId.email,
        password: newPassword,
      };
    }

    res.status(200).json(responseData);
  } catch (error) {
    console.error('Process Password Reset Request Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid request ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while processing password reset request',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// setOrganizerAccountStatus  –  PATCH /api/admin/organizers/:id/account-status
// =========================================================================

/**
 * @desc    Set an organizer's account status (Active or Disabled)
 * @route   PATCH /api/admin/organizers/:id/account-status
 * @access  Private – Admin
 * @body    { status: 'Active' | 'Disabled' }
 */
const setOrganizerAccountStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!status || !['Active', 'Disabled'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'status must be "Active" or "Disabled"',
      });
    }

    const organizer = await Organizer.findById(req.params.id);
    if (!organizer) {
      return res.status(404).json({ success: false, message: 'Organizer not found' });
    }

    organizer.accountStatus = status;
    await organizer.save();

    res.status(200).json({
      success: true,
      message: `Organizer ${status === 'Disabled' ? 'disabled' : 'enabled'} successfully`,
      data: { _id: organizer._id, accountStatus: organizer.accountStatus },
    });
  } catch (error) {
    console.error('Set Organizer Account Status Error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// =========================================================================
// permanentlyDeleteOrganizer  –  DELETE /api/admin/organizers/:id/permanent
// =========================================================================

const permanentlyDeleteOrganizer = async (req, res) => {
  try {
    const organizer = await Organizer.findById(req.params.id);
    if (!organizer) {
      return res.status(404).json({ success: false, message: 'Organizer not found' });
    }

    // Cascade delete: events, registrations, teams, messages, password reset requests
    const events = await Event.find({ organizerId: organizer._id }).select('_id');
    const eventIds = events.map((e) => e._id);

    // Find all teams for these events to delete their messages
    const teams = await Team.find({ eventId: { $in: eventIds } }).select('_id');
    const teamIds = teams.map((t) => t._id);

    await Message.deleteMany({ teamId: { $in: teamIds } });
    await Notification.deleteMany({ teamId: { $in: teamIds } });
    await Team.deleteMany({ eventId: { $in: eventIds } });
    await Registration.deleteMany({ eventId: { $in: eventIds } });
    await Event.deleteMany({ organizerId: organizer._id });
    await PasswordResetRequest.deleteMany({ organizerId: organizer._id });
    await Organizer.findByIdAndDelete(organizer._id);

    res.status(200).json({
      success: true,
      message: `Organizer "${organizer.firstName}" and all associated data permanently deleted`,
    });
  } catch (error) {
    console.error('Permanently Delete Organizer Error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { createOrganizer, listOrganizers, addOrganizer, removeOrganizer, resetOrganizerPassword, getPasswordResetRequests, processPasswordResetRequest, setOrganizerAccountStatus, permanentlyDeleteOrganizer };
