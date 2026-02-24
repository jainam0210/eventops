# User Preferences API Documentation

## Overview
This document covers the **User Onboarding & Preferences** feature — the schema changes to `User.js` and the two new endpoints in `userController.js` that allow participants to set their interests and follow organizers.

---

## Schema Changes (`models/User.js`)

### Field: `category`
```javascript
category: {
  type: String,
  trim: true,
  default: '',
}
```
- **Type**: Plain string (e.g., `"Cultural"`, `"Technical"`, `"Sports"`).
- **Default**: Empty string `''`.
- **Purpose**: Categorises an organizer (club/council/fest team). Set by the Admin when creating an organizer via `POST /api/admin/create-organizer`.
- **Constraint**: Primarily for users with `role: 'organizer'`.

### Field: `description`
```javascript
description: {
  type: String,
  trim: true,
  default: '',
}
```
- **Type**: Plain string.
- **Default**: Empty string `''`.
- **Purpose**: A brief description of the organizer. Set by the Admin at creation time.
- **Constraint**: Primarily for users with `role: 'organizer'`.

### Field: `interests`
```javascript
interests: {
  type: [String],
  default: [],
}
```
- **Type**: Array of plain strings (e.g., `["Music", "Competitive Programming"]`).
- **Default**: Empty array `[]`.
- **Purpose**: Stores the participant's areas of interest, selected during onboarding or edited later on the Profile page.
- **Constraint**: Primarily for users with `role: 'participant'`, but the schema does not enforce this at the database level — enforcement is in the frontend (only participants see the preference UI).

### Field: `followedOrganizers`
```javascript
followedOrganizers: [
  {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
],
```
- **Type**: Array of MongoDB ObjectIds referencing other `User` documents (specifically those with `role: 'organizer'`).
- **Default**: Empty array `[]`.
- **Purpose**: Tracks which organizers (clubs/councils/fest teams) a participant follows. Used for personalized event notifications (future).
- **Note**: Previously named `followedClubs` — renamed to `followedOrganizers` for clarity.

---

## API Endpoints

### Base URL
```
http://localhost:5000/api/users
```

All endpoints require a valid JWT in the `Authorization` header.

---

### 1. Update Preferences
**PUT** `/api/users/preferences`

Updates the logged-in user's interests and/or followed organizers.

**Headers:**
```
Authorization: Bearer <token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "interests": ["Music", "Competitive Programming", "Gaming"],
  "followedOrganizers": ["60d5ec49f1b2c8b1f8e4e1a1", "60d5ec49f1b2c8b1f8e4e1a2"]
}
```

Both fields are **optional** — you can send just `interests`, just `followedOrganizers`, or both.

**Validation:**
| Check | Error |
|-------|-------|
| `interests` must be an array | 400: "interests must be an array of strings" |
| `followedOrganizers` must be an array | 400: "followedOrganizers must be an array of organizer IDs" |
| Every ID in `followedOrganizers` must belong to a user with `role: 'organizer'` | 400: "One or more organizer IDs are invalid" |
| At least one field must be provided | 400: "Please provide interests or followedOrganizers to update" |

**Success Response (200):**
```json
{
  "success": true,
  "message": "Preferences updated successfully",
  "data": {
    "_id": "...",
    "name": "Alice Student",
    "email": "alice@iiit.ac.in",
    "role": "participant",
    "contact": null,
    "interests": ["Music", "Competitive Programming", "Gaming"],
    "followedOrganizers": ["60d5ec49f1b2c8b1f8e4e1a1", "60d5ec49f1b2c8b1f8e4e1a2"],
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

**Implementation Notes:**
- Uses `User.findByIdAndUpdate()` with `{ new: true, runValidators: true }`.
- The user ID comes from `req.user._id` (set by the `protect` middleware), so a user can only update their own preferences.

---

### 2. Get All Organizers
**GET** `/api/users/organizers`

Returns all users with `role === 'organizer'`, sorted alphabetically by name.

**Headers:**
```
Authorization: Bearer <token>
```

**Success Response (200):**
```json
{
  "success": true,
  "count": 3,
  "data": [
    {
      "_id": "60d5ec49f1b2c8b1f8e4e1a1",
      "name": "E-Maestros",
      "category": "Cultural",
      "description": "The cultural club of IIIT-H",
      "email": "emaestros@iiit.ac.in",
      "contact": "9876543210",
      "createdAt": "..."
    },
    {
      "_id": "60d5ec49f1b2c8b1f8e4e1a2",
      "name": "Tech Club",
      "category": "Technical",
      "description": "Technical activities and hackathons",
      "email": "techclub@iiit.ac.in",
      "contact": null,
      "createdAt": "..."
    }
  ]
}
```

**Implementation Notes:**
- Only returns `_id`, `name`, `category`, `description`, `email`, `contact`, `createdAt` (via `.select()`).
- This is a **read-only** endpoint — any authenticated user can call it.
- The admin's `GET /api/admin/organizers` endpoint remains separate and returns full user objects.

---

## Route Registration

### File: `routes/users.js`
```javascript
router.put('/preferences', protect, updatePreferences);
router.get('/organizers', protect, getAllOrganizers);
```

### Mounted in `server.js`:
```javascript
const userRoutes = require('./routes/users');
app.use('/api/users', userRoutes);
```

---

## Example: Complete Flow

```bash
# 1. Register as participant
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@iiit.ac.in","password":"pass123"}' \
  | jq -r '.token')

# 2. Fetch available organizers
curl http://localhost:5000/api/users/organizers \
  -H "Authorization: Bearer $TOKEN"

# 3. Save preferences
curl -X PUT http://localhost:5000/api/users/preferences \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "interests": ["Music", "Competitive Programming"],
    "followedOrganizers": ["<organizer_id_from_step_2>"]
  }'
```

---

## Difference from Admin Organizers Endpoint

| Aspect | `GET /api/users/organizers` | `GET /api/admin/organizers` |
|--------|---------------------------|---------------------------|
| Access | Any authenticated user | Admin only |
| Fields | `_id, name, category, description, email, contact, createdAt` | Full user object (minus password) |
| Purpose | Populate follow-organizers UI | Admin management panel |
| Middleware | `protect` | `protect` + `authorize('admin')` |

---

## Related Files

| File | Purpose |
|------|---------|
| `backend/models/User.js` | Schema with `interests` and `followedOrganizers` |
| `backend/controllers/userController.js` | `updatePreferences()` and `getAllOrganizers()` |
| `backend/routes/users.js` | Route definitions |
| `backend/server.js` | Route mounting |
| `frontend/src/services/api.js` | `usersAPI.updatePreferences()` and `usersAPI.getOrganizers()` |
| `frontend/src/pages/OnboardingPage.jsx` | Initial preference selection |
| `frontend/src/pages/ProfilePage.jsx` | Edit preferences later |
