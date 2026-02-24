const mongoose = require('mongoose');

/**
 * Notification Schema
 *
 * Each document represents a single unread message notification
 * for a team member who was not in the chat when the message arrived.
 *
 * Notifications are tied to a teamId so they can be bulk-deleted
 * whenever the team (or its parent organizer/event) is removed.
 */
const notificationSchema = new mongoose.Schema(
  {
    /** The participant who should receive this notification */
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Participant',
      required: true,
      index: true,
    },

    /** The team the message belongs to (used for cascade delete) */
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
      index: true,
    },

    /** The event the team belongs to (for display context) */
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
    },

    /** The message that triggered this notification */
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
    },

    /** Name of the person who sent the message */
    senderName: {
      type: String,
      default: 'Unknown',
    },

    /** Short preview of the message text */
    preview: {
      type: String,
      maxlength: 200,
      default: '',
    },

    /** The team's name (denormalised for display without extra joins) */
    teamName: {
      type: String,
      default: 'Team',
    },

    /** The event's name (denormalised) */
    eventName: {
      type: String,
      default: '',
    },

    /** Whether the user has read / dismissed this notification */
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

/* Compound index: fast query for "all unread notifications for user X" */
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = Notification;
