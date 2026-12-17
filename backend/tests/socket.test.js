const { describe, it, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { io: connect } = require('socket.io-client');
const h = require('./helpers');
const Team = require('../models/Team');
const Message = require('../models/Message');
const { isSafeHttpUrl } = require('../socket/chatHandler');

let baseUrl;
const sockets = [];

before(async () => {
  await h.startDb();
  await new Promise((resolve) => h.server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${h.server.address().port}`;
});
after(h.stopDb);
beforeEach(h.clearDb);
afterEach(() => {
  while (sockets.length) sockets.pop().close();
});

const open = (token) => {
  const socket = connect(baseUrl, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false, forceNew: true });
  sockets.push(socket);
  return socket;
};

const waitFor = (socket, event, ms = 2000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for "${event}"`)), ms);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

// Resolves true if the event is NOT received within the window
const staysSilent = (socket, event, ms = 400) =>
  new Promise((resolve) => {
    const handler = () => resolve(false);
    socket.once(event, handler);
    setTimeout(() => {
      socket.off(event, handler);
      resolve(true);
    }, ms);
  });

const connected = async (user, role) => {
  const socket = open(h.tokenFor(user, role));
  await waitFor(socket, 'connect');
  return socket;
};

const setup = async () => {
  const organizer = await h.makeOrganizer();
  const event = await h.makeEvent(organizer, { isTeamEvent: true, minTeamSize: 2, maxTeamSize: 2 });
  const alice = await h.makeParticipant();
  const bob = await h.makeParticipant();
  const mallory = await h.makeParticipant();
  const team = await Team.create({
    name: 'Chatters', eventId: event._id, leaderId: alice._id, members: [alice._id, bob._id], targetSize: 2, joinCode: 'CHAT01',
  });
  return { organizer, alice, bob, mallory, team, teamId: team._id.toString() };
};

describe('ET13 Socket.IO authorization', () => {
  it('rejects connections without a valid token or from disabled organizers', async () => {
    const noToken = open(null);
    assert.match((await waitFor(noToken, 'connect_error')).message, /no token/);

    const badToken = open('garbage');
    assert.match((await waitFor(badToken, 'connect_error')).message, /invalid token/);

    const disabled = await h.makeOrganizer({ accountStatus: 'Disabled' });
    const disabledSocket = open(h.tokenFor(disabled, 'organizer'));
    assert.match((await waitFor(disabledSocket, 'connect_error')).message, /account disabled/);
  });

  it('non-members cannot join, read, post to, type in or leave a team room', async () => {
    const { alice, bob, mallory, teamId } = await setup();
    const a = await connected(alice, 'participant');
    const b = await connected(bob, 'participant');
    const m = await connected(mallory, 'participant');

    a.emit('joinTeamRoom', { teamId });
    await waitFor(a, 'onlineUsers');
    b.emit('joinTeamRoom', { teamId });
    await waitFor(b, 'onlineUsers');

    m.emit('joinTeamRoom', { teamId });
    assert.match((await waitFor(m, 'error')).message, /not a member/);

    m.emit('sendMessage', { teamId, text: 'intrusion' });
    assert.match((await waitFor(m, 'error')).message, /not a member/);

    const typingSilent = staysSilent(a, 'userTyping');
    m.emit('typing', { teamId, isTyping: true });
    assert.equal(await typingSilent, true, 'outsider typing must not reach members');

    const leftSilent = staysSilent(a, 'userLeft');
    m.emit('leaveTeamRoom', { teamId });
    assert.equal(await leftSilent, true, 'outsider cannot broadcast leave notices');

    const outsiderSilent = staysSilent(m, 'newMessage');
    const received = waitFor(b, 'newMessage');
    a.emit('sendMessage', { teamId, text: 'hello team' });
    assert.equal((await received).text, 'hello team');
    assert.equal(await outsiderSilent, true, 'outsider does not receive team messages');

    const typingSeen = waitFor(b, 'userTyping');
    a.emit('typing', { teamId, isTyping: true });
    assert.equal((await typingSeen).isTyping, true, 'members still see typing indicators');

    const stored = await Message.find({ teamId }).lean();
    assert.deepEqual(stored.map((msg) => msg.text), ['hello team']);
  });

  it('re-checks membership after joining: removed members can no longer post', async () => {
    const { alice, bob, team, teamId } = await setup();
    const a = await connected(alice, 'participant');
    const b = await connected(bob, 'participant');
    a.emit('joinTeamRoom', { teamId });
    await waitFor(a, 'onlineUsers');
    b.emit('joinTeamRoom', { teamId });
    await waitFor(b, 'onlineUsers');

    await Team.updateOne({ _id: team._id }, { $pull: { members: bob._id } });

    b.emit('sendMessage', { teamId, text: 'still here?' });
    assert.match((await waitFor(b, 'error')).message, /not a member/);
    const typingSilent = staysSilent(a, 'userTyping');
    b.emit('typing', { teamId, isTyping: true });
    assert.equal(await typingSilent, true, 'the removed socket was taken out of the room');
    assert.equal(await Message.countDocuments({ teamId }), 0);
  });
});

describe('E18 chat link validation', () => {
  it('only http(s) links can be shared', async () => {
    const { alice, teamId } = await setup();
    const a = await connected(alice, 'participant');
    a.emit('joinTeamRoom', { teamId });
    await waitFor(a, 'onlineUsers');

    for (const url of ['javascript:alert(1)', 'data:text/html,<script>x</script>', 'not a url']) {
      a.emit('shareLink', { teamId, url });
      assert.match((await waitFor(a, 'error')).message, /Only http/);
    }
    assert.equal(await Message.countDocuments(), 0);

    const shared = waitFor(a, 'newMessage');
    a.emit('shareLink', { teamId, url: 'https://example.com/slides', text: 'Slides' });
    const msg = await shared;
    assert.equal(msg.messageType, 'link');
    assert.equal(msg.fileUrl, 'https://example.com/slides');
    assert.equal(await Message.countDocuments({ messageType: 'link' }), 1);
  });

  it('isSafeHttpUrl accepts only absolute http(s) URLs', () => {
    assert.equal(isSafeHttpUrl('https://example.com'), true);
    assert.equal(isSafeHttpUrl('http://localhost:3000/x'), true);
    assert.equal(isSafeHttpUrl('JavaScript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('/relative/path'), false);
    assert.equal(isSafeHttpUrl(`https://example.com/${'a'.repeat(3000)}`), false);
  });
});
