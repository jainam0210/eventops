# Authentication & Admin API Quick Reference

## Base URLs
```
Auth:  http://localhost:5000/api/auth
Admin: http://localhost:5000/api/admin
```

---

## Auth Endpoints

### 1. Register Participant
**POST** `/api/auth/register`  
**Access**: Public  
**Purpose**: Create a new Participant account (IIIT students only).

> ⚠️ Role is **hardcoded** to `participant`. Any `role` field in the body is **ignored**.

**Request Body:**
```json
{
  "name": "Alice Student",
  "email": "alice@iiit.ac.in",
  "password": "password123",
  "contact": "9876543210"
}
```
*`contact` is optional.*

**Success Response (201):**
```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "_id": "...",
    "name": "Alice Student",
    "email": "alice@iiit.ac.in",
    "role": "participant",
    "contact": "9876543210",
    "createdAt": "2026-02-11T..."
  },
  "token": "jwt_token_here"
}
```

**Error Responses:**
| Status | Condition |
|--------|-----------|
| 400 | Missing name, email, or password |
| 400 | Non-IIIT email address |
| 400 | User already exists |

---

### 2. Login (All Roles)
**POST** `/api/auth/login`  
**Access**: Public  
**Purpose**: Authenticate any user (participant, organizer, or admin).

**Request Body:**
```json
{
  "email": "alice@iiit.ac.in",
  "password": "password123"
}
```

**Success Response (200):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "_id": "...",
    "name": "Alice Student",
    "email": "alice@iiit.ac.in",
    "role": "participant",
    "contact": "9876543210",
    "createdAt": "..."
  },
  "token": "jwt_token_here"
}
```

**Error Responses:**
| Status | Condition |
|--------|-----------|
| 400 | Missing email or password |
| 401 | Invalid credentials |

---

### 3. Get Current User
**GET** `/api/auth/me`  
**Access**: Private (requires JWT)

**Headers:**
```
Authorization: Bearer <token>
```

**Success Response (200):**
```json
{
  "success": true,
  "data": {
    "_id": "...",
    "name": "Alice Student",
    "email": "alice@iiit.ac.in",
    "role": "participant",
    "contact": "9876543210",
    "interests": [],
    "followedClubs": [],
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

**Error Responses:**
| Status | Condition |
|--------|-----------|
| 401 | No token / Invalid token / Expired token |
| 404 | User not found |

---

## Admin Endpoints

> All admin endpoints require `Authorization: Bearer <ADMIN_TOKEN>`.  
> Non-admin users receive **403 Forbidden**.

### 4. Create Organizer
**POST** `/api/admin/create-organizer`  
**Access**: Private – Admin only  
**Purpose**: Create a new Organizer account. Organizers cannot self-register.

**Headers:**
```
Authorization: Bearer <ADMIN_TOKEN>
Content-Type: application/json
```

**Request Body:**
```json
{
  "name": "Tech Club",
  "email": "techclub@iiit.ac.in",
  "password": "clubpassword",
  "contact": "9876543210"
}
```
*`contact` is optional.*

**Success Response (201):**
```json
{
  "success": true,
  "message": "Organizer \"Tech Club\" created successfully. They can now login at /api/auth/login.",
  "data": {
    "_id": "...",
    "name": "Tech Club",
    "email": "techclub@iiit.ac.in",
    "role": "organizer",
    "contact": "9876543210",
    "createdAt": "..."
  }
}
```

> **Note**: No token is returned. The organizer must log in separately at `/api/auth/login`.

**Error Responses:**
| Status | Condition |
|--------|-----------|
| 400 | Missing name, email, or password |
| 400 | Password less than 6 characters |
| 400 | User already exists |
| 401 | No token provided |
| 403 | User is not admin |

---

### 5. List Organizers
**GET** `/api/admin/organizers`  
**Access**: Private – Admin only  
**Purpose**: List all organizer accounts in the system.

**Headers:**
```
Authorization: Bearer <ADMIN_TOKEN>
```

**Success Response (200):**
```json
{
  "success": true,
  "count": 2,
  "data": [
    {
      "_id": "...",
      "name": "Tech Club",
      "email": "techclub@iiit.ac.in",
      "role": "organizer",
      "contact": "9876543210",
      "createdAt": "..."
    },
    {
      "_id": "...",
      "name": "Music Society",
      "email": "music@iiit.ac.in",
      "role": "organizer",
      "contact": null,
      "createdAt": "..."
    }
  ]
}
```

---

## User Roles

| Role | How Created | Login |
|------|------------|-------|
| `participant` | Self-register (`POST /api/auth/register`) | `POST /api/auth/login` |
| `organizer` | Admin creates (`POST /api/admin/create-organizer`) | `POST /api/auth/login` |
| `admin` | Seeded via `npm run seed` | `POST /api/auth/login` |

---

## Authentication

All protected routes require JWT in the Authorization header:
```
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

**Token Expiry**: 30 days  
**Hashing**: bcrypt with 10 salt rounds

---

## Validation Rules

| Field | Rule |
|-------|------|
| `name` | Required, trimmed |
| `email` | Required, unique, valid format, lowercase |
| `password` | Required, min 6 characters, hashed with bcrypt |
| `contact` | Optional, exactly 10 digits |
| `role` | `admin`, `organizer`, or `participant` (never client-supplied on public endpoints) |

---

## Example Flows

### Register + Use API
```bash
# 1. Register as participant
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@iiit.ac.in","password":"pass123"}' \
  | jq -r '.token')

# 2. Access protected endpoint
curl http://localhost:5000/api/auth/me \
  -H "Authorization: Bearer $TOKEN"
```

### Admin Creates Organizer
```bash
# 1. Login as admin
ADMIN_TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@felicity.iiit.ac.in","password":"adminpassword"}' \
  | jq -r '.token')

# 2. Create organizer
curl -X POST http://localhost:5000/api/admin/create-organizer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"name":"Tech Club","email":"techclub@iiit.ac.in","password":"clubpass"}'

# 3. Organizer logs in separately
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"techclub@iiit.ac.in","password":"clubpass"}'
```
