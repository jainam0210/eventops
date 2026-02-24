const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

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

    

    discordWebhookUrl: {
      type: String,
      trim: true,
      default: '',
    },

    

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

// Returns the full name by joining firstName and lastName
organizerSchema.virtual('name').get(function () {
  if (this.lastName) return `${this.firstName} ${this.lastName}`;
  return this.firstName;
});

// Returns the fixed role string for this model
organizerSchema.virtual('role').get(function () {
  return 'organizer';
});

// Hashes the password before saving if it was changed
organizerSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compares a plain-text password against the stored hash
organizerSchema.methods.matchPassword = async function (enteredPassword) {
  try {
    return await bcrypt.compare(enteredPassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

// Returns the user object without the password field
organizerSchema.methods.getPublicProfile = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

const Organizer = mongoose.model('Organizer', organizerSchema);

module.exports = Organizer;
