const mongoose = require('mongoose');

/**
 * PasswordResetRequest Schema
 *
 * Tracks organizer password reset requests through the admin approval workflow.
 *
 * Lifecycle:
 *   1. Organizer submits a reset request with a reason
 *   2. Admin sees all pending requests
 *   3. Admin approves (system auto-generates new password) or rejects with comments
 *   4. Status: Pending → Approved | Rejected
 */
const passwordResetRequestSchema = new mongoose.Schema(
  {
    /** The organizer requesting the reset */
    organizerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organizer',
      required: [true, 'Organizer ID is required'],
    },

    /** Reason for requesting password reset */
    reason: {
      type: String,
      required: [true, 'Reason is required'],
      trim: true,
      maxlength: [500, 'Reason cannot exceed 500 characters'],
    },

    /** Request status lifecycle: Pending → Approved | Rejected */
    status: {
      type: String,
      enum: {
        values: ['Pending', 'Approved', 'Rejected'],
        message: 'Status must be Pending, Approved, or Rejected',
      },
      default: 'Pending',
    },

    /** Admin comments on approval/rejection */
    adminComments: {
      type: String,
      trim: true,
      default: '',
    },

    /** The admin who processed the request */
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },

    /** When the request was processed */
    processedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

/* ── Indexes ──────────────────────────────────────────────────────── */
passwordResetRequestSchema.index({ organizerId: 1, status: 1 });
passwordResetRequestSchema.index({ status: 1, createdAt: -1 });

const PasswordResetRequest = mongoose.model('PasswordResetRequest', passwordResetRequestSchema);

module.exports = PasswordResetRequest;
