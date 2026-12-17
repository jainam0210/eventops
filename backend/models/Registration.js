const mongoose = require('mongoose');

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

const registrationSchema = new mongoose.Schema(
  {
    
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

    // 'normal' for event registrations (individual or team), 'merchandise' for orders.
    // Used by the partial unique index below; records created before this field existed have no value.
    registrationType: {
      type: String,
      enum: ['normal', 'merchandise'],
    },

    
    qrCode: {
      type: String,
      default: '',
    },

    

    status: {
      type: String,
      enum: {
        values: ['Registered', 'Completed', 'Cancelled'],
        message: 'Status must be Registered, Completed, or Cancelled',
      },
      default: 'Registered',
    },

    
    formResponses: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    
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

    
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
    },

    
    merchandiseSelections: {
      type: [merchSelectionSchema],
      default: undefined,
    },

    
    paymentReceipt: {
      type: String,
    },

    
    paymentProof: {
      type: String,
    },

    

    paymentStatus: {
      type: String,
      enum: {
        values: ['Pending', 'Approved', 'Rejected', 'Refunded'],
        message: 'paymentStatus must be Pending, Approved, Rejected, or Refunded',
      },
      default: 'Pending',
    },

    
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

registrationSchema.index({ userId: 1, eventId: 1 });

// At most one active (status 'Registered') event registration per participant per event, enforced by the
// database so concurrent requests cannot create duplicates. Cancelled registrations are excluded so users
// can re-register; merchandise orders are excluded because a user may place several orders.
registrationSchema.index(
  { userId: 1, eventId: 1 },
  {
    name: 'uniq_active_event_registration',
    unique: true,
    partialFilterExpression: { status: 'Registered', registrationType: 'normal' },
  }
);

registrationSchema.index({ eventId: 1 });

const Registration = mongoose.model('Registration', registrationSchema);

module.exports = Registration;
