# Tier B — Advanced Backend Features

This document covers two Tier B backend features:

1. **Real-time Team Chat** — Socket.io rooms with authenticated messaging
2. **Admin-initiated Organizer Password Reset** — Secure random password generation

---

## 1. Real-time Team Chat (Socket.io)

### Architecture Overview

```
┌─────────────────┐         WebSocket          ┌──────────────────────┐
│  React Frontend │ ◄═══════════════════════► │  Express + Socket.io  │
│  (socket.io-    │   auth: { token: JWT }     │  (port 5000)          │
│   client)       │                            │                       │
└─────────────────┘                            └───────┬──────────────┘
                                                       │
                                                       ▼
                                                ┌──────────────┐
                                                │   MongoDB    │
                                                │  (Messages)  │
                                                └──────────────┘
```

The backend HTTP server (`http.createServer(app)`) is shared between
Express REST routes and Socket.io, so both run on port 5000.

### How Socket.io Rooms Isolate Team Chats

Socket.io **rooms** are server-side groupings of sockets. When a user
calls `socket.join(teamId)`, their connection is added to a room keyed
by that team's MongoDB ObjectId string.

Key behaviours:

| Operation | Scope |
|-----------|-------|
| `io.to(teamId).emit('newMessage', data)` | All sockets in the room receive the message |
| `socket.to(teamId).emit('userJoined', data)` | Everyone in the room **except** the sender |
| Messages from one room are **never** leaked to another room | ✅ |

This means Team A's chat is completely isolated from Team B's chat at the
transport layer — a socket that has not joined a specific room will never
receive events emitted to that room.

### Security Measures

#### 1. JWT Authentication Middleware (Connection-level)

Before any socket events can be handled, the server runs
`socketAuthMiddleware` which:

1. Reads the JWT from `socket.handshake.auth.token`.
2. Verifies it with `jwt.verify()` (same secret as Express).
3. Looks up the User document from the decoded ID.
4. Attaches the user to `socket.user` for downstream handlers.
5. **Rejects** the connection with an `Error` if any step fails.

```javascript
// Client connects like this:
const socket = io('http://localhost:5000', {
  auth: { token: localStorage.getItem('token') },
});
```

#### 2. Team Membership Verification (Event-level)

Even after authentication, the `joinTeamRoom` handler performs a **DB
membership check** before allowing `socket.join(teamId)`:

```javascript
const team = await Team.findOne({ _id: teamId, members: socket.user._id });
if (!team) {
  return socket.emit('error', { message: 'You are not a member of this team' });
}
```

This prevents a valid user from joining a room for a team they don't
belong to (e.g., by spoofing a `teamId`).

#### 3. Double-check on `sendMessage`

The `sendMessage` handler also re-verifies team membership before
persisting and broadcasting — belt-and-suspenders security so even if
a client somehow bypasses `joinTeamRoom`, messages won't be stored or
broadcast without valid membership.

### Socket Events Reference

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `joinTeamRoom` | Client → Server | `{ teamId }` | Join a team's chat room |
| `sendMessage` | Client → Server | `{ teamId, text }` | Send a message |
| `newMessage` | Server → Room | `{ _id, teamId, senderId, text, timestamp }` | Broadcast new message |
| `userJoined` | Server → Room | `{ userId, userName, message }` | Notify room of new join |
| `error` | Server → Client | `{ message }` | Error notification |

### Message Persistence

Messages are stored in the `messages` collection via the `Message` model:

| Field | Type | Description |
|-------|------|-------------|
| `teamId` | ObjectId → Team | Room scope |
| `senderId` | ObjectId → User | Author |
| `text` | String (max 2000) | Message body |
| `timestamp` | Date | Defaults to `Date.now` |

A compound index on `{ teamId: 1, timestamp: -1 }` ensures efficient
retrieval of the most recent messages per team.

### Chat History REST Endpoint

```
GET /api/teams/:teamId/messages
Authorization: Bearer <participant JWT>
```

Returns the **last 50 messages** sorted oldest → newest (natural chat
order). The handler verifies the requesting user is a member of the team
before returning any data.

---

## 2. Admin-initiated Organizer Password Reset

### Endpoint

```
POST /api/admin/organizers/:id/reset-password
Authorization: Bearer <admin JWT>
```

### Flow

```
Admin clicks "Reset Password"
  └─► POST /api/admin/organizers/:id/reset-password
        ├─► 1. Find User by :id, verify role === 'organizer'
        ├─► 2. Generate 10-char random password (crypto.randomBytes)
        ├─► 3. Set user.password = plaintext (pre-save hook hashes via bcrypt)
        ├─► 4. Save the document
        └─► 5. Return plaintext password ONCE in the response
```

### Security

- **Route protection:** Guarded by `protect` (JWT verification) and
  `authorize('admin')` (role check). No other role can access this route.
- **Password generation:** Uses `crypto.randomBytes(10)` for
  cryptographically secure randomness. The character set includes
  upper/lowercase letters, digits, and symbols (`@#$!`).
- **Hashing:** The plaintext password is never stored. The User model's
  `pre('save')` hook automatically hashes it with bcrypt (10 salt rounds).
- **One-time visibility:** The plaintext password is returned in the JSON
  response exactly once. There is no endpoint to retrieve it later — if
  lost, the admin must reset again.

### Response Format

```json
{
  "success": true,
  "message": "Password for organizer \"Coding Club\" has been reset successfully.",
  "data": {
    "_id": "...",
    "firstName": "Coding Club",
    "email": "codingclub@fest.iiit.ac.in"
  },
  "credentials": {
    "email": "codingclub@fest.iiit.ac.in",
    "password": "A3kF9q#$!x"
  }
}
```

---

## Files Created / Modified

| File | Action | Purpose |
|------|--------|---------|
| `backend/models/Message.js` | Created | Chat message schema |
| `backend/socket/chatHandler.js` | Created | Socket auth middleware + event handlers |
| `backend/server.js` | Modified | HTTP server + Socket.io initialization |
| `backend/controllers/teamController.js` | Modified | Added `getTeamMessages` |
| `backend/routes/teams.js` | Modified | Added `GET /:teamId/messages` |
| `backend/controllers/adminController.js` | Modified | Added `resetOrganizerPassword` |
| `backend/routes/admin.js` | Modified | Added `POST /organizers/:id/reset-password` |
| `backend/docs/Tier_B_Features.md` | Created | This documentation |
