# Event Management System

> A full-stack MERN application for managing events, registrations, and merchandise — built for Felicity (IIIT-H).

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite 7, React Router v6 |
| Backend | Node.js 22, Express 5 |
| Database | MongoDB Atlas (Mongoose ODM) |
| Auth | JWT (Bearer Tokens) |
| QR Codes | `qrcode` npm package (Base64 data-URLs) |
| Email | Nodemailer (SMTP) |

---

## Project Structure

```
├── backend/           # Express API server (port 5000)
│   ├── controllers/   # Route handlers
│   ├── middleware/     # Auth middleware (protect, authorize)
│   ├── models/        # Mongoose schemas (User, Event, Registration)
│   ├── routes/        # Express routers
│   ├── scripts/       # Admin seed script
│   └── server.js      # Entry point
│
├── frontend/          # React SPA (port 5173)
│   ├── src/
│   │   ├── components/  # Reusable UI (Navbar, TicketCard, TicketModal)
│   │   ├── context/     # AuthContext, ToastContext
│   │   ├── pages/       # Page components
│   │   ├── services/    # API layer (axios instance)
│   │   └── styles/      # CSS files (BEM naming)
│   └── index.html
│
├── docs/              # Documentation & test plans
└── common/            # Shared docs (roles, run guide)
```

---

## Quick Start

### 1. Clone & Install

```bash
git clone <repo-url>
cd DASS_Assignment_1

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 2. Environment Variables

Create `backend/.env`:

```env
MONGO_URI=mongodb+srv://<user>:<pass>@cluster0.x9evkla.mongodb.net/test
JWT_SECRET=your_jwt_secret_here
PORT=5000
NODE_ENV=development

# Optional: Email (SMTP)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password
```

### 3. Seed Admin Account

```bash
cd backend
node scripts/seedAdmin.js
```

This creates: `admin@felicity.iiit.ac.in` / `adminpassword`

### 4. Run Development Servers

```bash
# Terminal 1 — Backend
cd backend
npm run dev

# Terminal 2 — Frontend
cd frontend
npm run dev
```

- Backend: http://localhost:5000
- Frontend: http://localhost:5173

---

## User Roles

| Role | How to Create | Capabilities |
|------|--------------|-------------|
| **Admin** | Seed script | Create organizers, manage all events |
| **Organizer** | Admin creates via dashboard | Create/edit/delete events, view registrations |
| **Participant** | Self-registration (`@iiit.ac.in` email) | Browse events, register, buy merchandise, manage profile |

---

## Key Features

### Events
- **Normal Events**: Custom form schemas, registration limits, deadlines
- **Merchandise Events**: Items with variants (S/M/L), stock tracking, atomic decrement
- **Search & Filters**: Debounced search, type/date/organizer filters, pagination
- **Trending**: Top 5 events by registration count

### Registrations
- UUID ticket IDs
- QR code generation (Base64 PNG)
- Email confirmation (async, non-blocking)
- Cancellation with stock restoration

### UI
- Responsive navbar (hamburger menu on mobile)
- Toast notification system for API errors
- Participant dashboard with tabs (Upcoming / Merchandise / Past)
- Organizer profiles (follow/unfollow)
- Profile editing & password change

---

## Testing

### Integration Test Plan

See **[docs/Integration_Test_Plan.md](docs/Integration_Test_Plan.md)** for a complete step-by-step manual test script covering:

1. **Search Flow** — Debounced search + query parameter verification
2. **Registration Flow** — Normal event registration + QR generation
3. **Dashboard** — Tabs, stats, ticket cards
4. **QR Display** — Base64 rendering in modal
5. **Cancellation** — Cancel + stock restoration
6. **Merchandise** — Purchase + local stock update (no refresh)
7. **Toast Errors** — Global error handling (400/500/network)
8. **Trending Events** — Top 5 carousel
9. **Organizer Pages** — Follow/unfollow + detail view
10. **Profile Editing** — Edit details + change password

### Quick Smoke Test

```bash
# 1. Start both servers (see Quick Start above)

# 2. Open http://localhost:5173

# 3. Register a participant account (use @iiit.ac.in email)

# 4. Login → Browse Events → Register for an event → View QR ticket

# 5. Check Dashboard shows the registration
```

### API Testing (curl)

```bash
# Login
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@felicity.iiit.ac.in","password":"adminpassword"}'

# Search events (replace <token>)
curl http://localhost:5000/api/events?search=Hackathon \
  -H "Authorization: Bearer <token>"

# Get trending
curl http://localhost:5000/api/events/trending \
  -H "Authorization: Bearer <token>"
```

### Build Verification

```bash
cd frontend
npx vite build
# Should complete with 0 errors
```

---

## API Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | Public | Register participant |
| POST | `/api/auth/login` | Public | Login any role |
| GET | `/api/auth/me` | Bearer | Get current user |
| POST | `/api/admin/create-organizer` | Admin | Create organizer |
| GET | `/api/admin/organizers` | Admin | List organizers |
| GET | `/api/events` | Bearer | Search/filter events |
| GET | `/api/events/trending` | Bearer | Top 5 trending |
| GET | `/api/events/:id` | Bearer | Event details |
| POST | `/api/events` | Organizer | Create event |
| PUT | `/api/events/:id` | Organizer | Update event |
| DELETE | `/api/events/:id` | Organizer/Admin | Delete event |
| POST | `/api/registrations/:eventId` | Participant | Register/purchase |
| GET | `/api/registrations/me` | Bearer | My registrations |
| GET | `/api/registrations/:id` | Bearer | Registration details |
| PUT | `/api/registrations/:id/cancel` | Bearer | Cancel registration |
| GET | `/api/registrations/event/:eventId` | Organizer/Admin | Event registrations |
| PUT | `/api/users/preferences` | Bearer | Update preferences |
| PUT | `/api/users/profile` | Bearer | Update profile |
| PUT | `/api/users/change-password` | Bearer | Change password |
| GET | `/api/users/organizers` | Bearer | List organizers |

---

## Documentation

| Document | Location |
|----------|----------|
| Integration Test Plan | [docs/Integration_Test_Plan.md](docs/Integration_Test_Plan.md) |
| Participant UI Guide | [frontend/docs/Participant_UI_Guide.md](frontend/docs/Participant_UI_Guide.md) |
| API Quick Reference | [backend/docs/API_Quick_Reference.md](backend/docs/API_Quick_Reference.md) |
| Frontend Architecture | [frontend/docs/Frontend_Architecture.md](frontend/docs/Frontend_Architecture.md) |
| Run Guide | [common/RUN_GUIDE.md](common/RUN_GUIDE.md) |
