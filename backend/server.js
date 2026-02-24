/**
 * Server Entry Point
 * Main application file for the Event Management System backend
 * Initializes Express server, MongoDB connection, middleware, and routes
 */

// Import required packages
const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');
const { Server } = require('socket.io');
const { socketAuthMiddleware, registerHandlers } = require('./socket/chatHandler');

// Load environment variables from .env file (resolve path relative to this file)
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });

// Initialize Express application
const app = express();

// Create HTTP server (needed for Socket.io to share the same port)
const server = http.createServer(app);

// Initialize Socket.io with CORS
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Socket.io authentication middleware
io.use(socketAuthMiddleware);

// Socket.io connection handler
io.on('connection', (socket) => {
  registerHandlers(io, socket);
});

// ============================================================================
// MIDDLEWARE CONFIGURATION
// ============================================================================

/**
 * CORS (Cross-Origin Resource Sharing) Middleware
 * Allows frontend (React) running on different port to communicate with backend
 * Without this, browser will block requests due to same-origin policy
 */
app.use(cors());

/**
 * JSON Body Parser Middleware
 * Parses incoming requests with JSON payloads
 * Makes req.body available in route handlers
 * Essential for POST/PUT requests with JSON data
 *
 * Limit raised to 10 MB to support Base64-encoded file uploads
 * in registration form responses (Vercel read-only FS workaround).
 */
app.use(express.json({ limit: '10mb' }));

/**
 * URL-encoded Body Parser Middleware
 * Parses incoming requests with URL-encoded payloads (form data)
 * Extended: true allows rich objects and arrays to be encoded
 */
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ============================================================================
// DATABASE CONNECTION
// ============================================================================

/**
 * MongoDB Connection Function
 * Connects to MongoDB using Mongoose ODM
 * Uses async/await for better error handling
 */
const connectDB = async () => {
  try {
    // Check if MONGO_URI is configured
    if (!process.env.MONGO_URI) {
      console.error('❌ ERROR: MONGO_URI is not defined in environment variables');
      console.error('Please create a .env file with MONGO_URI=your_mongodb_connection_string');
      process.exit(1); // Exit with failure code
    }

    // Connect to MongoDB
    const conn = await mongoose.connect(process.env.MONGO_URI);

    console.log('✅ MongoDB Connected:', conn.connection.host);
    console.log(`📊 Database: ${conn.connection.name}`);
  } catch (error) {
    console.error('❌ MongoDB Connection Error:', error.message);
    console.error('Full Error:', error);
    process.exit(1); // Exit process with failure
  }
};

// Execute database connection
connectDB();

// ============================================================================
// ROUTES
// ============================================================================

/**
 * Import route modules
 */
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const userRoutes = require('./routes/users');
const eventRoutes = require('./routes/events');
const registrationRoutes = require('./routes/registrations');
const organizerRoutes = require('./routes/organizer');
const teamRoutes = require('./routes/teams');
const calendarRoutes = require('./routes/calendar');
const notificationRoutes = require('./routes/notifications');

/**
 * Mount routes
 * 
 * Auth endpoints (public):
 *   POST /api/auth/register  → Register new participant (IIIT email only)
 *   POST /api/auth/login     → Login any role
 *   GET  /api/auth/me        → Get current user profile
 *
 * Admin endpoints (admin-only):
 *   POST /api/admin/create-organizer → Create organizer account
 *   GET  /api/admin/organizers       → List all organizers
 */
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/users', userRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/organizer', organizerRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/notifications', notificationRoutes);

/**
 * Root route - API health check
 */
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Event Management System API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      docs: '/api/docs',
    },
  });
});

/**
 * 404 Handler - Route not found
 * This catches all requests that don't match any defined routes
 * Note: Express 5 requires named wildcard parameters instead of bare '*'
 */
app.use('{*path}', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

// ============================================================================
// ERROR HANDLING MIDDLEWARE
// ============================================================================

/**
 * Global Error Handler
 * Catches any errors thrown in the application
 * Must be defined after all other middleware and routes
 */
app.use((err, req, res, next) => {
  console.error('Error:', err.stack);

  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
});

// ============================================================================
// START SERVER
// ============================================================================

/**
 * Port Configuration
 * Uses PORT from environment variables, defaults to 5000
 */
const PORT = process.env.PORT || 5000;

/**
 * Start HTTP + Socket.io Server
 * Uses the http server instance so Express and Socket.io share the same port
 */
server.listen(PORT, () => {
  console.log('================================================');
  console.log(`🚀 Server running in ${process.env.NODE_ENV || 'development'} mode`);
  console.log(`📡 Server listening on port ${PORT}`);
  console.log(`🔗 API Base URL: http://localhost:${PORT}`);
  console.log(`🔐 Auth Endpoints: http://localhost:${PORT}/api/auth`);
  console.log(`🔌 Socket.io ready on ws://localhost:${PORT}`);
  console.log('================================================');
});

// ============================================================================
// GRACEFUL SHUTDOWN
// ============================================================================

/**
 * Handle process termination gracefully
 * Closes database connection before exiting
 */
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

process.on('SIGTERM', async () => {
  console.log('\n⚠️  SIGTERM signal received: closing HTTP server');
  
  try {
    await mongoose.connection.close();
    console.log('✅ MongoDB connection closed');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error during shutdown:', err);
    process.exit(1);
  }
});

// Export app for testing purposes
module.exports = app;
