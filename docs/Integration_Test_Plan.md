# Integration Test Plan — Participant Features

> Manual test script for verifying the end-to-end integration of Section 9: Participant Features.

---

## Prerequisites

1. **Backend** running on `http://localhost:5000`
   ```bash
   cd backend && npm run dev
   ```
2. **Frontend** running on `http://localhost:5173`
   ```bash
   cd frontend && npm run dev
   ```
3. **MongoDB Atlas** connected (check backend console for `✅ MongoDB Connected`)
4. **Seed Data**: At least one organizer account and one participant account exist.
   - Admin: `admin@felicity.iiit.ac.in` / `adminpassword`
   - Create an organizer via Admin Panel → "Create Organizer"
   - Create a participant via Register page (requires `@iiit.ac.in` email)

---

## Test 1: Search Flow

**Goal**: Verify debounced search sends correct query params and backend returns filtered results.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Login as **organizer** | Redirect to `/organizer` dashboard |
| 2 | Navigate to **Create Event** | Form loads |
| 3 | Create a **Normal Event** named `"Hackathon 2026"` with at least one form field, set registration deadline to a future date, and set a registration limit ≥ 2 | Success message, event created |
| 4 | Create a second event named `"Art Workshop"` | Success message |
| 5 | **Logout** and **login as participant** | Redirect to `/my-events` |
| 6 | Navigate to **Browse Events** (`/events`) | Event grid loads, both events visible |
| 7 | Type `"Hack"` in the search bar | After ~300ms debounce, grid updates to show only `"Hackathon 2026"` |
| 8 | Clear search field | All events visible again |
| 9 | Open browser **DevTools → Network tab**, type `"Workshop"` | Verify the request is `GET /api/events?search=Workshop&page=1&limit=12` |
| 10 | Set **Event Type filter** to "Normal Events" | Only normal events shown, request includes `&type=normal` |
| 11 | Select a **Club/Organizer** from the dropdown | Events filtered to that organizer, request includes `&organizerId=<id>` |
| 12 | Click **Clear All** | All filters reset, all events visible |

**Pass Criteria**: Search results update after debounce delay. Network requests contain correct query parameters. Backend returns filtered results matching the regex.

---

## Test 2: Registration Flow (Normal Event)

**Goal**: Verify participant can register for a normal event, backend validates, generates QR, and returns ticket.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | From Browse Events, click **"View Details →"** on `"Hackathon 2026"` | Redirected to `/events/<id>`, full event info shown |
| 2 | Verify the **Action Panel** shows "Register Now" button | Button is enabled (deadline not passed, not full) |
| 3 | Fill in any **required form fields** displayed | Fields populated |
| 4 | Click **"🎫 Register Now"** | Button shows spinner → "Registering…" |
| 5 | Wait for API response | ✅ **TicketModal** appears with QR code image, Ticket ID, event date, status "Registered" |
| 6 | Verify QR code `<img>` tag | `src` attribute starts with `data:image/png;base64,` |
| 7 | Close modal | Redirected to `/my-events` (ParticipantDashboard) |
| 8 | Go back to the same event details page | **Capacity** counter incremented by 1 (e.g., "1 / 50") |
| 9 | Click **"🎫 Register Now"** again | ❌ **Toast error** appears: "You are already registered for this event" |

**Pass Criteria**: Registration succeeds. QR modal displays. Dashboard shows new registration. Duplicate registration blocked with user-friendly error toast.

---

## Test 3: Dashboard & My Events

**Goal**: Verify ParticipantDashboard shows registrations correctly with tabs.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Navigate to **My Events** (`/my-events`) | Dashboard loads with stats row |
| 2 | Verify **Stats Row** | "Total" = 1, "Active" = 1, "Orders" = 0, "Spent" = correct amount |
| 3 | Verify **Upcoming tab** is active | Shows `"Hackathon 2026"` TicketCard with status "Registered" |
| 4 | Click **"🛍️ Merchandise"** tab | Shows "No merchandise orders yet." |
| 5 | Click **"📜 Past Events"** tab | Shows "No past events yet." (unless event date has passed) |
| 6 | Go back to **Upcoming** tab | Card still visible |

---

## Test 4: QR Code Display

**Goal**: Verify QR code renders correctly in the TicketModal.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | On **My Events**, find the registration for `"Hackathon 2026"` | TicketCard visible |
| 2 | Click **"🎫 View Ticket"** | TicketModal overlay opens |
| 3 | Verify **QR Image** | Image renders (not broken), dimensions ~300×300px |
| 4 | Right-click QR image → "Open image in new tab" | Shows a valid PNG QR code |
| 5 | Verify **Ticket ID** | UUID format displayed (e.g., `a1b2c3d4-...`) |
| 6 | Verify **Status badge** | Shows "Registered" with green styling |
| 7 | Verify **Amount Paid** | Shows correct fee (₹X) or hidden if free |
| 8 | Click the **overlay** (outside the modal) | Modal closes |
| 9 | Click **"🎫 View Ticket"** again, then click **✕ close button** | Modal closes |

**Pass Criteria**: QR code renders from base64 data URL. All ticket details display correctly. Modal opens/closes properly.

---

## Test 5: Registration Cancellation

**Goal**: Verify participants can cancel a registration and the dashboard updates.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | On **My Events** → Upcoming tab, find the active registration | "Cancel" button visible |
| 2 | Click **"Cancel"** | Browser `confirm()` dialog appears |
| 3 | Click **Cancel** (dismiss dialog) | Nothing happens |
| 4 | Click **"Cancel"** again, click **OK** (confirm) | Registration status changes to "Cancelled" |
| 5 | Verify **Stats Row** updates | "Active" decremented, "Total" unchanged |
| 6 | Switch to **Past Events** tab | Cancelled registration now appears here |
| 7 | Navigate to the event details page | Capacity counter decremented by 1 |

---

## Test 6: Merchandise Purchase & Stock Update

**Goal**: Verify merchandise purchase decrements stock without page refresh.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Login as **organizer** | Dashboard loads |
| 2 | Create a **Merchandise Event** named `"Felicity Merch Store"` with items: T-Shirt (stock: 3, variants: S/M/L, price: ₹500), Sticker (stock: 10, price: ₹50) | Success message |
| 3 | **Logout**, login as **participant** | Redirect to `/my-events` |
| 4 | Navigate to **Browse Events** → click on `"Felicity Merch Store"` | Event details load, merchandise items displayed |
| 5 | Verify **stock display** | "3 in stock" for T-Shirt, "10 in stock" for Sticker |
| 6 | Select variant **"M"** for T-Shirt, set quantity to **2** | Quantity shows 2 |
| 7 | Try to set quantity to **5** (exceeds stock of 3) | ❌ Quantity clamped to **3** (max stock) |
| 8 | Set quantity back to **1**, click **"🛒 Buy Now"** | Spinner → TicketModal appears with QR + items list |
| 9 | Close the modal | Redirected to `/my-events` |
| 10 | Navigate back to the same event | Stock now shows **"2 in stock"** for T-Shirt (no page refresh needed) |
| 11 | Verify quantity selectors reset to **0** | All item quantities are 0 |

**Pass Criteria**: Stock decrements locally after purchase. Quantity input is clamped to available stock. Merchandise selections reset after purchase.

---

## Test 7: Global Toast Error Handling

**Goal**: Verify API errors display as toast notifications.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Login as **participant** | Dashboard loads |
| 2 | Register for a **normal event** | TicketModal appears → close it |
| 3 | Navigate back to the **same event** and try to register **again** | ❌ **Toast** appears in top-right: "You are already registered for this event" |
| 4 | Verify toast has **red/error styling** | Left border red, error icon ✖ |
| 5 | Wait **5 seconds** | Toast auto-dismisses |
| 6 | Trigger the error again, click the **✕** button on the toast | Toast dismissed immediately |
| 7 | **Stop the backend server** (Ctrl+C) | Backend is offline |
| 8 | Try to browse events | ❌ **Toast** appears: "Network error — unable to reach the server" |
| 9 | **Restart the backend** | Events load normally |

**Pass Criteria**: API 400/500 errors trigger visible toast notifications. Toasts auto-dismiss after 5 seconds. Toasts can be manually dismissed. Network errors show a user-friendly message.

---

## Test 8: Trending Events

**Goal**: Verify trending section shows events sorted by registration count.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Login as participant | Dashboard loads |
| 2 | Navigate to **Browse Events** (`/events`) | Trending section visible at top |
| 3 | Verify **trending cards** | Shows up to 5 events with registration counts |
| 4 | Click a trending card | Navigated to event details page |

---

## Test 9: Organizer Pages

**Goal**: Verify Clubs listing and organizer detail pages work.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Navigate to **Clubs** (`/clubs`) | Grid of organizer cards loads |
| 2 | Verify each card shows **avatar, name, category** | Data from organizer accounts |
| 3 | Click **"Follow"** on an organizer | Button changes to "Following ✓" |
| 4 | Refresh the page | Follow state persisted (stored in user preferences) |
| 5 | Click an **organizer card** | Navigated to `/clubs/<id>` |
| 6 | Verify **organizer detail page** | Profile header + events grid |
| 7 | Click an event card | Navigated to `/events/<id>` |

---

## Test 10: Profile Editing

**Goal**: Verify profile edit and password change.

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Navigate to **Profile** (`/profile`) | Profile page loads with user info |
| 2 | Click **"Edit"** button | Inline form appears with firstName, lastName, contact, college fields |
| 3 | Change **firstName** to a new value | Field updated |
| 4 | Click **"Save"** | ✅ Form closes, profile updated, name reflects across navbar |
| 5 | Scroll to **Change Password** section | Form with current, new, confirm password fields |
| 6 | Enter current password, new password (< 6 chars) | ❌ Client-side validation error: "Password must be at least 6 characters" |
| 7 | Enter valid passwords (new ≠ confirm) | ❌ Client-side validation: "Passwords don't match" |
| 8 | Enter matching valid passwords | ✅ Success message, fields cleared |

---

## Quick Checklist

| # | Test | Status |
|---|------|--------|
| 1 | Search with debounce | ☐ |
| 2 | Normal event registration + QR | ☐ |
| 3 | Dashboard tabs & stats | ☐ |
| 4 | QR code display in modal | ☐ |
| 5 | Registration cancellation | ☐ |
| 6 | Merchandise purchase + stock update | ☐ |
| 7 | Global toast error handling | ☐ |
| 8 | Trending events | ☐ |
| 9 | Organizer pages + follow | ☐ |
| 10 | Profile edit + password change | ☐ |
