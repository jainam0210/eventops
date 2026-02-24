# Event Editing Rules & Custom Form Builder Documentation

> Section 10.4 — Event Creation, Editing, and Custom Form Builder

---

## Table of Contents

1. [Event Status State Machine](#event-status-state-machine)
2. [Editing Rules by Status](#editing-rules-by-status)
3. [Form Lock Mechanism](#form-lock-mechanism)
4. [Custom Form Builder](#custom-form-builder)
5. [File Upload — Vercel Base64 Workaround](#file-upload--vercel-base64-workaround)
6. [File Reference](#file-reference)

---

## Event Status State Machine

Events follow a strict lifecycle enforced by the backend controller.

```
                ┌──────────┐
                │  Draft   │
                └────┬─────┘
                     │  (publish)
                     ▼
                ┌──────────┐
           ┌───▶│ Published │
           │    └──┬────┬──┘
           │       │    │
           │       │    └──────────────┐
           │       │  (start event)    │ (close registrations)
           │       ▼                   ▼
           │  ┌──────────┐       ┌──────────┐
           │  │ Ongoing  │──────▶│  Closed  │
           │  └────┬─────┘       └──────────┘
           │       │  (complete)       ▲
           │       ▼                   │
           │  ┌──────────┐             │
           └──│Completed │─────────────┘
              └──────────┘
```

### Valid Transitions

| Current Status | Allowed Transitions       |
|----------------|---------------------------|
| **Draft**      | → Published               |
| **Published**  | → Closed                  |
| **Ongoing**    | → Completed, → Closed     |
| **Completed**  | → Closed                  |
| **Closed**     | *(none — terminal state)* |

Any transition not listed above is rejected with a `400` error.

---

## Editing Rules by Status

### Draft — Full Editing Freedom

All fields can be modified freely:
- `name`, `description`, `type`, `price`, `tags`, `eligibility`
- `startDate`, `endDate`, `registrationDeadline`, `registrationLimit`
- `formSchema` (add/remove/reorder form fields)
- `merchandiseConfig` (add/remove items, change stock/price)
- `isTeamEvent`, `minTeamSize`, `maxTeamSize`
- `status` → can transition to `Published`

### Published — Restricted Editing

Only these fields can be updated:

| Field                   | Rule                                         |
|-------------------------|----------------------------------------------|
| `description`           | Free text edit                               |
| `registrationDeadline`  | Can only be **extended** (pushed later)      |
| `registrationLimit`     | Can only be **increased**                    |
| `status`                | Can transition to `Closed`                   |

All other fields are **rejected** with a descriptive error message listing the disallowed keys.

**Form locking:** If the event has any non-cancelled registrations in the database, the backend automatically sets `formLocked = true`. Any attempt to modify `formSchema` when locked is explicitly rejected.

### Ongoing / Completed — Status-Only Changes

- **No detail edits** are allowed (all non-`status` keys are rejected)
- `Ongoing` → can transition to `Completed` or `Closed`
- `Completed` → can transition to `Closed`

### Closed — Terminal State

- **No edits** of any kind are allowed
- Returns `400: Closed events cannot be edited`

---

## Form Lock Mechanism

### How It Works

1. Organizer creates an event in **Draft** status with a custom `formSchema`.
2. Organizer publishes the event (Draft → Published).
3. A participant registers for the event.
4. On the first registration, the backend automatically sets `formLocked = true`:

   ```js
   // registrationController.js — step 7
   if (event.status === 'Published' && (event.registrationCount || 0) === 0) {
     updateFields.$set = { formLocked: true };
   }
   ```

5. On subsequent edit attempts, the backend queries the database:

   ```js
   // eventController.js — Published state handling
   const regCount = await Registration.countDocuments({
     eventId: event._id,
     status: { $ne: 'Cancelled' }
   });
   if (regCount > 0) {
     updates.formLocked = true;
   }
   ```

6. If `formLocked` is true and `formSchema` is in the update payload:

   ```
   400: Form schema cannot be modified after registrations have been received.
   ```

### Frontend Behavior

- `CreateEditEvent.jsx` checks `event.formLocked` on load
- When locked:
  - All Form Builder fields are **greyed out** (disabled)
  - A **🔒 Locked** badge appears on the section title
  - A prominent banner displays:
    > *"Forms are locked after the first registration is received."*
- When submitting a Published event, the frontend filters the payload to only send allowed keys (`description`, `registrationDeadline`, `registrationLimit`, `status`).

---

## Custom Form Builder

### Supported Field Types

| Type       | Input Rendered (Registration Page) | Data Stored in `formResponses`                |
|------------|-------------------------------------|-----------------------------------------------|
| `text`     | `<input type="text">`               | `string`                                      |
| `number`   | `<input type="number">`             | `string` (numeric)                            |
| `dropdown` | `<select>` with `<option>` list     | `string` (selected option value)              |
| `checkbox` | `<input type="checkbox">`           | `boolean` (`true` / `false`)                  |
| `file`     | `<input type="file">`               | `{ fileName, fileType, fileSize, base64 }`    |

### Form Builder Features (Organizer)

- **Add Field** button to append new fields
- **Label** input for the display name
- **Internal Name** auto-generated from the label (`team_name` from "Team Name")
- **Type** dropdown (Text, Number, Dropdown, Checkbox, File Upload)
- **Required** toggle checkbox
- **Options** input (comma-separated, shown only for Dropdown type)
- **Move Up / Move Down** buttons to reorder fields
- **Remove** button to delete a field
- **Order** field auto-assigned based on array position

---

## File Upload — Vercel Base64 Workaround

### The Problem

Vercel deploys serverless functions with a **read-only filesystem**. Traditional approaches like `multer` with `diskStorage` write uploaded files to `/tmp` or a local directory — this fails on Vercel because:

1. The filesystem is ephemeral and read-only in production.
2. Serverless functions are stateless; files written in one invocation aren't available in the next.

### The Solution: Client-Side Base64 Encoding

Instead of multipart/form-data uploads, we convert files to Base64 strings **on the React frontend** and send them as part of the regular JSON payload.

#### Frontend Flow (`EventDetails.jsx`)

```jsx
const handleFileChange = (label, file) => {
  // 1. Validate file size (max 5 MB)
  if (file.size > 5 * 1024 * 1024) {
    setRegError('File exceeds 5 MB limit');
    return;
  }

  // 2. Read file as Base64 data-URL
  const reader = new FileReader();
  reader.onload = () => {
    // reader.result = "data:image/png;base64,iVBORw0KGgo..."
    setFormResponses((prev) => ({
      ...prev,
      [label]: {
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        base64: reader.result,       // Full data-URL string
      },
    }));
  };
  reader.readAsDataURL(file);
};
```

#### Submission Payload

The `formResponses` object is sent as regular JSON:

```json
{
  "formResponses": {
    "Team Name": "Alpha Squad",
    "T-shirt Size": "L",
    "ID Proof": {
      "fileName": "student_id.pdf",
      "fileType": "application/pdf",
      "fileSize": 245760,
      "base64": "data:application/pdf;base64,JVBERi0xLjQK..."
    }
  }
}
```

#### Backend Handling (`registrationController.js`)

No special processing is needed. The Registration model's `formResponses` field is `mongoose.Schema.Types.Mixed`, which accepts any JSON structure — including the nested file object with the Base64 string.

```js
if (event.type === 'normal' && req.body.formResponses) {
  registrationData.formResponses = req.body.formResponses;
}
```

The Base64 string is stored directly in MongoDB and can be retrieved later for display or download.

#### Server Configuration (`server.js`)

The Express JSON body parser limit is raised to 10 MB to accommodate Base64-encoded files:

```js
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
```

### Trade-offs

| Aspect          | Base64 in JSON                        | Multer + Disk                    |
|-----------------|---------------------------------------|----------------------------------|
| Vercel compat.  | ✅ Works on read-only filesystem       | ❌ Fails in production            |
| Simplicity      | ✅ No multipart parsing needed         | Requires multer middleware       |
| Size overhead   | ~33% larger payload (Base64 encoding) | Raw binary, smaller              |
| Max file size   | Limited by JSON body limit (10 MB)    | Configurable, can be much larger |
| Storage         | Stored in MongoDB document            | Stored on disk / S3              |

For this application (registration forms with ID proofs, small documents), the 5 MB frontend limit and 10 MB server limit are more than sufficient.

---

## File Reference

| File | Purpose |
|------|---------|
| `backend/models/Event.js`                          | Event schema with `status`, `formSchema`, `formLocked`       |
| `backend/controllers/eventController.js`           | State-machine editing rules in `updateEvent`                 |
| `backend/controllers/registrationController.js`    | Saves `formResponses` (including Base64 files) to Registration |
| `backend/models/Registration.js`                   | `formResponses: Mixed` — stores any JSON structure            |
| `backend/server.js`                                | JSON body limit raised to 10 MB                              |
| `frontend/src/pages/organizer/CreateEditEvent.jsx` | Form Builder UI with locking, reordering, all field types    |
| `frontend/src/pages/EventDetails.jsx`              | Participant registration form with file→Base64 conversion    |
| `frontend/src/styles/EventDetails.css`             | File upload styling                                          |
| `frontend/src/styles/CreateEditEvent.css`          | Form Builder styling                                        |
