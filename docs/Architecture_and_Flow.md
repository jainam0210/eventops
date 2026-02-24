# Architecture & Flow — Fest Management System

> Master reference for the MERN-stack Fest Management System.
> Last updated: February 2026.

---

## 1. System Overview

### 1.1 Stack

| Layer      | Technology                  | Notes                                                     |
| ---------- | --------------------------- | --------------------------------------------------------- |
| Frontend   | React 19 + Vite 7           | SPA on port 5173, BEM CSS, `react-router-dom` v7          |
| Backend    | Express 5 + Node.js 22      | REST API on port 5000, JSON body (10 MB limit)            |
| Database   | MongoDB Atlas (Mongoose 9)  | 6 collections: Users, Events, Registrations, Teams, Messages, Feedback |
| Real-time  | Socket.io 4                 | Team chat — WebSocket with JWT auth handshake             |
| Auth       | JWT (jsonwebtoken)          | 30-day expiry, stored in `localStorage`                   |
| Email      | Nodemailer                  | SMTP transport with inline QR via CID attachment          |
| Webhooks   | Discord Embed API           | Auto-post on event publish via organizer's webhook URL    |

### 1.2 Vercel-Specific Adaptations

| Constraint                | Adaptation                                                       |
| ------------------------- | ---------------------------------------------------------------- |
| Read-only filesystem      | All file uploads (QR codes, payment receipts) stored as **Base64 strings** in MongoDB — no `multer` disk storage |
| Serverless function timeout | All `nodemailer` calls are **`await`ed** — no fire-and-forget    |
| Body size limits          | `express.json({ limit: '10mb' })` to support Base64 payloads    |

### 1.3 Three Strict Roles

```
participant  — Self-registers via /api/auth/register (IIIT @iiit.ac.in or External)
organizer    — Provisioned by Admin only (POST /api/admin/organizers)
admin        — Seeded via scripts/seedAdmin.js (exactly one)
```

Role is **hardcoded at creation time** and cannot be changed. The backend `authorize()` middleware enforces role isolation on every protected route.

---

## 2. User Journey Flows

### 2.1 Participant Journey

```
Register (/register)
  │  POST /api/auth/register  →  role hardcoded to "participant"
  │  JWT returned + stored in localStorage
  ▼
Onboarding (/onboarding)
  │  Select interests (tags) + follow organizers
  │  PUT /api/users/preferences  →  interests[], followedOrganizers[]
  ▼
Browse Events (/events)
  │  GET /api/events?search=&type=&tag=&page=  →  paginated list
  │  GET /api/events/trending  →  top 5 by registrationCount
  ▼
Event Details (/events/:id)
  │  GET /api/events/:id  →  formSchema (normal) or merchandiseConfig (merchandise)
  │
  ├── Normal Event:
  │     Fill custom form fields  →  POST /api/registrations/:eventId
  │     { formResponses: { ... } }
  │     ← ticketId + qrCode (Base64) + confirmation email (await)
  │
  ├── Team Event:
  │     Create team  →  POST /api/teams/create  { eventId, teamName }
  │     ← joinCode (6-char alphanumeric)
  │     Share joinCode with teammates
  │     Teammates  →  POST /api/teams/join  { eventId, joinCode }
  │     ← team.members.length checked against event.maxTeamSize
  │
  │     Team Chat (Socket.io):
  │       1. Connect with JWT auth  →  socket.handshake.auth.token
  │       2. Emit joinTeamRoom({ teamId })  →  server verifies membership
  │       3. Emit sendMessage({ teamId, text })  →  persisted to Messages
  │       4. Listen newMessage  →  real-time broadcast to room
  │       5. useEffect cleanup: socket.disconnect() on unmount
  │
  └── Merchandise Event:
        Select items + variants + quantities
        Upload payment receipt (Base64)
        POST /api/registrations/:eventId
        { merchandiseSelections: [...], paymentReceipt: "<base64>" }
        ← Stock decremented atomically via $inc with $elemMatch guard
        ← paymentStatus = "Pending" (awaits organizer review)
  ▼
My Events (/my-events)
  │  GET /api/registrations/me  →  all registrations with populated event
  │  Tabs: Upcoming | Merchandise | Past Events
  │  "View Ticket" → QR modal
  │  "Cancel" → PUT /api/registrations/:id/cancel  (restores stock for merch)
  ▼
Post-Event Feedback (Tier C — Completed events only)
  │  "Leave Anonymous Feedback" button appears when:
  │    event.status === 'Completed' AND
  │    reg.status !== 'Cancelled' AND
  │    !reg.hasProvidedFeedback
  │  FeedbackModal: 5-star rating + optional comments (max 2000 chars)
  │  POST /api/events/:eventId/feedback  { rating, comments }
  │  ← MongoDB transaction: Feedback created (NO userId) + Registration.hasProvidedFeedback = true
  │  ← Optimistic UI: feedbackGiven Set hides button instantly
```

### 2.2 Organizer Journey

```
Login (/login)
  │  POST /api/auth/login  →  role = "organizer"
  │  Frontend redirects to /organizer
  ▼
Organizer Dashboard (/organizer)
  │  GET /api/organizer/events  →  all events created by this organizer
  │  GET /api/organizer/analytics  →  global aggregated stats (MongoDB aggregation)
  │  Event carousel with status badges + quick actions
  ▼
Create Event (/organizer/create-event)
  │  POST /api/events
  │  Normal: { name, description, type: "normal", formSchema: [...], price, ... }
  │  Merchandise: { type: "merchandise", merchandiseConfig: { items: [...] }, ... }
  │  Team: { isTeamEvent: true, minTeamSize, maxTeamSize }
  │
  │  Discord Webhook:
  │    If event created with status=Published AND organizer has discordWebhookUrl
  │    → Rich embed auto-posted to Discord channel
  ▼
Manage Event (/organizer/manage/:id)
  │  Tabs: Overview | Analytics | Participants | Approvals* | Feedback**
  │
  │  Overview:
  │    Status state machine: Draft → Published → Ongoing → Completed → Closed
  │    PUT /api/events/:id  { status: "Published" }
  │    Draft → Published triggers Discord webhook
  │    formLocked auto-set when Published event has registrations > 0
  │
  │  Analytics:
  │    GET /api/organizer/events/:eventId/analytics
  │    Registrations, attendance rate, revenue, team stats
  │
  │  Participants:
  │    GET /api/organizer/events/:eventId/participants?search=&status=&page=
  │    Search by name/email, filter by status, paginated
  │    Export CSV: GET /api/organizer/events/:eventId/export
  │
  │  *Approvals (merchandise events only):
  │    GET /api/organizer/events/:eventId/payments  →  pending registrations
  │    Review Base64 receipt images in modal
  │    PUT /api/organizer/events/:eventId/payments/:registrationId
  │    { status: "Approved" }  →  payment confirmed
  │    { status: "Rejected" }  →  stock restored atomically via $inc
  │
  │  **Feedback (Completed events only):
  │    GET /api/organizer/events/:eventId/feedback
  │    Summary: averageRating, totalReviews
  │    Rating distribution bar chart (5★ → 1★)
  │    Scrollable comments list with "🔒 Anonymous" badges
  ▼
Edit Event (/organizer/edit/:id)
  │  PUT /api/events/:id
  │  Status-based editing rules enforced:
  │    Draft:     Free edits to all fields
  │    Published: Only description, extend deadline, increase limit, status
  │    Published + registrations > 0: formSchema LOCKED (formLocked=true)
  │    Ongoing/Completed: Status changes only
  │    Closed:    No edits allowed
  ▼
Organizer Profile (/organizer/profile)
  │  GET /api/organizer/profile
  │  PUT /api/organizer/profile  →  firstName, category, description,
  │    contactEmail, contactNumber, discordWebhookUrl
  │  Strict block: email, role, password silently stripped
```

### 2.3 Admin Journey

```
Login (/login)
  │  POST /api/auth/login  →  role = "admin"
  │  Frontend redirects to /admin
  ▼
Admin Dashboard (/admin)
  │  Overview stats: total users, organizers, events
  ▼
Manage Organizers (/admin/organizers)
  │
  ├── Provision Organizer:
  │     POST /api/admin/organizers
  │     { name, category?, description? }
  │     ← Auto-generated email: "codingclub@fest.iiit.ac.in"
  │     ← Auto-generated password: 10-char crypto-random
  │     ← Credentials returned ONCE (plaintext) for admin to share
  │
  ├── Remove Organizer:
  │     DELETE /api/admin/organizers/:id
  │     ← Cascade: deletes all events + registrations
  │
  └── Reset Password:
        POST /api/admin/organizers/:id/reset-password
        ← New 10-char random password returned once
```

---

## 3. Database Relational Map

```
┌─────────────┐
│    User      │
│─────────────│
│ _id          │ ◄──────────────────────────────────────┐
│ firstName    │                                         │
│ lastName     │                                         │
│ email (uniq) │                                         │
│ password     │   (hashed, select: false)               │
│ role         │   participant | organizer | admin        │
│ interests[]  │                                         │
│ followedOrganizers[] ──► [User._id] (organizers)       │
│ discordWebhookUrl │   (organizer-only)                 │
└──────┬───────┘                                         │
       │                                                 │
       │ organizerId                                     │
       ▼                                                 │
┌─────────────────┐                                      │
│     Event        │                                     │
│─────────────────│                                      │
│ _id              │ ◄────────────────────┐              │
│ name             │                      │              │
│ type             │  normal | merchandise│              │
│ status           │  Draft → Published → │              │
│                  │  Ongoing → Completed │              │
│ organizerId ────►│  User._id            │              │
│ formSchema[]     │  (normal events)     │              │
│ formLocked       │  auto-locked on regs │              │
│ merchandiseConfig│  (merchandise events)│              │
│   items[{name,   │                      │              │
│    variants[],   │                      │              │
│    price, stock}]│  ← atomic $inc       │              │
│ isTeamEvent      │                      │              │
│ minTeamSize      │                      │              │
│ maxTeamSize      │                      │              │
│ registrationCount│  ← atomic $inc       │              │
│ registrationLimit│                      │              │
└──────────────────┘                      │              │
       │                                  │              │
       │ eventId                          │              │
       ▼                                  │              │
┌──────────────────┐                      │              │
│  Registration     │                     │              │
│──────────────────│                      │              │
│ _id               │                     │              │
│ ticketId (UUIDv4) │  unique             │              │
│ userId ──────────►│  User._id ──────────┼──────────────┘
│ eventId ─────────►│  Event._id ─────────┘
│ qrCode            │  Base64 data-URL
│ status            │  Registered | Completed | Cancelled
│ formResponses     │  Mixed (custom form answers)
│ teamName          │  (team events)
│ teamMembers[]     │  string names
│ teamId ──────────►│  Team._id
│ merchandiseSelections[] │  [{itemName, variant, qty, unitPrice}]
│ paymentReceipt    │  Base64 string
│ paymentStatus     │  Pending | Approved | Rejected
│ totalAmount       │
│ hasProvidedFeedback│  boolean (Tier C)
└──────────────────┘
       │
       │ teamId
       ▼
┌──────────────────┐
│     Team          │
│──────────────────│
│ _id               │ ◄──────────────────┐
│ name              │  unique per event   │
│ eventId ─────────►│  Event._id          │
│ leaderId ────────►│  User._id           │
│ members[] ───────►│  [User._id]         │
│ joinCode          │  6-char unique      │
└──────────────────┘                      │
       │                                  │
       │ teamId                           │
       ▼                                  │
┌──────────────────┐                      │
│    Message        │                     │
│──────────────────│                      │
│ _id               │                     │
│ teamId ──────────►│  Team._id ──────────┘
│ senderId ────────►│  User._id
│ text              │  max 2000 chars
│ timestamp         │
└──────────────────┘

┌──────────────────┐
│   Feedback        │   ← NO userId (anonymous by design)
│──────────────────│
│ _id               │
│ eventId ─────────►│  Event._id
│ rating            │  1–5 integer
│ comments          │  max 2000 chars
│ timestamp         │
└──────────────────┘
   ▲
   │  Duplicate prevention:
   │  Registration.hasProvidedFeedback = true
   │  (set atomically via MongoDB transaction)
```

---

## 4. API Route Map

### Public Routes

| Method | Route                        | Handler                | Purpose                     |
| ------ | ---------------------------- | ---------------------- | --------------------------- |
| POST   | `/api/auth/register`         | `authController.register` | Create participant account  |
| POST   | `/api/auth/login`            | `authController.login`    | Authenticate any role       |

### Protected Routes (any authenticated user)

| Method | Route                        | Handler                          | Purpose                        |
| ------ | ---------------------------- | -------------------------------- | ------------------------------ |
| GET    | `/api/auth/me`               | `authController.getMe`           | Current user profile           |
| GET    | `/api/events`                | `eventController.getEvents`      | Browse events (search/filter)  |
| GET    | `/api/events/trending`       | `eventController.getTrendingEvents` | Top 5 events              |
| GET    | `/api/events/:id`            | `eventController.getEventById`   | Event details                  |
| PUT    | `/api/users/preferences`     | `userController.updatePreferences` | Interests + follows          |
| PUT    | `/api/users/profile`         | `userController.updateProfile`   | Edit name, contact, college    |
| PUT    | `/api/users/change-password` | `userController.changePassword`  | Change password                |
| GET    | `/api/users/organizers`      | `userController.getAllOrganizers` | List organizers (for follow)   |
| GET    | `/api/users/organizers/:id`  | `userController.getOrganizerById`| Single organizer detail        |

### Participant-Only Routes

| Method | Route                                  | Handler                            | Purpose                       |
| ------ | -------------------------------------- | ---------------------------------- | ----------------------------- |
| POST   | `/api/registrations/:eventId`          | `registrationController.registerForEvent` | Register / buy merch   |
| GET    | `/api/registrations/me`                | `registrationController.getMyRegistrations` | My registrations     |
| PUT    | `/api/registrations/:id/cancel`        | `registrationController.cancelRegistration` | Cancel registration  |
| POST   | `/api/teams/create`                    | `teamController.createTeam`        | Create team                   |
| POST   | `/api/teams/join`                      | `teamController.joinTeam`          | Join team via code            |
| GET    | `/api/teams/event/:eventId`            | `teamController.getMyTeam`         | Get my team for event         |
| GET    | `/api/teams/:teamId/messages`          | `teamController.getTeamMessages`   | Fetch chat history            |
| POST   | `/api/events/:eventId/feedback`        | `feedbackController.submitFeedback`| Submit anonymous feedback     |

### Organizer-Only Routes

| Method | Route                                                | Handler                                    | Purpose                    |
| ------ | ---------------------------------------------------- | ------------------------------------------ | -------------------------- |
| GET    | `/api/organizer/events`                              | `organizerController.getMyEvents`          | My events                  |
| GET    | `/api/organizer/analytics`                           | `organizerController.getGlobalAnalytics`   | Global analytics           |
| GET    | `/api/organizer/events/:eventId/analytics`           | `organizerController.getEventAnalytics`    | Event analytics            |
| GET    | `/api/organizer/events/:eventId/participants`        | `organizerController.getParticipants`      | Search participants        |
| GET    | `/api/organizer/events/:eventId/export`              | `organizerController.exportParticipantsCSV`| CSV export                 |
| GET    | `/api/organizer/events/:eventId/payments`            | `organizerController.reviewPayments`       | Pending payments           |
| PUT    | `/api/organizer/events/:eventId/payments/:regId`     | `organizerController.approveRejectPayment` | Approve / reject           |
| GET    | `/api/organizer/events/:eventId/feedback`            | `organizerController.getEventFeedback`     | View feedback              |
| GET    | `/api/organizer/profile`                             | `organizerController.getProfile`           | Get profile                |
| PUT    | `/api/organizer/profile`                             | `organizerController.updateProfile`        | Update profile             |
| POST   | `/api/events`                                        | `eventController.createEvent`              | Create event               |
| PUT    | `/api/events/:id`                                    | `eventController.updateEvent`              | Update event               |
| DELETE | `/api/events/:id`                                    | `eventController.deleteEvent`              | Delete event               |

### Admin-Only Routes

| Method | Route                                        | Handler                                   | Purpose                    |
| ------ | -------------------------------------------- | ----------------------------------------- | -------------------------- |
| POST   | `/api/admin/organizers`                      | `adminController.addOrganizer`            | Provision organizer (auto) |
| POST   | `/api/admin/create-organizer`                | `adminController.createOrganizer`         | Provision organizer (manual)|
| GET    | `/api/admin/organizers`                      | `adminController.listOrganizers`          | List all organizers        |
| DELETE | `/api/admin/organizers/:id`                  | `adminController.removeOrganizer`         | Remove + cascade delete    |
| POST   | `/api/admin/organizers/:id/reset-password`   | `adminController.resetOrganizerPassword`  | Reset password             |

---

## 5. Frontend Route Structure

```
/login            → PublicRoute  → LoginPage
/register         → PublicRoute  → RegisterPage
                     (logged-in organizers/admins are redirected away)

/my-events        → RoleRoute(participant)  → ParticipantDashboard
/events           → ProtectedRoute          → BrowseEvents
/events/:id       → ProtectedRoute          → EventDetails
/clubs            → ProtectedRoute          → OrganizersList
/clubs/:id        → ProtectedRoute          → OrganizerDetail
/onboarding       → RoleRoute(participant)  → OnboardingPage
/profile          → ProtectedRoute          → ProfilePage

/organizer        → RoleRoute(organizer)    → OrganizerDashboard
/organizer/create-event  → RoleRoute(organizer)  → CreateEventPage
/organizer/events/:id    → RoleRoute(organizer)  → OrganizerEventDetail
/organizer/manage/:id    → RoleRoute(organizer)  → ManageEvent
/organizer/edit/:id      → RoleRoute(organizer)  → CreateEditEvent
/organizer/ongoing       → RoleRoute(organizer)  → OngoingEvents
/organizer/profile       → RoleRoute(organizer)  → OrganizerProfile

/admin            → RoleRoute(admin)        → AdminDashboard
/admin/organizers → RoleRoute(admin)        → ManageOrganizers

/                 → DashboardRedirect (role-based home)
/*                → DashboardRedirect (catch-all)
```

---

## 6. Security Summary

| Concern               | Implementation                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------ |
| Authentication         | JWT in `Authorization: Bearer <token>`, verified by `protect` middleware             |
| Role Authorization     | `authorize(...roles)` middleware factory checks `req.user.role`                       |
| Password Security      | bcrypt hashing via `User.pre('save')` hook, `select: false` on password field        |
| Registration Endpoint  | Role hardcoded to `participant` — server ignores any `role` field in request body     |
| Organizer Creation     | Admin-only endpoint — `authorize('admin')` enforced                                  |
| Event Ownership        | All organizer operations verify `event.organizerId === req.user._id`                 |
| Team Membership        | Socket.io rooms gated by DB membership check in `joinTeamRoom` handler               |
| Feedback Anonymity     | `Feedback` schema has **no userId field** — structurally impossible to trace          |
| Stock Atomicity        | `$inc` with `$elemMatch` guard ensures no overselling — fail-fast if stock < quantity |
| Form Locking           | `formLocked` boolean auto-set on first registration for Published events              |
| Input Validation       | Mongoose schema validators + controller-level checks with descriptive error messages  |
| XSS / CSRF             | JSON-only API (no cookies), React auto-escapes JSX, no `dangerouslySetInnerHTML`     |

---

## 7. Real-Time Architecture (Socket.io)

```
Client (TeamChat.jsx)                       Server (chatHandler.js)
──────────────────────                      ────────────────────────
io(URL, { auth: { token } })  ──connect──►  socketAuthMiddleware
                                              │ jwt.verify(token)
                                              │ User.findById(decoded.id)
                                              │ socket.user = user
                                              ▼
emit('joinTeamRoom', { teamId }) ─────────►  Team.findOne({ _id: teamId, members: socket.user._id })
                                              socket.join(teamId)
                                              socket.to(teamId).emit('userJoined', ...)

emit('sendMessage', { teamId, text }) ────►  Team membership re-verified (belt-and-suspenders)
                                              Message.create({ teamId, senderId, text })
                                              io.to(teamId).emit('newMessage', messageData)

                               ◄── 'newMessage'  (real-time broadcast to all room members)
                               ◄── 'userJoined'  (system notification)
                               ◄── 'error'       (auth/permission failures)

useEffect cleanup:
  socket.off('connect')
  socket.off('disconnect')
  socket.off('newMessage')
  socket.off('userJoined')
  socket.off('error')
  socket.disconnect()           ──disconnect──►  Room leave automatic
```

---

## 8. Key Data Integrity Patterns

### 8.1 Merchandise Stock (Atomic $inc)

```javascript
// Purchase: decrement stock only if sufficient
Event.findOneAndUpdate(
  { _id: eventId, 'merchandiseConfig.items': { $elemMatch: { name: itemName, stock: { $gte: quantity } } } },
  { $inc: { 'merchandiseConfig.items.$.stock': -quantity } },
  { new: true }
);

// Rejection / Cancellation: restore stock
Event.findOneAndUpdate(
  { _id: eventId, 'merchandiseConfig.items.name': sel.itemName },
  { $inc: { 'merchandiseConfig.items.$.stock': sel.quantity } }
);
```

### 8.2 Anonymous Feedback (Transaction)

```javascript
session.startTransaction();
Feedback.create([{ eventId, rating, comments }], { session });          // NO userId
Registration.findByIdAndUpdate(regId, { hasProvidedFeedback: true }, { session });
session.commitTransaction();
// Both succeed or both roll back
```

### 8.3 Form Locking

```javascript
// On first registration for a Published event:
if (event.status === 'Published' && event.registrationCount === 0) {
  updateFields.$set = { formLocked: true };
}

// On update attempt:
if ((updates.formLocked || event.formLocked) && updates.formSchema !== undefined) {
  return res.status(400).json({ message: 'Form schema cannot be modified...' });
}
```

---

## 9. Audit Fixes Applied

| #  | Bug                                         | Impact                                           | Fix                                                |
| -- | ------------------------------------------- | ------------------------------------------------ | -------------------------------------------------- |
| 1  | `getMyRegistrations` populate missing `status` | Frontend feedback button never appeared (event.status was undefined) | Added `status isTeamEvent` to populate select      |
| 2  | `removeOrganizer` used wrong field names (`organizer`, `event`) | Cascade delete found 0 documents — orphaned events/registrations | Changed to `organizerId` and `eventId`             |
| 3  | Stray `console.log` in AuthContext, socket handler, email service, discord webhook | Production log noise, potential info leak          | Removed all non-essential console.log statements   |
