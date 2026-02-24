const mongoose = require('mongoose');

const passwordResetRequestSchema = new mongoose.Schema(
  {
    
    organizerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organizer',
      required: [true, 'Organizer ID is required'],
    },

    
    reason: {
      type: String,
      required: [true, 'Reason is required'],
      trim: true,
      maxlength: [500, 'Reason cannot exceed 500 characters'],
    },

    
    status: {
      type: String,
      enum: {
        values: ['Pending', 'Approved', 'Rejected'],
        message: 'Status must be Pending, Approved, or Rejected',
      },
      default: 'Pending',
    },

    
    adminComments: {
      type: String,
      trim: true,
      default: '',
    },

    
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },

    
    processedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

passwordResetRequestSchema.index({ organizerId: 1, status: 1 });
passwordResetRequestSchema.index({ status: 1, createdAt: -1 });

const PasswordResetRequest = mongoose.model('PasswordResetRequest', passwordResetRequestSchema);

module.exports = PasswordResetRequest;
