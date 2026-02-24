const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { findUserAcross, Organizer, Admin } = require('../utils/userLookup');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const PasswordResetRequest = require('../models/PasswordResetRequest');
const Team = require('../models/Team');
const Message = require('../models/Message');
const Notification = require('../models/Notification');

// Signs and returns a JWT token for the given user id and role
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET || 'your-secret-key-here', {
    expiresIn: '30d',
  });
};

// Generates a random 10-character password for new organizer accounts
const generateSecurePassword = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$!';
  const bytes = crypto.randomBytes(10);
  let password = '';
  for (let i = 0; i < 10; i++) {
    password += chars[bytes[i] % chars.length];
  }
  return password;
};

// Derives a default @fest.iiit.ac.in email from an organizer's name
const generateEmailFromName = (name) => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${slug}@fest.iiit.ac.in`;
};

// Creates a new organizer account and returns a login token
const createOrganizer = async (req, res) => {
  try {
    const { name, firstName, lastName, email, password, contact, contactNumber, category, description, contactEmail } = req.body;

    
    const resolvedFirstName = firstName || (name ? name.split(' ')[0] : undefined);
    const resolvedLastName = lastName || (name ? name.split(' ').slice(1).join(' ') : '');

    
    if (!resolvedFirstName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, and password for the organizer',
      });
    }

    
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters',
      });
    }

    
    const existing = await findUserAcross({ email });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    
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

// Returns all organizer accounts with their current account status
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

// Adds a new organizer account with a generated password and returns credentials
const addOrganizer = async (req, res) => {
  try {
    const { name, category, description } = req.body;

    
    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Organization / Club name is required',
      });
    }

    
    const email = generateEmailFromName(name);

    
    const existing = await findUserAcross({ email });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: `An account with email "${email}" already exists. Choose a different name.`,
      });
    }

    
    const plainPassword = generateSecurePassword();

    
    const organizerData = {
      firstName: name.trim(),
      lastName: '',
      email,
      password: plainPassword, 
    };
    if (category) organizerData.category = category.trim();
    if (description) organizerData.description = description.trim();

    const organizer = await Organizer.create(organizerData);

    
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

// Soft-disables an organizer account so they can no longer log in
const removeOrganizer = async (req, res) => {
  try {
    const organizer = await Organizer.findById(req.params.id);

    if (!organizer) {
      return res.status(404).json({
        success: false,
        message: 'Organizer not found',
      });
    }

    
    const orgEvents = await Event.find({ organizerId: organizer._id }).select('_id');
    const eventIds = orgEvents.map((e) => e._id);

    if (eventIds.length > 0) {
      await Registration.deleteMany({ eventId: { $in: eventIds } });
    }

    
    await Event.deleteMany({ organizerId: organizer._id });

    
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

// Sets a new password for an organizer account directly without a reset flow
const resetOrganizerPassword = async (req, res) => {
  try {
    const organizer = await Organizer.findById(req.params.id).select('+password');

    if (!organizer) {
      return res.status(404).json({
        success: false,
        message: 'Organizer not found',
      });
    }

    
    const newPassword = generateSecurePassword();

    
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
        password: newPassword, 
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

// Returns all pending password reset requests submitted by organizers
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

// Approves or rejects a password reset request and updates the organizer password if approved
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

// Enables or disables an organizer account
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

// Permanently removes an organizer and all their events and related data
const permanentlyDeleteOrganizer = async (req, res) => {
  try {
    const organizer = await Organizer.findById(req.params.id);
    if (!organizer) {
      return res.status(404).json({ success: false, message: 'Organizer not found' });
    }

    
    const events = await Event.find({ organizerId: organizer._id }).select('_id');
    const eventIds = events.map((e) => e._id);

    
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
