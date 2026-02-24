# Tier C — Anonymous Post-Event Feedback (Frontend UI)

> **Feature:** Anonymous post-event feedback with 5-star rating, optional comments, and organizer analytics dashboard.

---

## 1. Architecture Overview

```
ParticipantDashboard.jsx          ManageEvent.jsx
 ├── feedbackModal state           ├── feedbackData state
 ├── feedbackGiven Set             ├── feedbackLoading state
 ├── canLeaveFeedback(reg)         ├── useEffect → fetch on tab switch
 ├── "Leave Feedback" button       └── Feedback tab content
 └── <FeedbackModal />                 ├── Summary cards
                                       ├── Rating distribution bars
FeedbackModal.jsx                      └── Comments list
 ├── StarRating sub-component
 ├── Form (rating + comments)
 └── Success state → auto-close
```

---

## 2. Components

### 2.1 FeedbackModal (`components/FeedbackModal.jsx`)

**Props:**

| Prop             | Type       | Description                                      |
| ---------------- | ---------- | ------------------------------------------------ |
| `eventId`        | `string`   | MongoDB ObjectId of the event                    |
| `eventName`      | `string`   | Display name for the modal title                 |
| `onClose`        | `function` | Called when user closes the modal                 |
| `onFeedbackSent` | `function` | Called with `(eventId)` after successful submit   |

**Internal State:**

| State         | Default | Purpose                                     |
| ------------- | ------- | ------------------------------------------- |
| `rating`      | `0`     | Committed star rating (1-5)                 |
| `comments`    | `''`    | Optional text feedback (max 2000 chars)     |
| `submitting`  | `false` | Prevents double-submit                      |
| `submitted`   | `false` | Triggers success view                       |
| `error`       | `null`  | API error message display                   |

### 2.2 StarRating Sub-Component

**How hover/click state management works:**

```
StarRating({ rating, onRate })
 ├── Local state: hoverRating (0 = no hover)
 ├── onMouseEnter(starIndex) → setHoverRating(starIndex)
 ├── onMouseLeave()          → setHoverRating(0)
 └── onClick(starIndex)      → onRate(starIndex) → parent commits rating

Display logic:
  displayRating = hoverRating || rating
  star.filled   = starIndex <= displayRating
```

- **Hover preview:** `hoverRating` is local and ephemeral — it shows a preview of what would be selected.
- **Committed value:** `rating` lives in the parent and only updates when a star is clicked.
- **Visual feedback:** Each star has `--filled` / `--hover` CSS classes plus a text label (Poor → Excellent).

---

## 3. Participant Flow (ParticipantDashboard.jsx)

### Conditional Rendering Logic

The "Leave Anonymous Feedback" button appears on a registration card only when **all** conditions are met:

```javascript
const canLeaveFeedback = (reg) => {
  const event = reg.eventId;
  return (
    event?.status === 'Completed' &&    // Event must be completed
    reg.status !== 'Cancelled' &&       // Participant didn't cancel
    !reg.hasProvidedFeedback &&         // Server says not yet submitted
    !feedbackGiven.has(event._id)       // Optimistic UI guard
  );
};
```

### Optimistic UI Update

When feedback is submitted successfully:

1. `FeedbackModal` calls `onFeedbackSent(eventId)`
2. `ParticipantDashboard` adds `eventId` to `feedbackGiven` Set
3. `canLeaveFeedback()` returns `false` → button disappears instantly
4. No full page reload needed — the Set persists for the session

```
feedbackGiven = new Set()  →  Set { "abc123" }  →  button hidden
```

---

## 4. Organizer Flow (ManageEvent.jsx)

### Tab Visibility

The "⭐ Feedback" tab only appears when:

```javascript
event.status === 'Completed'
```

This is controlled in the tabs array:

```javascript
[
  'overview',
  'analytics',
  'participants',
  ...(event.type === 'merchandise' ? ['approvals'] : []),
  ...(event.status === 'Completed' ? ['feedback'] : []),
]
```

### Data Fetching

Feedback is lazy-loaded when the tab is first activated:

```javascript
useEffect(() => {
  if (activeTab !== 'feedback' || feedbackData) return;
  // fetch only once, cache in state
}, [activeTab, id, feedbackData]);
```

### Tab Content Structure

```
Feedback Tab
 ├── Summary Cards (2-column flex)
 │   ├── Average Rating (e.g., "4.2" + filled stars)
 │   └── Total Reviews count
 ├── Rating Distribution (5 horizontal bars, 5★ → 1★)
 └── Comments List (scrollable, max-height 460px)
     └── Each comment card:
         ├── Star display + date
         ├── Comment text
         └── "🔒 Anonymous" badge
```

---

## 5. API Integration

### Participant Submit

```javascript
feedbackAPI.submit(eventId, { rating, comments })
// POST /api/events/:eventId/feedback
// Response: { success: true, message: '...' }
```

### Organizer Retrieve

```javascript
organizerAPI.getEventFeedback(eventId)
// GET /api/organizer/events/:eventId/feedback
// Response: {
//   success: true,
//   averageRating: 4.2,
//   totalReviews: 15,
//   feedback: [{ rating, comments, timestamp }]
// }
```

---

## 6. CSS Architecture

| File                       | Prefix            | Purpose                          |
| -------------------------- | ----------------- | -------------------------------- |
| `FeedbackModal.css`        | `.fb-modal__`     | Modal overlay, form, star rating |
| `ParticipantDashboard.css` | `.pdash__`        | Feedback button on cards         |
| `ManageEvent.css`          | `.manage__feedback-` | Feedback tab analytics UI     |

All styles follow BEM naming and use `@import './shared.css'` for theme tokens.

### Key Color Choices

- **Star active:** `#f6ad55` (amber, consistent across rating and distribution)
- **Feedback button gradient:** `#f6ad55 → #ed8936`
- **Anonymous badge:** Subtle `rgba(255,255,255,0.04)` background

---

## 7. Privacy Guarantee

- The `FeedbackModal` displays a **"🔒 Your identity will not be recorded"** badge
- The backend `Feedback` model has **no userId field** — anonymity is structural
- The organizer's feedback view shows **"🔒 Anonymous"** on every comment
- The `hasProvidedFeedback` flag on `Registration` prevents duplicates but does **not** link feedback content to the user
