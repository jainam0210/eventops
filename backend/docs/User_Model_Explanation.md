# User Model Explanation

## Overview
The `User.js` model is the core entity for user authentication and authorization in the Event Management System. It defines the data structure, validation rules, and security mechanisms for all users in the system.

---

## Schema Design

### 1. **Field Selection and Rationale**

#### **name** (String, Required)
- **Purpose**: Stores the user's full name for display and identification purposes.
- **Why Required**: Essential for personalizing the user experience and identifying users in events, registrations, and communications.
- **Validation**: Uses `trim` to remove leading/trailing whitespace.

#### **email** (String, Required, Unique, Lowercase)
- **Purpose**: Primary identifier for user authentication and communication.
- **Why Unique**: Ensures each user has a distinct account; prevents duplicate registrations.
- **Why Lowercase**: Standardizes email format for case-insensitive matching (john@example.com = JOHN@example.com).
- **Validation**: 
  - Regex pattern: `/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/`
  - Ensures proper email format before saving to database.
- **Index**: Automatically indexed by MongoDB due to `unique: true` for fast lookups during login.

#### **password** (String, Required, select: false)
- **Purpose**: Authenticates the user during login.
- **Why Required**: Core security credential.
- **select: false**: Prevents password from being included in query results by default, adding a security layer.
- **Validation**: Minimum 6 characters (can be increased for stronger security).
- **Security**: Never stored in plain text; always hashed using bcrypt.

#### **role** (String, Enum, Default: 'participant')
- **Purpose**: Implements Role-Based Access Control (RBAC).
- **Valid Values**:
  - `'participant'`: Regular users attending events (students)
  - `'organizer'`: Users who can create and manage events
  - `'admin'`: System administrators with full access
- **Why Enum**: Restricts values to predefined roles, preventing invalid data.
- **Default**: New users are participants unless explicitly assigned another role.

#### **contact** (String, Optional)
- **Purpose**: Stores user's phone number for communication.
- **Validation**: Regex `/^[0-9]{10}$/` ensures exactly 10 digits.
- **Why Optional**: Not all users may want to provide phone numbers.

#### **interests** (Array of Strings, Default: [])
- **Purpose**: Stores user's areas of interest (e.g., "Technology", "Sports", "Music").
- **Use Case**: Enables event recommendations and personalized content.
- **Why Array**: Users can have multiple interests.

#### **followedClubs** (Array of ObjectIds, References 'User')
- **Purpose**: Tracks clubs/organizations that a user follows.
- **Reference**: Points to other User documents (clubs are also users with specific roles).
- **Relationship**: Implements a following mechanism for notifications and event updates.
- **Use Case**: When a club posts an event, all followers can be notified.

### 2. **Timestamps**
```javascript
{ timestamps: true }
```
- Automatically adds `createdAt` and `updatedAt` fields.
- **createdAt**: Records when the account was created.
- **updatedAt**: Tracks the last modification time (auto-updated on save).

---

## Bcrypt Password Hashing

### What is Bcrypt?
Bcrypt is a cryptographic hashing algorithm specifically designed for password security. Unlike simple hashing (MD5, SHA1), bcrypt:
1. **Slow by design**: Intentionally takes time to compute, making brute-force attacks impractical.
2. **Salt generation**: Adds random data to each password before hashing, ensuring identical passwords have different hashes.
3. **Adaptive**: Can increase computational cost as hardware improves (via "rounds").

### Pre-Save Hook Implementation

```javascript
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});
```

### Step-by-Step Breakdown

#### Step 1: Hook Trigger
```javascript
userSchema.pre('save', async function (next) { ... })
```
- **`pre('save')`**: Mongoose middleware that runs **before** a document is saved to the database.
- **Trigger Points**: Executes on `user.save()` or `User.create()` (not on `User.updateOne()` or `User.findByIdAndUpdate()`).
- **`async function`**: Allows use of `await` for asynchronous bcrypt operations.
- **`this`**: Refers to the document being saved (the user object).

#### Step 2: Check if Password was Modified
```javascript
if (!this.isModified('password')) {
  return next();
}
```
- **Why This Check?**: Prevents re-hashing the already-hashed password.
- **Scenario 1 - New User**: `isModified('password')` returns `true` → Password gets hashed.
- **Scenario 2 - Update Email Only**: If user updates their email but not password, `isModified('password')` returns `false` → Hook exits early, preserving the existing hash.
- **Scenario 3 - Password Change**: User updates password → `isModified('password')` returns `true` → New hash is generated.

#### Step 3: Generate Salt
```javascript
const salt = await bcrypt.genSalt(10);
```
- **Salt**: A random string added to the password before hashing.
- **Purpose**: Ensures that two users with the same password have different hashes.
- **`genSalt(10)`**: The number `10` is the "cost factor" or "rounds".
  - Higher number = more secure but slower (2^10 = 1024 iterations).
  - Common values: 10-12 for production.
  - Example: `genSalt(12)` would be 4x slower but more secure than `genSalt(10)`.

**Example Salt Output**:
```
$2a$10$N9qo8uLOickgx2ZMRZoMye
```

#### Step 4: Hash the Password
```javascript
this.password = await bcrypt.hash(this.password, salt);
```
- **Process**: Combines the plain text password with the salt and applies bcrypt's hashing algorithm.
- **Input**: Plain text password (e.g., "MyP@ssw0rd123")
- **Output**: Hashed password (e.g., "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy")
- **Key Point**: The salt is embedded in the hash output (first 29 characters), so we don't need to store it separately.

**Hash Structure**:
```
$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy
 |  |  |                       |
 |  |  |                       +-- Actual hash (31 chars)
 |  |  +-- Salt (22 chars)
 |  +-- Cost factor (10)
 +-- Algorithm identifier ($2a = bcrypt)
```

#### Step 5: Overwrite Plain Text
```javascript
this.password = await bcrypt.hash(this.password, salt);
```
- The plain text password in `this.password` is replaced with the hash.
- **Security**: The plain text never reaches the database.

#### Step 6: Error Handling
```javascript
try {
  // ... hashing logic
  next();
} catch (error) {
  next(error);
}
```
- **Success Path**: Calls `next()` to proceed with saving the document.
- **Error Path**: Passes error to `next(error)`, which Mongoose will catch and handle.

---

## matchPassword Method

### Implementation
```javascript
userSchema.methods.matchPassword = async function (enteredPassword) {
  try {
    return await bcrypt.compare(enteredPassword, this.password);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};
```

### How It Works

#### Step 1: Method Definition
- **`userSchema.methods.matchPassword`**: Creates an instance method available on all User documents.
- **Usage**: `const isMatch = await user.matchPassword('enteredPassword');`

#### Step 2: Bcrypt Compare
```javascript
return await bcrypt.compare(enteredPassword, this.password);
```
- **`bcrypt.compare(plain, hash)`**: Compares a plain text password with a hashed password.
- **Process**:
  1. Extracts the salt from `this.password` (the stored hash).
  2. Hashes `enteredPassword` with the same salt.
  3. Compares the new hash with the stored hash.
  4. Returns `true` if they match, `false` otherwise.

#### Step 3: Return Boolean
- **True**: Password is correct → User can be authenticated.
- **False**: Password is incorrect → Deny login.

### Security Benefits
1. **No Plain Text Comparison**: Never compares passwords in plain text.
2. **Timing-Safe**: Bcrypt's compare function is designed to take constant time, preventing timing attacks.
3. **Encapsulation**: Password verification logic is centralized in the model.

---

## Additional Method: getPublicProfile

```javascript
userSchema.methods.getPublicProfile = function () {
  const userObject = this.toObject();
  delete userObject.password;
  return userObject;
};
```

### Purpose
Returns user data without sensitive information (password).

### Usage
```javascript
const publicProfile = user.getPublicProfile();
res.json({ user: publicProfile });
```

---

## Security Best Practices Implemented

1. **Password Hashing**: Never stores plain text passwords.
2. **Salt per Password**: Each password has a unique salt.
3. **select: false**: Prevents accidental password exposure in queries.
4. **Strong Validation**: Email format, password length, phone number validation.
5. **Unique Constraints**: Prevents duplicate accounts.
6. **Enum Restrictions**: Limits roles to valid values only.

---

## Example Usage

### Creating a User
```javascript
const user = await User.create({
  name: 'John Doe',
  email: 'john@iiit.ac.in',
  password: 'MySecurePassword123', // Will be hashed automatically
  role: 'participant',
  contact: '9876543210',
  interests: ['Technology', 'Sports']
});
// user.password is now hashed
```

### Verifying Password During Login
```javascript
const user = await User.findOne({ email: 'john@iiit.ac.in' }).select('+password');
const isMatch = await user.matchPassword('MySecurePassword123');
if (isMatch) {
  // Login successful
}
```

---

## Summary

The User model provides a robust, secure foundation for the Event Management System by:
- Defining clear user attributes with proper validation
- Implementing industry-standard password security with bcrypt
- Supporting role-based access control
- Enabling social features (following clubs, interests)
- Automatically managing timestamps for audit trails

This design ensures data integrity, security, and scalability for the application.
