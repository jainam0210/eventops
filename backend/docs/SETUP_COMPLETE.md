# Server Setup Complete - Quick Start Guide

## ✅ What Was Fixed

Your backend was showing **MODULE_NOT_FOUND** error because:
- ❌ No `server.js` entry point existed
- ❌ `package.json` was pointing to non-existent `index.js`

### Files Created/Updated

1. ✅ **`backend/server.js`** - Main server entry point (190 lines)
2. ✅ **`backend/package.json`** - Updated scripts to use `server.js`
3. ✅ **`backend/docs/Server_Setup_Explanation.md`** - Comprehensive documentation (500+ lines)
4. ✅ **`backend/.env.example`** - Environment variables template

---

## 🚀 How to Run the Server

### Method 1: Development Mode (with auto-restart)
```bash
cd backend
npm run dev
```

### Method 2: Production Mode
```bash
cd backend
npm start
```

---

## 📋 What to Expect

When you run `npm run dev`, you should see:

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

---

## ⚠️ Prerequisites

### 1. MongoDB Must Be Running

**Check if MongoDB is running:**
```bash
# Linux/Mac
sudo systemctl status mongod

# Or try connecting
mongosh
```

**Start MongoDB if not running:**
```bash
# Linux/Mac
sudo systemctl start mongod

# Or use MongoDB Compass (GUI)
```

### 2. Environment Variables

Make sure `backend/.env` file exists with:
```env
MONGO_URI=mongodb://localhost:27017/event-management
JWT_SECRET=your-super-secret-jwt-key
PORT=5000
NODE_ENV=development
```

---

## 🧪 Test the API

### 1. Health Check
```bash
curl http://localhost:5000/
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Event Management System API",
  "version": "1.0.0",
  "endpoints": {
    "auth": "/api/auth",
    "docs": "/api/docs"
  }
}
```

### 2. Register a User
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test User",
    "email": "test@iiit.ac.in",
    "password": "password123",
    "role": "participant"
  }'
```

### 3. Login
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@iiit.ac.in",
    "password": "password123"
  }'
```

---

## 📚 Package.json Scripts

Your updated `package.json` now has:

```json
{
  "main": "server.js",
  "scripts": {
    "start": "node server.js",      // Production mode
    "dev": "nodemon server.js",     // Development mode (auto-restart)
    "test": "echo \"Error: no test specified\" && exit 1"
  }
}
```

### Script Breakdown

| Command | What It Does | When to Use |
|---------|--------------|-------------|
| `npm start` | Runs `node server.js` | Production deployment |
| `npm run dev` | Runs `nodemon server.js` | Development (auto-restarts on file changes) |

---

## 🛠️ Troubleshooting

### Error: "MONGO_URI is not defined"

**Solution:**
1. Check that `backend/.env` file exists
2. Verify it contains `MONGO_URI=mongodb://localhost:27017/event-management`
3. Restart the server

### Error: "MongoDB Connection Error: connect ECONNREFUSED"

**Solution:**
1. Start MongoDB service:
   ```bash
   sudo systemctl start mongod
   ```
2. Or use MongoDB Atlas (cloud):
   - Get connection string from MongoDB Atlas
   - Update `MONGO_URI` in `.env`

### Error: "Cannot find module './routes/auth'"

**Solution:**
- Verify `backend/routes/auth.js` exists
- Check file path is correct (case-sensitive on Linux/Mac)

### Error: "Cannot find module 'bcryptjs'"

**Solution:**
Install missing dependencies:
```bash
cd backend
npm install
```

### Port 5000 Already in Use

**Solution:**
Change port in `.env`:
```env
PORT=5001
```

Or kill the process using port 5000:
```bash
# Find process
lsof -i :5000

# Kill it
kill -9 <PID>
```

---

## 🔍 What server.js Does

### 1. **Imports & Configuration**
- Loads Express, Mongoose, CORS, dotenv
- Configures environment variables

### 2. **Middleware Setup**
- **CORS**: Allows frontend to connect
- **express.json()**: Parses JSON request bodies
- **express.urlencoded()**: Parses form data

### 3. **Database Connection**
- Connects to MongoDB
- Validates `MONGO_URI` exists
- Handles connection errors gracefully

### 4. **Route Mounting**
- Imports auth routes from `./routes/auth.js`
- Mounts at `/api/auth` prefix
- All auth endpoints accessible at `http://localhost:5000/api/auth/*`

### 5. **Error Handling**
- 404 handler for unknown routes
- Global error handler for all errors

### 6. **Server Startup**
- Listens on port from `.env` (default: 5000)
- Logs startup information

### 7. **Graceful Shutdown**
- Handles `Ctrl+C` (SIGINT)
- Closes MongoDB connection before exit

---

## 📖 Available API Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | API health check | No |
| POST | `/api/auth/register` | Register new user | No |
| POST | `/api/auth/login` | Login user | No |
| GET | `/api/auth/me` | Get current user | Yes (JWT) |

---

## 🎯 Next Steps

1. **Start the server**: `npm run dev`
2. **Test endpoints** using curl or Postman
3. **Read documentation**:
   - `backend/docs/Server_Setup_Explanation.md` - Server architecture
   - `backend/docs/Auth_Flow_Explanation.md` - Authentication logic
   - `backend/docs/Middleware_Explanation.md` - Middleware details
   - `backend/docs/API_Quick_Reference.md` - API reference

4. **Connect Frontend**:
   - Update React app to use `http://localhost:5000/api/auth`
   - Handle JWT token storage
   - Add authentication state management

---

## 📝 File Structure

```
backend/
├── server.js                          # ✅ Main entry point (NEW)
├── package.json                       # ✅ Updated scripts
├── .env                               # Environment variables
├── .env.example                       # ✅ Template (NEW)
├── models/
│   └── User.js                        # User schema
├── controllers/
│   └── authController.js              # Auth logic
├── routes/
│   └── auth.js                        # Auth routes
├── middleware/
│   └── authMiddleware.js              # JWT & RBAC
└── docs/
    ├── Server_Setup_Explanation.md    # ✅ Server docs (NEW)
    ├── User_Model_Explanation.md      # Schema docs
    ├── Auth_Flow_Explanation.md       # Auth docs
    ├── Middleware_Explanation.md      # Middleware docs
    ├── API_Quick_Reference.md         # API reference
    └── README.md                      # Implementation guide
```

---

## ✨ Summary

Your backend is now fully configured and ready to run! The MODULE_NOT_FOUND error is fixed.

**To start developing:**
```bash
cd backend
npm run dev
```

The server will start on http://localhost:5000 with all authentication endpoints ready to use.

---

**Setup completed by: MERN Stack Expert**  
**Date: February 10, 2026**
