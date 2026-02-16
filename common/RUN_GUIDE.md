# 🚀 Run Guide - Event Management System

## Quick Start (TL;DR)

```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

Then open `http://localhost:5173` in your browser.

---

## 📋 Prerequisites

### Required Software
- **Node.js**: v16.x or higher ([Download](https://nodejs.org/))
- **MongoDB**: v5.x or higher ([Download](https://www.mongodb.com/try/download/community))
- **npm**: v7.x or higher (comes with Node.js)

### Verify Installation
```bash
node --version    # Should show v16.x or higher
npm --version     # Should show v7.x or higher
mongod --version  # Should show MongoDB version
```

---

## 🗄️ Database Setup

### Option 1: Local MongoDB (Recommended for Development)

#### Start MongoDB Server

**On Linux/macOS:**
```bash
# Start MongoDB service
sudo systemctl start mongod

# Verify it's running
sudo systemctl status mongod

# Or use mongod directly
mongod --dbpath ~/data/db
```

**On Windows:**
```bash
# Start MongoDB as a service
net start MongoDB

# Or run mongod directly
mongod --dbpath C:\data\db
```

#### Verify MongoDB is Running
```bash
# Open MongoDB shell
mongosh

# Inside mongosh, check databases
show dbs

# Exit
exit
```

### Option 2: MongoDB Atlas (Cloud)

1. Go to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
2. Create a free cluster
3. Get your connection string (looks like: `mongodb+srv://username:password@cluster.mongodb.net/`)
4. Use this in your `.env` file

---

## ⚙️ Backend Setup

### 1. Navigate to Backend Directory
```bash
cd /home/jainam-modi/Desktop/DASS/Assignments/A1/2024101057/backend
```

### 2. Install Dependencies
```bash
npm install
```

**Packages installed:**
- `express` - Web framework
- `mongoose` - MongoDB ODM
- `bcrypt` - Password hashing
- `jsonwebtoken` - JWT authentication
- `dotenv` - Environment variables
- `cors` - Cross-origin requests

### 3. Create Environment File

Create a file named `.env` in the `backend` directory:

```bash
# Create .env file
touch .env

# Edit with your favorite editor
nano .env
# or
code .env
```

**Add the following content:**

```env
# Server Configuration
NODE_ENV=development
PORT=5000

# MongoDB Connection
MONGO_URI=mongodb://localhost:27017/event-management

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRE=30d

# CORS Configuration (Frontend URL)
CLIENT_URL=http://localhost:5173
```

**Important Notes:**
- **MONGO_URI**: Change to your MongoDB connection string
  - Local: `mongodb://localhost:27017/event-management`
  - Atlas: `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/event-management`
- **JWT_SECRET**: Use a strong, random string in production (e.g., generate with `openssl rand -base64 32`)
- **CLIENT_URL**: Frontend URL for CORS

### 4. Start Backend Server

```bash
npm run dev
```

**Expected Output:**
```
> backend@1.0.0 dev
> nodemon server.js

[nodemon] 2.x.x
[nodemon] to restart at any time, enter `rs`
[nodemon] watching path(s): *.*
[nodemon] watching extensions: js,mjs,json
[nodemon] starting `node server.js`
✅ MongoDB Connected: localhost
🚀 Server running on port 5000
```

### 5. Test Backend API

Open a new terminal and test the endpoints:

```bash
# Health check (you can add this endpoint)
curl http://localhost:5000

# Test registration endpoint (should return error without data)
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json"
```

---

## 🎨 Frontend Setup

### 1. Navigate to Frontend Directory

Open a **NEW terminal** (keep backend running):

```bash
cd /home/jainam-modi/Desktop/DASS/Assignments/A1/2024101057/frontend
```

### 2. Install Dependencies

```bash
npm install
```

**Packages installed:**
- `react` - UI library
- `react-dom` - React DOM rendering
- `react-router-dom` - Routing
- `axios` - HTTP client
- `styled-components` - CSS-in-JS styling

### 3. Create Environment File

Create `.env` file in the `frontend` directory:

```bash
# Create .env file
touch .env

# Edit with your favorite editor
nano .env
# or
code .env
```

**Add the following content:**

```env
# Backend API URL
VITE_API_URL=http://localhost:5000
```

**Note**: Vite uses `VITE_` prefix for environment variables.

### 4. Start Frontend Development Server

```bash
npm run dev
```

**Expected Output:**
```
> frontend@0.0.0 dev
> vite

  VITE v5.x.x  ready in 500 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
  ➜  press h + enter to show help
```

### 5. Open in Browser

Visit: **http://localhost:5173**

You should see the login page with the purple gradient background.

---

## 🧪 Testing the Application

### Test 1: User Registration (Organizer)

1. Click **"Don't have an account? Register"**
2. Fill in the form:
   - **Name**: John Doe
   - **Email**: john@example.com
   - **Password**: password123
   - **Confirm Password**: password123
   - **Role**: Organizer
   - **Contact**: 1234567890 (optional)
3. Click **Register**
4. Should redirect to Dashboard showing user info

### Test 2: User Registration (Participant - IIIT Email)

1. Go to Register page
2. Fill in the form:
   - **Name**: Jane Student
   - **Email**: jane@iiit.ac.in ⚠️ (Must be IIIT email)
   - **Password**: password123
   - **Confirm Password**: password123
   - **Role**: Participant
   - **Contact**: 9876543210
3. Notice the warning message: "⚠️ Participants must use an IIIT email address"
4. Click **Register**
5. Should succeed and redirect to Dashboard

### Test 3: Invalid Participant Email

1. Go to Register page
2. Select **Role**: Participant
3. Enter **Email**: test@gmail.com
4. Try to submit
5. Should show error: **"Participants must use an IIIT email address (@iiit.ac.in)"**

### Test 4: Login with Registered User

1. Go to Login page
2. Enter credentials from Test 1:
   - **Email**: john@example.com
   - **Password**: password123
3. Click **Login**
4. Should redirect to Dashboard

### Test 5: Invalid Login Credentials

1. Go to Login page
2. Enter wrong credentials:
   - **Email**: wrong@example.com
   - **Password**: wrongpassword
3. Click **Login**
4. Should show error: **"Invalid credentials"**

### Test 6: Protected Route (Logout & Try Accessing Dashboard)

1. Click **Logout** in navbar
2. Should redirect to Login page
3. Try to manually visit: `http://localhost:5173/dashboard`
4. Should auto-redirect back to Login page

### Test 7: Page Refresh (State Persistence)

1. Login successfully
2. Navigate to Dashboard
3. **Refresh the page** (F5 or Ctrl+R)
4. Should remain logged in (no redirect)
5. Dashboard should still show user data

---

## 🔍 Verification Checklist

### Backend Verification

- [ ] MongoDB is running (`sudo systemctl status mongod`)
- [ ] Backend server started on port 5000
- [ ] Console shows: "✅ MongoDB Connected"
- [ ] No error messages in backend terminal
- [ ] `.env` file exists with correct values

### Frontend Verification

- [ ] Frontend dev server running on port 5173
- [ ] Browser opens to `http://localhost:5173`
- [ ] No console errors in browser DevTools (F12)
- [ ] Login page displays with purple gradient
- [ ] No CSS files present (all styled-components)
- [ ] `.env` file exists with VITE_API_URL

### Database Verification

```bash
# Connect to MongoDB
mongosh

# Switch to your database
use event-management

# Check if users collection exists after registration
show collections

# View registered users
db.users.find().pretty()

# Exit
exit
```

---

## 🐛 Troubleshooting

### Problem: "MongoDB Connection Failed"

**Symptoms:**
```
❌ MongoDB connection failed: connect ECONNREFUSED 127.0.0.1:27017
```

**Solutions:**
1. Check if MongoDB is running:
   ```bash
   sudo systemctl status mongod
   ```
2. Start MongoDB:
   ```bash
   sudo systemctl start mongod
   ```
3. Verify MONGO_URI in `.env` is correct
4. Check MongoDB logs:
   ```bash
   sudo journalctl -u mongod -f
   ```

---

### Problem: "Port 5000 Already in Use"

**Symptoms:**
```
Error: listen EADDRINUSE: address already in use :::5000
```

**Solutions:**
1. Find process using port 5000:
   ```bash
   lsof -i :5000
   # or
   sudo netstat -tulpn | grep 5000
   ```
2. Kill the process:
   ```bash
   kill -9 <PID>
   ```
3. Or change port in `.env`:
   ```env
   PORT=5001
   ```
   And update frontend `.env`:
   ```env
   VITE_API_URL=http://localhost:5001
   ```

---

### Problem: "Network Error" in Frontend

**Symptoms:**
- Frontend shows "Network Error" or "Failed to fetch"
- Browser console shows CORS errors

**Solutions:**
1. Verify backend is running (`http://localhost:5000`)
2. Check `VITE_API_URL` in frontend `.env`:
   ```env
   VITE_API_URL=http://localhost:5000
   ```
3. Verify CORS configuration in `backend/server.js`
4. Restart both servers after changing `.env` files

---

### Problem: "JWT Malformed" or Token Errors

**Symptoms:**
```
Error: jwt malformed
```

**Solutions:**
1. Clear localStorage in browser:
   ```javascript
   // In browser console (F12)
   localStorage.clear()
   ```
2. Try logging in again
3. Verify JWT_SECRET in backend `.env`

---

### Problem: Validation Errors Not Showing

**Symptoms:**
- Form submits but no error messages appear

**Solutions:**
1. Check browser console for JavaScript errors (F12)
2. Verify styled-components is installed:
   ```bash
   cd frontend
   npm list styled-components
   ```
3. Check if ErrorMessage component has `$show` prop

---

### Problem: Styles Not Loading

**Symptoms:**
- Page looks unstyled or has broken layout

**Solutions:**
1. Verify styled-components is installed
2. Check for CSS imports (should be NONE):
   ```bash
   cd frontend
   grep -r "import.*\.css" src/
   ```
3. Ensure GlobalStyles is imported in App.jsx
4. Clear browser cache (Ctrl+Shift+Delete)

---

### Problem: "Cannot find module 'bcrypt'"

**Symptoms:**
```
Error: Cannot find module 'bcrypt'
```

**Solutions:**
1. Reinstall dependencies:
   ```bash
   cd backend
   rm -rf node_modules package-lock.json
   npm install
   ```
2. If bcrypt installation fails, install build tools:
   ```bash
   # On Ubuntu/Debian
   sudo apt-get install build-essential python3
   
   # On macOS
   xcode-select --install
   ```

---

## 📊 Monitoring & Debugging

### Backend Logs

The backend uses nodemon and will show:
- ✅ Successful operations (green)
- ⚠️ Warnings (yellow)
- ❌ Errors (red)

**Watch the terminal for:**
- API request logs
- Database query logs
- Authentication errors
- Validation errors

### Frontend Logs

Open Browser DevTools (F12):

**Console Tab:**
- API request/response logs
- Authentication state changes
- Validation errors

**Network Tab:**
- Monitor API calls
- Check request/response data
- Verify status codes (200, 400, 401, etc.)

**Application Tab:**
- Check localStorage for `token` and `user`
- Clear storage if needed

---

## 🧹 Starting Fresh (Reset Everything)

If you want to start with a clean slate:

```bash
# 1. Stop all servers (Ctrl+C in terminals)

# 2. Clear database
mongosh
use event-management
db.dropDatabase()
exit

# 3. Clear frontend localStorage
# In browser console (F12):
localStorage.clear()

# 4. Restart servers
cd backend
npm run dev

# In new terminal:
cd frontend
npm run dev
```

---

## 📝 Environment Variables Summary

### Backend `.env`
```env
NODE_ENV=development
PORT=5000
MONGO_URI=mongodb://localhost:27017/event-management
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRE=30d
CLIENT_URL=http://localhost:5173
```

### Frontend `.env`
```env
VITE_API_URL=http://localhost:5000
```

---

## 🚀 Production Deployment (Future)

### Backend
1. Set `NODE_ENV=production`
2. Use strong JWT_SECRET
3. Use MongoDB Atlas or secure MongoDB instance
4. Set up reverse proxy (nginx)
5. Use PM2 for process management:
   ```bash
   npm install -g pm2
   pm2 start server.js --name "event-backend"
   ```

### Frontend
1. Build production bundle:
   ```bash
   npm run build
   ```
2. Serve the `dist` folder with nginx or similar
3. Update `VITE_API_URL` to production API URL

---

## 📞 Support

### Common Commands Reference

```bash
# Backend
cd backend
npm install              # Install dependencies
npm run dev              # Start development server
npm start                # Start production server

# Frontend
cd frontend
npm install              # Install dependencies
npm run dev              # Start development server
npm run build            # Build for production
npm run preview          # Preview production build

# MongoDB
sudo systemctl start mongod     # Start MongoDB
sudo systemctl stop mongod      # Stop MongoDB
sudo systemctl status mongod    # Check status
mongosh                         # Open MongoDB shell

# Troubleshooting
npm cache clean --force         # Clear npm cache
rm -rf node_modules             # Remove dependencies
rm package-lock.json            # Remove lock file
npm install                     # Reinstall
```

---

## ✅ Success Criteria

Your setup is working correctly when:

1. ✅ Backend terminal shows "MongoDB Connected"
2. ✅ Frontend opens at `http://localhost:5173`
3. ✅ Can register a new user (organizer)
4. ✅ Can register participant with IIIT email
5. ✅ Cannot register participant with non-IIIT email
6. ✅ Can login with registered credentials
7. ✅ Dashboard shows user information
8. ✅ Logout works and redirects to login
9. ✅ Page refresh maintains login state
10. ✅ No errors in browser console

---

## 🎉 You're All Set!

If all tests pass, your Event Management System is fully operational!

**Next Steps:**
- Explore the codebase
- Review the documentation in `backend/docs/` and `frontend/docs/`
- Start building new features (Events, Clubs, etc.)

Happy Coding! 🚀
