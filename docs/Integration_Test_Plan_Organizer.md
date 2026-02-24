# Integration Test Plan — Organizer Features (Section 10)

> **Scope:** End-to-end verification of the Organizer module covering
> event lifecycle, form builder, participant management, CSV export, and
> analytics. Each test flow is self-contained and can be executed
> manually against a running backend (`localhost:5000`) + frontend
> (`localhost:5173`).

---

## Prerequisites

| Item | Detail |
|------|--------|
| Backend running | `cd backend && npm start` (port 5000) |
| Frontend running | `cd frontend && npm run dev` (port 5173) |
| MongoDB connected | Atlas cluster or local instance |
| Organizer account | Seeded or registered with `role: 'organizer'` |
| Participant account | Seeded or registered with `role: 'participant'` |

---

## Test Flow 1 — Creation & Draft Mode

**Objective:** Verify that an organizer can create an event in Draft
status, that all form fields are freely editable, and that the form
builder works correctly.

| # | Step | Expected Result |
|---|------|-----------------|
| 1.1 | Log in as **Organizer**. Navbar shows: Dashboard, Create Event, Ongoing Events, Profile, Logout. | All five links visible. |
| 1.2 | Click **Create Event**. Fill in: Name "Test Hackathon", Description, Start/End dates, Deadline, Price = 0, Registration Limit = 50. | Form renders without errors. |
| 1.3 | Add 3 custom form fields via the Form Builder: (a) "Full Name" — text, required, (b) "College" — dropdown with options "IIIT-H, BITS, IIT", (c) "Agree T&C" — checkbox. | Fields appear with correct types, name auto-generated. |
| 1.4 | Reorder fields using ⬆/⬇ buttons: move "College" to position 1. | Order updates, `order` numbers re-assigned 1-2-3. |
| 1.5 | Submit the form (Create Event). | Redirects to `/organizer`, success toast. Event appears in carousel with status "Draft". |
| 1.6 | Click **⚙️ Manage Event** on the new card → **✏️ Edit Event**. | All fields are editable (Draft). Form builder is unlocked. |
| 1.7 | Change description, add a tag "coding", save. | 200 OK, event updated. |
| 1.8 | **API Check:** `GET /api/events/{id}` | `status: "Draft"`, `formLocked: false`, `formSchema` has 3 fields in reordered sequence. |

---

## Test Flow 2 — Publishing & Form Locking

**Objective:** Verify the Draft → Published transition and that
`formLocked` is triggered on the first registration.

| # | Step | Expected Result |
|---|------|-----------------|
| 2.1 | On Manage Event (Overview tab), click **🟢 Publish Event**. Confirm. | Status changes to "Published". |
| 2.2 | Navigate to **✏️ Edit Event**. | Banner: "⚠️ Published event. Only description, deadline, and capacity can be edited." Name, Type, Price, Tags, Eligibility, Start/End dates are disabled. Form Builder section shows 🔒 Locked badge. |
| 2.3 | Try editing Description — change text and save. | 200 OK, description updated. |
| 2.4 | **API Check:** `PUT /api/events/{id}` with `{ "name": "New Name" }` | 400 — "Published events only allow editing: description, registrationDeadline, registrationLimit, status. Disallowed: name" |
| 2.5 | **API Check:** `PUT /api/events/{id}` with `{ "tags": ["new"] }` | 400 — Disallowed: tags |
| 2.6 | Log in as **Participant**. Browse Events → find "Test Hackathon" → Register (fill form fields). | 201 Created, registration successful, email sent. |
| 2.7 | **API Check:** `GET /api/events/{id}` | `formLocked: true`, `registrationCount: 1`. |
| 2.8 | Log in as **Organizer**. Navigate to ✏️ Edit Event. | Form Builder shows "🔒 Forms are locked after the first registration is received." banner. Add/Remove/Reorder buttons are hidden. |

---

## Test Flow 3 — Restricted Edits (Ongoing, Completed, Closed)

**Objective:** Verify the state-machine editing rules for each status.

| # | Step | Expected Result |
|---|------|-----------------|
| 3.1 | **Backend only:** Update event status to "Ongoing" via direct DB edit or timed transition. | Event status = "Ongoing". |
| 3.2 | Navigate to ✏️ Edit Event for the Ongoing event. | Banner: "🔒 Ongoing event. No edits are allowed." All fields disabled. Submit button hidden. |
| 3.3 | **API Check:** `PUT /api/events/{id}` with `{ "description": "Updated" }` | 400 — "Ongoing events can only have their status changed. Cannot edit: description" |
| 3.4 | **API Check:** `PUT /api/events/{id}` with `{ "status": "Completed" }` | 200 OK. Status transitions to "Completed". |
| 3.5 | **API Check:** `PUT /api/events/{id}` with `{ "status": "Draft" }` | 400 — Cannot transition from "Completed" to "Draft". |
| 3.6 | On Manage Event → click **🔴 Close Event**. | Status transitions to "Closed". |
| 3.7 | **API Check:** `PUT /api/events/{id}` with `{ "status": "Published" }` | 400 — "Closed events cannot be edited" |
| 3.8 | Navigate to ✏️ Edit Event for the Closed event. | Banner: "🔒 Closed event. No edits are allowed." All fields disabled, no submit button. |

---

## Test Flow 4 — Participant Export (CSV)

**Objective:** Verify the Participants tab columns, search/filter, and CSV export.

| # | Step | Expected Result |
|---|------|-----------------|
| 4.1 | Create a new event (Draft), publish it, register 3 participants (one with a team, one solo, one cancelled). | 3 registrations created. |
| 4.2 | Log in as **Organizer**. Navigate to Manage Event → **👥 Participants** tab. | Table renders with columns: **Name, Email, Reg Date, Payment, Team, Attendance**. |
| 4.3 | Verify column data: the cancelled participant shows "Not Attended". The team registrant shows team name. Solo registrants show "—" for Team. | All data correct. |
| 4.4 | Type a participant name in the search box. | Table filters to matching participants. |
| 4.5 | Select "Registered" from the Status filter dropdown. | Only registered (non-cancelled) participants shown. |
| 4.6 | Select "Completed (Attended)" from the filter. | Only participants with `status: 'Completed'` shown. |
| 4.7 | Click **📥 Export CSV**. | Browser downloads a `.csv` file. |
| 4.8 | Open the CSV. Verify columns: Name, Email, Contact Number, Registration Date, Payment (₹), Ticket ID, Team Name, Team Size, Team Members, Attendance, Status. | All columns present, Attendance shows "Attended" / "Not Attended". |
| 4.9 | Verify cancelled registrations are excluded from CSV (backend filters `status: { $ne: 'Cancelled' }`). | Cancelled user not in CSV. |

---

## Test Flow 5 — Analytics Verification

**Objective:** Verify that global analytics compute revenue/sales from
**completed events only**, and that per-event analytics are accurate.

| # | Step | Expected Result |
|---|------|-----------------|
| 5.1 | Set up: Create 3 events — Event A (Completed, 2 registrations, ₹500 total), Event B (Published, 3 registrations, ₹900 total), Event C (Ongoing, 1 registration, ₹200 total). | Events in different statuses with known amounts. |
| 5.2 | Log in as **Organizer**. Navigate to **📊 Dashboard**. | Dashboard loads with analytics cards + events carousel. |
| 5.3 | Verify **Total Revenue** analytics card. | Should show ₹500 (only Event A — Completed). NOT ₹1600. |
| 5.4 | Verify **Total Registrations** card. | Shows sum of `registrationCount` across ALL events (6 total). |
| 5.5 | Verify **Attendance %** card. | Computed from Completed events only. If 1 out of 2 attended in Event A → 50%. |
| 5.6 | Verify carousel cards show: Name, Type (🎯 Event / 🛍️ Merchandise), Status badge. | All 3 events present with correct data. |
| 5.7 | Click **⚙️ Manage Event** on Event A → **📊 Analytics** tab. | Per-event analytics show: Revenue ₹500, Active Registrations 2, Attended count, Attendance rate. |
| 5.8 | **API Check:** `GET /api/organizer/analytics` | `totalRevenue` = 500 (completed only), `totalSales` from completed events only, `attendance.attendanceRate` from completed events. |
| 5.9 | Mark Event B as Completed (via status change). Re-check global analytics. | Total Revenue now ₹1400 (A+B). Sales count updated. |
| 5.10 | Navigate to **🔵 Ongoing Events** (Navbar link). | Page shows only Event C (status: Ongoing). Events A and B are NOT shown. |

---

## Summary Matrix

| Flow | Feature Tested | Backend Endpoints | Frontend Pages |
|------|---------------|-------------------|----------------|
| 1 | Creation & Draft | `POST /api/events`, `GET /api/events/:id` | CreateEditEvent, OrganizerDashboard |
| 2 | Publishing & Locking | `PUT /api/events/:id`, `POST /api/registrations/:eventId` | CreateEditEvent, ManageEvent |
| 3 | Restricted Edits | `PUT /api/events/:id` (state machine) | CreateEditEvent, ManageEvent |
| 4 | Export & Participants | `GET /api/organizer/events/:id/participants`, `GET /api/organizer/events/:id/export` | ManageEvent (Participants tab) |
| 5 | Analytics | `GET /api/organizer/analytics`, `GET /api/organizer/events/:id/analytics` | OrganizerDashboard, ManageEvent (Analytics tab), OngoingEvents |

---

## Pass Criteria

All 5 flows must pass for the Organizer module to be considered complete.
Any 400/500 responses that contradict the expected result indicate a bug
that must be fixed before submission.
