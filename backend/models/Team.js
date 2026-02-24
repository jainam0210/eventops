const mongoose = require('mongoose');
const crypto = require('crypto');

/**
 * Team Schema Definition
 *
 * Represents a team formed for a team-based event.
 * A team is scoped to a single event – the same user can lead / join
 * different teams across different events.
 *
 * Lifecycle:
 *   1. Leader creates a team → joinCode is auto-generated
 *   2. Members join by providing the joinCode
 *   3. Team size is enforced against event.minTeamSize / maxTeamSize
 */
const teamSchema = new mongoose.Schema(
  {
    /** Team name – must be unique within the same event */
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
    },

    /** The event this team belongs to */
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: [true, 'Event ID is required'],
    },

    /** The user who created the team */
    leaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Participant',
      required: [true, 'Leader ID is required'],
    },

    /** All team members (includes the leader) */
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Participant',
      },
    ],

    /**
     * Target team size set by the leader at creation time.
     * Must be within event.minTeamSize – event.maxTeamSize.
     * Team is marked complete when members.length === targetSize.
     */
    targetSize: {
      type: Number,
      required: [true, 'Target team size is required'],
      min: [1, 'Target size must be at least 1'],
    },

    /**
     * Becomes true when members.length === targetSize.
     * Triggers mass registration + ticket generation for all members.
     */
    isComplete: {
      type: Boolean,
      default: false,
    },

    /**
     * 6-character alphanumeric join code.
     * Auto-generated on creation via the pre-validate hook.
     * Must be unique across all teams.
     */
    joinCode: {
      type: String,
      required: [true, 'Join code is required'],
      unique: true,
    },

    /**
     * Custom registration form responses filled out by the team leader
     * at team creation time. Stored as a Map of fieldName → value.
     * Used for all team member registrations when team is complete.
     */
    formResponses: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

/* ──────────────────────────────────────────────────────────────────
   Indexes
   ────────────────────────────────────────────────────────────────── */

/** Enforce unique team names per event */
teamSchema.index({ eventId: 1, name: 1 }, { unique: true });

/** Fast lookup: find a user's team for a given event */
teamSchema.index({ eventId: 1, members: 1 });

/* ──────────────────────────────────────────────────────────────────
   Statics
   ────────────────────────────────────────────────────────────────── */

/**
 * Generate a random 6-character alphanumeric join code.
 * Uses crypto.randomBytes for secure randomness.
 * @returns {string} e.g. "A3kF9q"
 */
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
