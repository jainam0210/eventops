# 👥 User Roles Documentation

## Overview
The Event Management System implements **3 distinct user roles** with specific permissions, creation flows, and access restrictions. Each user has **exactly one role**, and **role switching is strictly prohibited** after account creation.

---

## 🎯 Role Definitions

### 1. 🎓 Participant (`participant`)

**Description**: IIIT students who want to participate in events.

**How Created**: Self-registration at `/register` (public endpoint).

**Email Requirement**:
- ✅ **MUST** use an `@iiit.ac.in` email address
- ✅ Supports subdomains (e.g., `@hyd.iiit.ac.in`, `@research.iiit.ac.in`)
- ❌ **CANNOT** register with non-IIIT email addresses

**Valid Email Examples**:
```
student@iiit.ac.in
john.doe@hyd.iiit.ac.in
researcher@research.iiit.ac.in
```

**Invalid Email Examples**:
```
student@gmail.com              ❌ Not IIIT domain
user@iiitac.in                 ❌ Missing dot after iiit
test@fake-iiit.ac.in           ❌ Not official IIIT domain
user@iiit.ac.in.evil.com       ❌ Domain spoofing attempt
```

**Validation Regex**: `/@(.+\.)?iiit\.ac\.in$/i`

**Permissions** (Future Implementation):
- Browse and search events
- Register for events
- View event details
- Manage own registrations
- Follow clubs/organizations
- Receive event notifications

---

### 2. 🎪 Organizer (`organizer`)

**Description**: Clubs, Councils, Fest Teams, and Organizations that create and manage events.

**How Created**: **Admin-only** via `POST /api/admin/create-organizer`. Organizers **cannot self-register**.

**Email Requirement**:
- ✅ Can use **any valid email address**
- ✅ Typically uses organization email (e.g., `club@iiit.ac.in`)

**Login**: Uses the standard `/login` page with the credentials created by the Admin.

**Permissions** (Future Implementation):
- Create and manage events
- Edit event details (title, description, date, venue)
- Manage event registrations
- View participant lists
- Send notifications to participants
- Access analytics and reports
- Manage club/organization profile

---

### 3. 🛡️ Admin (`admin`)

**Description**: System-level administrators with full access to the platform.

**How Created**: **Seeded via script** (`npm run seed`). Admin accounts **cannot** be created through the UI or any public API endpoint.

**Default Credentials**:
- Email: `admin@felicity.iiit.ac.in`
- Password: `adminpassword`

**Login**: Uses the standard `/login` page.

**Permissions**:
- **Full system access**
- Create Organizer accounts (via Admin Dashboard)
- List all Organizer accounts
- Manage all users (future)
- Manage all events (future)
- View system analytics (future)

---

## 🔒 Account Creation Rules

| Role | Created By | Endpoint | UI Page |
|------|-----------|----------|---------|
| `participant` | Self-registration | `POST /api/auth/register` | `/register` |
| `organizer` | Admin only | `POST /api/admin/create-organizer` | `/admin` (Admin Dashboard) |
| `admin` | Seed script only | `npm run seed` | N/A |

### Key Security Constraints

1. **No role parameter on registration** — The `/register` endpoint hardcodes `role: 'participant'`. The client **never** sends a role field.
2. **No role dropdown on the UI** — The Register page shows a fixed "🎓 IIIT Student (Participant)" badge.
3. **Organizers cannot self-register** — Only Admin can create organizer accounts.
4. **Admin cannot be created via API** — Admin accounts are seeded via CLI script.

---

## 🎨 Role Display

### Frontend Role Labels & Colors

| Database Value | Display Label | Badge Color |
|----------------|---------------|-------------|
| `participant` | Participant | 🟢 Green (#48bb78) |
| `organizer` | Organizer | 🟠 Orange (#ed8936) |
| `admin` | Admin | 🔴 Red (#f56565) |

---

## 📝 Auth Flows

### Participant Registration Flow
```
1. Student navigates to /register
2. Page shows fixed badge: "🎓 IIIT Student (Participant)"
3. Student enters name, IIIT email, password, optional contact
4. Frontend validates IIIT email regex
5. POST /api/auth/register { name, email, password, contact? }
6. Backend validates: required fields → IIIT email → duplicate check
7. Backend hardcodes role: 'participant' → creates user → returns JWT
8. Frontend stores token → redirects to /events
```

### Organizer Creation Flow
```
1. Admin logs in at /login → redirected to /admin
2. Admin fills out "Create Organizer" form (name, email, password, contact)
3. POST /api/admin/create-organizer (with Admin JWT)
4. Backend validates: admin role → required fields → duplicate check
5. Backend hardcodes role: 'organizer' → creates user (no token returned)
6. Admin sees success message
7. Organizer logs in separately at /login → redirected to /organizer
```

### Admin Seeding Flow
```
1. Developer runs: cd backend && npm run seed
2. Script connects to MongoDB
3. Checks if admin@felicity.iiit.ac.in already exists
4. If not, creates admin with hashed password via Mongoose pre-save hook
5. Admin can now log in at /login → redirected to /admin
```

### Login Flow (All Roles)
```
1. User navigates to /login
2. Enters email and password (no role selection needed)
3. POST /api/auth/login { email, password }
4. Backend finds user → compares password → returns JWT + role
5. Frontend reads role from response and redirects:
   - admin       → /admin
   - organizer   → /organizer
   - participant  → /events
```

---

## 🔐 Security Considerations

### 1. Role Hardcoding
- Roles are **never** accepted from client input on public endpoints
- `register()` hardcodes `role: 'participant'`
- `createOrganizer()` hardcodes `role: 'organizer'`
- Prevents privilege escalation attacks

### 2. Email Domain Validation
- **Client-side**: Fast feedback, better UX
- **Server-side**: Security enforcement, data integrity
- **Defense in depth**: Never trust client-side validation alone

### 3. Role Immutability
- Roles cannot be changed after creation
- Prevents privilege escalation attacks

### 4. Route Protection
- Admin routes require `protect` + `authorize('admin')` middleware
- Frontend uses `RoleRoute` guards to prevent unauthorized page access

### 5. Email Spoofing Prevention
```javascript
// Regex end anchor ($) prevents:
user@iiit.ac.in.evil.com   ❌ Blocked
user@fake-iiit.ac.in       ❌ Blocked
user@iiitac.in             ❌ Blocked
```

---

## 🧪 Test Cases

### Test 1: Participant with Valid IIIT Email
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@iiit.ac.in","password":"pass123"}'
```
**Expected**: ✅ 201 Created — `role: "participant"`

### Test 2: Participant with Non-IIIT Email
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Bob","email":"bob@gmail.com","password":"pass123"}'
```
**Expected**: ❌ 400 — "Registration is only for IIIT students"

### Test 3: Attempting to Pass Role on Register
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Eve","email":"eve@iiit.ac.in","password":"pass123","role":"admin"}'
```
**Expected**: ✅ 201 Created — `role: "participant"` (role field ignored)

### Test 4: Admin Creates Organizer
```bash
curl -X POST http://localhost:5000/api/admin/create-organizer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -d '{"name":"Tech Club","email":"techclub@iiit.ac.in","password":"clubpass"}'
```
**Expected**: ✅ 201 Created — `role: "organizer"`

### Test 5: Non-Admin Tries to Create Organizer
```bash
curl -X POST http://localhost:5000/api/admin/create-organizer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <PARTICIPANT_TOKEN>" \
  -d '{"name":"Hack","email":"hack@test.com","password":"hackpass"}'
```
**Expected**: ❌ 403 — "Not authorized"

### Test 6: Login as Any Role
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@felicity.iiit.ac.in","password":"adminpassword"}'
```
**Expected**: ✅ 200 — `role: "admin"`, token returned

---

## 📊 Database Schema

```javascript
role: {
  type: String,
  enum: {
    values: ['admin', 'organizer', 'participant'],
    message: 'Role must be admin, organizer, or participant',
  },
  default: 'participant',
}
```

---

## 📚 Related Files

| File | Purpose |
|------|---------|
| `backend/models/User.js` | User schema with 3-role enum |
| `backend/controllers/authController.js` | `register()` (participants), `login()` (all), `getMe()` |
| `backend/controllers/adminController.js` | `createOrganizer()`, `listOrganizers()` |
| `backend/routes/auth.js` | Public auth routes |
| `backend/routes/admin.js` | Admin-protected routes |
| `backend/scripts/seedAdmin.js` | Admin account seeder |
| `frontend/src/pages/RegisterPage.jsx` | Participant registration (no role dropdown) |
| `frontend/src/pages/LoginPage.jsx` | Login for all roles |
| `frontend/src/pages/AdminDashboard.jsx` | Admin panel with organizer creation |
| `frontend/src/App.jsx` | Role-based routing & guards |
