const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

/**
 * User Schema Definition
 * Represents users in the Event Management System
 *
 * Exactly 3 roles (role switching is strictly prohibited):
 *   1. participant  – IIIT students (must have @iiit.ac.in email)
 *   2. organizer    – Clubs / Councils / Fest Teams (created by Admin)
 *   3. admin        – System-level administrator (seeded via script)
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a name'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Please provide an email'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
        'Please provide a valid email address',
      ],
    },
    password: {
      type: String,
      required: [true, 'Please provide a password'],
      minlength: [6, 'Password must be at least 6 characters long'],
      select: false, // Don't include password in query results by default
    },
    role: {
      type: String,
      enum: {
        values: ['admin', 'organizer', 'participant'],
        message: 'Role must be admin, organizer, or participant',
      },
      default: 'participant',
    },
    contact: {
      type: String,
      trim: true,
      match: [
        /^[0-9]{10}$/,
        'Please provide a valid 10-digit contact number',
      ],
    },
    interests: {
      type: [String],
      default: [],
    },
    followedOrganizers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true, // Automatically add createdAt and updatedAt fields
  }
);

/**
 * Pre-save Hook: Hash Password
 * This middleware runs before saving a user document
 * It hashes the password only if it has been modified
 */
userSchema.pre('save', async function (next) {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('password')) {
    return next();
  }

  try {
    // Generate salt with 10 rounds (higher = more secure but slower)
    const salt = await bcrypt.genSalt(10);
    
    // Hash the password with the generated salt
    this.password = await bcrypt.hash(this.password, salt);
    
    next();
  } catch (error) {
    next(error);
  }
});

/**
 * Instance Method: Match Password
 * Compares the entered password with the hashed password in the database
 * @param {string} enteredPassword - The password to verify
 * @returns {Promise<boolean>} - True if passwords match, false otherwise
 */
userSchema.methods.matchPassword = async function (enteredPassword) {
  try {
    return await bcrypt.compare(enteredPassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

/**
 * Instance Method: Get Public Profile
 * Returns user data without sensitive information
 * @returns {Object} - User profile object without password
 */
userSchema.methods.getPublicProfile = function () {
  const userObject = this.toObject();
  delete userObject.password;
  return userObject;
};

const User = mongoose.model('User', userSchema);

module.exports = User;
