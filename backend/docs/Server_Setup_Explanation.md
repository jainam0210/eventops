# Server Setup Explanation

## Overview
This document explains the role and functionality of `server.js` as the main entry point for the Event Management System backend. It covers Express initialization, middleware configuration, database connection, and route mounting.

---

## Table of Contents
1. [The Role of server.js](#the-role-of-serverjs)
2. [Dependency Imports and Configuration](#dependency-imports-and-configuration)
3. [Middleware Functions](#middleware-functions)
4. [Database Connection](#database-connection)
5. [Route Mounting](#route-mounting)
6. [Error Handling](#error-handling)
7. [Server Startup](#server-startup)
8. [Graceful Shutdown](#graceful-shutdown)

---

## The Role of server.js

### What is an Entry Point?

**server.js** is the **main entry point** of the Node.js/Express application. It's the first file that executes when you run:
```bash
npm start
# or
npm run dev
```

### Responsibilities of server.js

1. **Initialize Express Application**: Creates the Express app instance
2. **Configure Middleware**: Sets up request processing pipeline
3. **Connect to Database**: Establishes MongoDB connection
4. **Mount Routes**: Maps URL paths to route handlers
5. **Start HTTP Server**: Listens for incoming requests
6. **Error Handling**: Catches and processes errors
7. **Graceful Shutdown**: Cleanly closes connections on exit

### Why Not index.js?

While `index.js` is a common convention, `server.js` is more descriptive for a backend API server. The name clearly indicates it's the server initialization file.

**package.json Configuration**:
```json
{
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js"
  }
}
```

---

## Dependency Imports and Configuration

### Required Packages

```javascript
const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');
```

#### 1. **express**
- Web application framework for Node.js
- Simplifies HTTP server creation and routing
- Provides middleware system for request processing

#### 2. **mongoose**
- MongoDB Object Data Modeling (ODM) library
- Provides schema-based solution for modeling data
- Handles validation, casting, and business logic

#### 3. **dotenv**
- Loads environment variables from `.env` file
- Keeps sensitive data (DB credentials, API keys) out of code
- Different configs for development/production

#### 4. **cors**
- Cross-Origin Resource Sharing middleware
- Allows frontend (running on different port/domain) to access API
- Essential for MERN stack development

### Environment Configuration

```javascript
dotenv.config();
```

**What This Does**:
1. Reads `.env` file in project root
2. Parses key-value pairs
3. Adds them to `process.env` object

**Example .env File**:
```env
MONGO_URI=mongodb://localhost:27017/event-management
PORT=5000
NODE_ENV=development
JWT_SECRET=your-secret-key-here
```

**Access in Code**:
```javascript
const port = process.env.PORT;        // "5000"
const dbUri = process.env.MONGO_URI;  // "mongodb://localhost:27017/event-management"
```

---

## Middleware Functions

### What is Middleware?

Middleware functions are functions that have access to:
- **Request object** (`req`)
- **Response object** (`res`)
- **Next function** (`next`)

They execute in sequence and can:
1. Execute code
2. Modify req/res objects
3. End request-response cycle
4. Call next middleware in stack

### Middleware Flow

```
Client Request
    ↓
CORS Middleware
    ↓
JSON Body Parser
    ↓
URL-encoded Parser
    ↓
Route Handler
    ↓
Error Handler
    ↓
Client Response
```

---

### 1. CORS Middleware

```javascript
app.use(cors());
```

#### Problem Without CORS

**Scenario**: 
- Frontend: `http://localhost:3000` (React)
- Backend: `http://localhost:5000` (Express)

When frontend makes API request:
```javascript
fetch('http://localhost:5000/api/auth/login', {
  method: 'POST',
  body: JSON.stringify({ email, password })
})
```

**Browser blocks it** with error:
```
Access to fetch at 'http://localhost:5000/api/auth/login' from origin 
'http://localhost:3000' has been blocked by CORS policy
```

#### How CORS Middleware Solves This

**Behind the Scenes**:
1. Browser sends **preflight request** (OPTIONS method)
2. CORS middleware adds response headers:
   ```
   Access-Control-Allow-Origin: *
   Access-Control-Allow-Methods: GET, POST, PUT, DELETE
   Access-Control-Allow-Headers: Content-Type, Authorization
   ```
3. Browser sees headers and allows actual request

#### CORS Configuration Options

**Basic (Allow All)**:
```javascript
app.use(cors()); // Allows all origins
```

**Production (Specific Origins)**:
```javascript
app.use(cors({
  origin: 'https://yourdomain.com',  // Only allow this origin
  credentials: true,                  // Allow cookies
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
```

**Multiple Origins**:
```javascript
app.use(cors({
  origin: ['https://yourdomain.com', 'https://admin.yourdomain.com'],
  credentials: true
}));
```

#### Why It's First

CORS must run **before** other middleware because browsers send preflight requests that need immediate response.

---

### 2. JSON Body Parser Middleware

```javascript
app.use(express.json());
```

#### What It Does

Parses incoming requests with **JSON payloads** and populates `req.body`.

#### Example

**Client Request**:
```javascript
fetch('http://localhost:5000/api/auth/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: 'John Doe',
    email: 'john@iiit.ac.in',
    password: 'password123'
  })
})
```

**Without Middleware**:
```javascript
app.post('/api/auth/register', (req, res) => {
  console.log(req.body); // undefined ❌
});
```

**With Middleware**:
```javascript
app.post('/api/auth/register', (req, res) => {
  console.log(req.body); 
  // { name: 'John Doe', email: 'john@iiit.ac.in', password: 'password123' } ✅
  
  const { name, email, password } = req.body; // Can destructure
});
```

#### How It Works

1. Checks `Content-Type` header for `application/json`
2. Reads request body stream
3. Parses JSON string to JavaScript object
4. Attaches result to `req.body`
5. Calls `next()` to proceed

#### Size Limit

Default limit: **100kb**

**Custom Limit**:
```javascript
app.use(express.json({ limit: '10mb' })); // For larger payloads
```

---

### 3. URL-encoded Body Parser

```javascript
app.use(express.urlencoded({ extended: true }));
```

#### What It Does

Parses incoming requests with **URL-encoded payloads** (traditional HTML forms).

#### Example Use Case

**HTML Form**:
```html
<form action="/api/auth/login" method="POST">
  <input name="email" value="john@iiit.ac.in">
  <input name="password" value="password123">
  <button type="submit">Login</button>
</form>
```

**Request Body** (URL-encoded format):
```
email=john%40iiit.ac.in&password=password123
```

**With Middleware**:
```javascript
app.post('/api/auth/login', (req, res) => {
  console.log(req.body);
  // { email: 'john@iiit.ac.in', password: 'password123' } ✅
});
```

#### Extended Option

**`extended: true`**:
- Uses `qs` library (query-string)
- Allows rich objects and arrays
- Example: `user[name]=John&user[email]=john@example.com`
  - Result: `{ user: { name: 'John', email: 'john@example.com' } }`

**`extended: false`**:
- Uses `querystring` library
- Only supports simple key-value pairs
- Example: `user[name]=John` → `{ 'user[name]': 'John' }`

---

## Database Connection

### Implementation

```javascript
const connectDB = async () => {
  try {
    if (!process.env.MONGO_URI) {
      console.error('❌ ERROR: MONGO_URI is not defined');
      process.exit(1);
    }

    const conn = await mongoose.connect(process.env.MONGO_URI);

    console.log('✅ MongoDB Connected:', conn.connection.host);
    console.log(`📊 Database: ${conn.connection.name}`);
  } catch (error) {
    console.error('❌ MongoDB Connection Error:', error.message);
    process.exit(1);
  }
};

connectDB();
```

### Step-by-Step Breakdown

#### Step 1: Environment Variable Check

```javascript
if (!process.env.MONGO_URI) {
  console.error('❌ ERROR: MONGO_URI is not defined');
  process.exit(1);
}
```

**Why This Check?**
- Prevents cryptic errors later
- Fails fast with clear message
- `process.exit(1)`: Exits with error code (1 = failure)

#### Step 2: Async Connection

```javascript
const conn = await mongoose.connect(process.env.MONGO_URI);
```

**Why Async/Await?**
- Database connection takes time (network operation)
- `await` pauses execution until connection completes
- Returns connection object on success
- Throws error on failure (caught by try-catch)

**Connection Object**:
```javascript
{
  connection: {
    host: 'localhost:27017',
    name: 'event-management',
    readyState: 1  // 1 = connected
  }
}
```

#### Step 3: Success Logging

```javascript
console.log('✅ MongoDB Connected:', conn.connection.host);
console.log(`📊 Database: ${conn.connection.name}`);
```

**Output Example**:
```
✅ MongoDB Connected: localhost:27017
📊 Database: event-management
```

#### Step 4: Error Handling

```javascript
catch (error) {
  console.error('❌ MongoDB Connection Error:', error.message);
  process.exit(1);
}
```

**Common Errors**:

1. **Network Error**:
   ```
   MongoNetworkError: failed to connect to server [localhost:27017]
   ```
   - Solution: Start MongoDB service

2. **Authentication Failed**:
   ```
   MongoError: Authentication failed
   ```
   - Solution: Check username/password in MONGO_URI

3. **Database Access Denied**:
   ```
   MongoError: not authorized on event-management
   ```
   - Solution: Grant user permissions

### Mongoose Connection Options

**Basic**:
```javascript
mongoose.connect(process.env.MONGO_URI);
```

**With Options** (older Mongoose versions):
```javascript
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,      // Use new connection string parser
  useUnifiedTopology: true,   // Use new server discovery engine
});
```

**Note**: Mongoose 6+ doesn't require these options (deprecated).

---

## Route Mounting

### What is Route Mounting?

Route mounting is the process of connecting URL paths to route handler modules.

### Implementation

```javascript
const authRoutes = require('./routes/auth');

app.use('/api/auth', authRoutes);
```

### How It Works

#### Step 1: Import Route Module

```javascript
const authRoutes = require('./routes/auth');
```

**What's in routes/auth.js**:
```javascript
const router = express.Router();

router.post('/register', registerUser);
router.post('/login', authUser);
router.get('/me', protect, getMe);

module.exports = router;
```

#### Step 2: Mount Routes

```javascript
app.use('/api/auth', authRoutes);
```

**`app.use(path, router)`**:
- **path**: Base URL prefix
- **router**: Router instance with defined routes

#### Step 3: URL Construction

**How URLs are Built**:

```
Base Path + Route Path = Full URL
```

| Base Path | Route Path | Full URL |
|-----------|------------|----------|
| `/api/auth` | `/register` | `POST /api/auth/register` |
| `/api/auth` | `/login` | `POST /api/auth/login` |
| `/api/auth` | `/me` | `GET /api/auth/me` |

### Complete Request Flow

```
Client: POST http://localhost:5000/api/auth/register

    ↓ [1] Request hits Express server

app.use(cors())
    ↓ [2] CORS headers added

app.use(express.json())
    ↓ [3] Request body parsed to JSON

app.use('/api/auth', authRoutes)
    ↓ [4] URL matches /api/auth, routes to authRoutes

authRoutes: router.post('/register', registerUser)
    ↓ [5] Path matches /register, calls registerUser controller

registerUser(req, res)
    ↓ [6] Controller processes request

res.status(201).json({ success: true, data: user, token })
    ↓ [7] Response sent to client
```

### Example with Multiple Route Modules

```javascript
// Import route modules
const authRoutes = require('./routes/auth');
const eventRoutes = require('./routes/events');
const userRoutes = require('./routes/users');

// Mount routes
app.use('/api/auth', authRoutes);      // /api/auth/*
app.use('/api/events', eventRoutes);   // /api/events/*
app.use('/api/users', userRoutes);     // /api/users/*
```

**Result**:
```
POST   /api/auth/register
POST   /api/auth/login
GET    /api/auth/me

GET    /api/events
POST   /api/events
GET    /api/events/:id
PUT    /api/events/:id
DELETE /api/events/:id

GET    /api/users
GET    /api/users/:id
PUT    /api/users/:id
DELETE /api/users/:id
```

### Route Order Matters

```javascript
// ❌ Wrong - Specific route after wildcard
app.use('*', notFoundHandler);
app.use('/api/auth', authRoutes);  // Never reached!

// ✅ Correct - Specific routes first
app.use('/api/auth', authRoutes);
app.use('*', notFoundHandler);
```

### Benefits of Route Mounting

1. **Organization**: Keeps route definitions modular
2. **Separation of Concerns**: Controllers separate from server config
3. **Reusability**: Route modules can be imported elsewhere
4. **Maintainability**: Easy to find and update routes
5. **Scalability**: Add new route modules without cluttering server.js

---

## Error Handling

### 404 Handler

```javascript
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});
```

**Wildcard Route** (`*`):
- Matches any route not previously matched
- Must come **after** all other routes

**Example**:
```
GET /api/invalid/endpoint

Response:
{
  "success": false,
  "message": "Route /api/invalid/endpoint not found"
}
```

### Global Error Handler

```javascript
app.use((err, req, res, next) => {
  console.error('Error:', err.stack);

  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
});
```

#### Error Middleware Signature

**4 Parameters**: `(err, req, res, next)`
- Express recognizes this as error-handling middleware
- Only called when error occurs

#### How Errors Reach This Handler

**Method 1: Throw Error in Route**
```javascript
app.get('/test', (req, res) => {
  throw new Error('Something went wrong!');
  // Automatically caught and sent to error handler
});
```

**Method 2: Pass to next()**
```javascript
app.get('/test', async (req, res, next) => {
  try {
    await someAsyncOperation();
  } catch (error) {
    next(error); // Pass error to error handler
  }
});
```

**Method 3: Express Async Errors**
```javascript
// Install: npm install express-async-errors
require('express-async-errors');

app.get('/test', async (req, res) => {
  await someAsyncOperation(); // Errors auto-caught
});
```

---

## Server Startup

```javascript
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log('================================================');
  console.log(`🚀 Server running in ${process.env.NODE_ENV || 'development'} mode`);
  console.log(`📡 Server listening on port ${PORT}`);
  console.log(`🔗 API Base URL: http://localhost:${PORT}`);
  console.log(`🔐 Auth Endpoints: http://localhost:${PORT}/api/auth`);
  console.log('================================================');
});
```

### app.listen()

**Syntax**: `app.listen(port, callback)`

**What It Does**:
1. Starts HTTP server
2. Binds to specified port
3. Begins listening for connections
4. Executes callback once ready

**Port Selection**:
```javascript
const PORT = process.env.PORT || 5000;
```
- Tries `process.env.PORT` first (from .env file)
- Falls back to `5000` if not defined
- Allows flexibility for different environments

---

## Graceful Shutdown

```javascript
process.on('SIGINT', async () => {
  console.log('\n⚠️  SIGINT signal received: closing HTTP server');
  
  try {
    await mongoose.connection.close();
    console.log('✅ MongoDB connection closed');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error during shutdown:', err);
    process.exit(1);
  }
});
```

### What is Graceful Shutdown?

Properly closing connections and cleaning up resources before process exits.

### Signal Handlers

#### SIGINT
- Signal sent when user presses `Ctrl+C`
- Common in development (stopping nodemon)

#### SIGTERM
- Signal sent by hosting platforms (Heroku, Docker)
- Used for graceful shutdown in production

### Why Close MongoDB Connection?

**Without Closing**:
```javascript
process.exit(0); // Immediate exit
// MongoDB connection remains open (connection leak)
```

**With Closing**:
```javascript
await mongoose.connection.close();
process.exit(0);
// Connection properly closed, no leaks
```

**Benefits**:
1. Prevents connection leaks
2. Allows in-flight operations to complete
3. Maintains database integrity
4. Proper resource cleanup

---

## Complete Startup Sequence

### 1. Module Loading
```
Require dependencies (express, mongoose, dotenv, cors)
    ↓
Load environment variables (dotenv.config())
    ↓
Initialize Express app
```

### 2. Middleware Setup
```
Register CORS middleware
    ↓
Register JSON parser
    ↓
Register URL-encoded parser
```

### 3. Database Connection
```
Check MONGO_URI exists
    ↓
Connect to MongoDB
    ↓
Log connection success/failure
```

### 4. Route Registration
```
Import route modules
    ↓
Mount routes with base paths
    ↓
Add 404 handler
    ↓
Add global error handler
```

### 5. Server Start
```
Get PORT from environment
    ↓
Start HTTP server
    ↓
Log startup information
```

### 6. Event Listeners
```
Register SIGINT handler
    ↓
Register SIGTERM handler
```

---

## Environment Variables Reference

### Required

| Variable | Description | Example |
|----------|-------------|---------|
| `MONGO_URI` | MongoDB connection string | `mongodb://localhost:27017/event-management` |
| `JWT_SECRET` | Secret key for JWT signing | `your-super-secret-key-change-in-production` |

### Optional

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `5000` |
| `NODE_ENV` | Environment mode | `development` |

### Sample .env File

```env
# Database
MONGO_URI=mongodb://localhost:27017/event-management

# JWT
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production

# Server
PORT=5000
NODE_ENV=development
```

---

## Testing the Server

### Start Server

```bash
# Development (with auto-restart)
npm run dev

# Production
npm start
```

### Expected Output

```
✅ MongoDB Connected: localhost:27017
📊 Database: event-management
================================================
🚀 Server running in development mode
📡 Server listening on port 5000
🔗 API Base URL: http://localhost:5000
🔐 Auth Endpoints: http://localhost:5000/api/auth
================================================
```

### Test API

```bash
# Health check
curl http://localhost:5000/

# Register user
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@iiit.ac.in","password":"password123"}'
```

---

## Summary

**server.js** is the backbone of the Express application:

1. **Entry Point**: First file executed when app starts
2. **Middleware Pipeline**: Processes all incoming requests
3. **Database Gateway**: Connects to MongoDB
4. **Route Hub**: Maps URLs to controllers
5. **Error Handler**: Catches and processes errors
6. **Server Manager**: Starts HTTP server and handles shutdown

This modular, well-organized structure provides a solid foundation for building scalable REST APIs.
