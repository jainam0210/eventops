# Admin Management Flow

## Overview

This document describes the admin-side organizer management features:
adding, listing, and removing organizer accounts through the Admin panel.

---

## 1. Auto-Generated Credentials

When an admin creates an organizer, **email and password are generated automatically**:

| Field      | Generation Rule                                                        |
| ---------- | ---------------------------------------------------------------------- |
| **Email**  | Name lowercased, non-alphanumeric chars stripped, `@fest.iiit.ac.in` appended. E.g. `"Coding Club"` → `codingclub@fest.iiit.ac.in` |
| **Password** | 10 characters from `A-Za-z0-9@#$!`, generated via `crypto.randomBytes` |

The plaintext password is returned **only once** in the API response and displayed
in a modal. It is **never stored** in plaintext (bcrypt pre-save hook hashes it).

---

## 2. API Endpoints

All endpoints require `protect` + `authorize('admin')` middleware.

### POST `/api/admin/organizers`

Create an organizer with auto-generated credentials.

**Request Body:**
```json
{
  "name": "Coding Club",
  "category": "Technical",
  "description": "Official coding club"
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Organizer \"Coding Club\" created successfully.",
  "data": { "_id": "...", "firstName": "Coding Club", "email": "codingclub@fest.iiit.ac.in", ... },
  "credentials": {
    "email": "codingclub@fest.iiit.ac.in",
    "password": "aB3@xK9#mQ"
  }
}
```

### GET `/api/admin/organizers`

List all organizer accounts (existing endpoint, unchanged).

### DELETE `/api/admin/organizers/:id`

Remove an organizer with **cascade delete**:
1. Delete all registrations for the organizer's events
2. Delete all of the organizer's events
3. Delete the organizer account itself

**Response (200):**
```json
{
  "success": true,
  "message": "Organizer \"Coding Club\" and 3 event(s) removed."
}
```

### POST `/api/admin/create-organizer` (Legacy)

Original endpoint accepting manual `{ name, email, password }`. Kept for backward
compatibility but the new `POST /organizers` endpoint is preferred.

---

## 3. Frontend Components

### Navbar Updates

Admin navigation now shows:
- **📊 Dashboard** → `/admin`
- **🏛️ Manage Clubs** → `/admin/organizers`
- **🔑 Password Resets** → `/admin/password-resets` (placeholder)
- **👤 Profile** + **Logout** (common links)

### ManageOrganizers Page (`/admin/organizers`)

| Section               | Description                                                       |
| --------------------- | ----------------------------------------------------------------- |
| **Add Form**          | Name (required), Category, Description → auto-generates email & password |
| **Credential Modal**  | Shown once after creation with email + password + copy buttons    |
| **Organizers Table**  | Name, Email, Category, Created date, Remove button               |
| **Remove Dialog**     | Confirmation modal warning about cascade delete                   |

### Credential Modal Behavior

1. Admin fills in name (+ optional category/description) and clicks "Add Organizer"
2. Backend creates account, returns `credentials: { email, password }`
3. Modal appears with the generated credentials and copy-to-clipboard buttons
4. Admin copies credentials and shares them with the organizer securely
5. Modal dismissed with "I've Saved the Credentials" button

---

## 4. Security Considerations

- **Password shown once**: The plaintext password only appears in the POST response.
  It's hashed in the database via bcrypt and can never be retrieved again.
- **Admin-only access**: All endpoints are protected by JWT + `admin` role check.
- **Cascade delete**: Removing an organizer cleans up all their events and
  participant registrations to prevent orphaned data.
- **Duplicate prevention**: Email uniqueness is enforced at both the application
  level (pre-check) and database level (unique index on `email`).

---

## 5. File Map

| File                                          | Change           |
| --------------------------------------------- | ---------------- |
| `backend/controllers/adminController.js`      | Added `addOrganizer`, `removeOrganizer`, helpers |
| `backend/routes/admin.js`                     | Added POST & DELETE routes |
| `frontend/src/services/api.js`                | Added `adminAPI.addOrganizer`, `adminAPI.removeOrganizer` |
| `frontend/src/components/Navbar.jsx`          | Admin links expanded |
| `frontend/src/App.jsx`                        | Added `/admin/organizers` route |
| `frontend/src/pages/admin/ManageOrganizers.jsx` | New page component |
| `frontend/src/styles/ManageOrganizers.css`    | New stylesheet |
| `docs/Admin_Management_Flow.md`              | This document |
