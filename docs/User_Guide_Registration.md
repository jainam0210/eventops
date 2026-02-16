# 📖 User Guide – Registration & Login

This guide explains how each type of user registers, logs in, and accesses the Event Management System.

---

## 📋 Table of Contents
1. [System Roles Overview](#system-roles-overview)
2. [New Student Registration (Participant)](#new-student-registration-participant)
3. [Returning User Login](#returning-user-login)
4. [Admin Login](#admin-login)
5. [Admin Creates Organizer](#admin-creates-organizer)
6. [Organizer Login](#organizer-login)
7. [Role-Based Redirects](#role-based-redirects)
8. [Testing Flows (Step-by-Step)](#testing-flows-step-by-step)
9. [Troubleshooting](#troubleshooting)

---

## System Roles Overview

| Role | Who | How Account is Created | Login Page |
|------|-----|----------------------|------------|
| **Participant** | IIIT Students | Self-register at `/register` | `/login` |
| **Organizer** | Clubs, Councils, Fest Teams | Admin creates via `/admin` dashboard | `/login` |
| **Admin** | System Administrator | Seeded via CLI (`npm run seed`) | `/login` |

> **Key Rule**: There is **no role dropdown** on the registration page. Only IIIT students can register, and they are always assigned the `participant` role.

---

## New Student Registration (Participant)

### Who Can Register?
Only IIIT students with a valid `@iiit.ac.in` email address.

### Steps
1. Navigate to **http://localhost:5173/register**
2. You will see a badge: **🎓 IIIT Student (Participant)**
3. Fill in the form:
   - **Full Name** — Your name
   - **IIIT Email** — Must end with `@iiit.ac.in` (e.g., `alice@iiit.ac.in`, `bob@students.iiit.ac.in`)
   - **Password** — Minimum 6 characters
   - **Contact Number** — Optional, 10 digits
4. Click **Create Account**
5. On success, you are automatically logged in and redirected to **`/events`**

### What's Happening Behind the Scenes?
- Frontend validates IIIT email format before sending
- `POST /api/auth/register` is called with `{ name, email, password, contact? }`
- Backend hardcodes `role: 'participant'` — even if someone manually sends a `role` field, it's ignored
- Password is hashed with bcrypt before storage
- JWT token (30-day expiry) is returned and stored in `localStorage`

### Common Errors
| Error Message | Cause | Fix |
|--------------|-------|-----|
| "Please use your @iiit.ac.in email" | Non-IIIT email used | Use your IIIT email address |
| "A user with this email already exists" | Email already registered | Use `/login` instead |
| "Password must be at least 6 characters" | Password too short | Use a longer password |

---

## Returning User Login

### Who Can Login?
All roles — participants, organizers, and admins — use the same login page.

### Steps
1. Navigate to **http://localhost:5173/login**
2. Enter your **Email** and **Password**
3. Click **Sign In**
4. You are redirected based on your role:
   - **Participant** → `/events`
   - **Organizer** → `/organizer`
   - **Admin** → `/admin`

### Info
The login page shows: *"Admins, Organizers, and Participants all log in here."*

---

## Admin Login

### Default Credentials
The admin account is pre-seeded by running the seed script:
```bash
cd backend
npm run seed
```

**Email**: `admin@felicity.iiit.ac.in`  
**Password**: `adminpassword`

### Steps
1. Ensure the admin account has been seeded (see above)
2. Navigate to **http://localhost:5173/login**
3. Enter `admin@felicity.iiit.ac.in` and `adminpassword`
4. Click **Sign In**
5. You are redirected to **`/admin`** (Admin Dashboard)

### Admin Dashboard Features
- View your admin profile
- **Create Organizer accounts** (see next section)
- View all organizer accounts in a table

---

## Admin Creates Organizer

Organizers **cannot** self-register. Only the Admin can create organizer accounts.

### Steps
1. **Login as Admin** at `/login`
2. You are redirected to `/admin` (Admin Dashboard)
3. In the **"Create Organizer Account"** section, fill in:
   - **Organizer / Club Name** — e.g., "E-Maestros", "Tech Club"
   - **Email** — Any valid email (e.g., `techclub@iiit.ac.in`)
   - **Password** — Minimum 6 characters (share this with the organizer)
   - **Contact Number** — Optional, 10 digits
4. Click **Create Organizer**
5. Success message appears: *"Organizer 'Tech Club' created successfully"*
6. The new organizer appears in the **"Organizer Accounts"** table below

### After Creation
- Share the email and password with the organizer securely
- The organizer uses these credentials to log in at `/login`
- The organizer is redirected to `/organizer` after login

---

## Organizer Login

### Prerequisites
- An Admin must have created your organizer account
- You should have received your email and password from the Admin

### Steps
1. Navigate to **http://localhost:5173/login**
2. Enter the email and password provided by the Admin
3. Click **Sign In**
4. You are redirected to **`/organizer`** (Organizer Dashboard)

---

## Role-Based Redirects

The application automatically redirects users based on their role:

| Role | After Login | After Register | Home URL |
|------|------------|----------------|----------|
| Participant | `/events` | `/events` | `/events` |
| Organizer | `/organizer` | N/A (admin creates) | `/organizer` |
| Admin | `/admin` | N/A (seeded) | `/admin` |

### Route Guards
- **Logged-in users** cannot visit `/login` or `/register` — they are redirected to their home page
- **Unauthorized role access** is blocked — e.g., a participant trying to visit `/admin` is redirected to `/events`
- **Unauthenticated users** trying to visit protected pages are redirected to `/login`

---

## Testing Flows (Step-by-Step)

### Flow 1: Complete Fresh Setup

```bash
# 1. Start MongoDB
sudo systemctl start mongod

# 2. Install backend dependencies & seed admin
cd backend
npm install
npm run seed
# Expected: "✅ Admin account seeded: admin@felicity.iiit.ac.in"

# 3. Start backend
npm run dev
# Expected: "🚀 Server running on port 5000" + "✅ MongoDB Connected"

# 4. In new terminal — Install & start frontend
cd frontend
npm install
npm run dev
# Expected: "http://localhost:5173"
```

### Flow 2: Student Registration
1. Open `http://localhost:5173/register`
2. Enter: Name = "Alice", Email = `alice@iiit.ac.in`, Password = `pass123`
3. Click "Create Account"
4. ✅ Should redirect to `/events`
5. ✅ Navbar shows "Alice" with "Events" link

### Flow 3: Student Re-Login
1. Click "Logout" in navbar
2. Navigate to `http://localhost:5173/login`
3. Enter: Email = `alice@iiit.ac.in`, Password = `pass123`
4. ✅ Should redirect to `/events`

### Flow 4: Admin Login
1. Navigate to `http://localhost:5173/login`
2. Enter: Email = `admin@felicity.iiit.ac.in`, Password = `adminpassword`
3. ✅ Should redirect to `/admin`
4. ✅ Admin Dashboard shows profile + organizer creation form

### Flow 5: Admin Creates Organizer
1. While logged in as Admin at `/admin`
2. Fill "Create Organizer" form:
   - Name: "E-Maestros"
   - Email: `emaestros@iiit.ac.in`
   - Password: `emaestros123`
   - Contact: `9876543210`
3. Click "Create Organizer"
4. ✅ Success alert appears
5. ✅ "E-Maestros" appears in organizer table

### Flow 6: Organizer Login
1. Logout from Admin
2. Navigate to `http://localhost:5173/login`
3. Enter: Email = `emaestros@iiit.ac.in`, Password = `emaestros123`
4. ✅ Should redirect to `/organizer`
5. ✅ Navbar shows "E-Maestros" with "Dashboard" link

### Flow 7: Non-IIIT Email Rejected
1. Navigate to `http://localhost:5173/register`
2. Enter: Name = "Bob", Email = `bob@gmail.com`, Password = `pass123`
3. ✅ Form should show error: "Please use your @iiit.ac.in email address"
4. ✅ Submit button should be blocked

### Flow 8: Route Guard — Participant Blocked from Admin
1. Login as participant (Alice)
2. Manually navigate to `http://localhost:5173/admin`
3. ✅ Should be redirected back to `/events`

### Flow 9: Unauthenticated User Blocked
1. Logout
2. Manually navigate to `http://localhost:5173/events`
3. ✅ Should be redirected to `/login`

---

## Troubleshooting

| Issue | Cause | Solution |
|-------|-------|----------|
| "Cannot connect to backend" | Backend not running | Run `cd backend && npm run dev` |
| "MongoDB connection error" | MongoDB not started | Run `sudo systemctl start mongod` |
| Admin login fails | Admin not seeded | Run `cd backend && npm run seed` |
| "User already exists" on register | Email taken | Use `/login` or different email |
| Organizer can't register | By design | Admin must create organizer accounts |
| Redirected to wrong page | Stale token | Clear localStorage and re-login |
| CORS errors in browser | Backend URL mismatch | Check `.env` and CORS config in `server.js` |

---

## API Endpoints Summary

| Method | Endpoint | Access | Purpose |
|--------|----------|--------|---------|
| POST | `/api/auth/register` | Public | Register participant (IIIT only) |
| POST | `/api/auth/login` | Public | Login any role |
| GET | `/api/auth/me` | Auth required | Get current user profile |
| POST | `/api/admin/create-organizer` | Admin only | Create organizer account |
| GET | `/api/admin/organizers` | Admin only | List all organizers |

---

## Quick Reference: Default Accounts

| Role | Email | Password | How to Create |
|------|-------|----------|---------------|
| Admin | `admin@felicity.iiit.ac.in` | `adminpassword` | `npm run seed` |
| Organizer | (admin chooses) | (admin chooses) | Admin Dashboard |
| Participant | (self-chosen @iiit.ac.in) | (self-chosen) | `/register` page |
