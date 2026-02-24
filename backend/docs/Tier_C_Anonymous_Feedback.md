# Tier C — Anonymous Post-Event Feedback

## Overview

This feature allows participants to submit **anonymous** feedback for events that have been completed. Organizers can then retrieve aggregated feedback (average rating + comments) for their events.

---

## Architectural Decision: Anonymity by Design

### The Problem

We need to:
1. **Allow** participants to rate and comment on completed events.
2. **Prevent** duplicate submissions (one feedback per participant per event).
3. **Guarantee** anonymity — no way to trace feedback back to a specific user.

Requirements (2) and (3) are in tension. The obvious solution — storing `userId` on the Feedback document and enforcing a unique compound index — would satisfy (2) but violate (3).

### The Solution: Two-Model Split

The system uses **two separate models** with deliberately different responsibilities:

| Model | Stores | Purpose |
|-------|--------|---------|
| `Feedback` | `eventId`, `rating`, `comments`, `timestamp` | The anonymous review itself. **No userId field.** |
| `Registration` | `userId`, `eventId`, `hasProvidedFeedback` | Tracks *whether* a user has submitted feedback, without recording *what* they said. |

#### How It Works

```
Participant submits feedback
        │
        ▼
┌─────────────────────────────────┐
│  Validation (feedbackController)│
│  1. Event exists & Completed?   │
│  2. User registered?            │
│  3. hasProvidedFeedback = false? │
└────────────┬────────────────────┘
             │ (all checks pass)
             ▼
┌─────────────────────────────────┐
│  MongoDB Transaction (atomic)   │
│                                 │
│  a) Feedback.create({           │
│       eventId, rating, comments │
│     })  ← NO userId            │
│                                 │
│  b) Registration.update({       │
│       hasProvidedFeedback: true  │
│     })                          │
└─────────────────────────────────┘
```

**Key insight:** The `Registration` document knows *that* feedback was given but has no foreign key pointing to *which* Feedback document it corresponds to. The `Feedback` document contains the review content but has no reference to the user. There is no join path between the two.

### Why Not a Simpler Approach?

| Alternative | Flaw |
|-------------|------|
| Store `userId` on Feedback + hide it in API responses | A database query or admin tool could still de-anonymise reviews. Anonymity depends on application-layer honesty, not structural guarantees. |
| Use a hash of `userId` | A determined admin could rainbow-table known user IDs against the hashes, especially with a small user base. |
| No duplicate prevention at all | Users could spam ratings, skewing the average. |

The two-model split is the only approach that provides **structural anonymity** — the data to link a review to a user simply does not exist in the database.

---

## API Endpoints

### Submit Feedback (Participant)

```
POST /api/events/:eventId/feedback
Authorization: Bearer <JWT>
Content-Type: application/json

{
  "rating": 4,
  "comments": "Great event, well organized!"
}
```

**Validation checks (in order):**
1. `rating` is required, must be an integer 1–5.
2. Event must exist.
3. Event `status` must be strictly `'Completed'`.
4. The authenticated user must have a Registration for this event (status: `Registered` or `Completed`).
5. `Registration.hasProvidedFeedback` must be `false`.

**Success response (201):**
```json
{
  "success": true,
  "message": "Thank you! Your anonymous feedback has been submitted."
}
```

**Error responses:**
| Code | Condition |
|------|-----------|
| 400 | Missing/invalid rating, invalid event ID, event not completed |
| 403 | User not registered for this event |
| 404 | Event not found |
| 409 | Feedback already submitted |

### Retrieve Feedback (Organizer)

```
GET /api/organizer/events/:eventId/feedback
Authorization: Bearer <JWT>
```

**Validation:** The authenticated organizer must own the event (`event.organizerId === req.user._id`).

**Success response (200):**
```json
{
  "success": true,
  "averageRating": 4.25,
  "totalReviews": 8,
  "feedback": [
    {
      "rating": 5,
      "comments": "Loved it!",
      "timestamp": "2026-02-20T10:30:00.000Z"
    },
    {
      "rating": 3,
      "comments": "",
      "timestamp": "2026-02-19T14:15:00.000Z"
    }
  ]
}
```

Feedback is sorted **newest first** by `timestamp`.

---

## Data Models

### Feedback (`backend/models/Feedback.js`)

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `eventId` | ObjectId (ref: Event) | ✅ | Indexed for fast queries |
| `rating` | Number | ✅ | min: 1, max: 5 |
| `comments` | String | ❌ | maxlength: 2000, default: '' |
| `timestamp` | Date | — | default: Date.now |

**No `userId` field.** No `versionKey`. Documents are write-once.

### Registration (updated field)

| Field | Type | Default | Notes |
|-------|------|---------|-------|
| `hasProvidedFeedback` | Boolean | `false` | Set to `true` atomically during feedback submission |

---

## Transaction Safety

The feedback submission uses a **MongoDB session/transaction** to ensure atomicity:

```javascript
const session = await mongoose.startSession();
session.startTransaction();

// 1. Create Feedback (anonymous)
await Feedback.create([{ eventId, rating, comments }], { session });

// 2. Flag Registration
await Registration.findByIdAndUpdate(
  registration._id,
  { hasProvidedFeedback: true },
  { session }
);

await session.commitTransaction();
session.endSession();
```

If either operation fails, both are rolled back. This prevents scenarios where:
- Feedback is saved but the flag isn't set (allowing duplicates).
- The flag is set but no feedback is saved (losing the review).

> **Note:** MongoDB transactions require a **replica set** (even a single-node one). If running a standalone `mongod`, convert it to a single-node replica set or the transaction will fail. MongoDB Atlas clusters support transactions out of the box.

---

## File Summary

| File | Action | Description |
|------|--------|-------------|
| `models/Feedback.js` | Created | Anonymous feedback schema (no userId) |
| `models/Registration.js` | Updated | Added `hasProvidedFeedback` boolean field |
| `controllers/feedbackController.js` | Created | `submitFeedback` with validation + transaction |
| `controllers/organizerController.js` | Updated | Added `getEventFeedback` function |
| `routes/feedback.js` | Created | `POST /api/events/:eventId/feedback` |
| `routes/organizer.js` | Updated | Added `GET /api/organizer/events/:eventId/feedback` |
| `server.js` | Updated | Mounted feedback routes on `/api/events` |
