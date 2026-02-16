# Authentication Module - Implementation Guide

## 📋 Overview
Complete MERN stack Authentication & Security module for the Event Management System with JWT-based authentication, role-based access control, and distinct account creation flows for 3 roles.

---

## 🗂️ File Structure

```
backend/
├── models/
│   └── User.js                        # User schema (3 roles: participant, organizer, admin)
├── controllers/
│   ├── authController.js              # register() [participants], login() [all], getMe()
│   └── adminController.js             # createOrganizer(), listOrganizers() [admin-only]
├── routes/
│   ├── auth.js                        # Public auth endpoints
│   └── admin.js                       # Admin-protected endpoints
├── middleware/
│   └── authMiddleware.js              # JWT verification (protect) & RBAC (authorize)
├── scripts/
│   └── seedAdmin.js                   # Seeds default admin account
├── server.js                          # Express entry point
├── package.json                       # Dependencies + scripts
├── .env                               # Environment variables
└── docs/
    ├── README.md                      # This file
    ├── API_Quick_Reference.md         # Endpoint reference with examples
    ├── Auth_Flow_Explanation.md       # Auth logic documentation
    ├── User_Model_Explanation.md      # Schema design documentation
    ├── Middleware_Explanation.md       # Middleware documentation
    ├── Server_Setup_Explanation.md    # Server configuration docs
    └── SETUP_COMPLETE.md             # Quick start guide
```

---

## ✅ Implementation Checklist

- [x] User Model with 3-role enum (`participant`, `organizer`, `admin`)
- [x] Bcrypt password hashing with pre-save hook
- [x] Password verification method (matchPassword)
- [x] Registration controller — participants ONLY, IIIT email enforced, role hardcoded
- [x] Login controller — all roles, returns role for frontend redirect
- [x] Admin controller — create organizers, list organizers
- [x] Auth routes (`/register`, `/login`, `/me`)
- [x] Admin routes (`/create-organizer`, `/organizers`) — admin-only
- [x] Protect middleware (JWT verification)
- [x] Authorize middleware (RBAC)
- [x] Admin seed script (`npm run seed`)
- [x] Comprehensive documentation

---

## 🔑 Key Features

### 1. Three Distinct Account Creation Flows

| Role | Created By | Endpoint |
|------|-----------|----------|
| **Participant** | Self-registration (public) | `POST /api/auth/register` |
| **Organizer** | Admin only | `POST /api/admin/create-organizer` |
| **Admin** | Seed script only | `npm run seed` |

### 2. Auth Controller (`controllers/authController.js`)
- **`register()`**: Participants only. Role hardcoded to `'participant'`. IIIT email enforced via `/@(.+\.)?iiit\.ac\.in$/i`. No `role` field accepted from client.
- **`login()`**: All roles. Returns JWT + user data including role (frontend uses this for redirect).
- **`getMe()`**: Returns current user's profile. Requires valid JWT.

### 3. Admin Controller (`controllers/adminController.js`)
- **`createOrganizer()`**: Creates organizer account. Role hardcoded to `'organizer'`. No token returned — organizer must log in separately.
- **`listOrganizers()`**: Returns all users with `role: 'organizer'`.

### 4. Middleware (`middleware/authMiddleware.js`)
- **`protect`**: Extracts JWT from `Bearer <token>`, verifies, attaches user to `req.user`.
- **`authorize(...roles)`**: Checks if `req.user.role` is in allowed roles. Returns 403 if not.
- **`optionalAuth`**: Attaches user if token present, doesn't fail if absent.

### 5. Admin Seed Script (`scripts/seedAdmin.js`)
```bash
cd backend && npm run seed
```
Seeds: `admin@felicity.iiit.ac.in` / `adminpassword`

---

## 🚀 Quick Start

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. Configure Environment
Create `.env` in the backend directory:
```env
MONGO_URI=mongodb://localhost:27017/event-management
JWT_SECRET=your-super-secret-jwt-key
PORT=5000
NODE_ENV=development
```

### 3. Seed Admin Account
```bash
npm run seed
```

### 4. Start Server
```bash
npm run dev    # Development (nodemon)
npm start      # Production
```

---

## 🧪 Testing the API

### Register a Participant
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@iiit.ac.in","password":"pass123"}'
```

### Login as Admin
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@felicity.iiit.ac.in","password":"adminpassword"}'
```

### Create Organizer (Admin)
```bash
curl -X POST http://localhost:5000/api/admin/create-organizer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -d '{"name":"Tech Club","email":"techclub@iiit.ac.in","password":"clubpass"}'
```

### Get Profile
```bash
curl http://localhost:5000/api/auth/me \
  -H "Authorization: Bearer <TOKEN>"
```

---

## 📚 Documentation Files

| File | Contents |
|------|----------|
| `API_Quick_Reference.md` | All endpoints with request/response examples |
| `Auth_Flow_Explanation.md` | Step-by-step registration, login, JWT flows |
| `User_Model_Explanation.md` | Schema design, bcrypt hashing, matchPassword |
| `Middleware_Explanation.md` | protect, authorize, optionalAuth middleware |
| `Server_Setup_Explanation.md` | Express config, middleware, route mounting |
| `SETUP_COMPLETE.md` | Quick start troubleshooting guide |

---

## 🔐 Security Summary

- Passwords hashed with bcrypt (10 salt rounds)
- JWT tokens expire in 30 days
- Roles are **never** accepted from client on public endpoints
- Admin routes protected by `protect` + `authorize('admin')` middleware
- IIIT email enforced via regex on both frontend and backend
- `password` field excluded from queries by default (`select: false`)
