const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Team = require('../models/Team');

before(h.startDb);
after(h.stopDb);
beforeEach(h.clearDb);

const teamEvent = (organizer, overrides = {}) =>
  h.makeEvent(organizer, { isTeamEvent: true, minTeamSize: 2, maxTeamSize: 3, ...overrides });

const createTeam = (participant, event, body = {}) =>
  h.api()
    .post('/api/teams/create')
    .set(h.authHeader(participant, 'participant'))
    .send({ eventId: event._id, teamName: `Team ${Math.random()}`, targetSize: 2, ...body });

const joinTeam = (participant, event, joinCode) =>
  h.api().post('/api/teams/join').set(h.authHeader(participant, 'participant')).send({ eventId: event._id, joinCode });

const eventState = (event) => Event.findById(event._id).lean();

describe('ET12 team registration', () => {
  it('issues registrations for every member when the team reaches its target size', async () => {
    const organizer = await h.makeOrganizer();
    const event = await teamEvent(organizer);
    const leader = await h.makeParticipant();
    const member = await h.makeParticipant();

    const created = await createTeam(leader, event);
    assert.equal(created.status, 201);
    assert.equal(await Registration.countDocuments(), 0, 'no tickets before the team is complete');

    const joined = await joinTeam(member, event, created.body.joinCode);
    assert.equal(joined.status, 200);
    assert.equal(joined.body.teamCompleted, true);

    const regs = await h.activeRegistrations(event._id);
    assert.equal(regs.length, 2);
    assert.ok(regs.every((r) => r.qrCode.startsWith('data:image/png') && r.teamSize === 2));
    const state = await eventState(event);
    assert.equal(state.registrationCount, 2);
    assert.equal(state.teamsFormed, 1);
    assert.equal(h.emails.sent.length, 2);
  });

  it('enforces membership and size rules', async () => {
    const organizer = await h.makeOrganizer();
    const event = await teamEvent(organizer);
    const leader = await h.makeParticipant();
    const created = await createTeam(leader, event);

    assert.match((await createTeam(leader, event)).body.message, /already in team/);
    assert.match((await joinTeam(leader, event, created.body.joinCode)).body.message, /already in team/);
    assert.equal((await createTeam(await h.makeParticipant(), event, { targetSize: 4 })).status, 400);
    assert.equal((await createTeam(await h.makeParticipant(), event, { targetSize: 1 })).status, 400);
    assert.equal((await joinTeam(await h.makeParticipant(), event, 'NOPE00')).status, 404);
    assert.equal(
      (await h.api().post(`/api/registrations/${event._id}`).set(h.authHeader(leader, 'participant')).send({ teamName: 'x', teamMembers: ['a', 'b'] })).status,
      400,
      'team events cannot bypass the join-code workflow'
    );
    assert.equal(await Team.countDocuments(), 1);
  });

  it('applies event availability rules to team creation and joining', async () => {
    const organizer = await h.makeOrganizer();
    const leader = await h.makeParticipant();
    const now = Date.now();

    const draft = await teamEvent(organizer, { status: 'Draft' });
    const pastDeadline = await teamEvent(organizer, { registrationDeadline: new Date(now - h.DAY) });
    const ended = await teamEvent(organizer, {
      registrationDeadline: undefined, startDate: new Date(now - 3 * h.DAY), endDate: new Date(now - h.DAY),
    });
    assert.match((await createTeam(leader, draft)).body.message, /not been published/);
    assert.match((await createTeam(leader, pastDeadline)).body.message, /deadline has passed/);
    assert.match((await createTeam(leader, ended)).body.message, /already ended/);

    // A team formed while open cannot be joined after the deadline passes
    const open = await teamEvent(organizer);
    const created = await createTeam(leader, open);
    await Event.updateOne({ _id: open._id }, { registrationDeadline: new Date(now - 1000) });
    assert.equal((await joinTeam(await h.makeParticipant(), open, created.body.joinCode)).status, 400);
    assert.equal(await Registration.countDocuments(), 0);
  });

  it('refuses paid team events instead of issuing free tickets', async () => {
    const organizer = await h.makeOrganizer();
    // Inserted directly: such events can no longer be created through the API
    const paid = await teamEvent(organizer, { price: 150 });
    const res = await createTeam(await h.makeParticipant(), paid);
    assert.equal(res.status, 400);
    assert.match(res.body.message, /Paid team events are not supported/);
    assert.equal(await Team.countDocuments(), 0);
  });

  it('concurrent joins cannot overfill a team', async () => {
    const organizer = await h.makeOrganizer();
    const event = await teamEvent(organizer);
    const created = await createTeam(await h.makeParticipant(), event);
    const joiners = await Promise.all(Array.from({ length: 4 }, () => h.makeParticipant()));

    const results = await Promise.all(joiners.map((p) => joinTeam(p, event, created.body.joinCode)));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    const team = await Team.findById(created.body.data._id).lean();
    assert.equal(team.members.length, 2);
    assert.equal((await h.activeRegistrations(event._id)).length, 2);
    assert.equal((await eventState(event)).registrationCount, 2);
  });

  it('rolls back a team completion that would exceed capacity', async () => {
    const organizer = await h.makeOrganizer();
    const event = await teamEvent(organizer, { registrationLimit: 2 });
    const a = await createTeam(await h.makeParticipant(), event);
    const b = await createTeam(await h.makeParticipant(), event);

    const results = await Promise.all([
      joinTeam(await h.makeParticipant(), event, a.body.joinCode),
      joinTeam(await h.makeParticipant(), event, b.body.joinCode),
    ]);
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    assert.equal(results.filter((r) => r.status === 400).length, 1);

    const state = await eventState(event);
    assert.equal(state.registrationCount, 2);
    assert.equal(state.teamsFormed, 1);
    assert.equal((await h.activeRegistrations(event._id)).length, 2);
    const teams = await Team.find({ eventId: event._id }).lean();
    const incomplete = teams.find((t) => !t.isComplete);
    assert.equal(incomplete.members.length, 1, 'the failed join was rolled back');
  });

  it('only the leader cancels a team, which releases seats and frees the members', async () => {
    const organizer = await h.makeOrganizer();
    const event = await teamEvent(organizer);
    const leader = await h.makeParticipant();
    const member = await h.makeParticipant();
    const created = await createTeam(leader, event);
    await joinTeam(member, event, created.body.joinCode);
    const memberReg = await Registration.findOne({ userId: member._id }).lean();
    const leaderReg = await Registration.findOne({ userId: leader._id }).lean();

    assert.equal((await h.api().put(`/api/registrations/${memberReg._id}/cancel`).set(h.authHeader(member, 'participant'))).status, 403);
    assert.equal((await h.activeRegistrations(event._id)).length, 2);

    const res = await h.api().put(`/api/registrations/${leaderReg._id}/cancel`).set(h.authHeader(leader, 'participant'));
    assert.equal(res.status, 200);
    assert.equal((await h.activeRegistrations(event._id)).length, 0);
    const state = await eventState(event);
    assert.equal(state.registrationCount, 0);
    assert.equal(state.teamsFormed, 0);
    assert.equal((await h.api().put(`/api/registrations/${leaderReg._id}/cancel`).set(h.authHeader(leader, 'participant'))).status, 400);

    // Former members can register again with a new team
    const again = await createTeam(member, event);
    assert.equal(again.status, 201);
    assert.equal((await joinTeam(leader, event, again.body.joinCode)).status, 200);
    assert.equal((await eventState(event)).registrationCount, 2);
  });

  it('validates the team registration form filled by the leader', async () => {
    const organizer = await h.makeOrganizer();
    const event = await teamEvent(organizer, { formSchema: [{ label: 'College', fieldType: 'text', required: true }] });
    const leader = await h.makeParticipant();
    const missing = await createTeam(leader, event, { formResponses: {} });
    assert.equal(missing.status, 400);
    assert.match(missing.body.message, /"College" is required/);
    assert.equal((await createTeam(leader, event, { formResponses: { College: 'IIIT' } })).status, 201);
  });
});

describe('One team per participant under concurrency', () => {
  it('concurrent team creations by one participant create a single team', async () => {
    const organizer = await h.makeOrganizer();
    const event = await teamEvent(organizer);
    const leader = await h.makeParticipant();

    const results = await Promise.all(Array.from({ length: 5 }, (_, i) => createTeam(leader, event, { teamName: `Race ${i}` })));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(await Team.countDocuments({ eventId: event._id, members: leader._id }), 1);
  });

  it('one participant joining several teams concurrently ends up in exactly one', async () => {
    const organizer = await h.makeOrganizer();
    const event = await teamEvent(organizer, { maxTeamSize: 3 });
    const codes = [];
    for (let i = 0; i < 8; i++) {
      const created = await createTeam(await h.makeParticipant(), event, { targetSize: 3 });
      codes.push(created.body.joinCode);
    }
    const joiner = await h.makeParticipant();

    const results = await Promise.all(codes.map((code) => joinTeam(joiner, event, code)));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    assert.equal(await Team.countDocuments({ eventId: event._id, members: joiner._id }), 1);
  });
});
