const mongoose = require('mongoose');
const crypto = require('crypto');

const teamSchema = new mongoose.Schema(
  {
    
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
    },

    
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: [true, 'Event ID is required'],
    },

    
    leaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Participant',
      required: [true, 'Leader ID is required'],
    },

    
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Participant',
      },
    ],

    

    targetSize: {
      type: Number,
      required: [true, 'Target team size is required'],
      min: [1, 'Target size must be at least 1'],
    },

    

    isComplete: {
      type: Boolean,
      default: false,
    },

    

    joinCode: {
      type: String,
      required: [true, 'Join code is required'],
      unique: true,
    },

    

    formResponses: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

teamSchema.index({ eventId: 1, name: 1 }, { unique: true });

teamSchema.index({ eventId: 1, members: 1 });

// Generates a random 6-character alphanumeric join code
teamSchema.statics.generateJoinCode = function () {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
};

const Team = mongoose.model('Team', teamSchema);

module.exports = Team;
