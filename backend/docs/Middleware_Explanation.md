# Middleware Explanation

## Overview
This document explains the authentication middleware system that protects routes and implements Role-Based Access Control (RBAC) in the Event Management System. The middleware ensures that only authenticated and authorized users can access protected resources.

---

## Table of Contents
1. [Protect Middleware - JWT Authentication](#protect-middleware---jwt-authentication)
2. [Authorize Middleware - Role-Based Access Control](#authorize-middleware---role-based-access-control)
3. [Optional Auth Middleware](#optional-auth-middleware)
4. [Usage Patterns](#usage-patterns)
5. [Security Considerations](#security-considerations)

---

## Protect Middleware - JWT Authentication

### Purpose
The `protect` middleware verifies that a user is authenticated by validating their JWT token. It extracts the token, verifies its authenticity, and attaches the user object to the request.

### Implementation
```javascript
const protect = async (req, res, next) => {
  let token;

  try {
    // Step 1: Extract token from Authorization header
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];
    }

    // Step 2: Check if token exists
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, no token provided',
      });
    }

    // Step 3: Verify token
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'your-secret-key-here'
    );

    // Step 4: Fetch user from database
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, user not found',
      });
    }

    // Step 5: Attach user to request object
    req.user = user;

    // Step 6: Proceed to next middleware/route
    next();
  } catch (error) {
    // Error handling...
  }
};
```

---

### Step-by-Step Breakdown

#### Step 1: Extract Token from Authorization Header

```javascript
if (
  req.headers.authorization &&
  req.headers.authorization.startsWith('Bearer')
) {
  token = req.headers.authorization.split(' ')[1];
}
```

**Authorization Header Format**:
```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Why "Bearer"?**
- Standard authentication scheme defined in OAuth 2.0.
- Indicates that the token itself grants access (bearer of the token has access).
- Alternative schemes: Basic, Digest, etc.

**Extraction Process**:
1. **Check Header Exists**: `req.headers.authorization`
2. **Verify Format**: `.startsWith('Bearer')`
   - Ensures we're dealing with a Bearer token
   - Case-sensitive: "bearer" would NOT match
3. **Split and Extract**: `.split(' ')[1]`
   - Splits string by space character
   - Index [0]: "Bearer"
   - Index [1]: The actual token

**Example**:
```javascript
const authHeader = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY3MGY4ZDNhNCJ9.Kq3vN5_M8zP9xY2a";
const parts = authHeader.split(' '); 
// parts[0] = "Bearer"
// parts[1] = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY3MGY4ZDNhNCJ9.Kq3vN5_M8zP9xY2a"
const token = parts[1];
```

**Why Not Use Other Methods?**
- **Cookies**: Would require additional cookie-parser middleware
- **Request Body**: Non-standard and doesn't work with GET requests
- **Query Parameters**: Tokens would appear in URLs (security risk - logged in server logs)

---

#### Step 2: Token Existence Check

```javascript
if (!token) {
  return res.status(401).json({
    success: false,
    message: 'Not authorized, no token provided',
  });
}
```

**HTTP Status 401 (Unauthorized)**:
- Standard status for authentication failures.
- Signals that authentication is required.

**When This Triggers**:
1. No `Authorization` header present
2. Header doesn't start with "Bearer"
3. Header is malformed (e.g., "Bearer" with no token)

**Client Action**:
- Should redirect to login page or display authentication prompt.

---

#### Step 3: Verify Token with JWT

```javascript
const decoded = jwt.verify(
  token,
  process.env.JWT_SECRET || 'your-secret-key-here'
);
```

**What jwt.verify() Does**:
1. **Decodes** the token (Base64 decode)
2. **Verifies Signature**: 
   - Re-computes the signature using the secret key
   - Compares with the signature in the token
   - If they don't match → token was tampered with
3. **Checks Expiration**:
   - Reads `exp` claim from payload
   - Compares with current time
   - If expired → throws `TokenExpiredError`
4. **Returns Payload**: If all checks pass

**Decoded Object Example**:
```javascript
{
  id: '670f8d3a4b5b2c001f467e89',  // User ID we encoded during login
  iat: 1729876326,                  // Issued At (Unix timestamp)
  exp: 1732468326                   // Expiration (Unix timestamp)
}
```

**Security Aspects**:
- **Secret Key**: Must match the key used during token generation
- **Asymmetric Alternative**: Could use RS256 (public/private key pairs) for better security
- **Throws Errors**: 
  - `JsonWebTokenError`: Invalid signature or malformed token
  - `TokenExpiredError`: Token past expiration date
  - `NotBeforeError`: Token used before its `nbf` (not before) claim

---

#### Step 4: Fetch User from Database

```javascript
const user = await User.findById(decoded.id).select('-password');
```

**Why Fetch from Database?**
- **Fresh Data**: User might have updated their profile, role, etc.
- **Account Status**: User might be deleted/deactivated
- **Authorization Data**: Need current roles/permissions for RBAC

**Why Not Store Everything in Token?**
- **Token Size**: JWTs should be small for performance
- **Stale Data**: If user's role changes, old tokens would have outdated info
- **Revocation**: Can't revoke JWTs, but can check user status in DB

**`.select('-password')`**:
- Excludes password field from result
- `-` prefix means "exclude"
- Adds extra security layer (though password has `select: false` by default)

**User Not Found Scenario**:
```javascript
if (!user) {
  return res.status(401).json({
    success: false,
    message: 'Not authorized, user not found',
  });
}
```
- **When**: User account was deleted after token was issued
- **Status 401**: Token is valid but user no longer exists
- **Alternative Approach**: Could return 403 (Forbidden) instead

---

#### Step 5: Attach User to Request Object

```javascript
req.user = user;
```

**Purpose**:
- Makes authenticated user available to all subsequent middleware and route handlers
- No need to fetch user again in the route handler
- Enables consistent access pattern across the application

**What's in req.user**:
```javascript
{
  _id: '670f8d3a4b5b2c001f467e89',
  name: 'Alice Student',
  email: 'alice@iiit.ac.in',
  role: 'participant',
  contact: '9876543210',
  interests: ['AI', 'Web Development'],
  followedClubs: [],
  createdAt: '2024-10-16T10:30:00.000Z',
  updatedAt: '2024-10-16T10:30:00.000Z'
}
```

**Usage in Route Handler**:
```javascript
router.get('/profile', protect, (req, res) => {
  // req.user is available here!
  res.json({ user: req.user });
});
```

---

#### Step 6: Call next()

```javascript
next();
```

**Express Middleware Pattern**:
- `next()` passes control to the next middleware in the chain
- If not called, request hangs indefinitely
- If called with error `next(error)`, Express jumps to error-handling middleware

**Flow Example**:
```javascript
app.use('/api/events', protect, authorize('organizer'), eventRoutes);
//                      ↓         ↓                     ↓
//                   Step 1    Step 2               Step 3 (route handler)
```

---

### Error Handling in Protect Middleware

```javascript
catch (error) {
  console.error('Protect Middleware Error:', error);

  if (error.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, invalid token',
    });
  }

  if (error.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, token expired',
    });
  }

  res.status(401).json({
    success: false,
    message: 'Not authorized, authentication failed',
    error: process.env.NODE_ENV === 'development' ? error.message : undefined,
  });
}
```

**Error Types**:

1. **JsonWebTokenError**
   - Malformed token
   - Invalid signature (token was tampered with)
   - Wrong secret key used

2. **TokenExpiredError**
   - Token's `exp` claim is in the past
   - User needs to log in again
   - Client should redirect to login

3. **Generic Errors**
   - Database connection issues
   - Unexpected errors
   - Development: Shows error message
   - Production: Hides details (security)

---

## Authorize Middleware - Role-Based Access Control

### Purpose
The `authorize` middleware restricts access based on user roles. It ensures that only users with specific roles can access certain routes.

### Implementation
```javascript
const authorize = (...roles) => {
  return (req, res, next) => {
    try {
      // Check if user exists (set by protect middleware)
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Not authorized, user not authenticated',
        });
      }

      // Check if user's role is in allowed roles
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          message: `Access denied. User role '${req.user.role}' is not authorized to access this resource. Required roles: ${roles.join(', ')}`,
        });
      }

      next();
    } catch (error) {
      console.error('Authorize Middleware Error:', error);

      res.status(500).json({
        success: false,
        message: 'Authorization check failed',
        error: process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  };
};
```

---

### Middleware Factory Pattern

#### What is a Middleware Factory?

```javascript
const authorize = (...roles) => {
  return (req, res, next) => {
    // Actual middleware logic
  };
};
```

**Structure**:
1. **Outer Function**: `authorize(...roles)` - Configuration function
2. **Inner Function**: `(req, res, next) => {...}` - Actual middleware

**Why This Pattern?**
- Allows parameterization of middleware
- Can create multiple middleware instances with different configurations
- Keeps code DRY (Don't Repeat Yourself)

**Usage**:
```javascript
// Creates a middleware that allows only admins
const adminOnly = authorize('admin');

// Creates a middleware that allows admins and organizers
const adminOrOrganizer = authorize('admin', 'organizer');

// Use directly in route
router.delete('/event/:id', protect, authorize('admin', 'organizer'), deleteEvent);
```

---

### Rest Parameters: `...roles`

```javascript
const authorize = (...roles) => { ... }
```

**What It Does**:
- Collects all arguments into an array
- Allows variable number of arguments

**Examples**:
```javascript
authorize('admin')
// roles = ['admin']

authorize('admin', 'organizer')
// roles = ['admin', 'organizer']

authorize('admin', 'organizer', 'participant')
// roles = ['admin', 'organizer', 'participant']
```

**Why Not Fixed Parameters?**
```javascript
// ❌ Inflexible - must always pass 2 roles
const authorize = (role1, role2) => { ... }

// ✅ Flexible - pass any number of roles
const authorize = (...roles) => { ... }
```

---

### Step-by-Step Authorization Logic

#### Step 1: Check User Authentication

```javascript
if (!req.user) {
  return res.status(401).json({
    success: false,
    message: 'Not authorized, user not authenticated',
  });
}
```

**When This Triggers**:
- `authorize` used WITHOUT `protect` middleware
- Programming error in route setup

**Correct Setup**:
```javascript
// ✅ Correct - protect comes first
router.delete('/event/:id', protect, authorize('admin'), deleteEvent);

// ❌ Wrong - authorize without protect
router.delete('/event/:id', authorize('admin'), deleteEvent);
```

**HTTP 401 vs 403**:
- **401 (Unauthorized)**: Authentication missing/failed
- **403 (Forbidden)**: Authenticated but not authorized

---

#### Step 2: Check Role Match

```javascript
if (!roles.includes(req.user.role)) {
  return res.status(403).json({
    success: false,
    message: `Access denied. User role '${req.user.role}' is not authorized to access this resource. Required roles: ${roles.join(', ')}`,
  });
}
```

**`roles.includes(req.user.role)`**:
- Checks if user's role is in the allowed roles array
- Case-sensitive match
- Returns boolean

**Example Scenarios**:

**Scenario 1: Admin Access**
```javascript
// Route: authorize('admin')
req.user.role = 'admin'
roles = ['admin']
roles.includes('admin') // true ✓ - Access granted
```

**Scenario 2: Multi-Role Access**
```javascript
// Route: authorize('admin', 'organizer')
req.user.role = 'organizer'
roles = ['admin', 'organizer']
roles.includes('organizer') // true ✓ - Access granted
```

**Scenario 3: Denied Access**
```javascript
// Route: authorize('admin', 'organizer')
req.user.role = 'participant'
roles = ['admin', 'organizer']
roles.includes('participant') // false ✗ - Access denied
```

**HTTP 403 (Forbidden)**:
- User is authenticated (they have a valid token)
- But they lack the required permissions
- Even with a valid token, they cannot access this resource

**Detailed Error Message**:
```json
{
  "success": false,
  "message": "Access denied. User role 'participant' is not authorized to access this resource. Required roles: admin, organizer"
}
```
- Tells user exactly what went wrong
- Helps during development/debugging
- Production consideration: Could be simplified to just "Access denied"

---

#### Step 3: Grant Access

```javascript
next();
```

- User has required role
- Pass control to next middleware or route handler

---

## Optional Auth Middleware

### Purpose
For routes that behave differently for authenticated vs. non-authenticated users, but don't require authentication.

### Implementation
```javascript
const optionalAuth = async (req, res, next) => {
  let token;

  try {
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];

      if (token) {
        const decoded = jwt.verify(
          token,
          process.env.JWT_SECRET || 'your-secret-key-here'
        );
        const user = await User.findById(decoded.id).select('-password');
        
        if (user) {
          req.user = user;
        }
      }
    }

    // Continue regardless of whether user was found
    next();
  } catch (error) {
    // If token verification fails, just continue without user
    next();
  }
};
```

### Use Case Example

```javascript
router.get('/events', optionalAuth, getEvents);
```

**Route Handler**:
```javascript
const getEvents = async (req, res) => {
  let query = {};
  
  if (req.user) {
    // Authenticated: Show personalized events based on interests
    query = { categories: { $in: req.user.interests } };
  } else {
    // Not authenticated: Show all public events
    query = { isPublic: true };
  }
  
  const events = await Event.find(query);
  res.json({ events });
};
```

**Key Difference from `protect`**:
- `protect`: Fails if no valid token → Returns 401 error
- `optionalAuth`: Continues even if no token → Sets `req.user` if available, otherwise leaves it undefined

---

## Usage Patterns

### Pattern 1: Protected Route (Authentication Required)
```javascript
router.get('/api/auth/me', protect, getMe);
```
- Only authenticated users can access
- No role restrictions

### Pattern 2: Role-Based Protection
```javascript
router.post('/api/events', protect, authorize('admin', 'organizer'), createEvent);
```
- Must be authenticated AND have admin or organizer role
- Participants cannot create events

### Pattern 3: Admin-Only Route
```javascript
router.delete('/api/users/:id', protect, authorize('admin'), deleteUser);
```
- Only admins can delete users
- Other roles get 403 error

### Pattern 4: Multi-Tier Access
```javascript
router.get('/api/events/:id', optionalAuth, getEvent);
router.put('/api/events/:id', protect, authorize('organizer'), updateEvent);
router.delete('/api/events/:id', protect, authorize('admin', 'organizer'), deleteEvent);
```
- **GET**: Anyone can view (optionalAuth provides user context if logged in)
- **PUT**: Only organizers can update
- **DELETE**: Admins and organizers can delete

### Pattern 5: Nested Authorization
```javascript
const checkEventOwnership = async (req, res, next) => {
  const event = await Event.findById(req.params.id);
  
  if (req.user.role === 'admin') {
    return next(); // Admins can edit any event
  }
  
  if (event.organizer.toString() !== req.user._id.toString()) {
    return res.status(403).json({ message: 'Not authorized to edit this event' });
  }
  
  next();
};

router.put('/api/events/:id', 
  protect, 
  authorize('admin', 'organizer'), 
  checkEventOwnership, 
  updateEvent
);
```
- Admins can edit any event
- Organizers can only edit their own events

---

## Security Considerations

### 1. Token Storage (Client-Side)

**Options**:

| Method | Pros | Cons | Recommendation |
|--------|------|------|----------------|
| localStorage | Easy to use, persistent | Vulnerable to XSS | ⚠️ Use with caution |
| sessionStorage | Cleared on tab close | Still vulnerable to XSS | ⚠️ Use with caution |
| HttpOnly Cookies | Not accessible via JS | Requires cookie middleware, CSRF protection | ✅ Best practice |
| Memory (React state) | Safe from XSS | Lost on refresh | ❌ Poor UX |

**Best Practice**:
```javascript
// Server sets HttpOnly cookie
res.cookie('token', token, {
  httpOnly: true,  // Not accessible via JavaScript
  secure: true,    // Only sent over HTTPS
  sameSite: 'strict', // CSRF protection
  maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
});
```

### 2. Token Expiration Strategy

**Current**: 30 days expiration

**Alternatives**:
- **Short-lived Access Token + Refresh Token**:
  - Access token: 15 minutes
  - Refresh token: 30 days
  - More secure but more complex

### 3. HTTPS Requirement

**Production Must-Have**:
```javascript
// Middleware to enforce HTTPS
const requireHTTPS = (req, res, next) => {
  if (!req.secure && process.env.NODE_ENV === 'production') {
    return res.redirect('https://' + req.headers.host + req.url);
  }
  next();
};
```

### 4. Rate Limiting

**Should Be Added**:
```javascript
const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 requests per window
  message: 'Too many authentication attempts, please try again later'
});

router.post('/login', authLimiter, authUser);
```

### 5. Token Revocation

**Current Limitation**: JWTs can't be revoked

**Solutions**:
1. **Token Blacklist**: Store revoked tokens in Redis
2. **Short Expiration**: Tokens expire quickly
3. **Version Field**: Add version to user model, include in token

### 6. CORS Configuration

**Protect Against Cross-Origin Attacks**:
```javascript
const cors = require('cors');

app.use(cors({
  origin: 'https://yourdomain.com',
  credentials: true, // Allow cookies
}));
```

---

## Testing the Middleware

### Test 1: Access Protected Route Without Token
```bash
curl -X GET http://localhost:5000/api/auth/me
```
**Expected**: 401 Unauthorized

### Test 2: Access with Valid Token
```bash
curl -X GET http://localhost:5000/api/auth/me \
  -H "Authorization: Bearer <your-token>"
```
**Expected**: 200 OK with user data

### Test 3: Access with Expired Token
```bash
curl -X GET http://localhost:5000/api/auth/me \
  -H "Authorization: Bearer <expired-token>"
```
**Expected**: 401 with "token expired" message

### Test 4: Access Role-Protected Route
```bash
# As participant
curl -X POST http://localhost:5000/api/events \
  -H "Authorization: Bearer <participant-token>" \
  -H "Content-Type: application/json" \
  -d '{"name": "New Event"}'
```
**Expected**: 403 Forbidden

```bash
# As organizer
curl -X POST http://localhost:5000/api/events \
  -H "Authorization: Bearer <organizer-token>" \
  -H "Content-Type: application/json" \
  -d '{"name": "New Event"}'
```
**Expected**: 201 Created

---

## Summary

The middleware system provides:

1. **protect**: JWT authentication
   - Extracts token from Authorization header
   - Verifies token signature and expiration
   - Fetches user from database
   - Attaches user to request object

2. **authorize**: Role-based access control
   - Middleware factory pattern for flexible role configuration
   - Checks user role against allowed roles
   - Returns detailed error messages

3. **optionalAuth**: Flexible authentication
   - Attaches user if token exists
   - Continues without user if no token
   - Enables personalized vs. public content

**Together, they provide**:
- Stateless authentication
- Fine-grained access control
- Scalable security architecture
- Clean separation of concerns

This RBAC system forms the foundation for securing all routes in the Event Management System.
