# Assumptions & Design Decisions

This document lists the assumptions and design decisions made in the Event Management System.

---

## 1. Registration Deadline Must Be Before Event Start Date

**Assumption:** The `registrationDeadline` must always be strictly **before** the `startDate` of the event.

**Rationale:** It makes no logical sense for registration to close after the event has already begun. This is enforced at both the frontend (client-side validation) and backend (server-side validation in the event controller).

**Implementation:**
- `backend/controllers/eventController.js` — Returns 400 if `registrationDeadline >= startDate`
- `frontend/src/pages/organizer/CreateEventPage.jsx` — Client-side validation error

---

## 2. Price Is Mandatory

**Assumption:** Every event must have a `price` field explicitly set. Free events should set `price: 0`.

**Rationale:** Participants must know upfront whether an event has a fee. Leaving price undefined creates ambiguity — is it free or is the organizer just being lazy? By making it mandatory, organizers must consciously decide.

**Implementation:**
- `backend/models/Event.js` — `price` has `required: true`
- `backend/controllers/eventController.js` — Returns 400 if price is missing
- `frontend/src/pages/organizer/CreateEventPage.jsx` — Validation error, placeholder says "0 for free events"

---

## 3. Custom Registration Form Is Optional

**Assumption:** Normal events do **not** require a custom registration form (`formSchema`). Some events only need name + email (handled by the auth system), not additional form fields.

**Rationale:** Many events (talks, workshops) don't need custom data beyond what's already in the user profile. Forcing organizers to add at least one form field was unnecessarily restrictive.

**Implementation:**
- `backend/models/Event.js` — Pre-save hook no longer requires formSchema for normal events
- `backend/controllers/eventController.js` — formSchema validation is optional
- `frontend/src/pages/organizer/CreateEventPage.jsx` — Form builder starts empty, shows "No custom form fields added" message

---

## 4. Team Event Behavior

**Assumption:** Team events follow these rules:
- `isTeamEvent: true` enables team mode (only for normal events, not merchandise)
- `minTeamSize` and `maxTeamSize` define allowed team size bounds
- The registering user provides `teamName` and `teamMembers` (array of names/emails)
- `teamMembers.length` must be within `[minTeamSize, maxTeamSize]`
- **One registration per team** — the registering user acts as team leader
- **Slot decrement by team size** — `registrationCount` increments by `teamSize` (not 1)
- **Capacity check accounts for team size** — `registrationCount + teamSize <= registrationLimit`
- On cancellation, `registrationCount` decrements by `teamSize`

**Rationale:** This models real-world team event scenarios (hackathons, sports) where total participant count matters for venue capacity, not just team count. Each team member takes a slot.

**Implementation:**
- `backend/models/Event.js` — Added `isTeamEvent`, `minTeamSize`, `maxTeamSize`
- `backend/models/Registration.js` — Added `teamName`, `teamMembers`, `teamSize`
- `backend/controllers/registrationController.js` — Team-aware capacity check and slot management
- `frontend/src/pages/organizer/CreateEventPage.jsx` — Team toggle with min/max inputs
- `frontend/src/pages/EventDetails.jsx` — Team name + members input for participants

---

## 5. Organizer Can Only View Their Own Events on Dashboard

**Assumption:** The organizer dashboard (`/organizer`) only shows events created by the logged-in organizer, filtered by `organizerId`.

**Rationale:** Each organizer manages their own events. Cross-organizer management is an admin function.

---

## 6. Event Type Cannot Be Changed After Creation

**Assumption:** Once an event is created as `normal` or `merchandise`, its type cannot be changed via update.

**Rationale:** Changing type would invalidate existing registrations, form responses, or merchandise selections. The `updateEvent` controller explicitly strips the `type` field from update payloads.

---

## 7. Merchandise Events Do Not Support Team Mode

**Assumption:** The `isTeamEvent` toggle is only available for normal events. Merchandise events are always individual purchases.

**Rationale:** "Team merchandise" doesn't make semantic sense — each person buys their own items.

---

## 8. One Registration Per User Per Normal Event

**Assumption:** A participant can only register once for a normal event (duplicate check by `userId + eventId`). Cancelled registrations do not count — user can re-register after cancellation.

**Rationale:** Prevents double-booking. For merchandise events, multiple purchases are allowed (each creates a new registration document).

---

## 9. Registration Count Tracks Individual Slots, Not Registrations

**Assumption:** For team events, `registrationCount` on the Event document tracks total **participants** (slots consumed), not total **teams**. For non-team events, each registration = 1 slot.

**Rationale:** `registrationLimit` represents venue/event capacity in terms of people, not teams.
