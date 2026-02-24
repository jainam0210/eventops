# Organizer UI Guide (Section 10 — Frontend)

This document covers the frontend implementation for **Section 10: Organizer Features**, including the Organizer Dashboard, Manage Event page, and the Create/Edit Event form builder.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Pages & Routes](#pages--routes)
3. [OrganizerDashboard](#organizerdashboard)
4. [ManageEvent](#manageevent)
5. [CreateEditEvent](#createeditevent)
6. [API Integration](#api-integration)
7. [State Management Patterns](#state-management-patterns)
8. [Editing Rules (Status-Based)](#editing-rules-status-based)
9. [Form Builder](#form-builder)
10. [CSV Export](#csv-export)
11. [Styling](#styling)

---

## Architecture Overview

```
frontend/src/
├── pages/organizer/
│   ├── OrganizerDashboard.jsx   ← Main organizer landing page
│   ├── ManageEvent.jsx          ← 3-tab event management interface
│   ├── CreateEditEvent.jsx      ← Dual-purpose create/edit form
│   ├── CreateEventPage.jsx      ← Original create-only form (kept for compatibility)
│   └── OrganizerEventDetail.jsx ← Original detail page (kept for compatibility)
├── services/
│   └── api.js                   ← organizerAPI export
└── styles/
    ├── OrganizerDashboard.css
    ├── ManageEvent.css
    └── CreateEditEvent.css
```

---

## Pages & Routes

| Route                     | Component            | Description                         |
| ------------------------- | -------------------- | ----------------------------------- |
| `/organizer`              | OrganizerDashboard   | Analytics + events carousel         |
| `/organizer/create-event` | CreateEventPage      | Create new event (original)         |
| `/organizer/manage/:id`   | ManageEvent          | 3-tab management (Overview/Analytics/Participants) |
| `/organizer/edit/:id`     | CreateEditEvent      | Edit existing event (form builder)  |
| `/organizer/events/:id`   | OrganizerEventDetail | Legacy detail page                  |

All routes are protected by `RoleRoute` with `role="organizer"`.

---

## OrganizerDashboard

**File:** `pages/organizer/OrganizerDashboard.jsx`

### Data Fetching

Uses `Promise.all` to fetch in parallel:
- `organizerAPI.getMyEvents()` → List of organizer's events
- `organizerAPI.getGlobalAnalytics()` → Aggregate analytics across all events

### UI Sections

1. **Header** — Welcome message + "Create Event" button
2. **Analytics Grid** — Five stat cards:
   - 💰 Total Revenue (purple gradient)
   - 📊 Total Registrations (orange gradient)
   - ✅ Avg Attendance % (green gradient)
   - 🎪 Total Events (blue gradient)
   - ❌ Cancellations (red gradient)
3. **Status Breakdown** — Pills showing event count per status (Draft, Published, Ongoing, Completed, Closed)
4. **Events Carousel** — Horizontal scroll with event cards showing Name, Type badge, Status badge, Date, Registration count, Price. Each card has a "⚙️ Manage Event" button.

### Carousel Implementation

```
carouselRef → useRef(null)
scroll(direction) → scrollBy({ left: ±340, behavior: 'smooth' })
```

---

## ManageEvent

**File:** `pages/organizer/ManageEvent.jsx`

### 3-Tab Interface

#### Tab 1: Overview
- **Status Change Actions** — Buttons based on valid state transitions:
  - Draft → Published
  - Published → Closed
  - Ongoing → Completed, Closed
  - Completed → Closed
  - Closed → (no transitions)
- **Info Grid** — Start Date, End Date, Deadline, Price, Registrations, Form Locked
- **Eligibility / Tags** — Pill badges
- **Description** — Rendered with line breaks
- **Team Info** — If `isTeamEvent`, shows min/max sizes
- **Form Fields Summary** — Numbered list with fieldType badges and Required indicator

#### Tab 2: Analytics
- Fetched lazily when tab activates (`organizerAPI.getEventAnalytics(id)`)
- Four summary cards: Revenue, Active Registrations, Attended, Cancelled
- Visual bar charts for Registration Breakdown (Active/Cancelled/Attendance %)
- Capacity bar if `registrationLimit` exists
- Team stats section if `isTeamEvent`

#### Tab 3: Participants
- **Search bar** — Filters by name or email
- **Status dropdown** — All / Registered / Completed / Cancelled
- **Export CSV button** — Downloads participant data as CSV
- **Data table** — Columns: #, Name, Email, Ticket (truncated), Team (if team event), Amount, Status, Date
- **Pagination** — 15 per page, Prev/Next buttons

### Status Change Flow

```
handleStatusChange(newStatus) →
  confirm dialog →
  eventsAPI.update(id, { status: newStatus }) →
  setEvent(response.data) + reset analytics
```

---

## CreateEditEvent

**File:** `pages/organizer/CreateEditEvent.jsx`

### Dual-Purpose Logic

- **Create mode** — No `id` param, empty form, submits via `eventsAPI.create()`
- **Edit mode** — `id` from URL params, loads event via `eventsAPI.getById(id)`, submits via `eventsAPI.update(id, payload)`

### Edit Mode Population

When `isEdit=true`, the `useEffect` hook:
1. Fetches event by ID
2. Parses ISO dates back to local format using `isoToLocal()`
3. Populates all form fields including formSchema (sorted by `order`)
4. Sets `eventStatus` and `formLocked` flags

### Status-Based Field Disabling

The `isFieldDisabled(fieldName)` function implements the editing rules:

| Status       | Editable Fields                                      |
| ------------ | ---------------------------------------------------- |
| Draft        | Everything                                           |
| Published    | description, registrationDeadline, registrationLimit, tags, eligibility |
| Ongoing      | Nothing (status-only via ManageEvent)                |
| Completed    | Nothing                                              |
| Closed       | Nothing                                              |

### Form Locked Banner

When `event.formLocked === true`:
- Blue info banner: "Forms are locked after the first registration is received"
- All form builder inputs disabled
- `field-row--disabled` CSS class applied (opacity + pointer-events)

---

## API Integration

**File:** `services/api.js` → `organizerAPI` export

```javascript
organizerAPI = {
  getMyEvents()                  → GET  /api/organizer/events
  getGlobalAnalytics()           → GET  /api/organizer/analytics
  getEventAnalytics(eventId)     → GET  /api/organizer/events/:id/analytics
  getParticipants(eventId, params) → GET /api/organizer/events/:id/participants
  exportCSV(eventId)             → GET  /api/organizer/events/:id/participants/csv
}
```

The `exportCSV` method uses `responseType: 'blob'` to handle binary data download.

---

## State Management Patterns

### Dashboard State
```
events[]      ← organizerAPI.getMyEvents()
analytics{}   ← organizerAPI.getGlobalAnalytics()
loading       ← unified loading state
```

### ManageEvent State
```
event{}           ← eventsAPI.getById(id)
analytics{}       ← lazily loaded on tab switch
participants[]    ← loaded with search/filter/page params
activeTab         ← 'overview' | 'analytics' | 'participants'
searchTerm, filterStatus, partPage ← participant filters
```

### CreateEditEvent State
```
eventStatus, formLocked     ← edit mode meta
eventType                   ← 'normal' | 'merchandise'
formData{}                  ← name, description, eligibility, etc.
dateTime{}                  ← date/time/period for start, end, deadline
formFields[]                ← form builder fields with name, label, fieldType, required, options, order
merchItems[]                ← merchandise items
isTeamEvent, minTeamSize, maxTeamSize
```

---

## Form Builder

### Field Structure

Each form field has:
```javascript
{
  name: 'team_name',        // Internal identifier (auto-generated from label)
  label: 'Team Name',       // Display label
  fieldType: 'text',        // text | number | dropdown | checkbox | file
  required: false,          // Boolean toggle
  options: [],              // For dropdown fieldType
  order: 1                  // Display order
}
```

### Reordering (Move Up / Move Down)

```javascript
moveField(idx, direction) →
  swap items at idx and target →
  reassign order numbers (i + 1 for each)
```

### Auto-name Generation

When `label` changes and `name` is empty, auto-populates:
```javascript
name = label.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '')
```

### Checkbox FieldType

Added `checkbox` to the fieldType dropdown options (in addition to text, number, dropdown, file).

---

## CSV Export

### Download Flow

```javascript
handleExportCSV() →
  organizerAPI.exportCSV(eventId) →     // responseType: 'blob'
  new Blob([res.data], { type: 'text/csv' }) →
  URL.createObjectURL(blob) →
  Create <a> element with download attribute →
  Programmatic click →
  Cleanup (remove element, revoke URL)
```

Filename pattern: `{eventName}_participants.csv` (sanitized with regex).

---

## Styling

### CSS Files

| File                      | Imports              | Scope                     |
| ------------------------- | -------------------- | ------------------------- |
| OrganizerDashboard.css    | shared.css           | Dashboard page            |
| ManageEvent.css           | shared.css           | Manage event tabs + table |
| CreateEditEvent.css       | CreateEventPage.css  | Edit-mode additions       |

### Design System

- **Gradients:** `#667eea → #764ba2` (primary), status-specific colors
- **Border radius:** 14–16px for cards, 8–12px for inputs/buttons
- **Shadows:** `0 10px 30px rgba(0,0,0,0.1)` for elevated cards
- **Animation:** `fadeIn` on card mount
- **Responsive breakpoints:** 768px (tablet), 480px (mobile)

### BEM Naming Convention

```
.manage__tab              → Block: manage, Element: tab
.manage__tab--active      → Modifier: active
.manage__analytics-card--purple  → Modifier: purple
```

---

## Navigation Updates

The `Navbar.jsx` was updated to include:
- **🔵 Ongoing Events** link at `/organizer/ongoing` (visible for organizers only)

The Organizer's navigation flow:
```
Dashboard  →  Create Event (new)
           →  Manage Event (from carousel card)
                 →  Edit Event (from Manage page)
                 →  View Analytics (tab)
                 →  View Participants (tab)
                 →  Export CSV
                 →  Change Status
```
