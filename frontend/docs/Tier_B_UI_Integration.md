# Tier B — UI Integration Guide

## Overview

Tier B adds two frontend features on top of the Tier B backend (Socket.io chat + admin password reset):

| Feature | Component | Files Changed |
|---------|-----------|---------------|
| Real-time Team Chat | `TeamChat.jsx` | `TeamChat.jsx`, `TeamChat.css`, `EventDetails.jsx`, `api.js` |
| Admin Password Reset | — (inline) | `ManageOrganizers.jsx`, `ManageOrganizers.css`, `api.js` |

---

## 1. Real-time Team Chat

### Architecture

```
EventDetails.jsx
  └─ TeamChat.jsx  (rendered when teamData exists)
       ├─ socket.io-client  ← WebSocket to backend
       └─ REST GET /api/teams/:teamId/messages  ← history
```

### Component: `TeamChat.jsx`

**Props:**

| Prop | Type | Description |
|------|------|-------------|
| `teamId` | `string` | The team's MongoDB ObjectId |

**Lifecycle:**

1. **Mount** → Creates a Socket.io connection with JWT auth from `localStorage`.
2. **`connect`** → Emits `joinTeamRoom({ teamId })` to enter the chat room.
3. **REST fetch** → Calls `teamsAPI.getTeamMessages(teamId)` to load the last 50 messages.
4. **`newMessage` listener** → Appends incoming messages to state: `setMessages(prev => [...prev, msg])`.
5. **`userJoined` listener** → Renders a system notification in the chat.
6. **Send** → Emits `sendMessage({ teamId, text })` via the socket.
7. **Unmount** → Removes all listeners and calls `socket.disconnect()` (cleanup).

### useEffect Cleanup Pattern

```jsx
useEffect(() => {
  const socket = io(API_BASE_URL, {
    auth: { token: localStorage.getItem('token') },
    transports: ['websocket', 'polling'],
  });

  socket.on('newMessage', (msg) => {
    setMessages((prev) => [...prev, msg]);
  });

  // ... other listeners

  return () => {
    socket.off('connect');
    socket.off('disconnect');
    socket.off('connect_error');
    socket.off('newMessage');
    socket.off('userJoined');
    socket.off('error');
    socket.disconnect();
  };
}, [teamId]);
```

**Why this matters:** Without the cleanup, navigating away from the page would leave orphaned socket connections, causing memory leaks and duplicate message listeners if the user returns.

### State Flow for Appending Socket Messages

```
Initial state: messages = []

1. REST fetch completes → setMessages(fetchedMessages)
   messages = [msg1, msg2, ..., msg50]

2. Socket emits 'newMessage' → setMessages(prev => [...prev, newMsg])
   messages = [msg1, msg2, ..., msg50, newMsg51]

3. Auto-scroll fires via useEffect on `messages` dependency
   messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
```

### Integration in EventDetails.jsx

The `<TeamChat>` component is rendered inside the team panel's `teamData ?` branch, below the team status card:

```jsx
) : teamData ? (
  <>
    <div className="team-panel__status">
      {/* team info: name, join code, members */}
    </div>

    {/* Real-time Team Chat (Tier B) */}
    <TeamChat teamId={teamData._id} />
  </>
) : (
```

The chat is only visible when:
- The event is a team event (`event.isTeamEvent`)
- The user can register (`canRegister` — logged in as participant)
- The user already has a team (`teamData` is not null)

---

## 2. Admin Password Reset

### Flow

1. Admin clicks **"🔑 Reset Password"** button in the organizers table.
2. A confirmation modal appears warning that the current password will be invalidated.
3. On confirm, calls `adminAPI.resetOrganizerPassword(id)` → `POST /api/admin/organizers/:id/reset-password`.
4. The API returns `{ credentials: { email, password } }` with the new random password.
5. The existing credential modal is reused to display the new credentials.
6. The modal title changes to **"🔑 Password Reset!"** (vs "✅ Organizer Created!" for creation).

### State Additions in ManageOrganizers.jsx

```jsx
const [resetTarget, setResetTarget]   = useState(null);  // organizer obj
const [resetLoading, setResetLoading] = useState(false);
```

### Credential Modal Reuse

The `credModal` state now accepts an optional `isReset` flag:

```jsx
setCredModal({
  name: res.data.data.firstName,
  email: res.data.credentials.email,
  password: res.data.credentials.password,
  isReset: true,  // ← switches modal title
});
```

---

## 3. API Endpoints Added to `api.js`

| Object | Method | Endpoint |
|--------|--------|----------|
| `teamsAPI` | `getTeamMessages(teamId)` | `GET /api/teams/:teamId/messages` |
| `adminAPI` | `resetOrganizerPassword(id)` | `POST /api/admin/organizers/:id/reset-password` |

---

## 4. CSS Files

| File | Naming | Notes |
|------|--------|-------|
| `TeamChat.css` | BEM: `.team-chat__*` | Gradient header matching app theme, chat bubbles, input bar |
| `ManageOrganizers.css` | BEM: `.manage-org__*` | Added `.manage-org__actions`, `.manage-org__reset-btn` styles |

Both files import `shared.css` for consistent base styles.

---

## 5. Dependencies

- **`socket.io-client ^4.8.3`** — already in `package.json` (installed in Tier B backend session)
- No new dependencies required.
