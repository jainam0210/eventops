const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Team = require('../models/Team');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const Organizer = require('../models/Organizer');
const PasswordResetRequest = require('../models/PasswordResetRequest');

before(h.startDb);
after(h.stopDb);
beforeEach(h.clearDb);

const register = (participant, event, body = {}) =>
  h.api().post(`/api/registrations/${event._id}`).set(h.authHeader(participant, 'participant')).send(body);

describe('ET8 registration uniqueness', () => {
  it('concurrent duplicate registrations create exactly one active registration', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer);
    const participant = await h.makeParticipant();

    const results = await Promise.all(Array.from({ length: 8 }, () => register(participant, event)));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.ok(results.filter((r) => r.status !== 201).every((r) => r.status === 400));
    assert.equal((await h.activeRegistrations(event._id)).length, 1);
    assert.equal((await Event.findById(event._id).lean()).registrationCount, 1);
  });

  it('concurrent duplicate paid submissions create exactly one pending registration', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { price: 50 });
    const participant = await h.makeParticipant();

    const results = await Promise.all(Array.from({ length: 6 }, () => register(participant, event, { paymentProof: h.PROOF })));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal((await h.activeRegistrations(event._id)).length, 1);
  });

  it('the database rejects a second active registration even when the application check is bypassed', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer);
    const participant = await h.makeParticipant();
    const base = { userId: participant._id, eventId: event._id, registrationType: 'normal' };
    await Registration.create({ ...base, ticketId: 't1' });
    await assert.rejects(Registration.create({ ...base, ticketId: 't2' }), (e) => e.code === 11000);
    await Registration.create({ ...base, ticketId: 't3', status: 'Cancelled' });
    // Multiple merchandise orders per user remain allowed
    await Registration.create({ ...base, ticketId: 't4', registrationType: 'merchandise' });
    await Registration.create({ ...base, ticketId: 't5', registrationType: 'merchandise' });
  });
});

describe('ET9 event capacity', () => {
  it('concurrent registrations never exceed the registration limit', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { registrationLimit: 3 });
    const participants = await Promise.all(Array.from({ length: 8 }, () => h.makeParticipant()));

    const results = await Promise.all(participants.map((p) => register(p, event)));
    assert.equal(results.filter((r) => r.status === 201).length, 3);
    assert.equal((await Event.findById(event._id).lean()).registrationCount, 3);
    assert.equal((await h.activeRegistrations(event._id)).length, 3, 'rejected requests leave no registration behind');
  });
});

describe('ET11 custom registration forms', () => {
  const formSchema = [
    { label: 'Full Name', fieldType: 'text', required: true },
    { label: 'Age', fieldType: 'number' },
    { label: 'Track', fieldType: 'dropdown', options: ['Web', 'ML'], required: true },
    { label: 'Agree to rules', fieldType: 'checkbox', required: true },
    { label: 'Resume', fieldType: 'file' },
  ];
  const valid = {
    'Full Name': 'Asha Rao',
    Age: '20',
    Track: 'ML',
    'Agree to rules': true,
    Resume: { fileName: 'cv.pdf', fileType: 'application/pdf', fileSize: 10, base64: 'data:application/pdf;base64,AAAA' },
  };

  it('accepts valid answers in the shape the frontend submits and drops unknown keys', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { formSchema });
    const res = await register(await h.makeParticipant(), event, { formResponses: { ...valid, injected: 'x' } });
    assert.equal(res.status, 201, res.body.message);
    const [reg] = await h.activeRegistrations(event._id);
    assert.equal(reg.formResponses['Full Name'], 'Asha Rao');
    assert.equal(reg.formResponses.Track, 'ML');
    assert.equal(reg.formResponses.injected, undefined);
  });

  it('rejects missing required fields and invalid values without creating a registration', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { formSchema });
    const participant = await h.makeParticipant();
    const cases = [
      [{ ...valid, 'Full Name': '  ' }, /"Full Name" is required/],
      [{ ...valid, Track: undefined }, /"Track" is required/],
      [{ ...valid, 'Agree to rules': false }, /"Agree to rules" is required/],
      [{ ...valid, Track: 'Robotics' }, /"Track" must be one of/],
      [{ ...valid, Age: 'twenty' }, /"Age" must be a number/],
      [{ ...valid, 'Agree to rules': 'yes' }, /must be true or false/],
      [{ ...valid, Resume: 'cv.pdf' }, /"Resume" must be an uploaded file/],
      [{ ...valid, 'Full Name': { $gt: '' } }, /"Full Name" must be text/],
    ];
    for (const [formResponses, pattern] of cases) {
      const res = await register(participant, event, { formResponses });
      assert.equal(res.status, 400);
      assert.match(res.body.message, pattern);
    }
    assert.equal(await Registration.countDocuments(), 0);
    assert.equal((await Event.findById(event._id).lean()).registrationCount, 0);
  });
});

describe('ET14 / E10 event lifecycle and dates', () => {
  it('only accepts registrations for published events that have not ended', async () => {
    const organizer = await h.makeOrganizer();
    const participant = await h.makeParticipant();
    const now = Date.now();

    const draft = await h.makeEvent(organizer, { status: 'Draft' });
    const closed = await h.makeEvent(organizer, { status: 'Closed' });
    const ended = await h.makeEvent(organizer, {
      registrationDeadline: undefined,
      startDate: new Date(now - 3 * h.DAY),
      endDate: new Date(now - h.DAY),
    });
    const pastDeadline = await h.makeEvent(organizer, { registrationDeadline: new Date(now - h.DAY) });
    const ongoing = await h.makeEvent(organizer, {
      registrationDeadline: undefined,
      startDate: new Date(now - h.DAY),
      endDate: new Date(now + h.DAY),
    });

    assert.match((await register(participant, draft)).body.message, /not been published/);
    assert.match((await register(participant, closed)).body.message, /closed/);
    const endedRes = await register(participant, ended);
    assert.equal(endedRes.status, 400);
    assert.match(endedRes.body.message, /already ended/);
    assert.match((await register(participant, pastDeadline)).body.message, /deadline has passed/);
    assert.equal((await register(participant, ongoing)).status, 201, 'ongoing events without a deadline stay open');
    assert.equal(await Registration.countDocuments(), 1);
  });
});

describe('E14 event update validation', () => {
  it('ignores protected fields and applies model validation on draft edits', async () => {
    const organizer = await h.makeOrganizer();
    const other = await h.makeOrganizer();
    const o = h.authHeader(organizer, 'organizer');
    const draft = await h.makeEvent(organizer, { status: 'Draft' });

    const res = await h.api().put(`/api/events/${draft._id}`).set(o).send({
      name: 'Renamed',
      registrationCount: 99,
      teamsFormed: 5,
      formLocked: true,
      manualStatusOverride: true,
      organizerId: other._id,
      type: 'merchandise',
    });
    assert.equal(res.status, 200, res.body.message);
    const stored = await Event.findById(draft._id).lean();
    assert.equal(stored.name, 'Renamed');
    assert.equal(stored.registrationCount, 0);
    assert.equal(stored.teamsFormed, 0);
    assert.equal(stored.formLocked, false);
    assert.equal(stored.manualStatusOverride, false);
    assert.equal(stored.organizerId.toString(), organizer._id.toString());
    assert.equal(stored.type, 'normal');

    const invalid = await h.api().put(`/api/events/${draft._id}`).set(o).send({ isTeamEvent: true, minTeamSize: 4, maxTeamSize: 2 });
    assert.equal(invalid.status, 400);
    assert.match(invalid.body.message, /minTeamSize cannot be greater than maxTeamSize/);
    assert.equal((await Event.findById(draft._id).lean()).isTeamEvent, false);
  });

  it('respects published and closed lifecycle restrictions', async () => {
    const organizer = await h.makeOrganizer();
    const o = h.authHeader(organizer, 'organizer');
    const published = await h.makeEvent(organizer, { registrationLimit: 10 });
    const closed = await h.makeEvent(organizer, { status: 'Closed' });

    assert.equal((await h.api().put(`/api/events/${published._id}`).set(o).send({ name: 'New name' })).status, 400);
    assert.equal((await h.api().put(`/api/events/${published._id}`).set(o).send({ registrationLimit: 5 })).status, 400);
    assert.equal((await h.api().put(`/api/events/${published._id}`).set(o).send({ status: 'Draft' })).status, 400);
    const ok = await h.api().put(`/api/events/${published._id}`).set(o).send({ description: 'Updated', registrationCount: 42 });
    assert.equal(ok.status, 200);
    const stored = await Event.findById(published._id).lean();
    assert.equal(stored.description, 'Updated');
    assert.equal(stored.registrationCount, 0);

    assert.equal((await h.api().put(`/api/events/${published._id}`).set(o).send({ status: 'Closed' })).status, 200);
    assert.equal((await h.api().put(`/api/events/${closed._id}`).set(o).send({ description: 'x' })).status, 400);
  });

  it('rejects paid team event configurations', async () => {
    const organizer = await h.makeOrganizer();
    const o = h.authHeader(organizer, 'organizer');
    const create = await h.api().post('/api/events').set(o).send({
      name: 'Paid hackathon', description: 'd', type: 'normal', price: 200, isTeamEvent: true, minTeamSize: 2, maxTeamSize: 4,
    });
    assert.equal(create.status, 400);
    assert.match(create.body.message, /Paid team events are not supported/);

    const draft = await h.makeEvent(organizer, { status: 'Draft', isTeamEvent: true, minTeamSize: 2, maxTeamSize: 4 });
    const edit = await h.api().put(`/api/events/${draft._id}`).set(o).send({ price: 100 });
    assert.equal(edit.status, 400);
    assert.equal((await Event.findById(draft._id).lean()).price, 0);
  });
});

describe('E13 deletion cleanup', () => {
  const seedEventGraph = async (organizer) => {
    const event = await h.makeEvent(organizer, { isTeamEvent: true, minTeamSize: 1, maxTeamSize: 2 });
    const member = await h.makeParticipant();
    const team = await Team.create({
      name: `T${Date.now()}`, eventId: event._id, leaderId: member._id, members: [member._id], targetSize: 1,
      joinCode: Math.random().toString(36).slice(2, 8), isComplete: true,
    });
    await Registration.create({ ticketId: `tk${Math.random()}`, userId: member._id, eventId: event._id, teamId: team._id, registrationType: 'normal' });
    const msg = await Message.create({ teamId: team._id, senderId: member._id, text: 'hi' });
    await Notification.create({ userId: member._id, teamId: team._id, eventId: event._id, messageId: msg._id });
    return event;
  };

  it('deleting an event removes its registrations, teams, messages and notifications', async () => {
    const organizer = await h.makeOrganizer();
    const event = await seedEventGraph(organizer);
    const keep = await seedEventGraph(organizer);

    const res = await h.api().delete(`/api/events/${event._id}`).set(h.authHeader(organizer, 'organizer'));
    assert.equal(res.status, 200);
    assert.equal(await Event.countDocuments({ _id: event._id }), 0);
    assert.equal(await Registration.countDocuments({ eventId: event._id }), 0);
    assert.equal(await Team.countDocuments({ eventId: event._id }), 0);
    assert.equal(await Notification.countDocuments({ eventId: event._id }), 0);
    assert.equal(await Message.countDocuments(), 1, "only the other event's message remains");
    assert.equal(await Registration.countDocuments({ eventId: keep._id }), 1);
  });

  it('removing an organizer cleans up all dependent records but leaves other organizers intact', async () => {
    const admin = await h.makeAdmin();
    const target = await h.makeOrganizer();
    const other = await h.makeOrganizer();
    await seedEventGraph(target);
    const otherEvent = await seedEventGraph(other);
    await PasswordResetRequest.create({ organizerId: target._id, reason: 'forgot' });
    await PasswordResetRequest.create({ organizerId: other._id, reason: 'forgot' });

    const res = await h.api().delete(`/api/admin/organizers/${target._id}`).set(h.authHeader(admin, 'admin'));
    assert.equal(res.status, 200);
    assert.equal(await Organizer.countDocuments({ _id: target._id }), 0);
    assert.equal(await Event.countDocuments({ organizerId: target._id }), 0);
    assert.equal(await Team.countDocuments(), 1);
    assert.equal(await Message.countDocuments(), 1);
    assert.equal(await Notification.countDocuments(), 1);
    assert.equal(await Registration.countDocuments(), 1);
    assert.equal(await PasswordResetRequest.countDocuments({ organizerId: target._id }), 0);
    assert.equal(await PasswordResetRequest.countDocuments({ organizerId: other._id }), 1);
    assert.equal(await Event.countDocuments({ _id: otherEvent._id }), 1);
  });
});

describe('Legacy registration compatibility', () => {
  it('a legacy registration without registrationType still blocks duplicates, including concurrent ones', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { registrationCount: 1 });
    const participant = await h.makeParticipant();
    // Insert in the pre-change format directly, bypassing Mongoose defaults (no registrationType field)
    await Registration.collection.insertOne({
      ticketId: 'legacy-ticket', userId: participant._id, eventId: event._id, status: 'Registered',
      paymentStatus: 'Pending', formResponses: {}, totalAmount: 0, createdAt: new Date(), updatedAt: new Date(),
    });

    const results = await Promise.all(Array.from({ length: 5 }, () => register(participant, event)));
    assert.ok(results.every((r) => r.status === 400 && /already registered/.test(r.body.message)));
    assert.equal((await h.activeRegistrations(event._id)).length, 1);
    assert.equal((await Event.findById(event._id).lean()).registrationCount, 1);

    const teamEvent = await h.makeEvent(organizer, { isTeamEvent: true, minTeamSize: 2, maxTeamSize: 2 });
    await Registration.collection.insertOne({
      ticketId: 'legacy-team-ticket', userId: participant._id, eventId: teamEvent._id, status: 'Registered',
    });
    const team = await h.api().post('/api/teams/create').set(h.authHeader(participant, 'participant'))
      .send({ eventId: teamEvent._id, teamName: 'Legacy', targetSize: 2 });
    assert.equal(team.status, 400);
    assert.equal(await Team.countDocuments(), 0);
  });

  it('a cancelled legacy registration allows re-registration', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer);
    const participant = await h.makeParticipant();
    await Registration.collection.insertOne({
      ticketId: 'legacy-cancelled', userId: participant._id, eventId: event._id, status: 'Cancelled',
    });
    assert.equal((await register(participant, event)).status, 201);
    assert.equal((await h.activeRegistrations(event._id)).length, 1);
  });
});
