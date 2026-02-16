# Frontend Architecture Explanation

## Overview
This document explains the architectural decisions behind the Event Management System's frontend, focusing on the AuthContext for state management and the Axios interceptor pattern for API communication.

---

## Table of Contents
1. [Why AuthContext?](#why-authcontext)
2. [AuthContext Implementation](#authcontext-implementation)
3. [Axios Interceptor Pattern](#axios-interceptor-pattern)
4. [Authentication Flow](#authentication-flow)
5. [State Persistence](#state-persistence)
6. [Security Considerations](#security-considerations)

---

## Why AuthContext?

### The Problem: Prop Drilling

Without a centralized state management solution, passing authentication data through components requires **prop drilling**:

```jsx
// ❌ Prop Drilling Example (BAD)
function App() {
  const [user, setUser] = useState(null);
  
  return <Navbar user={user} setUser={setUser} />;
}

function Navbar({ user, setUser }) {
  return <UserMenu user={user} setUser={setUser} />;
}

function UserMenu({ user, setUser }) {
  return <LogoutButton user={user} setUser={setUser} />;
}

function LogoutButton({ user, setUser }) {
  // Finally can use it here!
}
```

**Problems**:
- Every intermediate component needs to accept and pass props
- Refactoring is difficult
- Components become tightly coupled
- Code becomes verbose and error-prone

### The Solution: React Context API

Context provides a way to share values between components without explicitly passing props at every level.

```jsx
// ✅ Context Pattern (GOOD)
function App() {
  return (
    <AuthProvider>
      <Navbar />
    </AuthProvider>
  );
}

function Navbar() {
  return <UserMenu />;
}

function UserMenu() {
  return <LogoutButton />;
}

function LogoutButton() {
  const { user, logout } = useAuth(); // Direct access!
  // Can use user and logout here
}
```

**Benefits**:
- No prop drilling
- Easy to access auth data anywhere
- Clean component hierarchy
- Easy to refactor

---

## AuthContext Implementation

### Architecture Diagram

```
┌─────────────────────────────────────────┐
│           AuthProvider                  │
│  ┌───────────────────────────────────┐  │
│  │     State Management              │  │
│  │  - user (object)                  │  │
│  │  - token (string)                 │  │
│  │  - isAuthenticated (boolean)      │  │
│  │  - loading (boolean)              │  │
│  └───────────────────────────────────┘  │
│                                         │
│  ┌───────────────────────────────────┐  │
│  │     Functions                     │  │
│  │  - login(token, userData)         │  │
│  │  - logout()                       │  │
│  │  - updateUser(data)               │  │
│  │  - verifyToken()                  │  │
│  └───────────────────────────────────┘  │
│                                         │
│  ┌───────────────────────────────────┐  │
│  │     localStorage Sync             │  │
│  │  - Persist token                  │  │
│  │  - Persist user data              │  │
│  │  - Restore on page refresh        │  │
│  └───────────────────────────────────┘  │
└─────────────────────────────────────────┘
              │
              ├── Context.Provider (value)
              │
    ┌─────────┴─────────┐
    │                   │
┌───▼─────┐      ┌──────▼────┐
│ useAuth │      │  useAuth  │
│  Hook   │      │   Hook    │
└───┬─────┘      └──────┬────┘
    │                   │
┌───▼──────┐     ┌──────▼─────┐
│ Navbar   │     │ Dashboard  │
└──────────┘     └────────────┘
```

### Core Components

#### 1. createContext()

```jsx
const AuthContext = createContext(null);
```

**Purpose**: Creates a Context object that components can subscribe to.

**Initial Value**: `null` - will be replaced by Provider's value.

#### 2. AuthProvider Component

```jsx
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  // ... functions and logic

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
```

**Responsibilities**:
1. **State Management**: Holds authentication state
2. **Initialization**: Restores state from localStorage on mount
3. **Provide Value**: Exposes state and functions to children
4. **Loading Screen**: Shows loading while initializing

#### 3. useAuth Custom Hook

```jsx
export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
};
```

**Purpose**: Provides a clean API for accessing auth context.

**Error Handling**: Throws error if used outside AuthProvider (prevents bugs).

**Usage**:
```jsx
function MyComponent() {
  const { user, isAuthenticated, login, logout } = useAuth();
  
  return <div>Welcome {user?.name}</div>;
}
```

---

## Axios Interceptor Pattern

### What Are Interceptors?

Axios interceptors are functions that run **before** a request is sent or **after** a response is received. They're like middleware for HTTP requests.

### Request Interceptor Flow

```
Component makes API call
        ↓
api.post('/api/auth/login', data)
        ↓
Request Interceptor Triggered
        ↓
┌──────────────────────────────┐
│ 1. Get token from localStorage│
│ 2. Add to Authorization header│
│ 3. Log request (dev mode)    │
└──────────────────────────────┘
        ↓
Request sent to server
        ↓
Server processes request
        ↓
Response received
        ↓
Response Interceptor Triggered
        ↓
┌──────────────────────────────┐
│ 1. Log response (dev mode)   │
│ 2. Check for 401 (Unauthorized)│
│ 3. Handle errors globally    │
└──────────────────────────────┘
        ↓
Response returned to component
```

### Implementation

#### Request Interceptor

```jsx
api.interceptors.request.use(
  (config) => {
    // Retrieve token from localStorage
    const token = localStorage.getItem('token');

    // If token exists, add it to Authorization header
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);
```

**Key Points**:

1. **Automatic Token Attachment**: No need to manually add token in every API call
2. **Centralized Logic**: Token handling in one place
3. **DRY Principle**: Don't Repeat Yourself

**Before Interceptor** (manual token handling):
```jsx
// ❌ Must add token to every request
const response = await axios.post('/api/events', eventData, {
  headers: {
    Authorization: `Bearer ${localStorage.getItem('token')}`
  }
});
```

**With Interceptor** (automatic):
```jsx
// ✅ Token automatically attached
const response = await api.post('/api/events', eventData);
```

#### Response Interceptor

```jsx
api.interceptors.response.use(
  (response) => {
    // Log successful responses in development
    if (import.meta.env.DEV) {
      console.log('✅ API Response:', response.status, response.config.url);
    }
    return response;
  },
  (error) => {
    // Handle different error scenarios
    if (error.response) {
      const { status } = error.response;

      // Handle 401 Unauthorized - token expired
      if (status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
      }

      // Handle 403 Forbidden - insufficient permissions
      if (status === 403) {
        console.error('Access Denied');
      }
    }

    return Promise.reject(error);
  }
);
```

**Key Features**:

1. **Global Error Handling**: Handle errors in one place
2. **Automatic Logout on 401**: Invalid/expired tokens handled automatically
3. **Development Logging**: Easy debugging with console logs
4. **Consistent Error Format**: All errors processed the same way

---

## Authentication Flow

### Registration Flow

```
User fills registration form
        ↓
Client-side validation
        ↓
Form submitted
        ↓
API call: authAPI.register(userData)
        ↓
Request Interceptor (no token yet)
        ↓
POST /api/auth/register
        ↓
Server creates user & returns token
        ↓
Response Interceptor
        ↓
Component receives response
        ↓
login(token, userData) called
        ↓
┌────────────────────────────────┐
│ AuthContext updated:           │
│ - setToken(token)              │
│ - setUser(userData)            │
│ - setIsAuthenticated(true)     │
│                                │
│ localStorage updated:          │
│ - localStorage.setItem('token')│
│ - localStorage.setItem('user') │
└────────────────────────────────┘
        ↓
Navigate to /dashboard
        ↓
Protected route allows access
```

### Login Flow

```
User enters email & password
        ↓
Form validation
        ↓
API call: authAPI.login(credentials)
        ↓
Request Interceptor (no token yet)
        ↓
POST /api/auth/login
        ↓
Server verifies credentials
        ↓
Server returns token + user data
        ↓
Response Interceptor
        ↓
login(token, userData) called
        ↓
AuthContext & localStorage updated
        ↓
Navigate to /dashboard
```

### Protected Route Access

```
User tries to access /dashboard
        ↓
ProtectedRoute component
        ↓
Check: isAuthenticated?
        ├─ NO  → Redirect to /login
        └─ YES → Render Dashboard
                 ↓
                 Dashboard needs data
                 ↓
                 API call: api.get('/api/events')
                 ↓
                 Request Interceptor
                 ↓
                 ┌──────────────────────────┐
                 │ Token auto-attached:     │
                 │ Authorization: Bearer... │
                 └──────────────────────────┘
                 ↓
                 GET /api/events
                 ↓
                 Server verifies token
                 ↓
                 Server returns data
                 ↓
                 Dashboard renders
```

### Logout Flow

```
User clicks Logout button
        ↓
logout() function called
        ↓
┌────────────────────────────────┐
│ AuthContext cleared:           │
│ - setToken(null)               │
│ - setUser(null)                │
│ - setIsAuthenticated(false)    │
│                                │
│ localStorage cleared:          │
│ - localStorage.removeItem(...) │
└────────────────────────────────┘
        ↓
Navigate to /login
```

---

## State Persistence

### Why Persist State?

Without persistence:
```
User logs in → Refreshes page → Logged out 😞
```

With persistence:
```
User logs in → Refreshes page → Still logged in 😊
```

### Implementation

#### Saving to localStorage

```jsx
const login = (newToken, userData) => {
  // Update React state
  setToken(newToken);
  setUser(userData);
  setIsAuthenticated(true);

  // Persist to localStorage
  localStorage.setItem('token', newToken);
  localStorage.setItem('user', JSON.stringify(userData));
};
```

**Why JSON.stringify?**
- localStorage only stores strings
- Objects must be serialized to JSON

#### Restoring from localStorage

```jsx
useEffect(() => {
  const initializeAuth = () => {
    try {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');

      if (storedToken && storedUser) {
        setToken(storedToken);
        setUser(JSON.parse(storedUser)); // Parse JSON back to object
        setIsAuthenticated(true);
      }
    } catch (error) {
      console.error('Error initializing auth:', error);
      logout(); // Clear corrupted data
    } finally {
      setLoading(false);
    }
  };

  initializeAuth();
}, []); // Run once on mount
```

**Flow**:
1. Component mounts
2. useEffect runs
3. Check localStorage for token/user
4. If found, restore to state
5. Mark loading as complete

---

## Security Considerations

### 1. Token Storage

**Current**: localStorage

**Alternatives**:
| Method | Pros | Cons |
|--------|------|------|
| localStorage | Simple, persistent | Vulnerable to XSS attacks |
| sessionStorage | Cleared on tab close | Lost on refresh, still XSS vulnerable |
| HttpOnly Cookies | Not accessible via JS | Requires server-side changes, CSRF protection needed |
| Memory (state only) | Most secure | Lost on refresh, poor UX |

**Best Practice**: HttpOnly cookies with CSRF tokens (requires backend changes)

### 2. Token Expiration

**Current Implementation**:
- Token expires after 30 days (backend setting)
- No automatic refresh

**Improvement**:
- Implement refresh tokens
- Short-lived access tokens (15 minutes)
- Long-lived refresh tokens (30 days)

### 3. XSS Protection

**Current**:
- React escapes output by default
- No `dangerouslySetInnerHTML` used

**Additional Measures**:
- Content Security Policy (CSP) headers
- Sanitize user input
- Regular security audits

### 4. Token Verification

```jsx
const verifyToken = async (tokenToVerify) => {
  try {
    const response = await authAPI.getMe();
    
    if (response.data.success) {
      setUser(response.data.data);
    }
  } catch (error) {
    // Token invalid, logout user
    logout();
  }
};
```

**Purpose**: Verify stored token is still valid on app initialization.

---

## Benefits of This Architecture

### 1. Separation of Concerns
- **API Layer** (`api.js`): Handles HTTP communication
- **State Layer** (`AuthContext`): Manages authentication state
- **UI Layer** (Components): Renders UI and handles user interactions

### 2. Reusability
```jsx
// Any component can easily access auth
function AnyComponent() {
  const { user, isAuthenticated } = useAuth();
  // Use auth data
}
```

### 3. Testability
```jsx
// Easy to mock in tests
const mockAuthValue = {
  user: { name: 'Test User' },
  isAuthenticated: true,
  login: jest.fn(),
  logout: jest.fn(),
};

<AuthContext.Provider value={mockAuthValue}>
  <ComponentUnderTest />
</AuthContext.Provider>
```

### 4. Maintainability
- All auth logic in one place
- Easy to add features (e.g., remember me, two-factor auth)
- Clear data flow

### 5. Performance
- Context only re-renders consumers when value changes
- Axios interceptor avoids redundant code

---

## Summary

**AuthContext** provides:
- Centralized authentication state
- No prop drilling
- Easy access via `useAuth()` hook
- State persistence across page refreshes

**Axios Interceptor** provides:
- Automatic token attachment to requests
- Global error handling
- Automatic logout on token expiration
- Centralized API configuration

Together, they create a **robust, scalable, and maintainable** authentication system that follows React best practices and modern patterns.
