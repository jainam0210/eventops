const mongoose = require('mongoose');

/**
 * Event Schema Definition
 * Represents events in the Event Management System
 *
 * This is a **polymorphic** model – a single collection stores two
 * structurally different event types:
 *
 *   1. "normal"      – Standard events with a custom registration form
 *                       (formSchema stores the dynamic fields).
 *   2. "merchandise" – Merchandise / merch-sale events with items,
 *                       variants, stock, and purchase limits.
 *
 * Common fields apply to both types.  Type-specific sub-documents
 * are validated via a pre-save hook so that:
 *   - normal events MUST have at least one formSchema field
 *   - merchandise events MUST have merchandiseConfig with items
 */

/* ──────────────────────────────────────────────────────────────────
   Sub-schemas
   ────────────────────────────────────────────────────────────────── */

/**
 * FormField Schema (for "normal" events)
 * Each object describes one field on the custom registration form.
 *
 * Section 10.4 — Form Builder fields:
 *   name     – internal identifier / label for the field
 *   type     – text | number | dropdown | checkbox | file (maps to fieldType)
 *   required – whether the field is mandatory
 *   options  – choices for dropdown fields
 *   order    – display ordering (lower = first)
 *
 * Example:
 *   { name: "Team Name", label: "Team Name", fieldType: "text", required: true, order: 1 }
 *   { name: "tshirt_size", label: "T-shirt Size", fieldType: "dropdown", options: ["S","M","L"], order: 2 }
 */
const formFieldSchema = new mongoose.Schema(
  {
    /** Internal field identifier (Section 10.4 "name") */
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
    /** Display order — lower numbers appear first */
    order: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

/**
 * MerchandiseItem Schema (for "merchandise" events)
 *
 * Example:
 *   { name: "Fest T-Shirt", variants: ["S","M","L","XL"], price: 499, stock: 100 }
 */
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

/* ──────────────────────────────────────────────────────────────────
   Main Event Schema
   ────────────────────────────────────────────────────────────────── */

const eventSchema = new mongoose.Schema(
  {
    /* ── Common fields ───────────────────────────────────────────── */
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

    /**
     * Event lifecycle status (Section 10.4)
     *
     * State machine:
     *   Draft → Published → Ongoing → Completed
     *                    ↘ Closed (registrations closed, event can still happen)
     */
    status: {
      type: String,
      enum: {
        values: ['Draft', 'Published', 'Ongoing', 'Completed', 'Closed'],
        message: 'Status must be Draft, Published, Ongoing, Completed, or Closed',
      },
      default: 'Draft',
    },

    /**
     * Form lock flag (Section 10.4)
     * When true, formSchema cannot be edited (auto-locked when a Published event
     * has registrations > 0).
     */
    formLocked: {
      type: Boolean,
      default: false,
    },

    /**
     * Manual status override flag.
     * When true the stored `status` is always returned as-is by
     * the computedStatus virtual (no date-based auto-transition).
     */
    manualStatusOverride: {
      type: Boolean,
      default: false,
    },

    /** Running count of active registrations – incremented atomically */
    registrationCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    /** Running count of completed teams (team events only) */
    teamsFormed: {
      type: Number,
      default: 0,
      min: 0,
    },

    /* ── Team event settings ─────────────────────────────────────── */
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

    /* ── Normal-event specifics ──────────────────────────────────── */
    formSchema: {
      type: [formFieldSchema],
      default: undefined, // not set unless type === 'normal'
    },

    /* ── Merchandise-event specifics ─────────────────────────────── */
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

/* ──────────────────────────────────────────────────────────────────
   Virtual: computedStatus
   Determines display status based on timestamps and stored status.
   - Draft / Closed are always respected (manual states).
   - Published → if now >= startDate → Ongoing
   - Published/Ongoing → if now >= endDate → Completed
   ────────────────────────────────────────────────────────────────── */

eventSchema.virtual('computedStatus').get(function () {
  const now = new Date();
  const stored = this.status;

  // If manually overridden, always return stored status as-is
  if (this.manualStatusOverride) return stored;

  // Manual states are always respected
  if (stored === 'Draft' || stored === 'Closed') return stored;

  // If Published and start date has passed → Ongoing
  if (stored === 'Published' && this.startDate && now >= new Date(this.startDate)) {
    // If end date has also passed → Completed
    if (this.endDate && now >= new Date(this.endDate)) return 'Completed';
    return 'Ongoing';
  }

  // If Ongoing and end date has passed → Completed
  if (stored === 'Ongoing' && this.endDate && now >= new Date(this.endDate)) {
    return 'Completed';
  }

  return stored;
});

/* ──────────────────────────────────────────────────────────────────
   Pre-save Validation Hook (Mongoose 9 — no `next` parameter)
   ────────────────────────────────────────────────────────────────── */

eventSchema.pre('save', async function () {
  // Normal events: formSchema is optional, but if provided validate dropdown fields
  if (this.type === 'normal' && this.formSchema && this.formSchema.length > 0) {
    for (const field of this.formSchema) {
      if (field.fieldType === 'dropdown' && (!field.options || field.options.length === 0)) {
        throw new Error(
          `Dropdown field "${field.label}" must have at least one option`
        );
      }
    }
  }

  // Merchandise events must have merchandiseConfig with items
  if (this.type === 'merchandise') {
    if (
      !this.merchandiseConfig ||
      !this.merchandiseConfig.items ||
      this.merchandiseConfig.items.length === 0
    ) {
      throw new Error(
        'Merchandise events must have at least one item in merchandiseConfig.items'
      );
    }
  }

  // Team event validation
  if (this.isTeamEvent) {
    if (!this.minTeamSize || !this.maxTeamSize) {
      throw new Error('Team events must specify minTeamSize and maxTeamSize');
    }
    if (this.minTeamSize > this.maxTeamSize) {
      throw new Error('minTeamSize cannot be greater than maxTeamSize');
    }
  }
});

/* ──────────────────────────────────────────────────────────────────
   Indexes for common queries
   ────────────────────────────────────────────────────────────────── */

eventSchema.index({ type: 1 });
eventSchema.index({ organizerId: 1 });
eventSchema.index({ tags: 1 });
eventSchema.index({ startDate: 1 });
eventSchema.index({ status: 1 });
eventSchema.index({ organizerId: 1, status: 1 });
eventSchema.index({ name: 'text', description: 'text' });

const Event = mongoose.model('Event', eventSchema);

module.exports = Event;
