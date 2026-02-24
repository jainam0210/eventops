# Organizer Profile & Discord Webhook Integration

> **Section 10.5** — Organizer Profile Page with Discord Webhook auto-post.

---

## 1. Profile Update API

### Endpoint

```
PUT /api/organizer/profile
Authorization: Bearer <JWT>
```

### Allowed Fields

| Field              | Type   | Description                                       |
|--------------------|--------|---------------------------------------------------|
| `firstName`        | String | Organization / club name                          |
| `category`         | String | e.g. "Technical Club", "Cultural Council"         |
| `description`      | String | About the organization                            |
| `contactEmail`     | String | Public-facing contact email (not the login email) |
| `contactNumber`    | String | 10-digit phone number                             |
| `discordWebhookUrl`| String | Full Discord webhook URL for auto-posting         |

### How the Login Email is Protected

The `updateProfile` controller in `organizerController.js` enforces a
**strict whitelist pattern**:

1. **Blocked fields** — `email`, `role`, and `password` are detected and
   silently stripped from the incoming payload before any processing.
2. **Whitelist** — Only the six fields listed above are copied into the
   `sanitized` object that is passed to `findByIdAndUpdate`.
3. **Result** — Even if a malicious client sends `{ "email": "hacked@evil.com" }`
   it is completely ignored. The login email is immutable through this
   endpoint.

```js
// Blocked immutable fields
const blockedFields = ['email', 'role', 'password'];
for (const f of blockedFields) delete updates[f];

// Only whitelisted fields are applied
const allowedFields = ['firstName', 'category', 'description',
                       'contactEmail', 'contactNumber', 'discordWebhookUrl'];
const sanitized = {};
for (const key of allowedFields) {
  if (updates[key] !== undefined) sanitized[key] = updates[key];
}
```

### Validation

- `discordWebhookUrl` is validated against the regex:
  ```
  /^https:\/\/discord\.com\/api\/webhooks\/\d+\/.+$/
  ```
  If the URL doesn't match, a `400` response is returned with a clear
  error message.

### Response

```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": { /* updated user document (without password) */ }
}
```

---

## 2. Discord Webhook Trigger Logic

### When Does It Fire?

The Discord embed is posted automatically in two scenarios:

| Scenario                          | Controller        | Trigger Condition                                     |
|-----------------------------------|-------------------|-------------------------------------------------------|
| New event created as "Published"  | `createEvent`     | `event.status === 'Published'` after `Event.create()` |
| Existing Draft → Published        | `updateEvent`     | `currentStatus === 'Draft'` AND `updates.status === 'Published'` |

### Technical Flow

```
1. Event is created / status transitions to Published
2. Controller fetches the organizer's User document:
     User.findById(req.user._id).select('firstName category discordWebhookUrl')
3. If discordWebhookUrl exists → call sendDiscordEventEmbed()
4. The helper builds a Discord-compatible JSON payload (see below)
5. axios.post(webhookUrl, payload, { timeout: 5000 })
6. On failure → console.error (non-fatal, never crashes the request)
```

The webhook call is **fire-and-forget**: it does not block the HTTP
response to the organizer, and a failed Discord call has zero impact on
the event creation / update operation.

### JSON Payload Sent to Discord

```json
{
  "username": "Felicity Core Team",
  "embeds": [
    {
      "title": "🎉 Hackathon 2026",
      "description": "A 36-hour coding marathon…",
      "color": 6717418,
      "fields": [
        { "name": "📋 Type",     "value": "Event",           "inline": true },
        { "name": "📅 Start",    "value": "Sat, Mar 15, 2026", "inline": true },
        { "name": "📅 End",      "value": "Sun, Mar 16, 2026", "inline": true },
        { "name": "💰 Price",    "value": "₹500",            "inline": true },
        { "name": "👥 Capacity", "value": "200",             "inline": true },
        { "name": "🏷️ Tags",    "value": "coding, hackathon", "inline": false }
      ],
      "footer": {
        "text": "Published by Felicity Core Team • Technical Club"
      },
      "timestamp": "2026-02-20T10:30:00.000Z",
      "url": "http://localhost:5173/events/abc123"
    }
  ]
}
```

| Key            | Source                                       |
|----------------|----------------------------------------------|
| `username`     | `organizer.firstName`                        |
| `title`        | Event name prefixed with 🎉                  |
| `description`  | Truncated to 300 chars                       |
| `color`        | `0x667eea` (brand purple = 6717418 decimal)  |
| `fields`       | Type, Start, End, Price, Capacity, Tags      |
| `footer.text`  | Organizer name + category                    |
| `timestamp`    | ISO timestamp of the publish action          |
| `url`          | Deep-link to the event on the platform       |

### Error Handling

```
try {
  await axios.post(webhookUrl, payload, { timeout: 5000 });
} catch (error) {
  console.error('Discord webhook failed:', error.response?.data || error.message);
  // Intentionally swallowed — event creation/update still succeeds
}
```

---

## 3. Frontend UI

### Page: `/organizer/profile`

| Section             | Behavior                                                      |
|---------------------|---------------------------------------------------------------|
| Login Email          | Shown in a **disabled, greyed-out** input. Label: "Login Email (Non-editable)". |
| Organization Name    | Editable text input, required.                                |
| Category             | Editable text input.                                          |
| Description          | Editable textarea.                                            |
| Contact Email        | Editable email input (public-facing, different from login).   |
| Contact Number       | Editable input, validated as 10-digit number.                 |
| Discord Webhook URL  | Editable input with helper text explaining how to generate it.|
| Submit               | Calls `PUT /api/organizer/profile`. Shows success toast via `useToast`. Updates `AuthContext` so Navbar reflects the new name. |

### Navigation

The Navbar **Profile** link for organizers points to `/organizer/profile`
instead of the generic `/profile` page.

---

## 4. File Reference

| File                                        | Purpose                                  |
|---------------------------------------------|------------------------------------------|
| `backend/models/User.js`                    | Added `discordWebhookUrl` field          |
| `backend/controllers/organizerController.js`| `getProfile`, `updateProfile` handlers   |
| `backend/routes/organizer.js`               | `GET/PUT /api/organizer/profile` routes  |
| `backend/utils/discordWebhook.js`           | `sendDiscordEventEmbed` utility          |
| `backend/controllers/eventController.js`    | Webhook calls in `createEvent` & `updateEvent` |
| `frontend/src/pages/organizer/OrganizerProfile.jsx` | Profile form UI              |
| `frontend/src/styles/OrganizerProfile.css`  | Styling for the profile page             |
| `frontend/src/services/api.js`              | `organizerAPI.getProfile` & `.updateProfile` |
| `frontend/src/App.jsx`                      | Route `/organizer/profile`               |
| `frontend/src/components/Navbar.jsx`        | Organizer profile link                   |
