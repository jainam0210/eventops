Name- Jainam Modi
Roll no- 2024101057
Github ID- jainam0210

# Event Management System

This repository contains a full-stack Event Management System (MERN-style) composed of a Node/Express backend and a React frontend. The system supports public and private events, team registrations, paid events with payment-proof approval, real-time team chat, QR-based tickets, and organizer/admin workflows.

## Contents of this README

- Project overview
- Assumptions (rewritten and clarified)
- Libraries, frameworks, and modules used (frontend & backend) with justification
- Advanced features implemented (Tier A/B/C): rationale, design choices, and implementation notes
- Setup and installation instructions (local development)
- Troubleshooting and next steps

## Project overview

This application enables organizers to create events (normal or merchandise), collect registrations (individual and team), review and approve payment proofs, run team chats, issue QR tickets, and manage event lifecycle. Participants can register, upload payment proof for paid normal events, view tickets, and join team chats. Administrators have tools for higher-level management and bulk actions.

## Assumptions 

The implementation makes the following explicit assumptions. These were used to simplify validation rules and to make UX decisions consistent across features.

1. Registration deadline relative to start date
	- Assumption: `registrationDeadline` must be strictly before the event `startDate`. The system enforces this at event creation/update time.

2. Paid events and payment workflow
	- Assumption: For paid normal events (i.e., `type === 'normal'` and `price > 0`), participants must upload a payment-proof image during registration. Registrations for paid normal events remain in `paymentStatus: 'Pending'` and do not yield a QR, generated ticket, or email until an organizer approves the payment.
	- Rationale: This design supports manual verification flows (e.g., bank transfer receipts) without integrating an online payment gateway.

3. Custom registration form for normal events
	- Assumption: `formSchema` is optional for normal events. If `formSchema` is empty, registration still works using the core participant identity (auth-managed name/email) and any required default fields.

4. Registration uniqueness and re-registration
	- One registration per user per normal event is enforced (unique constraint by `userId + eventId`). If a user cancels their registration, they may re-register for the same event.

5. What `registrationCount` tracks
	- `registrationCount` tracks the number of individual seats consumed (slots), not the number of registration documents. For normal non-team registrations each registration increments it by 1; for team registrations it increments by the team size.

6. Editing event fields after creation
	- Editable fields such as description, registrationLimit, and registrationDeadline can be updated by the organizer until the event's `startDate`. Once the first registration is received, the custom `formSchema` is locked to prevent data model mismatches.

7. Visibility and publish state
	- Unpublished events (status not equal to `Published`) are not visible to participants in public listings. Organizer and admin users can still access management pages for such events.

8. Notifications and message delivery
	- Team chat messages are scoped to a team (stored with `teamId`). Notifications are generated on certain events (e.g., message received, registration change). If notification creation fails, it will not block the primary action (e.g., sending a chat message) — this avoids partial failures causing bad UX.

9. Deleting resources
	- Deleting an event removes related resources in the following order to avoid orphaned documents: delete messages scoped to teams, delete teams, delete registrations for the event, then delete the event document itself. This preserves referential integrity for chat history and prevents orphaned `teamId` references.

## Libraries, frameworks, and modules used (with justification)

Below are the main packages used in the project separated by backend and frontend. Each entry includes the reason for choosing it and what it provides in the application.

Backend (server)
- **Node.js**: JavaScript runtime used to run the backend server.
- **Express**: Minimal, performant HTTP framework that provides routing and middleware for building REST APIs.
- **Mongoose**: ODM (Object Document Mapper) for MongoDB; used for schema validation, query abstraction, and relationships between models (Event, Registration, Team, Message, User, etc.).
- **MongoDB**: Document database (used through Mongoose). Chosen for flexible schemas (events with optional form schemas, teams, and registrations).
- **jsonwebtoken**: Implements JWT-based authentication. Allows stateless auth tokens used by the frontend to call protected APIs.
- **bcrypt**: Secure password hashing for user accounts.
- **cors**: Cross-origin resource sharing middleware to allow frontend (Vite dev server) to access backend in development.
- **dotenv**: Loads environment variables from `.env` files for configuration like `MONGO_URI` and `JWT_SECRET`.
- **multer**: Handles multipart/form-data for file uploads (e.g., payment proof images and profile avatars).
- **nodemailer**: Sending transactional emails (ticket sends, approvals, rejections).
- **socket.io**: Real-time communication for team chat (server-side library). Chosen for reliable real-time two-way sockets and rooms.
- **qrcode**: Generates QR images for tickets (used to encode ticket identifiers).
- **json2csv**: For organizer CSV exports (participant list) in a server-side streaming-friendly way.
- **axios**: Used by backend utilities to call external webhooks (e.g., Discord webhook) and other external services.
- **uuid**: For generating unique tokens/IDs where needed (join codes, temp resources).

Dev tools:
- **nodemon**: Hot reload for backend development.

Frontend (client)
- **React**: Component-based UI library for building interactive frontend pages.
- **Vite**: Fast dev server and build tooling for modern React apps. Chosen for speed and developer experience.
- **react-router-dom**: Client-side routing for multi-page app UX.
- **axios**: Promises-based HTTP client for calling backend APIs.
- **socket.io-client**: Connects to the server-side Socket.io for real-time team chat.

Dev tooling for frontend:
- **ESLint** and related plugins: Static analysis and code quality enforcement.

Why these choices
- The stack (Express + React + Mongoose) provides a proven developer experience and good alignment for JSON-first single-page apps.
- Socket.io provides rooms and reconnection semantics which simplifies team chat implementation compared to building from web sockets alone.
- Multer + Mongoose allow safe storage of file metadata while files can be stored locally or uploaded to object storage later.
- Using JWT keeps the API stateless and simplifies scaling decisions.

## Advanced features implemented (Tier A, B, C)

Below are the advanced features implemented in this project. Each entry describes the feature as specified, how it was implemented in this codebase, any design choices made, and assumptions that apply to that feature specifically.

---

**Tier A**

**Feature A1: Hackathon Team Registration (General Team Event Registration)**

This feature implements team-based event registration. Although the specification refers to a Hackathon, the implementation is intentionally general and supports any team event, not just hackathons. Any normal event can be configured with `isTeamEvent: true`, `minTeamSize`, and `maxTeamSize` to enable team workflows.

Assumptions specific to this feature:
- Team formation and registration are two distinct stages. Creating a team does not immediately create registrations. Registrations and tickets are only generated automatically once the team reaches its `targetSize` (i.e., all invited members have joined using the join code).
- The team leader sets the target team size at team creation time. The target must be within the event's `[minTeamSize, maxTeamSize]` bounds.
- A participant cannot be in more than one team for the same event.
- If the target team size is 1 (a solo entry under team mode), the team is immediately marked complete on creation.
- Only the team leader may cancel the entire team registration. Individual non-leader members cannot cancel independently.
- Team cancellation decrements `registrationCount` by the team size and `teamsFormed` by 1.

Design and implementation:

The `Team` model (`backend/models/Team.js`) stores `leaderId`, `members` (array of participant ObjectIds), `joinCode` (a unique 6-character alphanumeric code auto-generated via a `crypto`-based static method), `targetSize`, `isComplete`, `eventId`, and optional `formResponses` for the team's custom form fields.

The flow is:
1. The team leader calls `POST /api/teams/create` with `eventId`, `teamName`, and `targetSize`. The backend validates the event is a team event and the targetSize is within bounds. A unique `joinCode` is generated in a collision-checking loop. The `Team` document is created with the leader as the only member.
2. Other participants call `POST /api/teams/join` with `eventId` and `joinCode`. Each join adds the participant to `team.members`. When `members.length === targetSize`, the `completeTeamRegistration` internal helper is triggered automatically.
3. `completeTeamRegistration` marks `team.isComplete = true`, fetches all member documents, creates a `Registration` document for each member (skipping those who already have a non-cancelled registration), generates a QR code using `generateTicketQR` (backed by the `qrcode` package), and sends a ticket email via `sendTicketEmail` (backed by `nodemailer`) to every member. `registrationCount` and `teamsFormed` on the Event document are incremented atomically.

The organizer's management page (`frontend/src/pages/organizer/ManageEvent.jsx`) includes a Teams tab that calls `GET /api/teams/event/:eventId/all`. This returns a summary (total teams, complete vs incomplete, total members) and full team data with populated member details.

From the participant side, `TicketCard` shows team information including member list, leader badge, and a direct link to the team chat for any team registration.

---

**Feature A2: Merchandise Payment Approval Workflow**

This feature implements a payment verification system for merchandise purchases. Users must upload a payment proof image at the time of ordering. The order enters a Pending Approval state. Organizers review proofs and approve or reject. On approval, stock is decremented, a ticket with QR code is generated, and a confirmation email is sent. No QR or ticket is generated while the order remains in Pending or Rejected state.

Assumptions specific to this feature:
- Payment proof upload is mandatory for all merchandise orders without exception; there is no free merchandise flow.
- Stock is not decremented at order time. Stock is only decremented atomically at the point of organizer approval. This means stock checks happen at creation time but the actual decrement is deferred to approval. If stock runs out between order and approval, a server-side guard prevents over-decrement.
- If an order is rejected, stock is not decremented and no ticket or email is sent.
- A single merchandise registration can contain multiple items and variants. Each selected item and variant is validated against the event's `merchandiseConfig.items[]` at order time.

Design and implementation:

The `Registration` model carries `merchandiseSelections` (array of `{ itemName, variant, quantity }`), `paymentReceipt` (a Base64-encoded image string), `paymentStatus` enum `['Pending', 'Approved', 'Rejected', 'Refunded']`, and `totalAmount`.

Registration flow (`backend/controllers/registrationController.js`): when `event.type === 'merchandise'`, the controller requires `merchandiseSelections` and `paymentReceipt` in the request body. It validates each selected item against `event.merchandiseConfig.items` and checks per-user purchase limits. Stock is not decremented here. The registration is created with `paymentStatus: 'Pending'`.

Organizer approval flow (`backend/controllers/organizerController.js`):
- `GET /api/organizer/events/:eventId/payments` (`reviewPayments`) fetches all registrations for the event, filtered to those with pending/all payment statuses. This endpoint also handles paid normal events (see the payment-proof-for-paid-normal-events assumption).
- `PUT /api/organizer/events/:eventId/payments/:registrationId` (`approveRejectPayment`) handles approval or rejection. On approval: stock is decremented atomically using `$inc` on each item in `merchandiseConfig.items` via a positional `$elemMatch` update; a ticket ID is generated using `uuid`; a QR code is generated using `generateTicketQR`; a confirmation email is sent using `sendTicketEmail`. On rejection: `paymentStatus` is set to `'Rejected'` and no further action is taken.

The organizer UI (`ManageEvent.jsx`) surfaces a dedicated Approvals tab for merchandise events. The tab displays all orders with payment proof images, current status, and approve/reject buttons. Approved orders are visually distinguished.

---

**Tier B**

**Feature B1: Organizer Password Reset Workflow**

This feature provides a complete, admin-mediated password reset flow for organizers. Organizers cannot reset their own passwords directly. Instead, they submit a reset request with a reason. The admin reviews all requests, can approve or reject with comments, and upon approval the system auto-generates a new password and returns it to the admin, who shares it with the organizer.

Assumptions specific to this feature:
- The password reset flow is entirely admin-mediated. There is no self-service email link for organizers.
- Once a request is approved or rejected, it cannot be reprocessed. Only `Pending` requests can be actioned.
- On approval, the system auto-generates a cryptographically random password (via a `generateSecurePassword` utility). The new password is returned once in the API response to the admin and is not stored in plain text after that point.

Design and implementation:

The `PasswordResetRequest` model (`backend/models/PasswordResetRequest.js`) stores `organizerId` (ref to Organizer), `reason`, `status` (enum: `['Pending', 'Approved', 'Rejected']`), `adminComments`, `processedBy` (ref to Admin), and `processedAt`.

Routes (all admin-protected):
- `GET /api/admin/password-reset-requests` (`getPasswordResetRequests`): returns all requests with organizer details (name, email, category) and processing admin details. Supports optional `?status=Pending` query filter. Results are sorted newest-first.
- `PUT /api/admin/password-reset-requests/:id` (`processPasswordResetRequest`): accepts `{ status: 'Approved' | 'Rejected', comments }`. On `Approved`, it fetches the organizer document (with password field), calls `generateSecurePassword()`, sets `organizer.password = newPassword` (triggering the bcrypt pre-save hook), and saves. The response body includes a `credentials` object with the new plain-text password (returned once to the admin). On `Rejected`, only the status and comments are updated.

When an organizer is permanently deleted, all their `PasswordResetRequest` documents are cleaned up via `PasswordResetRequest.deleteMany({ organizerId: organizer._id })`.

---

**Feature B2: Team Chat**

This feature provides a real-time chat system for team members of team events. Team members can communicate within their team chat room after the team is formed. The implementation supports real-time message delivery, persistent message history (last 50 messages), and in-app notifications for new messages.

Assumptions specific to this feature:
- Only members of a team can access and send messages in that team's chat room. Non-members receive a 403 error.
- Chat access is tied to team membership, not event registration status. A user who is in the team but has not yet completed registration (i.e., team not yet full) can still chat.
- Chat history returns at most the last 50 messages sorted oldest to newest. Older messages are not paginated in the current implementation.
- Notification creation on new message is wrapped in a try/catch. If notification creation fails (e.g., due to a database error), the message is still delivered to connected clients and saved to the database. This prevents notification failures from disrupting the chat experience.

Design and implementation:

The `Message` model (`backend/models/Message.js`) stores `teamId` (indexed), `senderId`, `text`, and `messageType` (text, file, link). Timestamps are automatically managed by Mongoose.

REST endpoint: `GET /api/teams/:teamId/messages` (`getTeamMessages`) verifies team membership and returns the last 50 messages populated with sender details, reversed to oldest-first for natural chat display.

Real-time layer: Socket.io is used for bidirectional messaging. The backend `chatHandler.js` handles the `joinRoom` event (verifies membership, joins the socket to a room keyed by `teamId`), and the `sendMessage` event (saves the message to MongoDB, broadcasts it to the room, and creates an in-app notification for each other team member in a try/catch so that notification failures do not break delivery).

Frontend: The `AddToCalendar` component and `TeamChat` page (`frontend/src/pages/TeamChat.jsx`) connect via `socket.io-client`. The socket connects once on mount, joins the team room, and listens for `newMessage` events. Sent messages are emitted via `sendMessage`. The chat history is loaded via the REST endpoint on initial mount.

The participant dashboard (`TicketCard`) provides a direct link to the team chat page for any team-based registration.

---

**Tier C**

**Feature C1: Add to Calendar Integration**

This feature allows participants to export their registered events to external calendar applications. It provides downloadable `.ics` files for universal calendar import (any client supporting iCalendar format), as well as direct integration links for Google Calendar and Microsoft Outlook Web.

Assumptions specific to this feature:
- Calendar export is available only for events with an `Approved` or `Registered` status on the registration. Merchandise events with pending payment are excluded from calendar export on the participant dashboard.
- If an event has no `endDate`, the `.ics` file defaults to a 1-hour duration from `startDate`.
- A 30-minute reminder alarm (`VALARM`) is embedded in every generated `.ics` file.
- Batch export bundles all selected registrations into a single `.ics` file named `my_events.ics`.

Design and implementation:

Backend (`backend/controllers/calendarController.js`):
- Helper `toICSDate(date)` formats a JavaScript Date to `YYYYMMDDTHHmmssZ` (UTC) as required by the iCalendar specification.
- Helper `escapeICS(str)` escapes special characters (`\`, `;`, `,`, newline) in text fields per RFC 5545.
- `buildVEVENT(event, registrationId)` constructs a single `VEVENT` block with `UID`, `DTSTART`, `DTEND`, `SUMMARY`, `DESCRIPTION` (includes eligibility and registration deadline), `LOCATION`, and a `VALARM` for a 30-minute reminder.
- `buildVCALENDAR(vevents, calendarName)` wraps one or more `VEVENT` blocks in a `VCALENDAR` envelope with standard properties (`VERSION:2.0`, `PRODID`, `CALSCALE:GREGORIAN`, `METHOD:PUBLISH`).
- `GET /api/calendar/registration/:registrationId` (`exportSingleEvent`): verifies the registration belongs to the requesting user, builds a single-event `.ics` file, and serves it with `Content-Type: text/calendar` and a `Content-Disposition: attachment` header.
- `POST /api/calendar/batch` (`exportBatchEvents`): accepts `{ registrationIds: [...] }`, fetches all registrations belonging to the user from that list, builds a multi-event `.ics` file, and serves it.

Frontend (`frontend/src/components/AddToCalendar.jsx`):
- `buildGoogleURL(event)` constructs a `https://calendar.google.com/calendar/render?action=TEMPLATE` URL with `text`, `dates`, `details`, and `location` query parameters.
- `buildOutlookURL(event)` constructs a `https://outlook.office.com/calendar/deeplink/compose` URL with `subject`, `startdt`, `enddt`, `body`, and `location` parameters.
- The `AddToCalendar` component renders a dropdown menu with three options: Download .ics file (calls the backend endpoint and triggers a browser blob download via a dynamically created anchor element), Add to Google Calendar (opens the Google URL in a new tab), and Add to Outlook (opens the Outlook URL in a new tab).
- The `BatchExportCalendar` named export provides the same dropdown for exporting multiple registrations at once by calling the batch endpoint.
- Both components are used in the participant dashboard and the ticket modal.

---

**Justification for the Selected Features**
The Features Tier A- A1 and Tier B- B3 were picked because they are most practical for a College Fest and Both features compliment the other.
Tier B- B2 is an important feature since in the case that the password gets lost pr compromised, it must be instantly replaced since this is a security issue.
Tier A- A2 is a feature that completes the merchandise event as an end to end only keeping the payment request approving manual.
Tier C- C2 feature is one that helps the participants plan their events accordingly and can register to the correct events without any problems of clashing.

---

**Notes on technical tradeoffs and security**

- Passwords are hashed using `bcrypt`. JWT tokens are used for authentication and should be stored securely on the client in production.
- File uploads are handled by `multer` and stored in the server's public folder. For production, these should be moved to object storage (such as S3) with signed URLs.
- Email sending via `nodemailer` uses SMTP configuration from environment variables. For production scale, a transactional email provider is recommended.
- The auto-generated organizer password on reset is returned in plain text once in the API response body. It is the admin's responsibility to securely share it with the organizer and it is not stored anywhere after the response is sent.

## Setup and installation (local development)

These steps cover running the backend and frontend locally on a developer machine (Linux/macOS/Windows with WSL). The instructions assume you already have Node.js installed (recommended: Node 18.x or higher) and npm 8+ or yarn.

1. Clone repository

	git clone <repository-url>
	cd DASS_Assignment_1

2. Backend setup

	- Change to the backend directory and install dependencies:

	```bash
	cd backend
	npm install
	```

	- Environment variables
	  Create a `.env` file in `backend/` with at least the following keys (adjust for your environment):

	  ```text
	  MONGO_URI=mongodb://localhost:27017/events_db
	  JWT_SECRET=your_jwt_secret_here
	  NODE_ENV=development
	  SMTP_USER=your_smtp_user
	  SMTP_PASS=your_smtp_password
	  CLIENT_URL=http://localhost:5173
	  DISCORD_WEBHOOK_URL=optional_discord_webhook_url
	  ```

	- Seed an admin (optional):

	```bash
	npm run seed
	```

	- Start the development server:

	```bash
	npm run dev
	```

	- The backend will be available on the port set in `.env` (default `5000`).

3. Frontend setup

	- Open a new terminal, move to the frontend folder and install dependencies:

	```bash
	cd frontend
	npm install
	```

	- Start the Vite dev server:

	```bash
	npm run dev
	```

	- The frontend runs by default at `http://localhost:5173`. Ensure `CLIENT_URL` in backend `.env` matches the frontend origin for CORS and email links.

4. Quick test flow

	- Create an organizer account (or use seeded admin/organizer).
	- Create a normal event, optionally mark it Paid (price > 0) to test payment-proof flows.
	- Register as a participant; if paid event, upload an image for payment proof.
	- Approve payment from the organizer UI to trigger QR generation and email.
	- Create a team for a team event and join the team chat to test real-time messaging.

## API documentation and developer notes

- The backend exposes REST endpoints under `/api` and uses JWT + role-based `protect` and `authorize` middleware for protected routes.
- Event delete route: `DELETE /api/events/:id` — restricted to the organizer (owner) and admins. This operation deletes related messages, teams, and registrations before removing the event document.
- File upload endpoints use `multer` middleware and return accessible paths that the frontend can display.

