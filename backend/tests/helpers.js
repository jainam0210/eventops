// Shared test harness: an in-memory MongoDB replica set (required for transactions), synthetic fixtures,
// and a stubbed email sender. Nothing here touches a real database, SMTP server or Discord webhook.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-not-used-anywhere-else';
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;

const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const supertest = require('supertest');

const emailService = require('../utils/emailService');
const { app, server } = require('../server');
const Participant = require('../models/Participant');
const Organizer = require('../models/Organizer');
const Admin = require('../models/Admin');
const Event = require('../models/Event');
const Registration = require('../models/Registration');

// Email stub: records ticket emails instead of sending them; can simulate an SMTP outage
const emails = { sent: [], fail: false };
emailService.sendTicketEmail = async (to, event, ticketId) => {
  if (emails.fail) throw new Error('simulated SMTP outage');
  emails.sent.push({ to, ticketId });
};

let replSet;

const startDb = async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(replSet.getUri('eventops_test'));
  // Build all indexes (including the partial unique registration index) before tests run
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
};

const stopDb = async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
  if (server.listening) await new Promise((resolve) => server.close(resolve));
};

const clearDb = async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
  emails.sent.length = 0;
  emails.fail = false;
};

let seq = 0;
const uid = () => `${Date.now()}${++seq}`;

const makeParticipant = (overrides = {}) =>
  Participant.create({
    firstName: `Participant${seq}`,
    email: `p${uid()}@students.iiit.ac.in`,
    password: 'password123',
    ...overrides,
  });

const makeOrganizer = (overrides = {}) =>
  Organizer.create({
    firstName: `Club${seq}`,
    email: `org${uid()}@fest.iiit.ac.in`,
    password: 'password123',
    ...overrides,
  });

const makeAdmin = () =>
  Admin.create({ firstName: 'Admin', email: `admin${uid()}@fest.iiit.ac.in`, password: 'password123' });

const DAY = 24 * 60 * 60 * 1000;

// A published, open, free normal event unless overridden
const makeEvent = (organizer, overrides = {}) =>
  Event.create({
    name: `Event ${uid()}`,
    description: 'Synthetic test event',
    type: 'normal',
    organizerId: organizer._id,
    status: 'Published',
    price: 0,
    registrationDeadline: new Date(Date.now() + 5 * DAY),
    startDate: new Date(Date.now() + 7 * DAY),
    endDate: new Date(Date.now() + 8 * DAY),
    ...overrides,
  });

const makeMerchEvent = (organizer, overrides = {}) =>
  makeEvent(organizer, {
    type: 'merchandise',
    merchandiseConfig: {
      items: [
        { name: 'Tee', variants: ['S', 'M'], price: 300, stock: 5 },
        { name: 'Cap', variants: [], price: 100, stock: 1 },
      ],
    },
    ...overrides,
  });

const tokenFor = (user, role) =>
  jwt.sign({ id: user._id, role }, process.env.JWT_SECRET, { expiresIn: '1h' });

const authHeader = (user, role) => ({ Authorization: `Bearer ${tokenFor(user, role)}` });

const api = () => supertest(app);

const reload = (doc) => doc.constructor.findById(doc._id).lean();

const activeRegistrations = (eventId) =>
  Registration.find({ eventId, status: { $ne: 'Cancelled' } }).lean();

const stockOf = async (eventId, itemName) => {
  const event = await Event.findById(eventId).lean();
  return event.merchandiseConfig.items.find((i) => i.name === itemName).stock;
};

const PROOF = 'data:image/png;base64,iVBORw0KGgo=';

module.exports = {
  emails,
  startDb,
  stopDb,
  clearDb,
  makeParticipant,
  makeOrganizer,
  makeAdmin,
  makeEvent,
  makeMerchEvent,
  tokenFor,
  authHeader,
  api,
  reload,
  activeRegistrations,
  stockOf,
  server,
  DAY,
  PROOF,
};
