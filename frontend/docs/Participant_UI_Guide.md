# Participant UI Guide

> Frontend implementation guide for participant-facing features in the Event Management System.

---

## Table of Contents

1. [Component Hierarchy](#component-hierarchy)
2. [Page Breakdown](#page-breakdown)
3. [State Management Patterns](#state-management-patterns)
4. [QR Code Display](#qr-code-display)
5. [Routing & Navigation](#routing--navigation)
6. [Reusable Components](#reusable-components)
7. [Styling Conventions](#styling-conventions)

---

## Component Hierarchy

```
App.jsx
├── Navbar (components/Navbar.jsx)
│   └── Role-based links, hamburger menu, logout
│
├── /my-events → ParticipantDashboard.jsx
│   ├── Stats Row (Total, Active, Orders, Spent)
│   ├── Tabs (Upcoming | Merchandise | Past)
│   ├── TicketCard.jsx (per registration)
│   │   └── onClick → TicketModal.jsx
│   └── TicketModal.jsx (QR overlay)
│
├── /events → BrowseEvents.jsx
│   ├── Search Bar (debounced)
│   ├── Trending Section (horizontal scroll)
│   ├── Filter Sidebar (type, date, organizer)
│   └── Event Grid (paginated cards)
│
├── /events/:id → EventDetails.jsx
│   ├── Event Info Panel (meta grid, description, tags)
│   ├── Action Panel
│   │   ├── Normal Event → Dynamic Form (from formSchema)
│   │   └── Merchandise Event → Item Cards + Quantity Steppers
│   └── TicketModal.jsx (on successful registration)
│
├── /clubs → OrganizersList.jsx
│   └── Organizer Cards (avatar, follow toggle)
│
├── /clubs/:id → OrganizerDetail.jsx
│   ├── Profile Header (avatar, info, follow)
│   └── Events Grid
│
└── /profile → ProfilePage.jsx
    ├── Edit Profile Form (inline toggle)
    ├── Change Password Section
    └── Preferences (interests, followed organizers)
```

---

## Page Breakdown

### 1. ParticipantDashboard (`/my-events`)

**Purpose**: Central hub showing all of a participant's registrations.

**Data Flow**:
```
mount → registrationsAPI.getMyRegistrations()
      → setRegistrations(response.data)
      → useMemo computes stats & filtered lists per tab
```

**Tabs**:
| Tab | Filter Logic |
|-----|-------------|
| Upcoming | `type !== 'merchandise'` AND event endDate > now AND status `registered` |
| Merchandise Orders | `type === 'merchandise'` (any status) |
| Past Events | event endDate ≤ now OR status `completed`/`cancelled` |

**Actions**:
- **View Ticket** → Opens `TicketModal` overlay
- **Cancel** → Confirm dialog → `registrationsAPI.cancel(id)` → Removes from local state

---

### 2. BrowseEvents (`/events`)

**Purpose**: Discover and search all available events.

**Key Features**:
- **Debounced Search** (see [State Management](#debounced-search))
- **Trending Section**: Top events fetched from `eventsAPI.getTrending()`
- **Filter Sidebar**: Type (All/Normal/Merchandise), date range, organizer dropdown
- **Pagination**: Server-side with page/limit query params

**Data Flow**:
```
mount → fetchEvents() + fetchTrending() + fetchOrganizers()
filter/search change → fetchEvents() with updated params
```

---

### 3. EventDetails (`/events/:id`)

**Purpose**: View full event info and register or purchase merchandise.

**Dynamic Rendering**:
- **Normal Events**: Renders form fields from `event.formSchema[]` array
  - Supported field types: `text`, `number`, `dropdown`
  - Submissions sent as `{ formResponses: { [fieldName]: value } }`
- **Merchandise Events**: Renders item cards with variant dropdown + quantity stepper
  - Submissions sent as `{ merchandiseSelections: [{ itemId, variant, quantity }] }`

**Registration Guards**:
```js
const isDeadlinePassed = new Date() > new Date(event.registrationDeadline);
const isFull = event.registrationCount >= event.registrationLimit;
// Button disabled when either is true
```

**On Success**: Displays `TicketModal` with QR code → close navigates to `/my-events`.

---

### 4. OrganizersList (`/clubs`)

**Purpose**: Browse all organizer accounts (clubs/groups).

**Follow Toggle**:
```
click Follow → compute new followedOrganizers array
             → usersAPI.updatePreferences({ followedOrganizers })
             → updateUser(response.data) via AuthContext
```

---

### 5. OrganizerDetail (`/clubs/:id`)

**Purpose**: View a single organizer's profile and their events.

**Data**: Fetches organizer from `usersAPI.getOrganizers()` list, events from `eventsAPI.getAll({ organizerId })`.

---

### 6. ProfilePage (`/profile`)

**Purpose**: View & edit personal details, change password, manage preferences.

**Edit Mode**:
- Toggle button switches between view and inline edit form
- Fields: firstName, lastName, contactNumber, collegeName
- Submit → `usersAPI.updateProfile(data)` → `updateUser()` via AuthContext

**Change Password**:
- Client validation: new password ≥ 6 chars, confirm matches
- Submit → `usersAPI.changePassword({ currentPassword, newPassword })`

---

## State Management Patterns

### Debounced Search

Used in `BrowseEvents.jsx` to avoid excessive API calls on every keystroke.

```
Implementation:
- searchInput (controlled input state)
- debouncedSearch (state passed to API)
- searchTimer (useRef for setTimeout ID)

Flow:
1. User types → setSearchInput(value)
2. useEffect clears previous timer, sets new 300ms timer
3. Timer fires → setDebouncedSearch(searchInput)
4. debouncedSearch change triggers fetchEvents() via useEffect
5. Cleanup: useEffect returns clearTimeout on unmount
```

**Why not a library?** Zero additional dependencies. The `useRef` + `setTimeout` pattern is lightweight and sufficient for a single search input.

### Separate Filter State Variables

Filters in `BrowseEvents` use individual `useState` calls:
```js
const [filterType, setFilterType] = useState('');
const [filterStartDate, setFilterStartDate] = useState('');
const [filterEndDate, setFilterEndDate] = useState('');
const [filterOrganizer, setFilterOrganizer] = useState('');
```

**Rationale**: Each filter updates independently, avoiding unnecessary re-renders from a single merged object. The `useCallback`-wrapped `fetchEvents` reads all filter values as dependencies.

### useMemo for Derived Data

`ParticipantDashboard` uses `useMemo` to compute:
- `filteredRegistrations` — per-tab filter logic
- `stats` — aggregate counts and totals

This avoids recomputing on every render when only the tab or modal state changes.

---

## QR Code Display

The backend generates QR codes as **Base64 PNG data URLs** via the `qrcode` npm package.

### How It Works

1. **Backend** (`registrationController.js`):
   ```
   Registration → qrcode.toDataURL(ticketId) → stored as registration.qrCode
   ```
   The stored value is a full data URL: `data:image/png;base64,iVBORw0KGgo...`

2. **Frontend** (`TicketModal.jsx`):
   ```jsx
   <img src={registration.qrCode} alt="QR Code" />
   ```
   The browser natively renders data URLs in `<img>` tags — no decoding needed.

### Why Base64 Data URLs?

- **Self-contained**: No separate image server or CDN required
- **Offline-capable**: QR renders without network after initial load
- **Simple storage**: Single string field in MongoDB document
- **Trade-off**: ~33% larger than binary, but QR images are small (~2-5KB)

---

## Routing & Navigation

### Route Map

| Path | Component | Guard | Role |
|------|-----------|-------|------|
| `/my-events` | ParticipantDashboard | RoleRoute(participant) | Participant |
| `/events` | BrowseEvents | ProtectedRoute | Any authenticated |
| `/events/:id` | EventDetails | ProtectedRoute | Any authenticated |
| `/clubs` | OrganizersList | ProtectedRoute | Any authenticated |
| `/clubs/:id` | OrganizerDetail | ProtectedRoute | Any authenticated |
| `/profile` | ProfilePage | ProtectedRoute | Any authenticated |
| `/organizer` | Dashboard | RoleRoute(organizer) | Organizer |
| `/admin` | AdminDashboard | RoleRoute(admin) | Admin |

### Home Path Resolution

```js
const getHomePath = (role) => {
  case 'admin':       → '/admin'
  case 'organizer':   → '/organizer'
  case 'participant': → '/my-events'
};
```

### Navbar Behavior

- **Responsive**: Hamburger menu at ≤768px
- **Role-aware**: Shows different links per role
- **Active highlighting**: Uses `useLocation().pathname` to highlight current link
- **Auto-close**: Mobile menu closes on link click

---

## Reusable Components

### TicketCard (`components/TicketCard.jsx`)

Displays a registration summary in card format.

**Props**:
| Prop | Type | Description |
|------|------|-------------|
| `registration` | Object | Full registration document with populated event |
| `onViewTicket` | Function | Called with registration when "View Ticket" clicked |
| `onCancel` | Function | Called with registration ID when "Cancel" clicked (optional) |

### TicketModal (`components/TicketModal.jsx`)

Full-screen overlay displaying ticket details and QR code.

**Props**:
| Prop | Type | Description |
|------|------|-------------|
| `registration` | Object | Full registration with qrCode, ticketId, event |
| `onClose` | Function | Called when overlay or close button clicked |

---

## Styling Conventions

- **File location**: `src/styles/<ComponentName>.css`
- **Naming**: BEM methodology — `.block__element--modifier`
- **Theme colors**: Primary gradient `#667eea → #764ba2`
- **Breakpoints**: 768px (tablet), 600px (mobile)
- **Shared styles**: `src/styles/shared.css` has form, button, alert, badge, animation classes
- **Cards**: White background, `border-radius: 14px`, `box-shadow: 0 4px 14px rgba(0,0,0,0.06)`, hover lift
- **No styled-components**: All styling via standard CSS files imported in components
