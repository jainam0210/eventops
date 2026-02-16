# Authentication Flow Explanation

## Overview
This document explains the authentication flow for the Event Management System, covering user registration and login processes. Special attention is given to the IIIT email validation requirement for student participants.

---

## Table of Contents
1. [Register User Flow](#register-user-flow)
2. [IIIT Email Validation](#iiit-email-validation)
3. [Login/Authentication Flow](#loginauthentication-flow)
4. [JWT Token Generation](#jwt-token-generation)
5. [Error Handling Strategy](#error-handling-strategy)

---

## Register User Flow

### Endpoint
```
POST /api/auth/register
```

### Request Body
```json
{
  "name": "John Doe",
  "email": "john.doe@iiit.ac.in",
  "password": "SecurePass123",
  "role": "participant",
  "contact": "9876543210",
  "interests": ["Technology", "Sports"]
}
```

### Flow Diagram
```
Client Request
    ↓
Validate Required Fields (name, email, password)
    ↓
IIIT Email Check (for participants)
    ↓
Check if User Already Exists
    ↓
Validate Role
    ↓
Create User Object
    ↓
Save to Database (triggers bcrypt hashing)
    ↓
Generate JWT Token
    ↓
Return Success Response with User Data + Token
```

### Step-by-Step Implementation

#### Step 1: Extract Request Data
```javascript
const { name, email, password, role, contact, interests } = req.body;
```
- Destructures incoming data from request body.
- Uses ES6 destructuring for cleaner code.

#### Step 2: Validate Required Fields
```javascript
if (!name || !email || !password) {
  return res.status(400).json({
    success: false,
    message: 'Please provide name, email, and password',
  });
}
```
- **HTTP 400 (Bad Request)**: Client sent incomplete data.
- **Early Return**: Stops execution if validation fails.
- **Why**: Prevents database operations with incomplete data.

#### Step 3: IIIT Email Validation (Critical!)
```javascript
if (role === 'participant' || !role) {
  const emailPattern = /@iiit\.ac\.in$/i;
  if (!emailPattern.test(email)) {
    return res.status(400).json({
      success: false,
      message: 'Participants must register with an @iiit.ac.in email address',
    });
  }
}
```

**Detailed Explanation** (see [IIIT Email Validation](#iiit-email-validation) section below)

#### Step 4: Check for Existing User
```javascript
const userExists = await User.findOne({ email });
if (userExists) {
  return res.status(400).json({
    success: false,
    message: 'User with this email already exists',
  });
}
```
- **Purpose**: Prevents duplicate accounts.
- **MongoDB Query**: `findOne({ email })` searches for matching email.
- **Efficiency**: Email field is indexed (due to `unique: true`), making this query fast.
- **Why Async/Await**: Database operations are asynchronous.

#### Step 5: Validate Role
```javascript
const validRoles = ['admin', 'organizer', 'participant'];
if (role && !validRoles.includes(role)) {
  return res.status(400).json({
    success: false,
    message: 'Invalid role. Must be admin, organizer, or participant',
  });
}
```
- **Redundant Safety**: Schema already validates roles via enum, but this provides clearer error messages.
- **Optional Role**: If no role provided, defaults to 'participant' in next step.

#### Step 6: Build User Object
```javascript
const userData = {
  name,
  email,
  password,
  role: role || 'participant',
};

if (contact) userData.contact = contact;
if (interests && Array.isArray(interests)) userData.interests = interests;
```
- **Conditional Fields**: Only adds optional fields if provided.
- **Array Validation**: Ensures interests is an array before adding.
- **Default Role**: Sets 'participant' if no role specified.

#### Step 7: Create User
```javascript
const user = await User.create(userData);
```
- **Mongoose Method**: `create()` is shorthand for `new User(data).save()`.
- **Triggers**: This calls the `pre('save')` hook which hashes the password.
- **Database Insertion**: User document is inserted into MongoDB.
- **Returns**: Complete user document with `_id` and timestamps.

#### Step 8: Generate JWT Token
```javascript
const token = generateToken(user._id);
```
- See [JWT Token Generation](#jwt-token-generation) section for details.

#### Step 9: Success Response
```javascript
res.status(201).json({
  success: true,
  message: 'User registered successfully',
  data: {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    contact: user.contact,
    interests: user.interests,
    followedClubs: user.followedClubs,
    createdAt: user.createdAt,
  },
  token,
});
```
- **HTTP 201 (Created)**: Indicates successful resource creation.
- **Data Exclusion**: Password is NOT included (already excluded by model's `select: false`).
- **Token**: Sent to client for immediate authentication without requiring login.

---

## IIIT Email Validation

### The Requirement
**Participants (students) MUST register with an email ending in `@iiit.ac.in`.**

### Implementation
```javascript
if (role === 'participant' || !role) {
  const emailPattern = /@iiit\.ac\.in$/i;
  if (!emailPattern.test(email)) {
    return res.status(400).json({
      success: false,
      message: 'Participants must register with an @iiit.ac.in email address',
    });
  }
}
```

### Regex Breakdown: `/@iiit\.ac\.in$/i`

#### Component Analysis

| Component | Meaning | Purpose |
|-----------|---------|---------|
| `/` | Start delimiter | Marks beginning of regex pattern |
| `@` | Literal @ symbol | Matches the @ character in email |
| `iiit` | Literal text | Matches "iiit" exactly |
| `\.` | Escaped dot | Matches a literal period (`.` alone would match any character) |
| `ac` | Literal text | Matches "ac" exactly |
| `\.` | Escaped dot | Matches literal period before domain extension |
| `in` | Literal text | Matches "in" (India country code) |
| `$` | End anchor | Ensures pattern matches at END of string |
| `/` | End delimiter | Marks end of regex pattern |
| `i` | Flag | Case-insensitive matching |

#### Why Each Part Matters

**1. The `@` Symbol**
```javascript
/@iiit\.ac\.in$/i
```
- Ensures we're matching the domain part of an email, not just any text containing "iiit.ac.in".
- Example: `notanemail-iiit.ac.in` would NOT match (missing @).

**2. Escaped Dots `\.`**
```javascript
/@iiit\.ac\.in$/i  // Correct
/@iiit.ac.in$/i    // Wrong!
```
- Without escaping, `.` is a wildcard that matches ANY character.
- `/@iiit.ac.in$/i` would incorrectly match:
  - `@iiitXacYin` (X and Y can be any characters)
  - `@iiit5ac2in`
- With escaping `\.`, only literal dots match.

**3. End Anchor `$`**
```javascript
/@iiit\.ac\.in$/i  // Correct
/@iiit\.ac\.in/i   // Wrong!
```
- Without `$`, pattern could match anywhere in string:
  - `user@iiit.ac.in.fake.com` would PASS (security risk!)
- With `$`, pattern MUST be at the end:
  - `user@iiit.ac.in` ✓ PASS
  - `user@iiit.ac.in.fake.com` ✗ FAIL

**4. Case-Insensitive Flag `i`**
```javascript
/@iiit\.ac\.in$/i  // With flag
/@iiit\.ac\.in$/   // Without flag
```
- With `i` flag, matches:
  - `user@IIIT.AC.IN` ✓
  - `user@iiit.ac.in` ✓
  - `user@IiIt.Ac.In` ✓
- Without flag, only exact case matches.

### Test Cases

#### Valid IIIT Emails ✓
```javascript
'student@iiit.ac.in'         // Standard format
'first.last@iiit.ac.in'      // Dot in local part
'STUDENT@IIIT.AC.IN'         // Uppercase (i flag)
'john_doe123@iiit.ac.in'     // Underscore and numbers
```

#### Invalid IIIT Emails ✗
```javascript
'student@iiit.ac.com'        // Wrong domain (.com instead of .in)
'student@iiit.in'            // Missing .ac subdomain
'student@iit.ac.in'          // Wrong institution
'student@iiit.ac.in.fake'    // Extra domain ($ anchor prevents this)
'student@gmail.com'          // Different domain entirely
```

### Why This Validation?
1. **Access Control**: Ensures only IIIT students can register as participants.
2. **Data Integrity**: Verifies institutional affiliation.
3. **Communication**: Guarantees valid institutional email for notifications.
4. **Security**: Prevents unauthorized participant registrations.

### Condition Logic
```javascript
if (role === 'participant' || !role) { ... }
```
- **`role === 'participant'`**: Explicitly set as participant.
- **`!role`**: No role provided (defaults to participant).
- **Exemption**: Admins and organizers are NOT checked (they might use personal/organizational emails).

---

## Login/Authentication Flow

### Endpoint
```
POST /api/auth/login
```

### Request Body
```json
{
  "email": "john.doe@iiit.ac.in",
  "password": "SecurePass123"
}
```

### Flow Diagram
```
Client Request
    ↓
Validate Email & Password Provided
    ↓
Find User by Email (including password field)
    ↓
Check if User Exists
    ↓
Compare Entered Password with Hashed Password
    ↓
Check Password Match
    ↓
Generate JWT Token
    ↓
Return Success Response with User Data + Token
```

### Step-by-Step Implementation

#### Step 1: Extract Credentials
```javascript
const { email, password } = req.body;
```

#### Step 2: Validate Input
```javascript
if (!email || !password) {
  return res.status(400).json({
    success: false,
    message: 'Please provide email and password',
  });
}
```
- **HTTP 400**: Missing required fields.

#### Step 3: Find User (with Password)
```javascript
const user = await User.findOne({ email }).select('+password');
```
- **`.select('+password')`**: Overrides `select: false` in schema.
  - By default, password is excluded from queries.
  - We need it here to verify login credentials.
- **Why Not Include Password by Default?**: 
  - Prevents accidental exposure in other routes.
  - Login is the ONLY place we need the hashed password.

#### Step 4: Check User Existence
```javascript
if (!user) {
  return res.status(401).json({
    success: false,
    message: 'Invalid email or password',
  });
}
```
- **HTTP 401 (Unauthorized)**: Authentication failed.
- **Generic Message**: "Invalid email or password" instead of "User not found".
  - **Security**: Doesn't reveal whether email exists in system.
  - **Prevents**: Account enumeration attacks.

#### Step 5: Verify Password
```javascript
const isPasswordMatch = await user.matchPassword(password);
```
- **Method Call**: Uses instance method from User model.
- **Process**: 
  1. Extracts salt from stored hash.
  2. Hashes entered password with same salt.
  3. Compares hashes.
- **Returns**: Boolean (true/false).

#### Step 6: Check Match Result
```javascript
if (!isPasswordMatch) {
  return res.status(401).json({
    success: false,
    message: 'Invalid email or password',
  });
}
```
- **Same Message**: Doesn't reveal that email was correct but password was wrong.

#### Step 7: Generate Token & Respond
```javascript
const token = generateToken(user._id);

res.status(200).json({
  success: true,
  message: 'Login successful',
  data: { /* user data without password */ },
  token,
});
```
- **HTTP 200 (OK)**: Successful authentication.
- **Token**: Client stores this for subsequent authenticated requests.

---

## JWT Token Generation

### Implementation
```javascript
const generateToken = (id) => {
  return jwt.sign(
    { id },                                           // Payload
    process.env.JWT_SECRET || 'your-secret-key-here', // Secret key
    { expiresIn: '30d' }                              // Options
  );
};
```

### Components

#### 1. Payload
```javascript
{ id }
```
- **Contains**: User's MongoDB `_id`.
- **Minimal Data**: Only include non-sensitive, essential data.
- **Why Just ID?**: 
  - Keeps token small.
  - User data can be fetched later using this ID.
  - If user data changes (email, role), token doesn't become stale.

#### 2. Secret Key
```javascript
process.env.JWT_SECRET || 'your-secret-key-here'
```
- **Production**: Should use `process.env.JWT_SECRET` from environment variables.
- **Security**: Keep this secret! Anyone with the secret can forge tokens.
- **Fallback**: Default value only for development/testing.

#### 3. Expiration
```javascript
{ expiresIn: '30d' }
```
- **Duration**: Token valid for 30 days.
- **After Expiry**: User must log in again.
- **Trade-off**: 
  - Longer = better UX (less frequent logins)
  - Shorter = more secure (compromised tokens expire faster)

### Example Token
```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY3MGY4ZDNhNGI1YjJjMDAxZjQ2N2U4OSIsImlhdCI6MTcyOTg3NjMyNiwiZXhwIjoxNzMyNDY4MzI2fQ.Kq3vN5_M8zP9xY2aB7cD6eF1gH4iJ5kL6mN7oP8qR9s
```

**Structure** (3 parts separated by `.`):
1. **Header**: Algorithm and token type (Base64 encoded)
2. **Payload**: User ID and timestamps (Base64 encoded)
3. **Signature**: Cryptographic signature to verify authenticity

---

## Error Handling Strategy

### Comprehensive Try-Catch Blocks
Both `registerUser` and `authUser` use try-catch for:
1. Database errors
2. Validation errors
3. Unexpected errors

### Duplicate Key Error
```javascript
if (error.code === 11000) {
  return res.status(400).json({
    success: false,
    message: 'User with this email already exists',
  });
}
```
- **MongoDB Error Code 11000**: Duplicate key (unique constraint violation).
- **Scenario**: Another user registered with same email between our check and insertion.

### Validation Errors
```javascript
if (error.name === 'ValidationError') {
  const messages = Object.values(error.errors).map((err) => err.message);
  return res.status(400).json({
    success: false,
    message: messages.join(', '),
  });
}
```
- **Mongoose Validation**: Collects all validation error messages.
- **Example**: "Email is required, Password must be at least 6 characters"

### Generic Errors
```javascript
res.status(500).json({
  success: false,
  message: 'Server error during registration',
  error: process.env.NODE_ENV === 'development' ? error.message : undefined,
});
```
- **HTTP 500**: Server-side error.
- **Development Mode**: Includes error details for debugging.
- **Production Mode**: Hides error details (security best practice).

---

## Security Considerations

### 1. Password Never Transmitted in Response
- Registration and login responses exclude password field.
- Even if accidentally queried, `select: false` prevents exposure.

### 2. Generic Error Messages
- "Invalid email or password" instead of specific errors.
- Prevents account enumeration.

### 3. HTTPS Requirement (Production)
- JWT tokens should only be transmitted over HTTPS.
- Prevents token interception.

### 4. Token Storage (Client-Side)
- Recommended: HttpOnly cookies (not accessible via JavaScript).
- Alternative: localStorage (vulnerable to XSS attacks).

### 5. Rate Limiting (Should Be Added)
- Limit login attempts to prevent brute-force attacks.
- Example: Max 5 failed attempts per 15 minutes per IP.

---

## Usage Examples

### Register a Participant
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Alice Student",
    "email": "alice@iiit.ac.in",
    "password": "SecurePass123",
    "role": "participant",
    "contact": "9876543210",
    "interests": ["AI", "Web Development"]
  }'
```

**Success Response**:
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "_id": "670f8d3a4b5b2c001f467e89",
    "name": "Alice Student",
    "email": "alice@iiit.ac.in",
    "role": "participant",
    "contact": "9876543210",
    "interests": ["AI", "Web Development"],
    "followedClubs": [],
    "createdAt": "2024-10-16T10:30:00.000Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### Login
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "alice@iiit.ac.in",
    "password": "SecurePass123"
  }'
```

**Success Response**:
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "_id": "670f8d3a4b5b2c001f467e89",
    "name": "Alice Student",
    "email": "alice@iiit.ac.in",
    "role": "participant",
    ...
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

---

## Summary

The authentication flow implements:
1. **Secure Registration**: With IIIT email validation for participants
2. **Password Security**: Bcrypt hashing via pre-save hooks
3. **JWT Authentication**: Stateless token-based auth
4. **Comprehensive Error Handling**: User-friendly messages with security in mind
5. **Role-Based Setup**: Foundation for RBAC in subsequent middleware

This provides a production-ready authentication system with industry-standard security practices.
