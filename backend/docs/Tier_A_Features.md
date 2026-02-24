# Tier A Advanced Features

## Overview

This document covers two advanced features added to the Event Management System:

1. **Hackathon Team Registration** — Create / join teams with join-code mechanics
2. **Merchandise Payment Approval** — Upload payment receipts (Base64) and organizer-side approve / reject workflow with atomic stock restoration

---

## 1. Hackathon Team Registration

### 1.1 Data Model — `Team`

| Field       | Type               | Notes                                        |
| ----------- | ------------------ | -------------------------------------------- |
| `name`      | String (required)  | Unique per event (compound index)            |
| `eventId`   | ObjectId → Event   | The team-event this team belongs to          |
| `leaderId`  | ObjectId → User    | The creator of the team                      |
| `members`   | [ObjectId → User]  | All members (includes the leader)            |
| `joinCode`  | String (unique)    | 6-char alphanumeric, cryptographically random |

### 1.2 Event Model Fields (already existed, defaults added)

```
isTeamEvent:  Boolean, default false
minTeamSize:  Number,  default 1
maxTeamSize:  Number,  default 1
```

### 1.3 Lifecycle

```
┌──────────────────────────────────────────────────────────────┐
│                   TEAM REGISTRATION FLOW                     │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  1. CREATION                                                 │
│     Leader sends POST /api/teams/create                      │
│       { eventId, teamName }                                  │
│     ↓                                                        │
│     Validate: event.isTeamEvent === true                     │
│     Validate: user not already in a team for this event      │
│     Generate unique 6-char joinCode                          │
│     Create Team { leader, members: [leader] }                │
│     Return joinCode to leader                                │
│                                                              │
│  2. JOIN                                                     │
│     Member sends POST /api/teams/join                        │
│       { eventId, joinCode }                                  │
│     ↓                                                        │
│     Find team by (eventId + joinCode)                        │
│     Validate: members.length < event.maxTeamSize             │
│     Validate: user not already in any team for this event    │
│     Push user into team.members[]                            │
│                                                              │
│  3. SIZE VALIDATION                                          │
│     minTeamSize is enforced at event-level registration      │
│     time (not at join time), so teams can form gradually.    │
│     maxTeamSize is enforced on every join attempt.           │
│                                                              │
│  4. QUERY                                                    │
│     GET /api/teams/event/:eventId                            │
│     Returns the user's team (populated members) or 404.      │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 1.4 API Endpoints

| Method | Route                        | Body / Params              | Description                           |
| ------ | ---------------------------- | -------------------------- | ------------------------------------- |
| POST   | `/api/teams/create`          | `{ eventId, teamName }`    | Create team, get joinCode             |
| POST   | `/api/teams/join`            | `{ eventId, joinCode }`    | Join team by code                     |
| GET    | `/api/teams/event/:eventId`  | —                          | Get user's team for an event          |

All routes require `protect` + `authorize('participant')`.

### 1.5 Join Code Generation

```js
const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const bytes = crypto.randomBytes(6);
// Each byte maps to a char → 62^6 ≈ 56 billion combinations
```

A retry loop ensures uniqueness against the database before saving.

---

## 2. Merchandise Payment Approval

### 2.1 Registration Model Updates

| Field             | Type                                          | Notes                                      |
| ----------------- | --------------------------------------------- | ------------------------------------------ |
| `teamId`          | ObjectId → Team (optional)                    | Links registration to a team               |
| `paymentReceipt`  | String                                        | Base64-encoded receipt image               |
| `paymentStatus`   | Enum: `Pending`, `Approved`, `Rejected`       | Default: `Pending`                         |

### 2.2 Purchase Flow (Participant)

When registering for a **merchandise** event, the request body must now include:

```json
{
  "merchandiseSelections": [
    { "itemName": "Fest T-Shirt", "variant": "L", "quantity": 1 }
  ],
  "paymentReceipt": "data:image/png;base64,iVBOR..."
}
```

- The `paymentReceipt` is validated as a non-empty string.
- `paymentStatus` is automatically set to `'Pending'`.
- Stock is **decremented atomically** at purchase time (optimistic: stock is reserved).

### 2.3 Review & Approve/Reject Flow (Organizer)

```
┌──────────────────────────────────────────────────────────────┐
│               PAYMENT APPROVAL WORKFLOW                      │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  1. PURCHASE                                                 │
│     Participant buys merch → stock decremented atomically    │
│     Registration created with paymentStatus = 'Pending'      │
│                                                              │
│  2. REVIEW                                                   │
│     Organizer calls:                                         │
│       GET /api/organizer/events/:eventId/payments            │
│     Returns all registrations with paymentStatus='Pending'   │
│     Each registration includes the Base64 receipt image      │
│                                                              │
│  3a. APPROVE                                                 │
│     PUT .../payments/:registrationId  { status: 'Approved' } │
│     → paymentStatus set to 'Approved'                        │
│     → Stock remains decremented (items are sold)             │
│                                                              │
│  3b. REJECT                                                  │
│     PUT .../payments/:registrationId  { status: 'Rejected' } │
│     → paymentStatus set to 'Rejected'                        │
│     → Stock RESTORED atomically ($inc on each item)          │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 2.4 Atomic Stock Restoration on Rejection

When a payment is rejected, the stock for each purchased item must be
incremented back so other users can buy those items. This is done atomically
using MongoDB's `$inc` with the positional `$` operator:

```js
// For each item in the rejected registration's merchandiseSelections:
await Event.findOneAndUpdate(
  {
    _id: eventId,
    'merchandiseConfig.items.name': sel.itemName,     // match the item
  },
  {
    $inc: { 'merchandiseConfig.items.$.stock': sel.quantity },  // restore qty
  }
);
```

**Why atomic?**

- `$inc` is an atomic operator — it reads and writes in a single operation.
- The positional `$` operator targets the exact array element matched by the
  filter, so only the correct item's stock is modified.
- No race conditions: even if multiple rejections happen concurrently, each
  `$inc` is applied independently and correctly.

### 2.5 API Endpoints

| Method | Route                                                        | Body            | Description                        |
| ------ | ------------------------------------------------------------ | --------------- | ---------------------------------- |
| GET    | `/api/organizer/events/:eventId/payments`                    | —               | List pending payment registrations |
| PUT    | `/api/organizer/events/:eventId/payments/:registrationId`    | `{ status }`    | Approve or reject payment          |

Both routes require `protect` + `authorize('organizer')` and ownership verification.

### 2.6 Vercel Constraint — Base64 Storage

Since Vercel deployments have a **read-only filesystem**, file uploads
cannot use `multer` with disk storage. Instead:

1. The frontend converts the receipt image to a Base64 string using `FileReader`.
2. The Base64 string is sent in the JSON body as `paymentReceipt`.
3. It's stored directly in MongoDB as a String field.
4. `express.json({ limit: '10mb' })` is configured in `server.js` to accept
   large payloads.

---

## 3. File Map

| File                                            | Change                                                   |
| ----------------------------------------------- | -------------------------------------------------------- |
| `backend/models/Event.js`                       | Added defaults to `minTeamSize`, `maxTeamSize`           |
| `backend/models/Team.js`                        | **New** — Team schema + `generateJoinCode` static        |
| `backend/models/Registration.js`                | Added `teamId`, `paymentReceipt`, `paymentStatus`        |
| `backend/controllers/teamController.js`         | **New** — `createTeam`, `joinTeam`, `getMyTeam`          |
| `backend/routes/teams.js`                       | **New** — Team routes mounted at `/api/teams`            |
| `backend/controllers/registrationController.js` | Added `paymentReceipt` validation + `paymentStatus` set  |
| `backend/controllers/organizerController.js`    | Added `reviewPayments`, `approveRejectPayment`           |
| `backend/routes/organizer.js`                   | Added payment review/approve routes                      |
| `backend/server.js`                             | Mounted `/api/teams` → teamRoutes                        |
| `backend/docs/Tier_A_Features.md`               | This document                                            |
