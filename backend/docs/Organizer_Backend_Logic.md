# Organizer Backend Logic — Section 10

> Technical documentation for the Organizer Features backend implementation.

---

## Table of Contents

1. [Event Status State Machine](#1-event-status-state-machine)
2. [MongoDB Aggregation — Global Analytics](#2-mongodb-aggregation--global-analytics)
3. [Form Builder Schema & Reordering](#3-form-builder-schema--reordering)
4. [API Reference](#4-api-reference)

---

## 1. Event Status State Machine

### 1.1 Status Values

| Status      | Description                                      |
| ----------- | ------------------------------------------------ |
| `Draft`     | Event is being built. Not visible to participants |
| `Published` | Live and accepting registrations                  |
| `Ongoing`   | Event is currently running                        |
| `Completed` | Event has finished                                |
| `Closed`    | Registrations closed (or fully archived)          |

### 1.2 Valid Transitions

```
Draft ──────────► Published
                      │
                      ├──────► Closed
                      │
                      ▼
                   Ongoing
                      │
                      ├──────► Completed
                      │             │
                      │             └──► Closed
                      │
                      └──────► Closed
```

| From        | Allowed Targets        |
| ----------- | ---------------------- |
| `Draft`     | `Published`            |
| `Published` | `Closed`               |
| `Ongoing`   | `Completed`, `Closed`  |
| `Completed` | `Closed`               |
| `Closed`    | *(none — terminal)*    |

### 1.3 Editing Rules by Status

#### Draft
- **All fields** can be freely edited (name, description, dates, formSchema, etc.).
- Organizer can set the status to `Published` when ready.

#### Published
- **Auto-lock**: If `registrationCount > 0`, the backend sets `formLocked = true` automatically, preventing form schema edits.
- **Allowed edits**:
  - `description` — always editable.
  - `registrationDeadline` — can only be **extended** (new deadline ≥ current deadline).
  - `registrationLimit` — can only be **increased** (new limit ≥ current limit).
  - `status` — can be changed to `Closed` (close registrations early).
- **Blocked**: name, startDate, endDate, formSchema (if locked), price, tags, eligibility, type.

#### Ongoing / Completed
- **No detail edits** allowed whatsoever.
- **Only status transitions** are permitted (`Ongoing → Completed/Closed`, `Completed → Closed`).

#### Closed
- **No edits** of any kind. This is a terminal state.

### 1.4 Implementation Details

The state machine is enforced inside `updateEvent` in `eventController.js`:

```javascript
const validTransitions = {
  Draft: ['Published'],
  Published: ['Closed'],
  Ongoing: ['Completed', 'Closed'],
  Completed: ['Closed'],
  Closed: [],
};
```

Before any field update, the controller:
1. Reads the current `event.status`.
2. Validates the requested status transition against `validTransitions`.
3. Applies status-specific field restrictions (Published allows only description / deadline / limit).
4. Rejects the request with a descriptive error if any rule is violated.

---

## 2. MongoDB Aggregation — Global Analytics

### 2.1 Endpoint

```
GET /api/organizer/analytics
```

### 2.2 Pipeline Architecture

The analytics endpoint runs **four separate aggregation pipelines** for clarity and maintainability:

#### Pipeline 1 — Event Stats
```javascript
Event.aggregate([
  { $match: { organizerId: <ObjectId> } },
  {
    $group: {
      _id: null,
      totalEvents:        { $sum: 1 },
      totalRegistrations: { $sum: '$registrationCount' },
    },
  },
]);
```
**Purpose**: Counts total events and sums up registration counts across all organizer's events.

#### Pipeline 2 — Status Breakdown
```javascript
Event.aggregate([
  { $match: { organizerId: <ObjectId> } },
  {
    $group: {
      _id: '$status',
      count: { $sum: 1 },
    },
  },
]);
```
**Purpose**: Groups events by their status field (Draft, Published, Ongoing, Completed, Closed) to show distribution.

#### Pipeline 3 — Revenue & Sales
```javascript
Registration.aggregate([
  {
    $lookup: {
      from: 'events',
      localField: 'eventId',
      foreignField: '_id',
      as: 'event',
    },
  },
  { $unwind: '$event' },
  { $match: { 'event.organizerId': <ObjectId> } },
  {
    $group: {
      _id: null,
      totalRevenue:   { $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, '$totalAmount', 0] } },
      totalSales:     { $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, 1, 0] } },
      totalCancelled: { $sum: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 1, 0] } },
    },
  },
]);
```
**Purpose**: Joins registrations → events via `$lookup`, then aggregates total revenue (excluding cancelled), sales count, and cancellation count.

#### Pipeline 4 — Attendance (Completed Events Only)
```javascript
Registration.aggregate([
  { $lookup: { from: 'events', localField: 'eventId', foreignField: '_id', as: 'event' } },
  { $unwind: '$event' },
  { $match: { 'event.organizerId': <ObjectId>, 'event.status': 'Completed' } },
  {
    $group: {
      _id: null,
      attendedCount:    { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
      registeredCount:  { $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, 1, 0] } },
    },
  },
]);
```
**Purpose**: For completed events only, calculates how many registrations transitioned to `Completed` (attended) vs total active registrations, yielding an attendance rate percentage.

### 2.3 Response Shape

```json
{
  "success": true,
  "data": {
    "totalEvents": 12,
    "eventsByStatus": {
      "Draft": 2,
      "Published": 5,
      "Completed": 4,
      "Closed": 1
    },
    "totalRegistrations": 340,
    "totalSales": 320,
    "totalRevenue": 48500,
    "totalCancelled": 20,
    "attendance": {
      "completedEvents": 280,
      "attended": 245,
      "attendanceRate": 88
    }
  }
}
```

---

## 3. Form Builder Schema & Reordering

### 3.1 Schema Definition

Each field in `formSchema` is defined by:

| Property    | Type       | Required | Description                                         |
| ----------- | ---------- | -------- | --------------------------------------------------- |
| `name`      | `String`   | No       | Internal field identifier (e.g., `tshirt_size`)     |
| `label`     | `String`   | Yes      | Display label shown to the user                     |
| `fieldType` | `String`   | Yes      | One of: `text`, `number`, `dropdown`, `checkbox`, `file` |
| `required`  | `Boolean`  | No       | Whether the field is mandatory (default: `false`)   |
| `options`   | `[String]` | No       | Choices for `dropdown` fields (must have ≥ 1)       |
| `order`     | `Number`   | No       | Display ordering — lower values appear first        |

### 3.2 Supported Field Types

| Type       | Description                                    |
| ---------- | ---------------------------------------------- |
| `text`     | Free-form text input                           |
| `number`   | Numeric input                                  |
| `dropdown` | Select from predefined `options` array         |
| `checkbox` | Boolean toggle (yes/no)                        |
| `file`     | File upload field                              |

### 3.3 Reordering Support

The `order` field is a numeric value that determines display sequence:

```json
{
  "formSchema": [
    { "name": "full_name",   "label": "Full Name",    "fieldType": "text",     "required": true,  "order": 1 },
    { "name": "tshirt_size", "label": "T-shirt Size", "fieldType": "dropdown", "required": false, "order": 2, "options": ["S", "M", "L", "XL"] },
    { "name": "dietary",     "label": "Dietary Needs","fieldType": "checkbox", "required": false, "order": 3 },
    { "name": "resume",      "label": "Upload Resume","fieldType": "file",     "required": true,  "order": 4 }
  ]
}
```

**Frontend rendering**: Sort `formSchema` by `order` ascending before rendering.

```javascript
const sortedFields = [...event.formSchema].sort((a, b) => (a.order || 0) - (b.order || 0));
```

**Reordering**: To reorder fields, the frontend sends a PATCH/PUT with the entire `formSchema` array where `order` values have been updated. The backend stores the array as-is.

### 3.4 Form Lock Mechanism

When an event is `Published` and has registrations (`registrationCount > 0`):
- The backend automatically sets `formLocked = true`.
- Any attempt to edit `formSchema` is rejected.
- This prevents structural changes that would invalidate existing registration form responses.

---

## 4. API Reference

### Organizer Routes (`/api/organizer/...`)

All routes require: `Authorization: Bearer <token>` + `role: organizer`.

| Method | Endpoint                                   | Description                          |
| ------ | ------------------------------------------ | ------------------------------------ |
| GET    | `/api/organizer/events`                    | List organizer's own events          |
| GET    | `/api/organizer/analytics`                 | Global analytics (all events)        |
| GET    | `/api/organizer/events/:eventId/analytics`     | Single event analytics               |
| GET    | `/api/organizer/events/:eventId/participants`  | Participant list (search & filter)   |
| GET    | `/api/organizer/events/:eventId/export`        | Export participants as CSV           |

### Query Parameters

#### GET /api/organizer/events
| Param    | Type   | Description                    |
| -------- | ------ | ------------------------------ |
| `status` | String | Filter by event status         |
| `sort`   | String | Sort field: `startDate`, `name`|

#### GET /api/organizer/events/:eventId/participants
| Param       | Type   | Description                                          |
| ----------- | ------ | ---------------------------------------------------- |
| `search`    | String | Search by participant name or email                  |
| `status`    | String | Filter by registration status (Registered/Completed/Cancelled) |
| `attendance`| String | `attended` or `not-attended`                         |
| `page`      | Number | Page number (default: 1)                             |
| `limit`     | Number | Items per page (default: 20)                         |

### CSV Export Columns

| Column             | Source                        |
| ------------------ | ----------------------------- |
| Name               | `user.firstName + lastName`   |
| Email              | `user.email`                  |
| Contact Number     | `user.contactNumber`          |
| Registration Date  | `registration.createdAt`      |
| Payment (₹)        | `registration.totalAmount`    |
| Ticket ID          | `registration.ticketId`       |
| Team Name          | `registration.teamName`       |
| Team Size          | `registration.teamSize`       |
| Team Members       | `registration.teamMembers`    |
| Attendance         | Derived from `registration.status` |
| Status             | `registration.status`         |
