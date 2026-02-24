# Tier A — Frontend UI Integration

This document covers the frontend implementation of Tier A features:
1. **Participant Team Registration Flow** (Create / Join)
2. **Merchandise Payment Receipt Upload** (Base64)
3. **Organizer Payment Approval Dashboard**

---

## 1. Team Registration Flow (`EventDetails.jsx`)

### Overview

When an event has `isTeamEvent: true`, the old inline team name/members form
is replaced with a **Create / Join toggle panel**:

| Tab      | Action                                          |
|----------|------------------------------------------------|
| Create   | Enter team name → `POST /api/teams/create`     |
| Join     | Enter 6-char join code → `POST /api/teams/join` |

### State Management

```
teamTab          — 'create' | 'join'       (active tab)
teamData         — Object | null           (existing team from API)
teamLoading      — boolean                 (initial fetch in progress)
teamActionLoading — boolean                (create/join in progress)
newTeamName      — string                  (create tab input)
joinCode         — string                  (join tab input)
teamError        — string | null           (error message)
```

### Data Flow

```
Component Mount
  └─► useEffect (event.isTeamEvent && user.role === 'participant')
        └─► teamsAPI.getMyTeam(eventId)
              ├─► 200 → setTeamData(data) → show status card
              └─► 404 → setTeamData(null) → show Create/Join tabs

Create Team
  └─► teamsAPI.createTeam({ eventId, teamName })
        └─► 201 → setTeamData(response) → shows join code + members

Join Team
  └─► teamsAPI.joinTeam({ eventId, joinCode })
        └─► 200 → setTeamData(response) → shows team status
```

### Team Status Card

Once a user is in a team, the panel displays:
- **Team name** with trophy icon
- **Join code** in monospace with a copy-to-clipboard button
- **Member list** with leader badge (★)

---

## 2. Payment Receipt Upload (`EventDetails.jsx`)

### Overview

For merchandise events, a **payment receipt file upload** appears below the
item selection when the cart total > 0. The file is converted to a Base64
data-URL string and included in the registration payload.

### Base64 FileReader Pattern

```javascript
const handleReceiptChange = (file) => {
  // 1. Validate size (≤ 5 MB)
  // 2. FileReader.readAsDataURL(file)
  // 3. onload → setPaymentReceipt(reader.result)
  //    reader.result = "data:<mime>;base64,<data>"
};
```

### Payload

```json
{
  "merchandiseSelections": [ ... ],
  "paymentReceipt": "data:image/png;base64,iVBORw0KGgo..."
}
```

The receipt is stored directly in MongoDB as a string on the Registration
document (`paymentReceipt` field). No multipart/form-data or file system
writes are needed (Vercel-safe).

### Accepted Formats

- Images: `image/*` (PNG, JPEG, etc.)
- Documents: `.pdf`
- Max size: **5 MB**

---

## 3. Organizer Payment Approval Dashboard (`ManageEvent.jsx`)

### Overview

A new **💳 Approvals** tab appears in the ManageEvent tabbed interface
**only for merchandise-type events** (`event.type === 'merchandise'`).

### Tab System

```javascript
const tabs = [
  'overview',
  'analytics',
  'participants',
  ...(event.type === 'merchandise' ? ['approvals'] : []),
];
```

### State Management

```
pendingPayments   — Array        (registrations with paymentStatus 'Pending')
paymentsLoading   — boolean      (fetch in progress)
reviewModal       — Object|null  (selected registration for review)
approvalLoading   — boolean      (approve/reject in progress)
```

### Data Flow

```
Tab Switch → 'approvals'
  └─► organizerAPI.getPayments(eventId)
        └─► GET /api/organizer/events/:eventId/payments
              └─► setPendingPayments(data)

Review Button Click
  └─► setReviewModal(registration)  → opens modal

Approve / Reject
  └─► organizerAPI.approveRejectPayment(eventId, regId, { status })
        └─► PUT /api/organizer/events/:eventId/payments/:regId
              └─► Optimistic UI: remove from pendingPayments list
              └─► Close modal
```

### Review Modal Contents

| Section         | Details                                          |
|-----------------|--------------------------------------------------|
| Participant     | Name, email, registration date                   |
| Amount          | Total in ₹, highlighted                         |
| Items Ordered   | Item name, variant badge, ×quantity              |
| Payment Receipt | Base64 image rendered via `<img src={...} />`    |
| Actions         | ✅ Approve (green) · ❌ Reject (red) buttons     |

### Optimistic UI

When the organizer approves or rejects a payment, the registration is
immediately removed from the `pendingPayments` array without waiting for
a refetch. If the API call fails, an alert is shown.

---

## API Endpoints Added (`api.js`)

### `teamsAPI`

| Method | Endpoint                      | Function     |
|--------|-------------------------------|-------------|
| POST   | `/api/teams/create`           | `createTeam` |
| POST   | `/api/teams/join`             | `joinTeam`   |
| GET    | `/api/teams/event/:eventId`   | `getMyTeam`  |

### `organizerAPI` (additions)

| Method | Endpoint                                            | Function              |
|--------|----------------------------------------------------|-----------------------|
| GET    | `/api/organizer/events/:eventId/payments`           | `getPayments`         |
| PUT    | `/api/organizer/events/:eventId/payments/:regId`    | `approveRejectPayment`|

---

## CSS Architecture

### EventDetails.css — New Classes

| Class                      | Purpose                              |
|---------------------------|--------------------------------------|
| `.team-panel`             | Container for team create/join flow  |
| `.team-panel__tabs`       | Toggle between Create / Join         |
| `.team-panel__tab--active`| Active tab gradient highlight        |
| `.team-panel__status`     | Existing team display card           |
| `.team-panel__code`       | Monospace join code display          |
| `.team-panel__copy-btn`   | Copy-to-clipboard button             |
| `.team-panel__member`     | Individual team member row           |
| `.team-panel__leader-badge` | Gold star leader indicator         |
| `.payment-receipt`        | Amber-tinted receipt upload area     |

### ManageEvent.css — New Classes

| Class                        | Purpose                            |
|-----------------------------|------------------------------------|
| `.review-modal__overlay`    | Full-screen backdrop with blur     |
| `.review-modal`             | Centered white card                |
| `.review-modal__receipt-img`| Receipt image with contain fit     |
| `.review-modal__approve-btn`| Green gradient approve button      |
| `.review-modal__reject-btn` | Red gradient reject button         |
| `.review-modal__variant`   | Purple badge for item variant      |

All new styles follow the existing BEM naming convention and gradient theme
(`#667eea → #764ba2`).
