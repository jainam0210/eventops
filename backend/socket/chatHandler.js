/**
 * Socket.io Event Handlers
 *
 * Modular handler module that wires up all real-time events:
 *   • joinTeamRoom  — join a team's chat room (with membership check)
 *   • sendMessage   — persist + broadcast a chat message
 *   • typing        — broadcast typing indicator
 *   • shareLink     — persist + broadcast a link message
 *   • leaveTeamRoom — leave a team's chat room
 *   • disconnect    — cleanup + broadcast offline status
 *
 * Security:
 *   The socket authentication middleware (in server.js) has already
 *   verified the JWT and attached `socket.user` before this code runs.
 *   Room join is further gated by a DB membership check.
 */

const jwt = require('jsonwebtoken');
const { findUserById, getModelForRole } = require('../utils/userLookup');
const Team = require('../models/Team');
const Message = require('../models/Message');
const Notification = require('../models/Notification');

/* ── Online users tracking: Map<teamId, Map<userId, { socketId, userName }>> */
const onlineUsersMap = new Map();

/* ──────────────────────────────────────────────────────────────────
   Socket Authentication Middleware
   ────────────────────────────────────────────────────────────────── */

/**
 * Verifies the JWT passed via handshake auth and attaches the
 * user document to `socket.user`.
 *
 * Client usage:
 *   const socket = io(URL, { auth: { token: '<JWT>' } });
 */
const socketAuthMiddleware = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error('Authentication error: no token provided'));
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'your-secret-key-here'
    );

    let user;
    if (decoded.role) {
      const Model = getModelForRole(decoded.role);
      user = await Model.findById(decoded.id).select('-password');
    }
    if (!user) {
      const result = await findUserById(decoded.id);
      user = result ? result.user : null;
    }
    if (!user) {
      return next(new Error('Authentication error: user not found'));
    }

    // Attach user to the socket instance for downstream handlers
    socket.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return next(new Error('Authentication error: invalid token'));
    }
    if (error.name === 'TokenExpiredError') {
      return next(new Error('Authentication error: token expired'));
    }
    return next(new Error('Authentication error'));
  }
};

/* ──────────────────────────────────────────────────────────────────
   Connection Handler
   ────────────────────────────────────────────────────────────────── */

/**
 * Called once for every authenticated socket connection.
 * Registers event listeners on the individual socket.
 *
 * @param {import('socket.io').Server} io   — the Socket.io server instance
 * @param {import('socket.io').Socket} socket — the connected socket
 */
const registerHandlers = (io, socket) => {
  const userId = socket.user._id.toString();
  const userName = socket.user.firstName || 'Unknown';

  /* ── Helper: add user to online map ───────────────────────────── */
  const addOnlineUser = (teamId) => {
    if (!onlineUsersMap.has(teamId)) {
      onlineUsersMap.set(teamId, new Map());
    }
    onlineUsersMap.get(teamId).set(userId, {
      socketId: socket.id,
      userId,
      userName,
    });
  };

  /* ── Helper: remove user from online map ──────────────────────── */
  const removeOnlineUser = (teamId) => {
    if (onlineUsersMap.has(teamId)) {
      onlineUsersMap.get(teamId).delete(userId);
      if (onlineUsersMap.get(teamId).size === 0) {
        onlineUsersMap.delete(teamId);
      }
    }
  };

  /* ── Helper: get online users array for a team ────────────────── */
  const getOnlineUsers = (teamId) => {
    if (!onlineUsersMap.has(teamId)) return [];
    return Array.from(onlineUsersMap.get(teamId).values());
  };

  /* ── joinTeamRoom ─────────────────────────────────────────────── */
  socket.on('joinTeamRoom', async ({ teamId }) => {
    try {
      if (!teamId) {
        return socket.emit('error', { message: 'teamId is required' });
      }

      // Verify the user is actually a member of this team
      const team = await Team.findOne({
        _id: teamId,
        members: socket.user._id,
      });

      if (!team) {
        return socket.emit('error', {
          message: 'You are not a member of this team',
        });
      }

      // Track which team room this socket is in
      socket.teamId = teamId;

      // Join the Socket.io room keyed by teamId
      socket.join(teamId);

      // Add to online users
      addOnlineUser(teamId);

      // Broadcast updated online users list
      io.to(teamId).emit('onlineUsers', getOnlineUsers(teamId));

      // Notify others in the room
      socket.to(teamId).emit('userJoined', {
        userId,
        userName,
        message: `${userName} has joined the chat`,
      });
    } catch (error) {
      console.error('joinTeamRoom error:', error);
      socket.emit('error', { message: 'Failed to join team room' });
    }
  });

  /* ── leaveTeamRoom ────────────────────────────────────────────── */
  socket.on('leaveTeamRoom', ({ teamId }) => {
    if (!teamId) return;
    socket.leave(teamId);
    removeOnlineUser(teamId);
    io.to(teamId).emit('onlineUsers', getOnlineUsers(teamId));
    socket.to(teamId).emit('userLeft', {
      userId,
      userName,
      message: `${userName} has left the chat`,
    });
    socket.teamId = null;
  });

  /* ── typing ───────────────────────────────────────────────────── */
  socket.on('typing', ({ teamId, isTyping }) => {
    if (!teamId) return;
    socket.to(teamId).emit('userTyping', {
      userId,
      userName,
      isTyping: !!isTyping,
    });
  });

  /* ── sendMessage ──────────────────────────────────────────────── */
  socket.on('sendMessage', async ({ teamId, text }) => {
    try {
      if (!teamId || !text || !text.trim()) {
        return socket.emit('error', {
          message: 'teamId and text are required',
        });
      }

      // Verify membership
      const team = await Team.findOne({
        _id: teamId,
        members: socket.user._id,
      });

      if (!team) {
        return socket.emit('error', {
          message: 'You are not a member of this team',
        });
      }

      // Persist to MongoDB
      const message = await Message.create({
        teamId,
        senderId: socket.user._id,
        text: text.trim(),
        messageType: 'text',
      });

      // Build the broadcast payload
      const messageData = {
        _id: message._id,
        teamId: message.teamId,
        senderId: {
          _id: socket.user._id,
          firstName: socket.user.firstName,
          lastName: socket.user.lastName || '',
          email: socket.user.email,
        },
        text: message.text,
        messageType: 'text',
        timestamp: message.timestamp,
      };

      // Broadcast to everyone in the room (including sender)
      io.to(teamId).emit('newMessage', messageData);

      // ── Create notifications for offline / absent members ──────
      // Wrapped in its own try-catch so notification failures don't
      // affect message delivery.
      try {
        const teamDoc = await Team.findById(teamId)
          .select('members leaderId eventId name')
          .populate('eventId', 'name');

        if (teamDoc) {
          const senderIdStr = socket.user._id.toString();
          const preview = text.trim().length > 100
            ? text.trim().slice(0, 97) + '…'
            : text.trim();
          const teamName = teamDoc.name || 'Team';
          const eventName = teamDoc.eventId?.name || '';
          const eventIdRef = teamDoc.eventId?._id || teamDoc.eventId;

          const otherMembers = teamDoc.members.filter(
            (m) => m.toString() !== senderIdStr
          );

          if (otherMembers.length > 0) {
            const notifDocs = otherMembers.map((memberId) => ({
              userId: memberId,
              teamId,
              eventId: eventIdRef,
              messageId: message._id,
              senderName: `${socket.user.firstName || ''}${socket.user.lastName ? ' ' + socket.user.lastName : ''}`.trim() || 'Unknown',
              preview,
              teamName,
              eventName,
              read: false,
            }));
            await Notification.insertMany(notifDocs, { ordered: false });
          }
        }
      } catch (notifErr) {
        console.error('[Chat] Notification creation error (non-fatal):', notifErr.message);
      }
    } catch (error) {
      console.error('sendMessage error:', error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  /* ── shareLink ────────────────────────────────────────────────── */
  socket.on('shareLink', async ({ teamId, url, text }) => {
    try {
      if (!teamId || !url || !url.trim()) {
        return socket.emit('error', {
          message: 'teamId and url are required',
        });
      }

      // Verify membership
      const team = await Team.findOne({
        _id: teamId,
        members: socket.user._id,
      });

      if (!team) {
        return socket.emit('error', {
          message: 'You are not a member of this team',
        });
      }

      // Persist link message
      const message = await Message.create({
        teamId,
        senderId: socket.user._id,
        text: text ? text.trim() : url.trim(),
        messageType: 'link',
        fileUrl: url.trim(),
      });

      const messageData = {
        _id: message._id,
        teamId: message.teamId,
        senderId: {
          _id: socket.user._id,
          firstName: socket.user.firstName,
          lastName: socket.user.lastName || '',
          email: socket.user.email,
        },
        text: message.text,
        messageType: 'link',
        fileUrl: message.fileUrl,
        timestamp: message.timestamp,
      };

      io.to(teamId).emit('newMessage', messageData);
    } catch (error) {
      console.error('shareLink error:', error);
      socket.emit('error', { message: 'Failed to share link' });
    }
  });

  /* ── disconnect ───────────────────────────────────────────────── */
  socket.on('disconnect', () => {
    // Remove from all online user maps
    const teamId = socket.teamId;
    if (teamId) {
      removeOnlineUser(teamId);
      io.to(teamId).emit('onlineUsers', getOnlineUsers(teamId));
      socket.to(teamId).emit('userLeft', {
        userId,
        userName,
        message: `${userName} has left the chat`,
      });
    }
  });
};

module.exports = {
  socketAuthMiddleware,
  registerHandlers,
};
