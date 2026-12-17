const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const jwt = require('jsonwebtoken');
const h = require('./helpers');
const Organizer = require('../models/Organizer');
const Registration = require('../models/Registration');
const Team = require('../models/Team');
const { getJwtSecret } = require('../utils/config');

before(h.startDb);
after(h.stopDb);
beforeEach(h.clearDb);

describe('ET1 authentication', () => {
  it('registers and logs in with valid credentials, rejects invalid ones', async () => {
    const reg = await h.api().post('/api/auth/register').send({
      firstName: 'Asha',
      email: 'asha@students.iiit.ac.in',
      password: 'password123',
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.body.token);

    const ok = await h.api().post('/api/auth/login').send({ email: 'asha@students.iiit.ac.in', password: 'password123' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.role, 'participant');

    const me = await h.api().get('/api/auth/me').set('Authorization', `Bearer ${ok.body.token}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.data.email, 'asha@students.iiit.ac.in');

    const bad = await h.api().post('/api/auth/login').send({ email: 'asha@students.iiit.ac.in', password: 'wrong-password' });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.token, undefined);

    const unknown = await h.api().post('/api/auth/login').send({ email: 'nobody@students.iiit.ac.in', password: 'password123' });
    assert.equal(unknown.status, 401);
  });

  it('rejects missing, malformed and foreign-signed tokens', async () => {
    const user = await h.makeParticipant();
    assert.equal((await h.api().get('/api/auth/me')).status, 401);
    assert.equal((await h.api().get('/api/auth/me').set('Authorization', 'Bearer not-a-jwt')).status, 401);
    const forged = jwt.sign({ id: user._id, role: 'participant' }, 'some-other-secret');
    assert.equal((await h.api().get('/api/auth/me').set('Authorization', `Bearer ${forged}`)).status, 401);
    // The old hard-coded fallback secret must no longer be accepted
    const legacy = jwt.sign({ id: user._id, role: 'admin' }, 'your-secret-key-here');
    assert.equal((await h.api().get('/api/admin/organizers').set('Authorization', `Bearer ${legacy}`)).status, 401);
  });
});

describe('E5 JWT secret configuration', () => {
  it('has no fallback secret: getJwtSecret throws and protected routes fail closed', async () => {
    const user = await h.makeParticipant();
    const headers = h.authHeader(user, 'participant');
    const saved = process.env.JWT_SECRET;
    try {
      delete process.env.JWT_SECRET;
      assert.throws(() => getJwtSecret(), /JWT_SECRET/);
      const res = await h.api().get('/api/auth/me').set(headers);
      assert.equal(res.status, 500);
      assert.equal(res.body.data, undefined);
    } finally {
      process.env.JWT_SECRET = saved;
    }
  });

  it('refuses to start the server without JWT_SECRET', () => {
    const result = spawnSync(process.execPath, ['server.js'], {
      cwd: path.join(__dirname, '..'),
      // Unreachable database URI: the process must exit before attempting any connection
      env: { PATH: process.env.PATH, JWT_SECRET: '', MONGO_URI: 'mongodb://127.0.0.1:1/never_used' },
      encoding: 'utf8',
      timeout: 15000,
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /JWT_SECRET is not defined/);
  });
});

describe('ET2 role-based authorization', () => {
  it('enforces roles on the server', async () => {
    const participant = await h.makeParticipant();
    const organizer = await h.makeOrganizer();
    const admin = await h.makeAdmin();
    const event = await h.makeEvent(organizer);

    const p = h.authHeader(participant, 'participant');
    const o = h.authHeader(organizer, 'organizer');
    const a = h.authHeader(admin, 'admin');

    assert.equal((await h.api().get('/api/admin/organizers').set(p)).status, 403);
    assert.equal((await h.api().get('/api/admin/organizers').set(o)).status, 403);
    assert.equal((await h.api().get('/api/admin/organizers').set(a)).status, 200);

    const create = { name: 'X', description: 'Y', type: 'normal', price: 0 };
    assert.equal((await h.api().post('/api/events').set(p).send(create)).status, 403);
    assert.equal((await h.api().post('/api/events').set(a).send(create)).status, 403);

    assert.equal((await h.api().post(`/api/registrations/${event._id}`).set(o).send({})).status, 403);
    assert.equal((await h.api().get('/api/organizer/events').set(p)).status, 403);
    assert.equal((await h.api().get('/api/notifications').set(o)).status, 403);
    assert.equal(await Registration.countDocuments(), 0);
  });
});

describe('ET3 ownership', () => {
  it('organizers cannot manage events they do not own', async () => {
    const owner = await h.makeOrganizer();
    const other = await h.makeOrganizer();
    const event = await h.makeEvent(owner, { price: 100 });
    const participant = await h.makeParticipant();
    const reg = await Registration.create({
      ticketId: 'own-1', userId: participant._id, eventId: event._id, registrationType: 'normal',
      paymentProof: h.PROOF, paymentStatus: 'Pending', totalAmount: 100,
    });
    const o = h.authHeader(other, 'organizer');

    assert.equal((await h.api().get(`/api/organizer/events/${event._id}/participants`).set(o)).status, 403);
    assert.equal((await h.api().get(`/api/organizer/events/${event._id}/analytics`).set(o)).status, 403);
    assert.equal((await h.api().get(`/api/registrations/event/${event._id}`).set(o)).status, 403);
    assert.equal(
      (await h.api().put(`/api/organizer/events/${event._id}/payments/${reg._id}`).set(o).send({ status: 'Approved' })).status,
      403
    );
    assert.equal((await h.api().put(`/api/events/${event._id}`).set(o).send({ description: 'hijack' })).status, 403);
    assert.equal((await h.api().delete(`/api/events/${event._id}`).set(o)).status, 403);

    const after = await h.reload(reg);
    assert.equal(after.paymentStatus, 'Pending');
    assert.equal((await h.reload(event)).description, 'Synthetic test event');
  });

  it('participants cannot read or cancel registrations, tickets or team chats of others', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer);
    const alice = await h.makeParticipant();
    const bob = await h.makeParticipant();

    const created = await h.api().post(`/api/registrations/${event._id}`).set(h.authHeader(alice, 'participant')).send({});
    assert.equal(created.status, 201);
    const regId = created.body.data._id;
    const b = h.authHeader(bob, 'participant');

    assert.equal((await h.api().get(`/api/registrations/${regId}`).set(b)).status, 403);
    assert.equal((await h.api().put(`/api/registrations/${regId}/cancel`).set(b)).status, 403);
    assert.equal((await h.api().get(`/api/calendar/registration/${regId}`).set(b)).status, 403);
    assert.equal((await Registration.findById(regId)).status, 'Registered');

    const team = await Team.create({
      name: 'Alpha', eventId: event._id, leaderId: alice._id, members: [alice._id], targetSize: 2, joinCode: 'ABC123',
    });
    assert.equal((await h.api().get(`/api/teams/${team._id}/messages`).set(b)).status, 403);
    assert.equal((await h.api().get(`/api/teams/${team._id}/messages`).set(h.authHeader(alice, 'participant'))).status, 200);
  });
});

describe('ET4 disabled organizers', () => {
  it('rejects a previously issued token once the organizer is disabled', async () => {
    const organizer = await h.makeOrganizer();
    const admin = await h.makeAdmin();
    const o = h.authHeader(organizer, 'organizer');

    assert.equal((await h.api().get('/api/organizer/events').set(o)).status, 200);

    const disable = await h.api()
      .patch(`/api/admin/organizers/${organizer._id}/account-status`)
      .set(h.authHeader(admin, 'admin'))
      .send({ status: 'Disabled' });
    assert.equal(disable.status, 200);
    assert.equal((await Organizer.findById(organizer._id)).accountStatus, 'Disabled');

    const blocked = await h.api().get('/api/organizer/events').set(o);
    assert.equal(blocked.status, 403);
    assert.equal((await h.api().post('/api/events').set(o).send({ name: 'n', description: 'd', type: 'normal', price: 0 })).status, 403);
    assert.equal((await h.api().post('/api/auth/login').send({ email: organizer.email, password: 'password123' })).status, 403);

    await Organizer.updateOne({ _id: organizer._id }, { accountStatus: 'Active' });
    assert.equal((await h.api().get('/api/organizer/events').set(o)).status, 200);
  });
});
