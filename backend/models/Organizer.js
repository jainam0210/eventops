const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

/**
 * Organizer Schema Definition
 *
 * Represents organizer accounts (Clubs, Councils, Fest Teams) in the
 * Event Management System.  Stored in the 'organizers' collection.
 *
 * Fields:
 *   firstName, lastName, email, password  — shared across all roles
 *   category, description, contactEmail, contactNumber,
 *   discordWebhookUrl — organizer-specific
 */
const organizerSchema = new mongoose.Schema(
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

    /* ── Organizer-specific fields ────────────────────────────────── */
    category: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    contactEmail: {
      type: String,
      lowercase: true,
      trim: true,
      match: [
        /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
        'Please provide a valid contact email address',
      ],
    },
    contactNumber: {
      type: String,
      trim: true,
      match: [
        /^[0-9]{10}$/,
        'Please provide a valid 10-digit contact number',
      ],
    },

    /**
     * Discord Webhook URL
     * Used to auto-post event announcements to a Discord channel
     * when an event is published.
     */
    discordWebhookUrl: {
      type: String,
      trim: true,
      default: '',
    },

    /**
     * Account status (Admin-managed)
     * Only two states: Active or Disabled. No archive.
     */
    accountStatus: {
      type: String,
      enum: {
        values: ['Active', 'Disabled'],
        message: 'accountStatus must be Active or Disabled',
      },
      default: 'Active',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

/* ── Virtual: name ────────────────────────────────────────────────── */
organizerSchema.virtual('name').get(function () {
  if (this.lastName) return `${this.firstName} ${this.lastName}`;
  return this.firstName;
});

/* ── Virtual: role (always returns 'organizer') ───────────────────── */
organizerSchema.virtual('role').get(function () {
  return 'organizer';
});

/* ── Pre-save: hash password ──────────────────────────────────────── */
organizerSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

/* ── Instance method: matchPassword ───────────────────────────────── */
organizerSchema.methods.matchPassword = async function (enteredPassword) {
  try {
    return await bcrypt.compare(enteredPassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

/* ── Instance method: getPublicProfile ────────────────────────────── */
organizerSchema.methods.getPublicProfile = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

const Organizer = mongoose.model('Organizer', organizerSchema);

module.exports = Organizer;
