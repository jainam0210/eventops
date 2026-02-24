# Onboarding UI/UX Documentation

## Overview
This document explains the user onboarding flow, the Profile page integration, and how CSS handles interactive state changes for the Felicity Event Management System frontend.

---

## Table of Contents
1. [Onboarding Flow](#onboarding-flow)
2. [Step 1: Interest Tags](#step-1-interest-tags)
3. [Step 2: Follow Organizers](#step-2-follow-organizers)
4. [CSS: Selected State Pattern](#css-selected-state-pattern)
5. [Profile Page Integration](#profile-page-integration)
6. [API Integration](#api-integration)
7. [Routing & Access Control](#routing--access-control)
8. [Component Files](#component-files)

---

## Onboarding Flow

After a new **participant** registers, they are redirected to `/onboarding` instead of the dashboard.

```
Register → /onboarding → Step 1 (Interests) → Step 2 (Follow Organizers) → /events
                              ↓                         ↓
                          [Skip] ──────────────────→ /events (no save)
```

### Two Steps
| Step | Title | Content |
|------|-------|---------|
| 1 | Areas of Interest | Grid of predefined interest tags (toggle on/off) |
| 2 | Follow Clubs & Organizers | Cards showing each organizer with Follow/Unfollow button |

### Navigation Options
| Button | Location | Behaviour |
|--------|----------|-----------|
| **Skip for now →** | Step 1, Step 2 | Navigate to `/events` immediately, nothing saved |
| **Next: Follow Clubs →** | Step 1 | Move to Step 2 |
| **← Back** | Step 2 | Move back to Step 1 (selections preserved) |
| **Save & Continue** | Step 2 | `PUT /api/users/preferences` then redirect to `/events` |

### Step Indicator
A visual progress bar with two numbered dots and a connecting line:
- **Active step**: Purple gradient dot
- **Completed step**: Green dot (clickable to go back)
- **Future step**: Grey dot

---

## Step 1: Interest Tags

### Predefined Interests
```javascript
const PREDEFINED_INTERESTS = [
  'Competitive Programming', 'Web Development', 'AI / Machine Learning',
  'Cybersecurity', 'Robotics', 'Music', 'Dance', 'Drama', 'Debate',
  'Photography', 'Gaming', 'Literature', 'Art & Design', 'Sports',
  'Finance & Trading', 'Entrepreneurship',
];
```

### Interaction
- Tags are rendered as `<Tag>` styled buttons in a flex-wrap grid.
- **Click** toggles the tag between selected and unselected.
- Selected tags show a checkmark prefix `✓`.
- A counter shows how many tags are selected: `"3 selected"`.

### State Management
```javascript
const [selectedInterests, setSelectedInterests] = useState([]);

const toggleInterest = (interest) => {
  setSelectedInterests((prev) =>
    prev.includes(interest)
      ? prev.filter((i) => i !== interest)    // remove
      : [...prev, interest]                    // add
  );
};
```

---

## Step 2: Follow Organizers

### Data Source
Organizers are fetched via `GET /api/users/organizers` when the user enters Step 2. The effect only fires when `step === 2`.

```javascript
useEffect(() => {
  if (step === 2) fetchOrganizers();
}, [step]);
```

### Card Layout
Each organizer is rendered as an `<OrgCard>` in a responsive CSS Grid:
```
┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│    Avatar    │  │    Avatar    │  │    Avatar    │
│  Org Name   │  │  Org Name   │  │  Org Name   │
│  CATEGORY   │  │  CATEGORY   │  │  CATEGORY   │
│  org@email  │  │  org@email  │  │  org@email  │
│  [Follow]   │  │ [Unfollow]  │  │  [Follow]   │
└─────────────┘  └─────────────┘  └─────────────┘
```

The category label is displayed in uppercase purple text between the name and email when present. It is rendered conditionally:
```jsx
{org.category && <OrgCategory>{org.category}</OrgCategory>}
```

### Empty State
If no organizers exist yet: *"No organizers registered yet. The admin can create them."*

---

## CSS: Selected State Pattern

The key UI feature is that both **interest tags** and **organizer cards** change visually when selected/followed. This is achieved using CSS classes that are conditionally applied via JSX.

### Interest Tag — CSS Class Toggle

```css
/* Tag base styles */
.interest-tag {
  padding: 10px 20px;
  border-radius: 24px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s;
  border: 2px solid #e2e8f0;
  background: white;
  color: #4a5568;
}

/* Selected state */
.interest-tag.selected {
  border-color: #667eea;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.35);
}

.interest-tag:hover {
  transform: translateY(-2px);
  border-color: #667eea;
}
```

**Usage in JSX:**
```jsx
<button
  className={`interest-tag ${selectedInterests.includes(interest) ? 'selected' : ''}`}
  onClick={() => toggleInterest(interest)}
>
  {selectedInterests.includes(interest) ? '✓ ' : ''}
  {interest}
</button>
```

### How It Works
1. The `selected` CSS class is conditionally applied based on React state.
2. When `selectedInterests` state changes, React re-renders the component, toggling the CSS class.
3. CSS transitions provide smooth visual feedback.

### Organizer Card — CSS Class Toggle

The same pattern is used for organizer cards and their Follow/Unfollow buttons:

```css
.org-card {
  background: #fafafa;
  border: 2px solid #e2e8f0;
}
.org-card.followed {
  background: #667eea08;
  border-color: #667eea;
}

.follow-btn {
  border: 2px solid #667eea;
  background: #667eea;
  color: white;
}
.follow-btn.followed {
  border-color: #e53e3e;
  background: white;
  color: #e53e3e;
}
```

### Summary of CSS Class Toggles

| Element | Class | Effect |
|---------|-------|--------|
| Interest tag | `.selected` | Purple gradient vs white background |
| Organizer card | `.followed` | Tinted background + purple border |
| Follow button | `.followed` | "Follow" (blue) vs "Unfollow" (red) |
| Step dot | `.active` | Purple gradient for current step |
| Step dot | `.completed` | Green for completed step |
| Alert box | `.error` / `.success` | Red vs green styling |

---

## Profile Page Integration

The **ProfilePage** (`/profile`) reuses the same tag and organizer-card patterns from OnboardingPage, allowing participants to **edit** their preferences at any time.

### Key Differences from Onboarding

| Aspect | OnboardingPage | ProfilePage |
|--------|---------------|-------------|
| Route | `/onboarding` | `/profile` |
| Access | Participants only (RoleRoute) | Any authenticated user (ProtectedRoute) |
| Initial state | Empty (fresh account) | Pre-populated from `user.interests` and `user.followedOrganizers` |
| Steps | 2-step wizard | Single scrollable page |
| Skip button | Yes | No (not applicable) |
| Save | "Save & Continue" → redirect to `/events` | "💾 Save Preferences" → stays on page with success alert |
| Non-participant view | N/A | Shows account info only (no preference editors) |

### State Initialisation (ProfilePage)
```javascript
const [selectedInterests, setSelectedInterests] = useState(
  user?.interests || []
);
const [followedIds, setFollowedIds] = useState(
  (user?.followedOrganizers || []).map((o) =>
    typeof o === 'object' ? o._id : o
  )
);
```

The `typeof o === 'object'` check handles cases where `followedOrganizers` might be populated (full objects) vs raw ObjectId strings.

---

## API Integration

### Frontend API Service (`services/api.js`)

```javascript
export const usersAPI = {
  updatePreferences: (data) => api.put('/api/users/preferences', data),
  getOrganizers: () => api.get('/api/users/organizers'),
};
```

### API Calls in Components

| Component | Hook/Event | API Call | Response Handling |
|-----------|-----------|----------|-------------------|
| OnboardingPage | `useEffect` (step === 2) | `usersAPI.getOrganizers()` | Sets `organizers` state |
| OnboardingPage | "Save & Continue" click | `usersAPI.updatePreferences({...})` | Calls `updateUser()` in AuthContext, navigates to `/events` |
| ProfilePage | `useEffect` (mount) | `usersAPI.getOrganizers()` | Sets `organizers` state |
| ProfilePage | "Save Preferences" click | `usersAPI.updatePreferences({...})` | Calls `updateUser()` in AuthContext, shows success alert |

### AuthContext Integration
After saving preferences, both pages call `updateUser(res.data.data)` from the AuthContext to ensure the rest of the app has fresh user data without needing a page reload:
```javascript
const { user, updateUser } = useAuth();

// After successful save:
updateUser(res.data.data);
```

---

## Routing & Access Control

### New Routes in `App.jsx`

```jsx
<Route
  path="/onboarding"
  element={<RoleRoute role="participant"><OnboardingPage /></RoleRoute>}
/>
<Route
  path="/profile"
  element={<ProtectedRoute><ProfilePage /></ProtectedRoute>}
/>
```

| Route | Guard | Who Can Access |
|-------|-------|---------------|
| `/onboarding` | `RoleRoute(participant)` | Participants only |
| `/profile` | `ProtectedRoute` | Any authenticated user |

### Registration Redirect Change
In `RegisterPage.jsx`, after successful registration:
```javascript
// Before:
setTimeout(() => navigate('/events'), 1200);

// After:
setTimeout(() => navigate('/onboarding'), 1200);
```

This sends newly registered participants through the onboarding flow before they reach the dashboard.

### Login Redirect (Unchanged)
Returning users who log in are still directed to their role-based home page (not onboarding):
- Participant → `/events`
- Organizer → `/organizer`
- Admin → `/admin`

---

## Component Files

| File | Purpose |
|------|---------|
| `frontend/src/pages/OnboardingPage.jsx` | Two-step onboarding wizard |
| `frontend/src/pages/ProfilePage.jsx` | View info + edit preferences |
| `frontend/src/pages/RegisterPage.jsx` | Updated redirect to `/onboarding` |
| `frontend/src/App.jsx` | New routes + Profile nav link |
| `frontend/src/services/api.js` | `usersAPI` with `updatePreferences` and `getOrganizers` |
| `frontend/src/context/AuthContext.jsx` | `updateUser()` keeps state fresh |
