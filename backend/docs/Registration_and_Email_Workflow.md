# Registration & Email Workflow Documentation

> Section 9.5 — Event Registration Workflows with QR Code & Email

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [QR Service (`qrService.js`)](#qr-service)
3. [Email Service (`emailService.js`)](#email-service)
4. [Registration Controller Flow](#registration-controller-flow)
5. [Atomic Stock Decrement (Merchandise)](#atomic-stock-decrement)
6. [Participation History API](#participation-history-api)
7. [Environment Variables](#environment-variables)
8. [File Reference](#file-reference)

---

## Architecture Overview

```
Client POST /api/registrations/:eventId
  │
  ▼
registrationController.js ─── registerForEvent()
  │
  ├─ 1. Validate event exists & is open
  ├─ 2. Type-specific logic:
  │     ├─ Normal  → duplicate check → capacity check
  │     └─ Merch   → validate selections → atomic $inc stock
  ├─ 3. Generate UUID ticketId
  ├─ 4. Generate QR code (qrService.js)
  ├─ 5. Create Registration document
  ├─ 6. Increment event registrationCount
  ├─ 7. await sendTicketEmail()        ← MUST be awaited (Vercel rule)
  └─ 8. Return 201 JSON with ticketId + qrCode
```

---

## QR Service

**File:** `backend/utils/qrService.js`

### `generateTicketQR(ticketData)`

| Parameter | Type   | Description                       |
|-----------|--------|-----------------------------------|
| ticketId  | string | UUID v4 ticket identifier         |
| eventId   | string | MongoDB ObjectId as string        |
| userId    | string | MongoDB ObjectId as string        |

**Returns:** `Promise<string>` — Base64 data-URI (`data:image/png;base64,…`)

The function JSON-stringifies the three identifiers into a single payload and
encodes it as a 300×300 px QR code with error correction level **M**.

```js
const { generateTicketQR } = require('../utils/qrService');

const qrDataUrl = await generateTicketQR({
  ticketId: '550e8400-e29b-41d4-a716-446655440000',
  eventId: '64a1b2c3d4e5f6a7b8c9d0e1',
  userId: '64a1b2c3d4e5f6a7b8c9d0e2',
});
// → "data:image/png;base64,iVBORw0KGgo..."
```

---

## Email Service

**File:** `backend/utils/emailService.js`

### SMTP Transporter Setup

The transporter is lazily initialized at module load time.  If any of the
required env vars (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) are
missing the service falls back to a **console logger** — emails are printed to
stdout instead of being sent, so development is never blocked.

```js
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT, 10),
  secure: port === 465,        // TLS for port 465, STARTTLS otherwise
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});
```

### Inline QR Code via CID Attachment

Many email clients (Gmail, Outlook, Yahoo) strip `<img src="data:…">` tags for
security.  To guarantee the QR code is visible we use Nodemailer's **Content-ID
(CID)** attachment approach:

1. **Strip the data-URL prefix** to get the raw Base64 bytes:

   ```js
   const match = dataUrl.match(/^data:[^;]+;base64,(.+)$/);
   const buffer = Buffer.from(match[1], 'base64');
   ```

2. **Attach as an inline image** with a unique `cid`:

   ```js
   attachments: [{
     filename: 'ticket-qrcode.png',
     content:  buffer,
     contentType: 'image/png',
     cid: 'ticket-qrcode',       // unique Content-ID
   }]
   ```

3. **Reference in HTML** using the `cid:` protocol:

   ```html
   <img src="cid:ticket-qrcode" alt="QR Code" />
   ```

This three-step approach ensures the QR code renders natively inside the email
body without relying on external URLs or Base64 data URIs.

### `sendTicketEmail(userEmail, eventDetails, ticketId, qrCodeBase64, extra?)`

| Parameter     | Type   | Description                              |
|---------------|--------|------------------------------------------|
| userEmail     | string | Recipient email address                  |
| eventDetails  | object | `{ name, startDate, type }`              |
| ticketId      | string | UUID v4 ticket identifier                |
| qrCodeBase64  | string | Base64 data-URL from `generateTicketQR`  |
| extra.userName    | string | Display name (default `"Participant"`)  |
| extra.eventDate   | string | Pre-formatted date string              |
| extra.totalAmount | number | Amount paid (default `0`)              |

**Returns:** `Promise<void>`

### Vercel Deployment Rule

> All `nodemailer` send operations **MUST** use `await` inside an `async`
> function.  Standard callbacks or fire-and-forget patterns (`.catch()`) will
> cause serverless timeout failures on Vercel because the function instance is
> destroyed before the email has finished sending.

```js
// ✅ CORRECT — awaited
await sendTicketEmail(userEmail, eventDetails, ticketId, qrDataUrl, extra);

// ❌ WRONG — fire-and-forget (will timeout on Vercel)
sendTicketEmail(...).catch(err => console.error(err));
```

### Legacy Compatibility

The old `sendRegistrationEmail({ to, userName, eventName, … })` signature is
still exported as a wrapper around `sendTicketEmail`.  Existing call-sites that
haven't been migrated will continue to work.

---

## Registration Controller Flow

**File:** `backend/controllers/registrationController.js`

### Normal Event Registration

```
POST /api/registrations/:eventId
Body: { formResponses: { ... }, teamName?, teamMembers? }
```

1. Fetch event, validate it exists and registration is still open.
2. **Duplicate check:** `Registration.findOne({ userId, eventId, status: { $ne: 'Cancelled' } })`.
3. **Team validation** (if `event.isTeamEvent`): validate teamName, teamMembers array, team size against min/max.
4. **Capacity check:** `registrationCount + slotsToDecrement <= registrationLimit`.
5. Generate `ticketId` via `uuid.v4()`.
6. Generate QR code via `generateTicketQR()`.
7. Create `Registration` document.
8. Atomically increment `Event.registrationCount`.
9. **`await sendTicketEmail(…)`** — email is sent before responding.
10. Return `201` with registration data.

### Merchandise Event Registration

```
POST /api/registrations/:eventId
Body: { merchandiseSelections: [{ itemName, variant?, quantity }] }
```

1–2. Same as normal (event validation, deadline check).
3. Validate `merchandiseSelections` array.
4. Check purchase limit per user.
5. **Atomic stock decrement** for each item (see below).
6–10. Same as normal (ticketId → QR → save → email → respond).

---

## Atomic Stock Decrement

### The Problem: Race Conditions

Without atomic operations, two concurrent requests could both read the same
stock value (e.g., `stock = 1`), both conclude there is enough, and both
proceed — selling 2 items when only 1 was available.

### The Solution: MongoDB `findOneAndUpdate` with `$inc`

```js
const result = await Event.findOneAndUpdate(
  {
    _id: eventId,
    'merchandiseConfig.items': {
      $elemMatch: {
        name: itemName,
        stock: { $gte: quantity },   // ← Guard: only if enough stock
      },
    },
  },
  {
    $inc: { 'merchandiseConfig.items.$.stock': -quantity },
  },
  { new: true }
);
```

**How it works:**

1. **Filter stage:** MongoDB finds the document where the item's `stock >= quantity`.
   If no document matches (stock is too low), `findOneAndUpdate` returns `null`.
2. **Update stage:** If the filter matched, `$inc` atomically decrements the
   stock by the requested quantity.
3. **Atomicity guarantee:** The filter + update happen in a single atomic
   operation at the storage engine level.  No other operation can read or modify
   the stock value between the check and the decrement.

**If `result` is `null`:**

```js
if (!result) {
  return res.status(400).json({
    success: false,
    message: `Insufficient stock for "${itemName}"`,
  });
}
```

### Rollback on Cancellation

When a registration is cancelled (`PUT /api/registrations/:id/cancel`), stock
is restored by reversing the `$inc`:

```js
await Event.findOneAndUpdate(
  { _id: eventId, 'merchandiseConfig.items.name': itemName },
  { $inc: { 'merchandiseConfig.items.$.stock': quantity } }
);
```

---

## Participation History API

**File:** `backend/controllers/userController.js`

### `GET /api/users/me/events`

Returns all registrations for the logged-in user, including:

| Field      | Type   | Description                            |
|------------|--------|----------------------------------------|
| `ticketId` | string | UUID v4 — displayed on the ticket card |
| `qrCode`   | string | Base64 data-URL — rendered as `<img>`  |
| `status`   | string | Registered / Completed / Cancelled     |
| `totalAmount` | number | Amount paid                         |
| `eventId`  | object | Populated event (name, dates, price…)  |

The frontend Dashboard's "Participation History" section can directly use
`registration.qrCode` as the `src` of an `<img>` tag and display
`registration.ticketId` on the ticket card — no additional API call is needed.

---

## Environment Variables

Add these to your `.env` file (or Vercel Environment Variables dashboard):

```env
# SMTP Configuration (required for real email delivery)
SMTP_HOST=smtp.gmail.com        # or your SMTP provider
SMTP_PORT=587                   # 587 for STARTTLS, 465 for TLS
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password     # Gmail: use App Password, not your login password
SMTP_FROM="Event Management" <noreply@events.iiit.ac.in>
```

If these are not set, emails are logged to the console (development mode).

---

## File Reference

| File | Purpose |
|------|---------|
| `backend/utils/qrService.js`                     | QR code generation (Base64 data-URI)          |
| `backend/utils/emailService.js`                   | Nodemailer SMTP setup + CID inline QR emails  |
| `backend/controllers/registrationController.js`   | Registration logic (normal + merchandise)     |
| `backend/controllers/userController.js`            | `getMyEvents` — Participation History API     |
| `backend/models/Registration.js`                   | Registration schema (ticketId, qrCode, …)     |
| `backend/models/Event.js`                          | Event schema (merchandiseConfig.items.stock)  |
| `backend/routes/registrations.js`                  | Route definitions for registration endpoints  |
| `backend/routes/users.js`                          | Route definitions for user endpoints          |
