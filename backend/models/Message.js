const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  
  teamId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team',
    required: [true, 'Team ID is required'],
    index: true,
  },

  
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Participant',
    required: [true, 'Sender ID is required'],
  },

  
  text: {
    type: String,
    trim: true,
    maxlength: [2000, 'Message cannot exceed 2000 characters'],
    default: '',
  },

  
  messageType: {
    type: String,
    enum: ['text', 'file', 'link'],
    default: 'text',
  },

  
  fileUrl: {
    type: String,
    trim: true,
    default: '',
  },

  
  fileName: {
    type: String,
    trim: true,
    default: '',
  },

  
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

messageSchema.index({ teamId: 1, timestamp: -1 });

const Message = mongoose.model('Message', messageSchema);

module.exports = Message;
