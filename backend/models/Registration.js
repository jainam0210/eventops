const mongoose = require('mongoose');

/**
 * Registration Schema Definition
 *
 * Represents a user's registration for an event (normal) or a
 * merchandise purchase.  Each document stores a unique ticketId,
 * a QR code (Base64 data-URL), and the registration status.
 *
 * For merchandise events the `merchandiseSelections` array records
 * the specific item + variant + quantity purchased.
 */

/* ── Merchandise selection sub-schema ───────────────────────────── */
const merchSelectionSchema = new mongoose.Schema(
  {
    itemName: {
      type: String,
      required: true,
      trim: true,
    },
    variant: {
      type: String,
      trim: true,
      default: '',
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

/* ── Main Registration Schema ───────────────────────────────────── */
const registrationSchema = new mongoose.Schema(
  {
    /** UUID v4 ticket identifier – printed on QR code & emails */
    ticketId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Participant',
      required: [true, 'User ID is required'],
    },

    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: [true, 'Event ID is required'],
    },

    /** QR code stored as a Base64 data-URL string */
    qrCode: {
      type: String,
      default: '',
    },

    /**
     * Registration status lifecycle:
     *   Registered → (event happens) → Completed
     *                                → Cancelled (user or admin cancels)
     */
    status: {
      type: String,
      enum: {
        values: ['Registered', 'Completed', 'Cancelled'],
        message: 'Status must be Registered, Completed, or Cancelled',
      },
      default: 'Registered',
    },

    /** Responses to custom form fields (normal events) */
    formResponses: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    /** Team event fields */
    teamName: {
      type: String,
      trim: true,
    },
    teamMembers: {
      type: [String],
      default: undefined,
    },
    teamSize: {
      type: Number,
      min: 1,
    },

    /** Reference to the Team document (Tier-A team management) */
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
    },

    /** Items purchased (merchandise events) */
    merchandiseSelections: {
      type: [merchSelectionSchema],
      default: undefined,
    },

    /** Payment receipt image stored as Base64 string (merchandise events) */
    paymentReceipt: {
      type: String,
    },

    /** Payment proof image stored as Base64 string (paid normal events) */
    paymentProof: {
      type: String,
    },

    /**
     * Payment approval status (merchandise & paid normal events)
     * Lifecycle:  Pending → Approved | Rejected | Refunded
     */
    paymentStatus: {
      type: String,
      enum: {
        values: ['Pending', 'Approved', 'Rejected', 'Refunded'],
        message: 'paymentStatus must be Pending, Approved, Rejected, or Refunded',
      },
      default: 'Pending',
    },

    /** Total amount paid */
    totalAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

/* ── Compound index: one registration per user per event (normal) ── */
registrationSchema.index({ userId: 1, eventId: 1 });

/* ── Index for quick look-ups by event ──────────────────────────── */
registrationSchema.index({ eventId: 1 });

const Registration = mongoose.model('Registration', registrationSchema);

module.exports = Registration;
