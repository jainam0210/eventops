const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

/**
 * Participant Schema Definition
 *
 * Represents participant users (IIIT students & external) in the
 * Event Management System.  Stored in the 'participants' collection.
 *
 * Fields:
 *   firstName, lastName, email, password  — shared across all roles
 *   participantType, collegeName, contactNumber — participant-specific
 *   interests, followedOrganizers — preferences
 */
const participantSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, 'Please provide a first name'],
      trim: true,
    },
    lastName: {
      type: String,
      trim: true,
      default: '',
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
      select: false,
    },

    /* ── Participant-specific fields ──────────────────────────────── */
    participantType: {
      type: String,
      enum: {
        values: ['IIIT User', 'External'],
        message: 'participantType must be "IIIT User" or "External"',
      },
      default: 'IIIT User',
    },
    collegeName: {
      type: String,
      trim: true,
      default: '',
    },
    contactNumber: {
      type: String,
      trim: true,
      match: [
        /^[0-9]{10}$/,
        'Please provide a valid 10-digit contact number',
      ],
    },

    /* ── Preferences ─────────────────────────────────────────────── */
    interests: {
      type: [String],
      default: [],
    },
    followedOrganizers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organizer',
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

/* ── Virtual: name ────────────────────────────────────────────────── */
participantSchema.virtual('name').get(function () {
  if (this.lastName) return `${this.firstName} ${this.lastName}`;
  return this.firstName;
});

/* ── Virtual: role (always returns 'participant') ─────────────────── */
participantSchema.virtual('role').get(function () {
  return 'participant';
});

/* ── Pre-save: hash password ──────────────────────────────────────── */
participantSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

/* ── Instance method: matchPassword ───────────────────────────────── */
participantSchema.methods.matchPassword = async function (enteredPassword) {
  try {
    return await bcrypt.compare(enteredPassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

/* ── Instance method: getPublicProfile ────────────────────────────── */
participantSchema.methods.getPublicProfile = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

const Participant = mongoose.model('Participant', participantSchema);

module.exports = Participant;
