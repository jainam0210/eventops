

const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');
const { Server } = require('socket.io');
const { socketAuthMiddleware, registerHandlers } = require('./socket/chatHandler');

const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

io.use(socketAuthMiddleware);

io.on('connection', (socket) => {
  registerHandlers(io, socket);
});

app.use(cors());

app.use(express.json({ limit: '10mb' }));

app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Connects to MongoDB and exits the process if the connection fails
const connectDB = async () => {
  try {
    if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
      console.error('❌ ERROR: JWT_SECRET is not defined in environment variables');
      console.error('Set JWT_SECRET to a long random string in backend/.env before starting the server');
      process.exit(1);
    }

    
    if (!process.env.MONGO_URI) {
      console.error('❌ ERROR: MONGO_URI is not defined in environment variables');
      console.error('Please create a .env file with MONGO_URI=your_mongodb_connection_string');
      process.exit(1); 
    }

    
    const conn = await mongoose.connect(process.env.MONGO_URI);

    console.log('✅ MongoDB Connected:', conn.connection.host);
    console.log(`📊 Database: ${conn.connection.name}`);

    // Registration, payment, cancellation and deletion workflows use multi-document transactions,
    // which MongoDB only supports on replica sets and sharded clusters (Atlas qualifies).
    const hello = await conn.connection.db.admin().command({ hello: 1 });
    if (!hello.setName && hello.msg !== 'isdbgrid') {
      console.error('⚠️  MongoDB is a standalone server: transactional workflows (registration, payment approval,');
      console.error('   cancellation, team completion, deletion) will fail. Use a replica set or MongoDB Atlas.');
    }
  } catch (error) {
    console.error('❌ MongoDB Connection Error:', error.message);
    console.error('Full Error:', error);
    process.exit(1); 
  }
};



const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const userRoutes = require('./routes/users');
const eventRoutes = require('./routes/events');
const registrationRoutes = require('./routes/registrations');
const organizerRoutes = require('./routes/organizer');
const teamRoutes = require('./routes/teams');
const calendarRoutes = require('./routes/calendar');
const notificationRoutes = require('./routes/notifications');

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/users', userRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/organizer', organizerRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/notifications', notificationRoutes);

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

app.use('{*path}', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

app.use((err, req, res, next) => {
  console.error('Error:', err.stack);

  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
});

const PORT = process.env.PORT || 5000;

// Starts the server only when run directly (node server.js); tests import the app without side effects
const start = async () => {
  await connectDB();
  server.listen(PORT, () => {
    console.log('================================================');
    console.log(`🚀 Server running in ${process.env.NODE_ENV || 'development'} mode`);
    console.log(`📡 Server listening on port ${PORT}`);
    console.log(`🔗 API Base URL: http://localhost:${PORT}`);
    console.log(`🔐 Auth Endpoints: http://localhost:${PORT}/api/auth`);
    console.log(`🔌 Socket.io ready on ws://localhost:${PORT}`);
    console.log('================================================');
  });
};

if (require.main === module) {
  start();
}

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

module.exports = { app, server, io };
