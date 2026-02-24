const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

/**
 * Admin Schema Definition
 *
 * Represents system administrator accounts in the Event Management System.
 * Stored in the 'admins' collection.
 *
 * Fields:
 *   firstName, lastName, email, password  — shared across all roles
 *   (Admin has the most minimal schema — no extra fields needed)
 */
const adminSchema = new mongoose.Schema(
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
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

/* ── Virtual: name ────────────────────────────────────────────────── */
adminSchema.virtual('name').get(function () {
  if (this.lastName) return `${this.firstName} ${this.lastName}`;
  return this.firstName;
});

/* ── Virtual: role (always returns 'admin') ───────────────────────── */
adminSchema.virtual('role').get(function () {
  return 'admin';
});

/* ── Pre-save: hash password ──────────────────────────────────────── */
adminSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

/* ── Instance method: matchPassword ───────────────────────────────── */
adminSchema.methods.matchPassword = async function (enteredPassword) {
  try {
    return await bcrypt.compare(enteredPassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

/* ── Instance method: getPublicProfile ────────────────────────────── */
adminSchema.methods.getPublicProfile = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

const Admin = mongoose.model('Admin', adminSchema);

module.exports = Admin;
