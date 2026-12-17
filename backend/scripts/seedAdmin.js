

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const Admin = require('../models/Admin');
const { findUserAcross } = require('../utils/userLookup');

const MIN_PASSWORD_LENGTH = 12;

// Creates the initial admin account from SEED_ADMIN_* environment variables if it does not already exist.
// The password is never printed and existing accounts are never modified.
const seedAdmin = async () => {
  const email = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || '';
  const name = (process.env.SEED_ADMIN_NAME || 'System Admin').trim();

  const problems = [];
  if (!process.env.MONGO_URI) problems.push('MONGO_URI is not defined');
  if (!email) problems.push('SEED_ADMIN_EMAIL is not defined');
  if (password.length < MIN_PASSWORD_LENGTH) {
    problems.push(`SEED_ADMIN_PASSWORD must be set and at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
  if (problems.length > 0) {
    problems.forEach((p) => console.error(`❌ ${p}`));
    console.error('Set these in backend/.env (see .env.example) and run `npm run seed` again.');
    process.exit(1);
  }

  let exitCode = 0;
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    const existing = await findUserAcross({ email });
    if (existing) {
      console.log(`ℹ️  An account with email ${email} already exists (role: ${existing.role}). No changes made.`);
    } else {
      const admin = await Admin.create({ firstName: name, email, password });
      console.log('✅ Admin account created');
      console.log(`   Name:  ${admin.name}`);
      console.log(`   Email: ${admin.email}`);
      console.log('   Password: (as configured in SEED_ADMIN_PASSWORD; not printed)');
      console.log('   Remove SEED_ADMIN_PASSWORD from the environment once seeding is done.');
    }
  } catch (error) {
    console.error('❌ Seed Admin Error:', error.message);
    exitCode = 1;
  } finally {
    await mongoose.connection.close();
    process.exit(exitCode);
  }
};

seedAdmin();
