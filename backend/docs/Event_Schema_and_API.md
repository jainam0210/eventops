# Event Schema & API Documentation

## Overview

The Event system is **polymorphic** — a single MongoDB collection (`events`) stores two structurally distinct event types using a discriminator field `type`:

| Type | Purpose | Type-Specific Data |
|------|---------|-------------------|
| `normal` | Standard events (hackathons, workshops, talks) | `formSchema` — dynamic registration form |
| `merchandise` | Merch / product sales | `merchandiseConfig` — items, variants, stock |

This design avoids separate collections while keeping validation strict for each type.

---

## 1. Data Model: `Event`

### 1.1 Common Fields

| Field | Type | Required | Default | Notes |
|-------|------|----------|---------|-------|
| `name` | String | ✅ | — | Event title |
| `description` | String | ✅ | — | Full description |
| `type` | String (enum) | ✅ | — | `'normal'` or `'merchandise'` |
| `eligibility` | [String] | — | `[]` | Who can participate |
| `registrationDeadline` | Date | — | — | After this, registrations close |
| `startDate` | Date | — | — | Event start |
| `endDate` | Date | — | — | Event end |
| `registrationLimit` | Number | — | — | Max registrations (0 = unlimited) |
| `organizerId` | ObjectId → User | ✅ | — | The organizer who created the event |
| `tags` | [String] | — | `[]` | Searchable tags |
| `price` | Number | — | `0` | Base price (0 = free) |
| `createdAt` | Date | auto | — | Mongoose timestamp |
| `updatedAt` | Date | auto | — | Mongoose timestamp |

### 1.2 Normal Event: `formSchema`

When `type === 'normal'`, the `formSchema` array defines the **custom registration form**.

```json
{
  "formSchema": [
    {
      "label": "Team Name",
      "fieldType": "text",
      "required": true,
      "options": []
    },
    {
      "label": "T-Shirt Size",
      "fieldType": "dropdown",
      "required": false,
      "options": ["S", "M", "L", "XL"]
    },
    {
      "label": "Resume",
      "fieldType": "file",
      "required": true,
      "options": []
    }
  ]
}
```

**Sub-schema fields:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `label` | String | ✅ | Display label on the form |
| `fieldType` | String (enum) | ✅ | `text`, `number`, `dropdown`, `file` |
| `required` | Boolean | — | Default `false` |
| `options` | [String] | — | **Required** when `fieldType === 'dropdown'` |

**Validation Rules (pre-save hook):**
- Normal events **MUST** have at least one field in `formSchema`.
- Dropdown fields **MUST** have at least one option.

### 1.3 Merchandise Event: `merchandiseConfig`

When `type === 'merchandise'`, the `merchandiseConfig` object defines available products.

```json
{
  "merchandiseConfig": {
    "items": [
      {
        "name": "Fest T-Shirt",
        "variants": ["S", "M", "L", "XL"],
        "price": 499,
        "stock": 100
      },
      {
        "name": "Sticker Pack",
        "variants": [],
        "price": 99,
        "stock": 500
      }
    ],
    "purchaseLimit": 3
  }
}
```

**Items sub-schema:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `name` | String | ✅ | Item name |
| `variants` | [String] | — | e.g. sizes, colors |
| `price` | Number | ✅ | Price per unit (≥ 0) |
| `stock` | Number | ✅ | Available quantity (≥ 0) |

**`purchaseLimit`**: Maximum number of items a single user can purchase from this event (≥ 1).

**Validation Rules (pre-save hook):**
- Merchandise events **MUST** have at least one item in `merchandiseConfig.items`.

---

## 2. Indexes

```javascript
eventSchema.index({ type: 1 });          // Filter by event type
eventSchema.index({ organizerId: 1 });   // Filter by organizer
eventSchema.index({ tags: 1 });          // Filter by tag
eventSchema.index({ startDate: 1 });     // Sort / filter by date
```

---

## 3. API Endpoints

### 3.1 Create Event

```
POST /api/events
Authorization: Bearer <organizer-token>
```

**Access:** Organizer only.

**Request Body (Normal Event):**

```json
{
  "name": "Hackathon 2026",
  "description": "48-hour coding competition",
  "type": "normal",
  "startDate": "2026-03-15T09:00:00.000Z",
  "endDate": "2026-03-17T09:00:00.000Z",
  "registrationDeadline": "2026-03-10T23:59:59.000Z",
  "registrationLimit": 200,
  "price": 0,
  "tags": ["hackathon", "coding", "tech"],
  "eligibility": ["All IIIT students"],
  "formSchema": [
    { "label": "Team Name", "fieldType": "text", "required": true },
    { "label": "Team Size", "fieldType": "number", "required": true },
    { "label": "Track", "fieldType": "dropdown", "required": true, "options": ["AI/ML", "Web Dev", "IoT"] }
  ]
}
```

**Request Body (Merchandise Event):**

```json
{
  "name": "Felicity Merch Store",
  "description": "Official fest merchandise",
  "type": "merchandise",
  "startDate": "2026-02-01T00:00:00.000Z",
  "endDate": "2026-02-28T23:59:59.000Z",
  "tags": ["merchandise", "fest"],
  "merchandiseConfig": {
    "items": [
      { "name": "T-Shirt", "variants": ["S", "M", "L", "XL"], "price": 499, "stock": 200 },
      { "name": "Sticker Pack", "variants": [], "price": 99, "stock": 500 }
    ],
    "purchaseLimit": 5
  }
}
```

**Response (201):**

```json
{
  "success": true,
  "message": "Event \"Hackathon 2026\" created successfully",
  "data": { ... }
}
```

**Validation Errors (400):**

| Condition | Message |
|-----------|---------|
| Missing name/description/type | `"Please provide name, description, and type"` |
| Normal without formSchema | `"Normal events must include formSchema with at least one field"` |
| Merchandise without items | `"Merchandise events must include merchandiseConfig.items with at least one item"` |
| Dropdown without options | `"Dropdown field \"X\" must include at least one option"` |
| startDate > endDate | `"startDate must be before endDate"` |

### 3.2 Get All Events

```
GET /api/events
Authorization: Bearer <any-token>
```

**Query Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `type` | String | Filter: `'normal'` or `'merchandise'` |
| `organizerId` | String | Filter by organizer ObjectId |
| `tag` | String | Filter events containing this tag |
| `page` | Number | Pagination (default: 1) |
| `limit` | Number | Items per page (default: 20) |

**Response (200):**

```json
{
  "success": true,
  "count": 5,
  "total": 12,
  "page": 1,
  "pages": 3,
  "data": [ ... ]
}
```

### 3.3 Get Single Event

```
GET /api/events/:id
Authorization: Bearer <any-token>
```

Returns the **full** event document including `formSchema` or `merchandiseConfig`.

**Response (200):**

```json
{
  "success": true,
  "data": {
    "_id": "...",
    "name": "Hackathon 2026",
    "type": "normal",
    "formSchema": [ ... ],
    "organizerId": {
      "_id": "...",
      "firstName": "Tech Club",
      "email": "techclub@iiit.ac.in",
      "category": "Club"
    },
    ...
  }
}
```

### 3.4 Update Event

```
PUT /api/events/:id
Authorization: Bearer <organizer-token>
```

**Access:** Organizer who owns the event. The `type` and `organizerId` fields **cannot** be changed.

### 3.5 Delete Event

```
DELETE /api/events/:id
Authorization: Bearer <organizer-or-admin-token>
```

**Access:** Event owner (organizer) or any admin.

---

## 4. Pre-save Validation Hook

The Event model uses a Mongoose 9-compatible pre-save hook (no `next` parameter):

```javascript
eventSchema.pre('save', async function () {
  if (this.type === 'normal') {
    if (!this.formSchema || this.formSchema.length === 0) {
      throw new Error('Normal events must have at least one field in formSchema');
    }
    for (const field of this.formSchema) {
      if (field.fieldType === 'dropdown' && (!field.options || field.options.length === 0)) {
        throw new Error(`Dropdown field "${field.label}" must have at least one option`);
      }
    }
  }

  if (this.type === 'merchandise') {
    if (!this.merchandiseConfig?.items?.length) {
      throw new Error('Merchandise events must have at least one item');
    }
  }
});
```

---

## 5. Error Response Format

All endpoints follow the standard format:

```json
{
  "success": false,
  "message": "Human-readable error description"
}
```

In development mode (`NODE_ENV=development`), an additional `error` field with the stack trace is included.
