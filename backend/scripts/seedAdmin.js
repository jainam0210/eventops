/**
 * Seed Admin Script
 *
 * Creates the default system administrator account if one does not exist.
 *
 * Usage:
 *   node scripts/seedAdmin.js          (from backend/ directory)
 *   npm run seed                        (via package.json script)
 *
 * Default credentials:
 *   Email:    admin@felicity.iiit.ac.in
 *   Password: adminpassword
 *
 * IMPORTANT: Change the password in production!
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

// Load .env from backend root
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const User = require('../models/User');

const ADMIN_EMAIL = 'admin@felicity.iiit.ac.in';
const ADMIN_PASSWORD = 'adminpassword';
const ADMIN_NAME = 'System Admin';

const seedAdmin = async () => {
  try {
    // ── Connect to MongoDB ───────────────────────────────────────────
    if (!process.env.MONGO_URI) {
      console.error('❌ MONGO_URI is not defined in .env');
      process.exit(1);
    }

    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // ── Check if admin already exists ────────────────────────────────
    const existingAdmin = await User.findOne({ email: ADMIN_EMAIL });

    if (existingAdmin) {
      console.log('ℹ️  Admin already exists:');
      console.log(`   Email: ${existingAdmin.email}`);
      console.log(`   Role:  ${existingAdmin.role}`);
      console.log('   No changes made.');
    } else {
      // Password is hashed automatically by the pre-save hook in User model
      const admin = await User.create({
        name: ADMIN_NAME,
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        role: 'admin',
      });

      console.log('✅ Admin account created successfully!');
      console.log('──────────────────────────────────────');
      console.log(`   Name:     ${admin.name}`);
      console.log(`   Email:    ${admin.email}`);
      console.log(`   Password: ${ADMIN_PASSWORD}`);
      console.log(`   Role:     ${admin.role}`);
      console.log('──────────────────────────────────────');
      console.log('⚠️  Change the password in production!');
    }
  } catch (error) {
    console.error('❌ Seed Admin Error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('✅ MongoDB connection closed');
    process.exit(0);
  }
};

seedAdmin();
