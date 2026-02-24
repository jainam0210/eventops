const mongoose = require('mongoose');

/**
 * Message Schema Definition
 *
 * Represents a single chat message within a team room.
 * Messages are scoped to a team (via teamId) and are broadcast
 * in real-time using Socket.io rooms.
 *
 * The REST endpoint  GET /api/teams/:teamId/messages  returns the
 * last 50 messages (sorted newest-first) when a user first opens
 * the chat UI, so they don't miss earlier conversation.
 */
const messageSchema = new mongoose.Schema({
  /** The team this message belongs to */
  teamId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team',
    required: [true, 'Team ID is required'],
    index: true,
  },

  /** The user who sent the message */
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Participant',
    required: [true, 'Sender ID is required'],
  },

  /** Message body */
  text: {
    type: String,
    trim: true,
    maxlength: [2000, 'Message cannot exceed 2000 characters'],
    default: '',
  },

  /** Message type: text, file, or link */
  messageType: {
    type: String,
    enum: ['text', 'file', 'link'],
    default: 'text',
  },

  /** File URL (for file/link messages) */
  fileUrl: {
    type: String,
    trim: true,
    default: '',
  },

  /** Original filename (for file messages) */
  fileName: {
    type: String,
    trim: true,
    default: '',
  },

  /** Timestamp – defaults to now */
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

/* ──────────────────────────────────────────────────────────────────
   Indexes
   ────────────────────────────────────────────────────────────────── */

/** Compound index for efficient "fetch last N messages for a team" */
messageSchema.index({ teamId: 1, timestamp: -1 });

const Message = mongoose.model('Message', messageSchema);

module.exports = Message;
