const { getJwtSecret } = require('../utils/config');
const jwt = require('jsonwebtoken');
const { findUserAcross, findUserById, getModelForRole, Participant, Organizer, Admin } = require('../utils/userLookup');

// Signs and returns a JWT token valid for 30 days for the given user id and role
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, getJwtSecret(), {
    expiresIn: '30d',
  });
};

const IIIT_EMAIL_REGEX = /@(.+\.)?iiit\.ac\.in$/i;

// Creates a new participant account and returns a JWT token
const register = async (req, res) => {
  try {
    const { name, firstName, lastName, email, password, contact, contactNumber, participantType, collegeName } = req.body;

    
    const resolvedFirstName = firstName || (name ? name.split(' ')[0] : undefined);
    const resolvedLastName = lastName || (name ? name.split(' ').slice(1).join(' ') : '');

    
    if (!resolvedFirstName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, and password',
      });
    }

    
    const resolvedParticipantType = participantType || 'IIIT User';

    if (resolvedParticipantType === 'IIIT User') {
      
      if (!IIIT_EMAIL_REGEX.test(email)) {
        return res.status(400).json({
          success: false,
          message:
            'IIIT participants must use an @iiit.ac.in email address.',
        });
      }
    } else if (resolvedParticipantType === 'External') {
      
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

    
    const existing = await findUserAcross({ email });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    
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

// Checks credentials across all user collections and returns a JWT token on success
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    
    const result = await findUserAcross({ email }, '+password');
    if (!result) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }
    const user = result.user;
    const userRole = result.role;

    
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    
    if (userRole === 'organizer') {
      if (user.accountStatus !== 'Active') {
        return res.status(403).json({
          success: false,
          message: 'Your account has been disabled by an admin. Please contact the administrator.',
        });
      }
    }

    
    const token = generateToken(user._id, userRole);

    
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

// Returns the profile of the currently logged-in user
const getMe = async (req, res) => {
  try {
    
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
