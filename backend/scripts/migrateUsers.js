

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const Participant = require('../models/Participant');
const Organizer = require('../models/Organizer');
const Admin = require('../models/Admin');

// Moves documents from the old users collection into the separate role-based collections
const migrateUsers = async () => {
  try {
    if (!process.env.MONGO_URI) {
      console.error('❌ MONGO_URI is not defined in .env');
      process.exit(1);
    }

    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    
    const db = mongoose.connection.db;
    const usersCollection = db.collection('users');

    const allUsers = await usersCollection.find({}).toArray();
    console.log(`📦 Found ${allUsers.length} document(s) in the 'users' collection`);

    if (allUsers.length === 0) {
      console.log('ℹ️  No documents to migrate.');
      return;
    }

    let migratedParticipants = 0;
    let migratedOrganizers = 0;
    let migratedAdmins = 0;
    let skipped = 0;
    let errors = 0;

    for (const user of allUsers) {
      const role = user.role;
      let Model;
      let label;

      switch (role) {
        case 'participant':
          Model = Participant;
          label = 'participant';
          break;
        case 'organizer':
          Model = Organizer;
          label = 'organizer';
          break;
        case 'admin':
          Model = Admin;
          label = 'admin';
          break;
        default:
          console.warn(`⚠️  Unknown role "${role}" for user ${user._id} (${user.email}). Skipping.`);
          skipped++;
          continue;
      }

      
      const existing = await Model.findById(user._id);
      if (existing) {
        console.log(`  ⏭️  ${label} "${user.email}" already exists in target collection. Skipping.`);
        skipped++;
        continue;
      }

      try {
        
        
        
        const doc = { ...user };
        delete doc.role;
        delete doc.__v;

        
        await Model.collection.insertOne(doc);

        switch (role) {
          case 'participant': migratedParticipants++; break;
          case 'organizer': migratedOrganizers++; break;
          case 'admin': migratedAdmins++; break;
        }

        console.log(`  ✅ Migrated ${label}: ${user.email}`);
      } catch (err) {
        console.error(`  ❌ Error migrating ${label} "${user.email}":`, err.message);
        errors++;
      }
    }

    console.log('\n──────────────────────────────────────');
    console.log('Migration Summary:');
    console.log(`  Participants migrated: ${migratedParticipants}`);
    console.log(`  Organizers migrated:   ${migratedOrganizers}`);
    console.log(`  Admins migrated:       ${migratedAdmins}`);
    console.log(`  Skipped:               ${skipped}`);
    console.log(`  Errors:                ${errors}`);
    console.log('──────────────────────────────────────');

    if (errors === 0 && skipped === 0) {
      console.log('\n✅ All users migrated successfully!');
      console.log('   You can now safely remove the old "users" collection');
      console.log('   once you have verified everything works.');
    }
  } catch (error) {
    console.error('❌ Migration Error:', error.message);
  } finally {
    await mongoose.connection.close();
    console.log('✅ MongoDB connection closed');
    process.exit(0);
  }
};

migrateUsers();
