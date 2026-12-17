const mongoose = require('mongoose');

const formFieldSchema = new mongoose.Schema(
  {
    
    name: {
      type: String,
      trim: true,
      default: '',
    },
    label: {
      type: String,
      required: [true, 'Form field label is required'],
      trim: true,
    },
    fieldType: {
      type: String,
      enum: {
        values: ['text', 'number', 'dropdown', 'checkbox', 'file'],
        message: 'fieldType must be text, number, dropdown, checkbox, or file',
      },
      required: [true, 'Form field type is required'],
    },
    required: {
      type: Boolean,
      default: false,
    },
    options: {
      type: [String],
      default: [],
    },
    
    order: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const merchandiseItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Merchandise item name is required'],
      trim: true,
    },
    variants: {
      type: [String],
      default: [],
    },
    price: {
      type: Number,
      required: [true, 'Merchandise item price is required'],
      min: [0, 'Price cannot be negative'],
    },
    stock: {
      type: Number,
      required: [true, 'Stock count is required'],
      min: [0, 'Stock cannot be negative'],
    },
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    
    name: {
      type: String,
      required: [true, 'Event name is required'],
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Event description is required'],
      trim: true,
    },
    type: {
      type: String,
      enum: {
        values: ['normal', 'merchandise'],
        message: 'Event type must be "normal" or "merchandise"',
      },
      required: [true, 'Event type is required'],
    },
    eligibility: {
      type: [String],
      default: [],
    },
    registrationDeadline: {
      type: Date,
    },
    startDate: {
      type: Date,
    },
    endDate: {
      type: Date,
    },
    registrationLimit: {
      type: Number,
      min: [0, 'Registration limit cannot be negative'],
    },
    organizerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organizer',
      required: [true, 'Organizer ID is required'],
    },
    tags: {
      type: [String],
      default: [],
    },
    price: {
      type: Number,
      required: [true, 'Price is required (use 0 for free events)'],
      default: 0,
      min: [0, 'Price cannot be negative'],
    },

    // UPI ID that participants should pay to for paid events
    upiId: {
      type: String,
      trim: true,
      default: '',
    },

    

    status: {
      type: String,
      enum: {
        values: ['Draft', 'Published', 'Ongoing', 'Completed', 'Closed'],
        message: 'Status must be Draft, Published, Ongoing, Completed, or Closed',
      },
      default: 'Draft',
    },

    

    formLocked: {
      type: Boolean,
      default: false,
    },

    

    manualStatusOverride: {
      type: Boolean,
      default: false,
    },

    
    registrationCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    
    teamsFormed: {
      type: Number,
      default: 0,
      min: 0,
    },

    
    isTeamEvent: {
      type: Boolean,
      default: false,
    },
    minTeamSize: {
      type: Number,
      default: 1,
      min: [1, 'Minimum team size must be at least 1'],
    },
    maxTeamSize: {
      type: Number,
      default: 1,
      min: [1, 'Maximum team size must be at least 1'],
    },

    
    formSchema: {
      type: [formFieldSchema],
      default: undefined, 
    },

    
    merchandiseConfig: {
      items: {
        type: [merchandiseItemSchema],
        default: undefined,
      },
      purchaseLimit: {
        type: Number,
        min: [1, 'Purchase limit must be at least 1'],
      },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Derives the current live status of the event based on stored status and current date
eventSchema.virtual('computedStatus').get(function () {
  const now = new Date();
  const stored = this.status;

  
  if (this.manualStatusOverride) return stored;

  
  if (stored === 'Draft' || stored === 'Closed') return stored;

  
  if (stored === 'Published' && this.startDate && now >= new Date(this.startDate)) {
    
    if (this.endDate && now >= new Date(this.endDate)) return 'Completed';
    return 'Ongoing';
  }

  
  if (stored === 'Ongoing' && this.endDate && now >= new Date(this.endDate)) {
    return 'Completed';
  }

  return stored;
});

// Validates form schema and merchandise config before saving an event document
// Builds a Mongoose ValidationError so callers report pre-save rule violations as 400 responses
const hookValidationError = (message) => {
  const error = new mongoose.Error.ValidationError();
  error.addError('event', new mongoose.Error.ValidatorError({ message, path: 'event' }));
  return error;
};

eventSchema.pre('save', async function () {
  
  if (this.type === 'normal' && this.formSchema && this.formSchema.length > 0) {
    for (const field of this.formSchema) {
      if (field.fieldType === 'dropdown' && (!field.options || field.options.length === 0)) {
        throw hookValidationError(
          `Dropdown field "${field.label}" must have at least one option`
        );
      }
    }
  }

  
  if (this.type === 'merchandise') {
    if (
      !this.merchandiseConfig ||
      !this.merchandiseConfig.items ||
      this.merchandiseConfig.items.length === 0
    ) {
      throw hookValidationError(
        'Merchandise events must have at least one item in merchandiseConfig.items'
      );
    }
  }

  
  if (this.isTeamEvent) {
    if (!this.minTeamSize || !this.maxTeamSize) {
      throw hookValidationError('Team events must specify minTeamSize and maxTeamSize');
    }
    if (this.minTeamSize > this.maxTeamSize) {
      throw hookValidationError('minTeamSize cannot be greater than maxTeamSize');
    }
  }
});

eventSchema.index({ type: 1 });
eventSchema.index({ organizerId: 1 });
eventSchema.index({ tags: 1 });
eventSchema.index({ startDate: 1 });
eventSchema.index({ status: 1 });
eventSchema.index({ organizerId: 1, status: 1 });
eventSchema.index({ name: 'text', description: 'text' });

const Event = mongoose.model('Event', eventSchema);

module.exports = Event;
