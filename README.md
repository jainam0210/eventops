# EventOps — Event Management Platform

EventOps is a full-stack web application for running a college fest. Organizers (clubs and societies) publish events and merchandise. Participants register individually or as teams and receive QR-coded tickets. Administrators manage organizer accounts. The platform was built with Express, MongoDB, React and Socket.IO as an individual project at IIIT Hyderabad in Spring 2026.

> **Status:** academic project. The core workflows are implemented and covered by an automated backend regression suite (52 tests, see [Testing](#testing)). Several limitations remain (see [Known limitations](#known-limitations)). The application has not been independently security-audited or load-tested, and should not be treated as production-ready.

---

## Table of contents

- [Overview](#overview)
- [Problem statement and motivation](#problem-statement-and-motivation)
- [Features](#features)
- [User roles](#user-roles)
- [Architecture](#architecture)
- [Database design](#database-design)
- [Authentication and authorization](#authentication-and-authorization)
- [Workflows](#workflows)
- [Real-time team chat](#real-time-team-chat)
- [Calendar integration](#calendar-integration)
- [REST API overview](#rest-api-overview)
- [Technology stack](#technology-stack)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [Testing](#testing)
- [Software engineering concepts demonstrated](#software-engineering-concepts-demonstrated)
- [Known limitations](#known-limitations)
- [Contributors and academic context](#contributors-and-academic-context)

---

## Overview

| Area | Summary |
|------|---------|
| Users | Participants (IIIT and external), organizers (clubs), administrators |
| Event types | **Normal** events (individual events, free or paid; team events, free only) and **merchandise** events (items with variants and stock) |
| Ticketing | A UUID ticket ID and a QR-code PNG, emailed to the participant and shown in the dashboard |
| Payments | Manual verification: the participant uploads a screenshot of a UPI or bank payment, and the organizer approves or rejects it. **No payment gateway is integrated.** |
| Real-time | Socket.IO team chat with persisted history, typing indicators, online presence and in-app notifications |
| Integrations | Gmail SMTP (ticket emails), Discord webhooks (event announcements), iCalendar, Google Calendar and Outlook links |

## Problem statement and motivation

A college fest has many clubs running many events, often simultaneously. Each club needs to collect registrations, sometimes as teams and sometimes with a fee. Some clubs also sell merchandise. Spreadsheets and ad-hoc forms make it hard to enforce deadlines and capacity limits, verify payments, issue tickets, and keep participants informed.

EventOps puts these tasks on one platform:

- **Organizers** create events with custom registration forms, capacity limits and deadlines. They review payment proofs, export participants and view analytics.
- **Participants** browse and filter events, follow clubs, register, form teams with join codes, chat with teammates and keep their tickets in one place.
- **Administrators** create and disable organizer accounts and handle organizer password-reset requests.

## Features

Each feature below was checked against the source code.

| Feature | Status | Where |
|---------|--------|-------|
| Participant self-registration (IIIT email domain or external with college name) | Implemented | `backend/controllers/authController.js` |
| JWT login for three roles, stored in separate collections | Implemented | `authController.js`, `middleware/authMiddleware.js` |
| Role-based route protection, enforced on the server (client guards only control the UI) | Implemented | `authMiddleware.js`, `frontend/src/App.jsx` |
| Admin management of organizers (create, auto-generate credentials, disable or enable, delete) | Implemented | `backend/controllers/adminController.js` |
| Admin-mediated organizer password reset | Implemented | `adminController.js`, `organizerController.js` |
| Event creation with Draft → Published → Closed lifecycle and field locking | Implemented | `backend/controllers/eventController.js` |
| Custom registration form builder (text, number, dropdown, checkbox, file) | Implemented; answers are validated on the server against the form | `models/Event.js`, `utils/registrationRules.js` |
| Event search, filtering, trending events and followed clubs | Implemented | `eventController.js`, `BrowseEvents.jsx` |
| Individual registration with capacity, deadline and end-date checks | Implemented; uniqueness and capacity are enforced by the database | `backend/controllers/registrationController.js` |
| Team formation with join codes; tickets issued when the team is full | Implemented for **free** team events; paid team events are rejected | `backend/controllers/teamController.js` |
| Paid individual events: payment-proof upload and organizer approval | Implemented | `registrationController.js`, `organizerController.js` |
| Merchandise orders: item and variant selection, payment proof, stock deducted when approved | Implemented | `registrationController.js`, `organizerController.js` |
| QR ticket generation and ticket email | Implemented; a failed email is logged and does not fail the request | `backend/utils/qrService.js`, `utils/emailService.js` |
| QR ticket **scanning or check-in** | **Not implemented**: no endpoint verifies a ticket or marks attendance | — |
| Organizer analytics and CSV participant export | Implemented (attendance figures are always zero, because no check-in exists) | `organizerController.js` |
| Real-time team chat (Socket.IO) with message history and notifications | Implemented | `backend/socket/chatHandler.js`, `TeamChat.jsx` |
| In-app notification inbox | Implemented (team-chat messages only) | `notificationController.js`, `NotificationsPage.jsx` |
| Calendar export (.ics single and batch; Google and Outlook links) | Implemented | `calendarController.js`, `AddToCalendar.jsx` |
| Discord webhook announcement when an event is published | Implemented | `backend/utils/discordWebhook.js` |
| Event eligibility | Stored and displayed as free text (for example "UG only"); **not enforced**, because it is not a machine-readable rule | `models/Event.js` |

## User roles

The system has three roles. Each role has its own MongoDB collection and Mongoose model.

| Role | Created by | Can do |
|------|------------|--------|
| **Participant** | Self-registration (`POST /api/auth/register`) | Browse events and clubs; follow clubs; register or order merchandise; upload payment proof; create or join teams; team chat; view tickets; export events to a calendar; cancel registrations; manage profile and interests |
| **Organizer** | Admin only | Create, edit, publish and close **own** events; view participants and teams; approve or reject payments; view analytics; export CSV; configure Discord webhook; request a password reset |
| **Admin** | Seed script (`npm run seed`) | Create, list, disable, enable and delete organizers; reset organizer passwords; process password-reset requests; delete any event |

Participants have a `participantType` of either `IIIT User` (email must match `*.iiit.ac.in`) or `External` (college name required).

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser: React 19 SPA (Vite)"]
        UI[Pages and components]
        Ctx[AuthContext / ToastContext]
        Axios[Axios client<br/>services/api.js]
        SIO[socket.io-client]
        UI --> Ctx
        UI --> Axios
        UI --> SIO
    end

    subgraph Server["Node.js: Express 5 + Socket.IO"]
        R[Routes /api/*]
        MW[protect / authorize<br/>JWT middleware]
        C[Controllers]
        SH[Socket chat handler]
        U[Utils: QR, email,<br/>Discord, user lookup]
        R --> MW --> C
        C --> U
    end

    DB[(MongoDB<br/>Mongoose)]
    SMTP[[Gmail SMTP]]
    DISCORD[[Discord webhook]]

    Axios -- "REST + Bearer JWT" --> R
    SIO -- "WebSocket + JWT handshake" --> SH
    C --> DB
    SH --> DB
    U --> SMTP
    U --> DISCORD
```

### Frontend architecture

- **React 19 + Vite 7** single-page app with **React Router 7** (`frontend/src/App.jsx`).
- **Route guards:** `ProtectedRoute` requires a logged-in user, `RoleRoute` requires a specific role, and `PublicRoute` redirects users who are already logged in. These guards only control what the UI shows. The server enforces authorization separately.
- **State:** React Context for authentication (`context/AuthContext.jsx`) and toasts (`context/ToastContext.jsx`). Pages keep their own local state with hooks. No global store is used.
- **API layer:** `services/api.js` is one Axios instance. A request interceptor attaches the JWT from `localStorage`. A response interceptor clears the session and redirects to `/login` on a 401 response. Endpoints are grouped into modules such as `eventsAPI`, `registrationsAPI` and `teamsAPI`.
- **Pages:** 21 routed screens (24 `<Route>` elements in `App.jsx`, 3 of which only redirect). Shared components include `Navbar`, `TicketCard`, `TicketModal`, `TeamChat` and `AddToCalendar`.
- **Styling:** plain CSS, one stylesheet per page or component, in `src/styles/`.

### Backend architecture

- **Express 5** app in `backend/server.js`, using a layered structure: **routes → middleware → controllers → models**. `server.js` exports the app, HTTP server and Socket.IO instance, and connects and listens only when run directly (`node server.js`), so tests can import it.
- **Startup checks:** the server exits with an error if `JWT_SECRET` is not set, and logs a warning if MongoDB is a standalone server that cannot run transactions.
- **9 routers** are mounted under `/api` (auth, admin, users, events, registrations, organizer, teams, calendar, notifications).
- **Middleware:** `protect` verifies the JWT, loads the user from the collection that matches the token's role, and rejects organizers whose account has been disabled. `authorize(...roles)` restricts a route by role. `optionalAuth` is defined but not currently used.
- **Utilities:**
  - `qrService` generates QR codes as PNG data URLs.
  - `emailService` sends email with Nodemailer through Gmail, or logs emails to the console if SMTP is not configured. `sendTicketEmailSafe` is used after a database change has committed, so a delivery failure is logged instead of turning a success into an error.
  - `discordWebhook` posts rich embeds to Discord.
  - `userLookup` searches all three user collections.
  - `config` reads the JWT secret. There is no fallback value.
  - `transaction` runs a unit of work in a MongoDB transaction (`runInTransaction`) and defines `HttpError` for business-rule failures.
  - `registrationRules` holds the shared registration rules: whether registration is open, atomic seat reservation and release, all-or-nothing stock changes, and form-answer validation.
  - `cascade` deletes an event or organizer together with every dependent record.
- **Socket.IO** shares the HTTP server. A JWT handshake middleware authenticates each connection.
- **Uploads:** payment proofs are sent as Base64 strings in JSON (body limit 10 MB) and stored in MongoDB. No file storage service is used.

## Database design

There are **9 active Mongoose models**, all imported by runtime code. `backend/models/User.js` is a 10th, legacy single-collection user model that nothing imports any more. `scripts/migrateUsers.js` migrated its data into the three role collections.

```mermaid
erDiagram
    ORGANIZER ||--o{ EVENT : "organizes"
    EVENT ||--o{ REGISTRATION : "has"
    PARTICIPANT ||--o{ REGISTRATION : "holds"
    EVENT ||--o{ TEAM : "has"
    PARTICIPANT ||--o{ TEAM : "leads / member of"
    TEAM ||--o{ REGISTRATION : "generates"
    TEAM ||--o{ MESSAGE : "chat history"
    PARTICIPANT ||--o{ MESSAGE : "sends"
    MESSAGE ||--o{ NOTIFICATION : "triggers"
    PARTICIPANT ||--o{ NOTIFICATION : "receives"
    ORGANIZER ||--o{ PASSWORD_RESET_REQUEST : "submits"
    ADMIN ||--o{ PASSWORD_RESET_REQUEST : "processes"
    PARTICIPANT }o--o{ ORGANIZER : "follows"
```

| Model | Key fields | Constraints and indexes |
|-------|-----------|-------------------|
| `Participant` | name, email, password (bcrypt, `select:false`), participantType, collegeName, interests, followedOrganizers | unique email |
| `Organizer` | name, email, password, category, description, contactEmail, discordWebhookUrl, accountStatus (`Active`/`Disabled`) | unique email |
| `Admin` | name, email, password | unique email |
| `Event` | name, description, type (`normal`/`merchandise`), dates, registrationLimit, price, upiId, status, formSchema[], merchandiseConfig{items[], purchaseLimit}, isTeamEvent, min/maxTeamSize, registrationCount, teamsFormed, formLocked | indexes on type, organizerId, tags, startDate, status; text index on name + description; a pre-save hook validates the form, merchandise and team-size configuration |
| `Registration` | ticketId (UUID), userId, eventId, registrationType (`normal`/`merchandise`), qrCode, status (`Registered`/`Completed`/`Cancelled`), formResponses, team fields, merchandiseSelections[], paymentProof / paymentReceipt, paymentStatus, totalAmount | unique ticketId; compound index `{userId, eventId}`; **partial unique index** `uniq_active_event_registration` on `{userId, eventId}` for active (`Registered`) event registrations |
| `Team` | name, eventId, leaderId, members[], targetSize, isComplete, joinCode, formResponses | unique joinCode; unique `{eventId, name}` |
| `Message` | teamId, senderId, text (max 2000 chars), messageType (`text`/`link`/`file`), fileUrl | index `{teamId, timestamp}` |
| `Notification` | userId, teamId, eventId, messageId, preview, read | index `{userId, read, createdAt}` |
| `PasswordResetRequest` | organizerId, reason, status, adminComments, processedBy, processedAt | indexes on `{organizerId, status}` and `{status, createdAt}` |

Email uniqueness **across** the three user collections is checked in application code (`findUserAcross`), not by a database constraint.

### Data consistency

- **Transactions:** workflows that change more than one document run in a single MongoDB transaction, so they either complete fully or leave nothing changed. These are:
  - free registration (the registration plus its seat)
  - payment approval (payment state, seat and stock)
  - cancellation (state, seat release and stock return)
  - team completion (team, member registrations and seats)
  - event and organizer deletion
- **Capacity:** seats are reserved with a conditional update that only succeeds while `registrationCount + seats ≤ registrationLimit` (a limit of 0 or unset means unlimited). Simultaneous requests therefore cannot overbook an event. Counters are never decremented below zero.
- **Per-participant rules:** the merchandise purchase limit and "one team per participant per event" are re-checked inside a transaction that first writes to the participant's own document (refreshing its `updatedAt`). Simultaneous requests from the same participant therefore conflict and are retried one at a time, so they cannot jointly break either rule.
- **Duplicates:** the partial unique index allows only one active registration per participant per event. Cancelled registrations and merchandise orders are excluded, so participants can re-register after cancelling and can place several merchandise orders.
- **Topology requirement:** MongoDB transactions need a **replica set or sharded cluster**. MongoDB Atlas qualifies, including the free tier. On a standalone `mongod`, the transactional workflows fail with an error rather than falling back to non-atomic updates.
- **Existing data:** Mongoose builds the new index automatically at startup (`autoIndex`). Registrations created before `registrationType` existed are not covered by the index. They are still committed records, so the application-level duplicate check, which runs before any write, always sees them and rejects a new registration even under concurrency (covered by tests). No data migration is required. Index creation does not require changing existing documents. Counters (`registrationCount`, stock) on existing deployments are not recomputed, so values affected by the earlier cancellation defect would need a manual review.

## Authentication and authorization

- **Passwords** are hashed with bcrypt (10 salt rounds) in Mongoose pre-save hooks. Password fields are excluded from queries by default.
- **Tokens:** login returns a JWT (`{ id, role }`) that expires after 30 days. The client stores it in `localStorage` and sends it as `Authorization: Bearer <token>`. `JWT_SECRET` is **required**: there is no default secret, the server refuses to start without it, and token operations fail closed if it is missing.
- **Server-side enforcement:** every route except register and login uses `protect`. Role-restricted routes add `authorize('admin' | 'organizer' | 'participant')`. Controllers also check **ownership**:
  - Organizers can view and modify only events where `event.organizerId` matches their own ID. This covers updates, analytics, participants, CSV export, payments and teams.
  - Participants can view and cancel only their own registrations. Only a team's leader can cancel a team registration.
  - Team chat history and Socket.IO rooms require team membership.
  - Notifications and calendar exports are filtered by the requesting user.
- **Disabled organizers** cannot log in, and tokens issued before the account was disabled are rejected immediately on both REST and Socket.IO.
- **Organizer password reset** goes through an admin. The organizer submits a request, an admin approves it, and the server generates a random 10-character password. That password is returned once in the admin's API response.

## Workflows

### Event lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft: organizer creates
    Draft --> Published: publish (requires organizer Discord webhook)
    Published --> Closed: organizer closes
    Closed --> [*]
    note right of Published
        "Ongoing" and "Completed" are derived for display
        from startDate/endDate (computedStatus virtual);
        they are not written to the stored status.
    end note
```

- **Draft** events can be fully edited, and only their owner can see them.
- **Published** events allow edits only to `description`, `registrationDeadline`, `registrationLimit`, `upiId` and `status`. The custom form is locked after the first registration.
- Deleting an event cascades to its team messages, teams and registrations.

### Individual registration (free and paid)

```mermaid
sequenceDiagram
    actor P as Participant
    participant API as Express API
    participant DB as MongoDB
    actor O as Organizer

    P->>API: POST /api/registrations/:eventId (formResponses, paymentProof?)
    API->>API: event open? deadline? not ended? form answers valid?
    alt free event
        API->>DB: transaction: create Registration + QR, reserve seat (capacity-checked)
        API-->>P: 201 + ticket email
    else paid event
        API->>DB: create Registration (paymentStatus = Pending, no QR, no seat)
        API-->>P: 201 "pending verification"
        O->>API: GET /api/organizer/events/:id/payments
        O->>API: PUT /api/organizer/events/:id/payments/:regId {Approved|Rejected}
        alt Approved
            API->>DB: transaction: Pending→Approved, QR, reserve seat (capacity-checked)
            API-->>P: ticket email
        else Rejected
            API->>DB: Pending→Rejected
        end
    end
```

A registration is accepted only if all of these hold:

- The event is Published.
- The event has not ended (based on its end date).
- The registration deadline, if one is set, has not passed.
- The custom form answers match the form's field types, and all required fields are filled.
- The participant has no other active registration for the event.

Team events are rejected by this endpoint; they must use the team workflow.

### Team registration

```mermaid
sequenceDiagram
    actor L as Team leader
    actor M as Member
    participant API as Express API
    participant DB as MongoDB

    L->>API: POST /api/teams/create {eventId, teamName, targetSize, formResponses}
    API->>DB: create Team (leader as member, 6-char joinCode)
    API-->>L: joinCode
    L-->>M: shares joinCode out-of-band
    M->>API: POST /api/teams/join {eventId, joinCode}
    API->>DB: transaction: add member (only if the team still has room)
    opt members == targetSize
        API->>DB: same transaction: mark complete, create a Registration + QR per member,<br/>reserve seats (capacity-checked), teamsFormed += 1
        API-->>M: ticket emails to every member (after commit)
    end
```

- Creating and joining a team follow the same availability rules as individual registration (published, not ended, before the deadline).
- The team size must be within the event's `[minTeamSize, maxTeamSize]`, and the leader's form answers are validated.
- A participant can be in only one team, and hold only one registration, per event.
- Simultaneous joins cannot push a team past its target size. If completing a team would exceed the event's capacity, the whole join is rolled back.
- **Paid team events are not supported.** The team workflow has no payment step, so such events can no longer be created, and any existing ones reject team creation and joining.
- Only the leader can cancel a team registration. Cancelling releases every member's seat, decrements `teamsFormed`, and frees the members to form or join a new team. The old team's chat history becomes inaccessible.

### Payment submission and approval

EventOps does **not** process payments. For paid events, the organizer sets a UPI ID. The participant pays outside the platform and uploads a screenshot as proof. The organizer reviews the proof in the **Approvals** tab of the Manage Event page (merchandise events also have a **Requests** tab), then approves or rejects it.

```mermaid
stateDiagram-v2
    [*] --> Pending: participant submits proof
    Pending --> Approved: organizer approves (QR issued, seat reserved, stock deducted)
    Pending --> Rejected: organizer rejects
    Approved --> Refunded: participant cancels (seat and stock returned)
```

- A payment can be decided only once, and only while the registration is active and `Pending`. Repeated or simultaneous decisions are rejected.
- An approval commits the payment state, seat reservation and stock deduction together. If the event is full or any item lacks stock, the approval is rejected and the order stays `Pending`, with nothing partially changed.
- Cancelling a `Pending` or `Rejected` registration marks it `Cancelled` and leaves its payment status unchanged. Nothing is released, because nothing was allocated.
- **"Refunded" is only an application status label** for a cancelled approved payment. No money is moved; any refund happens outside the platform.

### QR ticketing

When a registration is confirmed, the server generates a UUID `ticketId` and a QR code (PNG data URL) that encodes `{ticketId, eventId, userId}`. The QR code is stored on the registration, attached to the ticket email, and shown in `TicketCard` and `TicketModal`. **No QR scanning or check-in endpoint exists.** The registration status `Completed` (attended) is never set, so attendance figures in the analytics are always zero.

### Merchandise management

An organizer defines items with a price, an optional list of variants and a stock count, plus an optional purchase limit.

- **Stock** is tracked per item; all variants of an item share its stock. At order time, the server validates items, variants and whole-number quantities and checks current stock, but does not deduct anything.
- **Approval** deducts stock for every item in the order with one atomic update, so the order gets all of its items or none. Stock can never go negative.
- **Cancellation** returns stock only if the order had been approved.
- **Purchase limit:** applies per participant per event, counting the items in all of that participant's active (pending or approved) orders.

Organizers can see stock levels and orders in the **Stock** and **Approvals** tabs of the Manage Event page.

### Administrator functionality

The admin dashboard (`/admin`) links to:

- **Manage Organizers:**
  - Create an organizer. The server generates an `@fest.iiit.ac.in`-style email and a password, which are shown once.
  - Disable or enable an organizer. This is the non-destructive option.
  - Reset an organizer's password.
  - Delete an organizer. Both delete endpoints, "remove" and "permanently delete", remove the organizer together with their events, registrations, teams, chat messages, notifications and password-reset requests, in one transaction. The frontend uses the permanent-delete endpoint.
- **Password Reset Requests:** approve or reject requests from organizers, with comments.

### Organizer functionality

- **Dashboard:** a carousel of the organizer's events and aggregate analytics (registrations, revenue, team completion).
- **Create and edit events:** a form builder and a merchandise item editor.
- **Manage Event:** tabs for Overview, Participants (search and CSV export), Analytics, Teams, Approvals, Requests and Stock.
- **Ongoing events** view, and **Profile** settings (contact details and Discord webhook).

## Real-time team chat

Implemented in `backend/socket/chatHandler.js` and `frontend/src/components/TeamChat.jsx`.

| Aspect | Implementation |
|--------|----------------|
| Authentication | JWT passed in `socket.handshake.auth.token` and verified in `io.use()` middleware. Disabled organizers are refused |
| Rooms | One room per team. Joining (`joinTeamRoom`) requires the user to be in `team.members` |
| Authorization after joining | Membership is checked again in the database for every message and link. A user who is no longer a member is removed from the room. `typing` and `leaveTeamRoom` are ignored unless the socket has joined that room |
| Links | `shareLink` accepts only absolute `http://` or `https://` URLs. The client renders other values as plain text |
| Client → server events | `joinTeamRoom`, `leaveTeamRoom`, `typing`, `sendMessage`, `shareLink` |
| Server → client events | `newMessage`, `onlineUsers`, `userJoined`, `userLeft`, `userTyping`, `error` |
| Persistence | Every message is saved to the `Message` collection. The latest 50 messages load over REST (`GET /api/teams/:teamId/messages`, members only) |
| Presence | An in-memory map of online users per team. It is not shared across server instances |
| Notifications | Each message creates a `Notification` for every other team member. If that fails, the message is still delivered |

Chat is available to team members as soon as they join a team, even before the team is complete.

## Calendar integration

- `GET /api/calendar/registration/:registrationId` returns an RFC 5545 `.ics` file with a 30-minute `VALARM` reminder. The event defaults to one hour if it has no end date.
- `POST /api/calendar/batch` returns one `.ics` file containing several of the participant's registrations.
- The frontend builds **Google Calendar** and **Outlook Web** deep links in the browser (`AddToCalendar.jsx`).

## REST API overview

All endpoints are under `/api` and return JSON in the form `{ success, message?, data? }`. There are **51 endpoints**, counted as unique method + path pairs in `backend/routes/*.js`. A root `GET /` health and info route is not included in that count.

| Area | Base path | Endpoints | Access | Purpose |
|------|-----------|-----------|--------|---------|
| Auth | `/api/auth` | 3 | public / any | Register participant, log in, get current user |
| Admin | `/api/admin` | 9 | admin | Organizer CRUD, account status, password resets |
| Users | `/api/users` | 6 | any authenticated user | Profile, preferences, change password, list and view clubs, my events |
| Events | `/api/events` | 6 | authenticated; create/update by organizer; delete by organizer or admin | Event CRUD, search, trending |
| Registrations | `/api/registrations` | 5 | participant / owner / organizer | Register, list mine, view, cancel, list an event's registrations |
| Organizer | `/api/organizer` | 11 | organizer (owner) | My events, analytics, participants, CSV export, payments, profile, reset requests |
| Teams | `/api/teams` | 5 | participant; organizer for the team list | Create or join a team, my team, event teams, chat history |
| Calendar | `/api/calendar` | 2 | participant | `.ics` export (single or batch) |
| Notifications | `/api/notifications` | 4 | participant | List, mark read, mark all read, delete |

There is no separate API specification such as OpenAPI. For exact request and response shapes, see `backend/routes/` and the matching controllers. `backend/scripts/testAPIs.sh` shows example `curl` calls.

## Technology stack

| Layer | Technologies |
|-------|--------------|
| Frontend | React 19, Vite 7, React Router 7, Axios, socket.io-client, ESLint 9 |
| Backend | Node.js, Express 5, Mongoose 9, Socket.IO 4, jsonwebtoken, bcrypt, Nodemailer, qrcode, json2csv, uuid, axios, cors, dotenv |
| Database | MongoDB replica set or sharded cluster (local replica set or Atlas) |
| Backend tests | Node.js built-in test runner (`node:test`), Supertest, mongodb-memory-server-core (in-memory replica set), socket.io-client |
| External services | Gmail SMTP (optional), Discord webhooks (needed to publish events) |
| Hosting (configured) | Vercel (frontend, `frontend/vercel.json`), Render (backend) |

`multer` is listed in `backend/package.json` but no route uses it, because uploads are sent as Base64 JSON. `nodemon` is used for `npm run dev`.

## Repository structure

```text
eventops/
├── backend/
│   ├── controllers/      # Request handlers (auth, admin, events, registrations, teams, ...)
│   ├── middleware/       # JWT protect / authorize / optionalAuth
│   ├── models/           # Mongoose schemas (User.js is legacy)
│   ├── routes/           # Express routers mounted under /api
│   ├── socket/           # Socket.IO team-chat handlers
│   ├── utils/            # QR, email, Discord, user lookup, config, transactions,
│   │                     # registration rules, deletion cascades
│   ├── scripts/          # seedAdmin.js, migrateUsers.js, testAPIs.sh (manual smoke test)
│   ├── tests/            # Automated regression tests (node:test)
│   ├── server.js         # App + HTTP + Socket.IO bootstrap
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── pages/        # Routed screens (participant, organizer/, admin/)
│   │   ├── components/   # Navbar, TicketCard, TicketModal, TeamChat, AddToCalendar
│   │   ├── context/      # AuthContext, ToastContext
│   │   ├── services/     # api.js (Axios instance + endpoint modules)
│   │   └── styles/       # Per-page CSS
│   ├── vercel.json       # SPA rewrite config
│   └── .env.example
├── deployment.txt        # Deployed URLs
└── README.md
```

## Getting started

### Prerequisites

- Node.js 20.19 or later (Vite 7 requires it) and npm
- A MongoDB **replica set**: MongoDB Atlas, or a local `mongod` started as a single-node replica set (see below). A standalone `mongod` is not enough, because the registration, payment, cancellation, team and deletion workflows use transactions.
- Optional: a Gmail account with an app password for ticket emails
- Optional: a Discord webhook URL (organizers need one in their profile before they can publish an event)

### Environment configuration

Create `backend/.env` from `backend/.env.example`. **Never commit real values.**

```dotenv
# Required
MONGO_URI=mongodb://localhost:27017/eventops?replicaSet=rs0   # must be a replica set (or Atlas)
JWT_SECRET=<long-random-string>          # required; the server will not start without it

# Optional
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173         # allowed origin for Socket.IO
FRONTEND_URL=http://localhost:5173       # used for links in Discord embeds
SMTP_USER=<gmail-address>                # if unset, emails are printed to the console
SMTP_PASS=<gmail-app-password>
EMAIL_FROM="EventOps <no-reply@example.com>"

# Only for `npm run seed`
SEED_ADMIN_EMAIL=<admin-email>
SEED_ADMIN_PASSWORD=<at-least-12-characters>
SEED_ADMIN_NAME=System Admin
```

You can generate a secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

Create `frontend/.env.local`:

```dotenv
VITE_API_BASE_URL=http://localhost:5000
```

### Installation and local development

```bash
# Local single-node replica set (skip if using Atlas)
mkdir -p ~/eventops-db
mongod --replSet rs0 --dbpath ~/eventops-db --port 27017   # leave running
mongosh --eval 'rs.initiate()'                              # once, in another terminal

# Backend
cd backend
npm install
npm run seed        # creates the initial admin from SEED_ADMIN_* (password is never printed)
npm run dev         # http://localhost:5000

# Frontend (separate terminal)
cd frontend
npm install
npm run dev         # http://localhost:5173
```

`npm run seed` exits with an error if `MONGO_URI`, `SEED_ADMIN_EMAIL` or a password of at least 12 characters is missing. If an account with that email already exists, it changes nothing. Remove `SEED_ADMIN_PASSWORD` from `.env` after seeding.

A typical local walkthrough:

1. Log in as the admin and create an organizer. Note the generated credentials.
2. Log in as the organizer, add a Discord webhook URL in **Profile**, then create and publish an event.
3. Register a participant account and register for the event. For a paid event, upload any image as payment proof.
4. As the organizer, approve the payment in **Manage Event → Approvals**. The participant's ticket and QR code then appear.
5. For a free team event, create a team, join it from a second participant account, and open the team chat.

## Deployment

`deployment.txt` records these deployment targets:

| Component | Platform | URL |
|-----------|----------|-----|
| Frontend | Vercel | https://jainamfest.vercel.app |
| Backend | Render | https://dass-assignment-1-backend-n3t1.onrender.com |

Neither deployment was checked while this documentation was written, so they may not be live. The deployed backend has also not been checked for whether it runs the current code.

- **Frontend:** uses `frontend/vercel.json`, which builds with Vite and rewrites every path to `index.html` for client-side routing. Set `VITE_API_BASE_URL` at build time.
- **Backend:** no Render configuration file is committed; it runs with `npm start` (`node server.js`) and needs the environment variables above, including `JWT_SECRET`.
- **Database:** must be a replica set (MongoDB Atlas is one). The new partial unique index is built automatically when the server starts.

REST CORS is open to all origins (`app.use(cors())`). Socket.IO CORS is limited to `CLIENT_URL`.

## Testing

### Automated backend tests

```bash
cd backend
npm install
npm test
```

There are **52 tests** in 5 files under `backend/tests/`, run with Node's built-in test runner. Each file starts an **in-memory MongoDB replica set** (mongodb-memory-server-core), so the tests use real transactions and indexes. The first run downloads a MongoDB binary. To use a locally installed `mongod` instead, run `MONGOMS_SYSTEM_BINARY=$(which mongod) npm test`.

The tests never contact a real database, SMTP server or Discord webhook, and every account and record they use is synthetic. Ticket emails are replaced by an in-process stub, which can also simulate an SMTP outage.

| File | Covers |
|------|--------|
| `auth.test.js` | Login with valid, invalid and missing credentials; forged tokens; the required JWT secret (including refusal to start without it); role restrictions; ownership of events, registrations, tickets and team chats; disabled organizers' existing tokens |
| `payments.test.js` | Payment state transitions, including repeated and simultaneous approvals; capacity at approval; email failure handling; cancellation of pending and approved payments; merchandise stock deduction, return, insufficient stock and multi-item all-or-nothing approval; per-user purchase limits, including simultaneous orders |
| `registration.test.js` | Simultaneous duplicate registrations; the database uniqueness constraint; simultaneous registrations against a capacity limit; custom form validation; lifecycle and end-date rules; protected fields and validation on event updates; paid-team rejection; deletion cleanup; legacy-format registrations |
| `teams.test.js` | Team completion and tickets; membership and size rules; availability rules; paid-team rejection; simultaneous joins; rollback when a team would exceed capacity; leader-only cancellation and re-forming a team; simultaneous team requests by one participant |
| `socket.test.js` | Socket authentication; outsiders blocked from joining, posting, typing and leaving; membership re-checked after joining; http(s)-only links |

The tests check the stored database state, not just HTTP status codes, and the concurrency tests send genuinely simultaneous requests.

**Latest result:** 52 passed, 0 failed, 0 skipped (Node.js 22.14, MongoDB 8.0.20 via `MONGOMS_SYSTEM_BINARY`).

### Other checks

- `backend/scripts/testAPIs.sh` is a manual `curl` smoke test of authentication and organizer management. It refuses to run unless all of these are set explicitly:
  - a **local** server (`SMOKE_BASE_URL`)
  - a **local** database whose name contains `test` or `smoke` (`SMOKE_MONGO_URI`)
  - `SMOKE_CONFIRM_DISPOSABLE_DB=yes`
  - admin credentials (`SMOKE_ADMIN_EMAIL`, `SMOKE_ADMIN_PASSWORD`)

  It never reads `backend/.env`. The records it creates carry a unique run ID, and cleanup deletes only those records. Start the backend with `MONGO_URI` set to the same disposable database. The script contains no automated test of its own.
- The frontend has no automated tests. `npm run lint` in `frontend/` runs ESLint.

## Software engineering concepts demonstrated

- Layered MVC-style backend (routes → middleware → controllers → models) with reusable utilities
- Role-based access control, with middleware checking roles and controllers checking ownership
- A state machine for the event lifecycle, with transitions restricted on the server and fields locked after publication
- Multi-document MongoDB transactions to keep registrations, payments, counters and stock consistent
- Atomic conditional updates for capacity and stock, and a partial unique index for registrations, so simultaneous requests are handled safely
- Event-driven real-time communication over WebSocket rooms, with authentication and per-message authorization
- Fail-fast configuration (a required JWT secret) and graceful degradation (best-effort email; notification or Discord failures do not block the main action)
- Automated regression tests that run against an isolated in-memory replica set, including concurrency scenarios
- A data migration script (`migrateUsers.js`) that moved users from one collection into per-role collections
- Standards-compliant iCalendar (RFC 5545) generation

## Known limitations

- **No frontend tests and no CI.** Only the backend has automated tests.
- **QR tickets are not scanned or verified.** No check-in workflow exists, so attendance analytics are always zero.
- **No payment gateway.** Payment approval is a manual review of uploaded screenshots, and "Refunded" is only a status label.
- **Paid team events are not supported.** The API rejects them.
- **Event eligibility** is free text and is not enforced.
- **A replica set is required.** On a standalone MongoDB server, the transactional workflows fail.
- **Counters on existing deployments are not recomputed.** Values affected by earlier defects need a manual review.
- **Tokens cannot be revoked**, apart from disabling an organizer. They stay valid for 30 days, and logging out or changing a password does not invalidate them.
- **No way to leave or disband an incomplete team**, and cancelling a completed team makes its chat history inaccessible to former members.
- Payment proofs are stored as Base64 strings in MongoDB, which is not suitable for large volumes.
- Online presence in chat is held in memory, so it works with only one server instance.
- REST CORS allows any origin. Requests are authenticated with Bearer tokens, not cookies.

## Contributors and academic context

- **Developer:** Jainam Modi ([@jainam0210](https://github.com/jainam0210)). This was an individual project; the commit history and the original project README list one author.
- **Context:** built in Spring 2026 for the *Design and Analysis of Software Systems* (DASS) course at IIIT Hyderabad. The project brief was an event management system for the institute's cultural fest. Its advanced features (team registration, merchandise payment approval, organizer password reset, team chat and calendar integration) were chosen from a tiered list of options in that brief.
- **Third-party code:** `frontend/README.md` and the initial frontend scaffold come from the official Vite React template. All other libraries are open-source npm packages listed in each `package.json`.
