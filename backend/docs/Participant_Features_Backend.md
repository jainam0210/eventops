# Participant Features – Backend Documentation

> **Section 9** of the Event Management System  
> Date: February 2026

---

## Table of Contents

1. [Overview](#overview)
2. [Advanced Event Queries (9.3)](#1-advanced-event-queries)
3. [Registration & Purchase Engine (9.5)](#2-registration--purchase-engine)
4. [User Dashboard Data (9.2)](#3-user-dashboard-data)
5. [Profile Management (9.6)](#4-profile-management)
6. [Search Algorithm – Fuzzy Regex](#5-search-algorithm--fuzzy-regex)
7. [QR Code Strategy](#6-qr-code-strategy)
8. [Stock Locking & Race Condition Prevention](#7-stock-locking--race-condition-prevention)
9. [Email Service](#8-email-service)
10. [API Quick Reference](#9-api-quick-reference)

---

## Overview

This document covers the backend implementation of **Participant Features** (Section 9), which includes:

- **Advanced search & filtering** of events  
- **Event registration** with QR code generation and email confirmation  
- **Merchandise purchases** with atomic stock management  
- **User dashboard** data aggregation  
- **Profile management** including password changes  

All endpoints require JWT authentication via the `protect` middleware. Role-specific endpoints use the `authorize` middleware.

---

## 1. Advanced Event Queries

### File: `controllers/eventController.js` → `getEvents`

**Endpoint:** `GET /api/events`

### Query Parameters

| Parameter     | Type     | Description                                                |
|---------------|----------|------------------------------------------------------------|
| `search`      | `string` | Fuzzy match on event name, description, AND organizer name |
| `type`        | `string` | `'normal'` or `'merchandise'`                              |
| `organizerId` | `string` | MongoDB ObjectId of a specific organizer                   |
| `startDate`   | `string` | ISO date – events starting on/after this date              |
| `endDate`     | `string` | ISO date – events starting on/before this date             |
| `tag`         | `string` | Exact tag match (`$in` query)                              |
| `page`        | `number` | Pagination page (default: 1)                               |
| `limit`       | `number` | Items per page (default: 20)                               |

### Search Flow

1. The `search` parameter is **escaped** for special regex characters.
2. A case-insensitive `RegExp` is constructed.
3. We first query `User` (role: organizer) for matching organizer names.
4. The final `$or` filter matches on: event `name`, event `description`, or matching `organizerId`.

### Trending Events

**Endpoint:** `GET /api/events/trending`

Returns the **top 5 events** by `registrationCount`:

1. **Primary:** Events created in the last 24 hours, sorted by `registrationCount` descending.
2. **Fallback:** If fewer than 5 recent events exist, returns the top 5 across all time.

The `registrationCount` field on the `Event` model is atomically incremented/decremented when registrations are created or cancelled.

---

## 2. Registration & Purchase Engine

### File: `controllers/registrationController.js`

### Model: `models/Registration.js`

```
Registration {
  ticketId:               String (UUID v4, unique)
  userId:                 ObjectId → User
  eventId:                ObjectId → Event
  qrCode:                 String (Base64 data-URL)
  status:                 'Registered' | 'Completed' | 'Cancelled'
  formResponses:          Mixed (key-value from custom form)
  merchandiseSelections:  [{ itemName, variant, quantity, unitPrice }]
  totalAmount:            Number
  timestamps:             createdAt, updatedAt
}
```

### Registration Flow (`POST /api/registrations/:eventId`)

```
┌─────────────────┐
│  Client Request  │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────┐
│ 1. Fetch Event              │
│    → 404 if not found       │
└────────┬────────────────────┘
         │
         ▼
┌─────────────────────────────┐
│ 2. Check Deadline           │
│    → 400 if expired         │
└────────┬────────────────────┘
         │
         ▼
┌────────────────────────────────────────┐
│ 3. Type-specific validation            │
│                                        │
│  Normal:                               │
│    ├─ Duplicate check (userId+eventId) │
│    └─ Capacity check (registrationLimit)│
│                                        │
│  Merchandise:                          │
│    ├─ Validate selections array        │
│    ├─ Check purchase limit             │
│    └─ Atomic stock decrement ($inc)    │
└────────┬───────────────────────────────┘
         │
         ▼
┌─────────────────────────────┐
│ 4. Generate UUID ticketId   │
│ 5. Generate QR Code (Base64)│
│ 6. Create Registration doc  │
│ 7. $inc registrationCount   │
│ 8. Send email (async)       │
└────────┬────────────────────┘
         │
         ▼
┌─────────────────────────────┐
│  201 Response with ticket   │
└─────────────────────────────┘
```

### Cancellation (`PUT /api/registrations/:id/cancel`)

- Sets `status` to `'Cancelled'`
- Decrements `registrationCount` on the event
- **Restores stock** for merchandise items (reverse `$inc`)

---

## 3. User Dashboard Data

### Endpoint: `GET /api/users/me/events`

**File:** `controllers/userController.js` → `getMyEvents`

Queries all `Registration` documents where `userId === req.user._id`, then populates:

- **Event details:** name, type, startDate, endDate, price, tags
- **Organizer details:** firstName, lastName, email, category

Each registration includes a `status` field: `'Registered'`, `'Completed'`, or `'Cancelled'`.

---

## 4. Profile Management

### Update Profile: `PUT /api/users/profile`

**Allowed fields:**
- `firstName`
- `lastName`
- `contactNumber`
- `collegeName`

**Restricted fields (silently ignored):**
- `email` – immutable after registration
- `role` – only changeable by admin through separate endpoint
- `password` – use the dedicated password-change endpoint

### Change Password: `PUT /api/users/change-password`

**Request body:**
```json
{
  "currentPassword": "old-password",
  "newPassword": "new-password-min-6-chars"
}
```

**Flow:**
1. Fetch user document with `select('+password')` (password is excluded by default).
2. Verify `currentPassword` using `user.matchPassword()` (bcrypt compare).
3. Set `user.password = newPassword` and call `user.save()`.
4. The pre-save hook automatically hashes the new password with bcrypt (10 rounds).

---

## 5. Search Algorithm – Fuzzy Regex

### How It Works

The search parameter goes through three stages:

```javascript
// 1. Escape special regex characters to prevent injection
const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 2. Build a case-insensitive regex
const regex = new RegExp(escapedSearch, 'i');

// 3. Use the regex in an $or query across multiple fields
filter.$or = [
  { name: regex },         // Match event name
  { description: regex },  // Match event description
  { organizerId: { $in: matchingOrganizerIds } } // Match organizer name
];
```

### Why Regex Over `$text`?

- **`$text` search** requires creating text indexes and does not support partial/substring matching well (it tokenizes by words).
- **Regex search** allows **partial matching** — searching for "hack" will match "Hackathon", "hack-night", etc.
- The trade-off is that regex scans are slower on very large collections, but for an event management system (thousands, not millions, of events) regex is perfectly suitable.

### Organizer Name Search

Since the organizer's name is stored in the `User` collection (not embedded in the event), we perform a **two-phase search**:

1. Query `User` where `role === 'organizer'` and `firstName` or `lastName` matches the regex.
2. Collect those ObjectIds and add `{ organizerId: { $in: orgIds } }` to the event filter.

This avoids the need for denormalization while still allowing users to search by club/organizer name.

---

## 6. QR Code Strategy

### What Is Encoded

Each QR code contains a JSON string with three identifiers:

```json
{
  "ticketId": "550e8400-e29b-41d4-a716-446655440000",
  "userId": "65a1b2c3d4e5f6a7b8c9d0e1",
  "eventId": "65a1b2c3d4e5f6a7b8c9d0e2"
}
```

### Why These Three Fields?

| Field     | Purpose                                                       |
|-----------|---------------------------------------------------------------|
| `ticketId`| **Unique identifier** – can be verified without DB access     |
| `userId`  | Links the ticket to a specific person for **identity check**  |
| `eventId` | Identifies which event the ticket is for                      |

### How It Is Stored

```javascript
const qrDataUrl = await QRCode.toDataURL(jsonPayload, {
  errorCorrectionLevel: 'M',  // 15% error correction
  width: 300,                 // 300×300 pixels
  margin: 2,                  // Quiet zone
});
```

The result is a **Base64 data-URL** string (e.g., `data:image/png;base64,iVBOR...`) stored directly in the `Registration.qrCode` field.

### Verification Flow (at venue)

1. Scan QR code → parse JSON → extract `ticketId`.
2. Query `Registration.findOne({ ticketId })`.
3. Verify `status === 'Registered'` (not cancelled/completed).
4. Optionally compare `userId` with presented ID.
5. Update status to `'Completed'` for single-entry enforcement.

---

## 7. Stock Locking & Race Condition Prevention

### The Problem

When two users simultaneously try to buy the last T-shirt:

```
User A reads: stock = 1 → Proceeds to buy
User B reads: stock = 1 → Also proceeds to buy
Both succeed → stock = -1 (oversold!)
```

### The Solution: Atomic `findOneAndUpdate` with Filter

```javascript
const result = await Event.findOneAndUpdate(
  {
    _id: eventId,
    'merchandiseConfig.items': {
      $elemMatch: {
        name: itemName,
        stock: { $gte: quantity },   // ← Guard condition
      },
    },
  },
  {
    $inc: { 'merchandiseConfig.items.$.stock': -quantity },
  },
  { new: true }
);
```

### How This Prevents Race Conditions

1. The **filter** (`stock: { $gte: quantity }`) and the **update** (`$inc: -quantity`) are executed as a **single atomic operation** inside MongoDB.
2. MongoDB uses **document-level locking** for write operations, meaning only one write can modify a document at a time.
3. If User A's update runs first and drops stock to 0, User B's filter (`stock >= 1`) **no longer matches**, so `findOneAndUpdate` returns `null`.
4. We check for `null` and return a 400 error: "Insufficient stock".

### Why Not a Transaction?

MongoDB transactions (sessions) add overhead and complexity. Since all the data we need to atomically check-and-decrement lives in a **single document** (the Event), document-level atomicity is sufficient and more performant.

### Cancellation Stock Restore

When a registration is cancelled, stock is restored with the reverse `$inc`:

```javascript
await Event.findOneAndUpdate(
  { _id: eventId, 'merchandiseConfig.items.name': itemName },
  { $inc: { 'merchandiseConfig.items.$.stock': +quantity } }
);
```

---

## 8. Email Service

### File: `utils/emailService.js`

### Dual-Mode Architecture

| Mode       | When                                      | Behavior                                    |
|------------|-------------------------------------------|---------------------------------------------|
| **SMTP**   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` are all set | Sends real emails via nodemailer |
| **Console**| Any SMTP env var is missing               | Logs email details to console               |

### Environment Variables

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM="Event Management" <noreply@events.iiit.ac.in>
```

### Email Content

The confirmation email includes:
- Event name and date
- Ticket ID (monospace)
- Total amount paid (if > 0)
- QR code image (embedded as `<img src="data:image/png;base64,..."`)
- Instructions to show QR at venue

---

## 9. API Quick Reference

### Event Endpoints

| Method | Route                   | Auth       | Description                           |
|--------|-------------------------|------------|---------------------------------------|
| GET    | `/api/events`           | Any user   | List events (search, filter, paginate)|
| GET    | `/api/events/trending`  | Any user   | Top 5 trending events                 |
| GET    | `/api/events/:id`       | Any user   | Get event details                     |
| POST   | `/api/events`           | Organizer  | Create event                          |
| PUT    | `/api/events/:id`       | Organizer  | Update event (owner only)             |
| DELETE | `/api/events/:id`       | Org/Admin  | Delete event                          |

### Registration Endpoints

| Method | Route                              | Auth        | Description                              |
|--------|------------------------------------|-------------|------------------------------------------|
| POST   | `/api/registrations/:eventId`      | Participant | Register for event / buy merchandise     |
| GET    | `/api/registrations/me`            | Any user    | Get all my registrations                 |
| GET    | `/api/registrations/:id`           | Owner/Admin | Get single registration details          |
| PUT    | `/api/registrations/:id/cancel`    | Owner/Admin | Cancel a registration                    |
| GET    | `/api/registrations/event/:eventId`| Org/Admin   | Get all registrations for an event       |

### User Endpoints

| Method | Route                         | Auth     | Description                              |
|--------|-------------------------------|----------|------------------------------------------|
| GET    | `/api/users/me/events`        | Any user | Get logged-in user's event registrations |
| PUT    | `/api/users/profile`          | Any user | Update profile (name, contact, college)  |
| PUT    | `/api/users/change-password`  | Any user | Change password (requires old password)  |
| PUT    | `/api/users/preferences`      | Any user | Update interests & followed organizers   |
| GET    | `/api/users/organizers`       | Any user | List all organizer accounts              |

---

### New Dependencies

| Package      | Version | Purpose                                |
|--------------|---------|----------------------------------------|
| `qrcode`     | latest  | Generate QR codes as Base64 data-URLs  |
| `nodemailer` | latest  | Send transactional emails via SMTP     |
| `uuid`       | latest  | Generate UUID v4 ticket identifiers    |

---

### New Files Created

| File                                    | Purpose                              |
|-----------------------------------------|--------------------------------------|
| `models/Registration.js`               | Registration/ticket Mongoose model   |
| `controllers/registrationController.js` | Registration CRUD + QR + email logic |
| `routes/registrations.js`              | Registration route definitions       |
| `utils/emailService.js`                | Nodemailer email service with fallback|
| `docs/Participant_Features_Backend.md` | This documentation file              |

### Modified Files

| File                              | Changes                                       |
|-----------------------------------|-----------------------------------------------|
| `models/Event.js`                 | Added `registrationCount` field + text index  |
| `controllers/eventController.js`  | Enhanced `getEvents` + added `getTrendingEvents` |
| `controllers/userController.js`   | Added `getMyEvents`, `updateProfile`, `changePassword` |
| `routes/events.js`               | Added `/trending` route                       |
| `routes/users.js`                | Added `/me/events`, `/profile`, `/change-password` routes |
| `server.js`                      | Mounted `/api/registrations` routes           |
