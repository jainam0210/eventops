const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema(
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
    role: {
      type: String,
      enum: {
        values: ['admin', 'organizer', 'participant'],
        message: 'Role must be admin, organizer, or participant',
      },
      default: 'participant',
    },

    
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

    

    discordWebhookUrl: {
      type: String,
      trim: true,
      default: '',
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
    timestamps: true, 
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Returns the user's full name by combining first and last name
userSchema.virtual('name').get(function () {
  if (this.lastName) return `${this.firstName} ${this.lastName}`;
  return this.firstName;
});

// Hashes the password before saving when it has been changed
userSchema.pre('save', async function () {
  
  if (!this.isModified('password')) {
    return;
  }

  
  const salt = await bcrypt.genSalt(10);

  
  this.password = await bcrypt.hash(this.password, salt);
});

// Compares a plain-text password against the stored hash and returns true if they match
userSchema.methods.matchPassword = async function (enteredPassword) {
  try {
    return await bcrypt.compare(enteredPassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

// Returns the user document as a plain object with the password field removed
userSchema.methods.getPublicProfile = function () {
  const userObject = this.toObject();
  delete userObject.password;
  return userObject;
};

const User = mongoose.model('User', userSchema);

module.exports = User;
