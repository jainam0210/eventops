

const jwt = require('jsonwebtoken');
const { findUserById, getModelForRole } = require('../utils/userLookup');
const Team = require('../models/Team');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const { getJwtSecret } = require('../utils/config');

const MAX_LINK_LENGTH = 2048;

// Accepts only absolute http(s) URLs so shared links cannot carry javascript: or data: payloads
const isSafeHttpUrl = (value) => {
  if (typeof value !== 'string' || value.length > MAX_LINK_LENGTH) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const onlineUsersMap = new Map();

// Verifies the JWT from the socket handshake and attaches the user to the socket
const socketAuthMiddleware = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error('Authentication error: no token provided'));
    }

    const decoded = jwt.verify(token, getJwtSecret());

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
    if (user.role === 'organizer' && user.accountStatus !== 'Active') {
      return next(new Error('Authentication error: account disabled'));
    }

    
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

// Registers all socket event listeners for one connected client
const registerHandlers = (io, socket) => {
  const userId = socket.user._id.toString();
  const userName = socket.user.firstName || 'Unknown';

  
  // Adds the current user to the in-memory online users map for a team room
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

  
  // Removes the current user from the online map and cleans up the team entry if empty
  const removeOnlineUser = (teamId) => {
    if (onlineUsersMap.has(teamId)) {
      onlineUsersMap.get(teamId).delete(userId);
      if (onlineUsersMap.get(teamId).size === 0) {
        onlineUsersMap.delete(teamId);
      }
    }
  };

  
  // Returns the list of online users for a team room as an array
  const getOnlineUsers = (teamId) => {
    if (!onlineUsersMap.has(teamId)) return [];
    return Array.from(onlineUsersMap.get(teamId).values());
  };

  
  // True only for rooms this socket joined after its team membership was verified
  const inRoom = (teamId) => typeof teamId === 'string' && socket.rooms.has(teamId);

  // Re-checks membership in the database; a socket that is no longer a member is removed from the room
  const findMemberTeam = async (teamId) => {
    const team = await Team.findOne({ _id: teamId, members: socket.user._id });
    if (!team && typeof teamId === 'string' && socket.rooms.has(teamId)) {
      socket.leave(teamId);
      removeOnlineUser(teamId);
    }
    return team;
  };

  socket.on('joinTeamRoom', async ({ teamId } = {}) => {
    try {
      if (!teamId) {
        return socket.emit('error', { message: 'teamId is required' });
      }

      
      const team = await findMemberTeam(teamId);
      if (!team) {
        return socket.emit('error', {
          message: 'You are not a member of this team',
        });
      }
      teamId = team._id.toString();

      
      const roomId = team._id.toString();
      socket.teamId = roomId;
      socket.join(roomId);
      addOnlineUser(roomId);
      io.to(roomId).emit('onlineUsers', getOnlineUsers(roomId));
      socket.to(roomId).emit('userJoined', {
        userId,
        userName,
        message: `${userName} has joined the chat`,
      });
    } catch (error) {
      console.error('joinTeamRoom error:', error);
      socket.emit('error', { message: 'Failed to join team room' });
    }
  });

  
  socket.on('leaveTeamRoom', ({ teamId } = {}) => {
    if (!inRoom(teamId)) return;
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

  
  socket.on('typing', ({ teamId, isTyping } = {}) => {
    if (!inRoom(teamId)) return;
    socket.to(teamId).emit('userTyping', {
      userId,
      userName,
      isTyping: !!isTyping,
    });
  });

  
  socket.on('sendMessage', async ({ teamId, text } = {}) => {
    try {
      if (!teamId || typeof text !== 'string' || !text.trim()) {
        return socket.emit('error', {
          message: 'teamId and text are required',
        });
      }

      
      const team = await findMemberTeam(teamId);
      if (!team) {
        return socket.emit('error', {
          message: 'You are not a member of this team',
        });
      }
      teamId = team._id.toString();

      
      const message = await Message.create({
        teamId,
        senderId: socket.user._id,
        text: text.trim(),
        messageType: 'text',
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
        messageType: 'text',
        timestamp: message.timestamp,
      };

      
      io.to(teamId).emit('newMessage', messageData);

      
      
      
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

  
  socket.on('shareLink', async ({ teamId, url, text } = {}) => {
    try {
      if (!teamId || typeof url !== 'string' || !url.trim()) {
        return socket.emit('error', {
          message: 'teamId and url are required',
        });
      }
      if (!isSafeHttpUrl(url.trim())) {
        return socket.emit('error', {
          message: 'Only http:// or https:// links can be shared',
        });
      }

      
      const team = await findMemberTeam(teamId);
      if (!team) {
        return socket.emit('error', {
          message: 'You are not a member of this team',
        });
      }
      teamId = team._id.toString();

      
      const message = await Message.create({
        teamId,
        senderId: socket.user._id,
        text: typeof text === 'string' && text.trim() ? text.trim() : url.trim(),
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

  
  socket.on('disconnect', () => {
    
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
  isSafeHttpUrl,
  socketAuthMiddleware,
  registerHandlers,
};
