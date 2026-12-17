const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const Event = require('../models/Event');
const Registration = require('../models/Registration');

before(h.startDb);
after(h.stopDb);
beforeEach(h.clearDb);

const decide = (organizer, event, regId, status) =>
  h.api()
    .put(`/api/organizer/events/${event._id}/payments/${regId}`)
    .set(h.authHeader(organizer, 'organizer'))
    .send({ status });

const submitPaid = async (participant, event) => {
  const res = await h.api()
    .post(`/api/registrations/${event._id}`)
    .set(h.authHeader(participant, 'participant'))
    .send({ paymentProof: h.PROOF });
  assert.equal(res.status, 201, res.body.message);
  return res.body.data._id;
};

const order = async (participant, event, merchandiseSelections) =>
  h.api()
    .post(`/api/registrations/${event._id}`)
    .set(h.authHeader(participant, 'participant'))
    .send({ merchandiseSelections, paymentReceipt: h.PROOF });

const cancel = (participant, regId) =>
  h.api().put(`/api/registrations/${regId}/cancel`).set(h.authHeader(participant, 'participant'));

const countOf = async (event) => (await Event.findById(event._id).lean()).registrationCount;

describe('ET5 payment approval', () => {
  it('approves a pending payment exactly once and rejects invalid transitions', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { price: 100 });
    const p1 = await h.makeParticipant();
    const p2 = await h.makeParticipant();
    const r1 = await submitPaid(p1, event);
    const r2 = await submitPaid(p2, event);

    let reg = await Registration.findById(r1).lean();
    assert.equal(reg.paymentStatus, 'Pending');
    assert.equal(reg.qrCode, '');
    assert.equal(await countOf(event), 0, 'a pending payment holds no seat');
    assert.equal(h.emails.sent.length, 0);

    assert.equal((await decide(organizer, event, r1, 'Refunded')).status, 400);

    const approved = await decide(organizer, event, r1, 'Approved');
    assert.equal(approved.status, 200);
    reg = await Registration.findById(r1).lean();
    assert.equal(reg.paymentStatus, 'Approved');
    assert.match(reg.qrCode, /^data:image\/png;base64,/);
    assert.equal(await countOf(event), 1);
    assert.equal(h.emails.sent.length, 1);

    assert.equal((await decide(organizer, event, r1, 'Approved')).status, 400);
    assert.equal((await decide(organizer, event, r1, 'Rejected')).status, 400);
    assert.equal(await countOf(event), 1, 'repeated decisions do not change the counter');

    assert.equal((await decide(organizer, event, r2, 'Rejected')).status, 200);
    assert.equal((await Registration.findById(r2).lean()).paymentStatus, 'Rejected');
    assert.equal((await decide(organizer, event, r2, 'Approved')).status, 400);
    assert.equal(await countOf(event), 1);
  });

  it('applies concurrent approvals of the same payment only once', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { price: 100 });
    const regId = await submitPaid(await h.makeParticipant(), event);

    const results = await Promise.all(Array.from({ length: 5 }, () => decide(organizer, event, regId, 'Approved')));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    assert.equal(results.filter((r) => r.status === 400).length, 4);
    assert.equal(await countOf(event), 1);
    assert.equal(h.emails.sent.length, 1);
  });

  it('ET9: concurrent approvals cannot exceed the registration limit', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { price: 100, registrationLimit: 1 });
    const regIds = [];
    for (let i = 0; i < 3; i++) regIds.push(await submitPaid(await h.makeParticipant(), event));

    const results = await Promise.all(regIds.map((id) => decide(organizer, event, id, 'Approved')));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    assert.equal(await countOf(event), 1);
    const approved = await Registration.countDocuments({ eventId: event._id, paymentStatus: 'Approved' });
    const pending = await Registration.countDocuments({ eventId: event._id, paymentStatus: 'Pending' });
    assert.equal(approved, 1);
    assert.equal(pending, 2, 'payments that could not be approved stay pending (no partial update)');
  });

  it('E7: an email failure after approval does not report the approval as failed', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { price: 100 });
    const regId = await submitPaid(await h.makeParticipant(), event);
    h.emails.fail = true;

    const res = await decide(organizer, event, regId, 'Approved');
    assert.equal(res.status, 200);
    assert.equal((await Registration.findById(regId).lean()).paymentStatus, 'Approved');
    assert.equal(await countOf(event), 1);
  });

  it('E7: an email failure after a free registration still returns success', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer);
    const participant = await h.makeParticipant();
    h.emails.fail = true;

    const res = await h.api().post(`/api/registrations/${event._id}`).set(h.authHeader(participant, 'participant')).send({});
    assert.equal(res.status, 201);
    assert.equal((await h.activeRegistrations(event._id)).length, 1);
    assert.equal(await countOf(event), 1);
  });
});

describe('ET6 cancellation', () => {
  it('cancelling a pending paid registration releases nothing and keeps an accurate label', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { price: 100 });
    const participant = await h.makeParticipant();
    const regId = await submitPaid(participant, event);

    assert.equal((await cancel(participant, regId)).status, 200);
    const reg = await Registration.findById(regId).lean();
    assert.equal(reg.status, 'Cancelled');
    assert.equal(reg.paymentStatus, 'Pending', 'never-approved payments are not labelled Refunded');
    assert.equal(await countOf(event), 0, 'the counter must not be decremented for a seat never allocated');

    assert.equal((await cancel(participant, regId)).status, 400);
    assert.equal((await decide(organizer, event, regId, 'Approved')).status, 400, 'cancelled registrations cannot be approved');
    assert.equal(await countOf(event), 0);
  });

  it('cancelling an approved paid registration releases its seat once', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { price: 100 });
    const participant = await h.makeParticipant();
    const regId = await submitPaid(participant, event);
    await decide(organizer, event, regId, 'Approved');
    assert.equal(await countOf(event), 1);

    const results = await Promise.all([cancel(participant, regId), cancel(participant, regId), cancel(participant, regId)]);
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    const reg = await Registration.findById(regId).lean();
    assert.equal(reg.status, 'Cancelled');
    assert.equal(reg.paymentStatus, 'Refunded');
    assert.equal(await countOf(event), 0);
  });

  it('cancelling a free registration releases its seat and allows re-registration', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeEvent(organizer, { registrationLimit: 1 });
    const participant = await h.makeParticipant();
    const p = h.authHeader(participant, 'participant');

    const first = await h.api().post(`/api/registrations/${event._id}`).set(p).send({});
    assert.equal(first.status, 201);
    assert.equal((await cancel(participant, first.body.data._id)).status, 200);
    assert.equal(await countOf(event), 0);

    const again = await h.api().post(`/api/registrations/${event._id}`).set(p).send({});
    assert.equal(again.status, 201);
    assert.equal(await countOf(event), 1);
    assert.equal((await h.activeRegistrations(event._id)).length, 1);
  });
});

describe('ET7 merchandise stock', () => {
  it('deducts stock on approval and restores it on cancellation', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeMerchEvent(organizer);
    const buyer = await h.makeParticipant();

    const res = await order(buyer, event, [
      { itemName: 'Tee', variant: 'S', quantity: 1 },
      { itemName: 'Tee', variant: 'M', quantity: 1 },
      { itemName: 'Cap', quantity: 1 },
    ]);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.totalAmount, 700);
    assert.equal(await h.stockOf(event._id, 'Tee'), 5, 'stock is not deducted at order time');

    assert.equal((await decide(organizer, event, res.body.data._id, 'Approved')).status, 200);
    assert.equal(await h.stockOf(event._id, 'Tee'), 3);
    assert.equal(await h.stockOf(event._id, 'Cap'), 0);
    assert.equal(await countOf(event), 1);

    assert.equal((await cancel(buyer, res.body.data._id)).status, 200);
    assert.equal(await h.stockOf(event._id, 'Tee'), 5);
    assert.equal(await h.stockOf(event._id, 'Cap'), 1);
    assert.equal(await countOf(event), 0);
    assert.equal((await cancel(buyer, res.body.data._id)).status, 400);
    assert.equal(await h.stockOf(event._id, 'Tee'), 5, 'a repeated cancellation does not restore stock again');
  });

  it('cancelling a pending order does not inflate stock', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeMerchEvent(organizer);
    const buyer = await h.makeParticipant();
    for (let i = 0; i < 3; i++) {
      const res = await order(buyer, event, [{ itemName: 'Tee', variant: 'S', quantity: 2 }]);
      assert.equal(res.status, 201);
      assert.equal((await cancel(buyer, res.body.data._id)).status, 200);
    }
    assert.equal(await h.stockOf(event._id, 'Tee'), 5);
    const orders = await Registration.find({ eventId: event._id }).lean();
    assert.ok(orders.every((o) => o.status === 'Cancelled' && o.paymentStatus === 'Pending'));
  });

  it('rejects insufficient stock without partially deducting a multi-item order', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeMerchEvent(organizer);
    const a = await order(await h.makeParticipant(), event, [{ itemName: 'Cap', quantity: 1 }]);
    const b = await order(await h.makeParticipant(), event, [
      { itemName: 'Tee', variant: 'S', quantity: 2 },
      { itemName: 'Cap', quantity: 1 },
    ]);
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);

    assert.equal((await decide(organizer, event, a.body.data._id, 'Approved')).status, 200);
    const failed = await decide(organizer, event, b.body.data._id, 'Approved');
    assert.equal(failed.status, 400);
    assert.match(failed.body.message, /Insufficient stock for "Cap"/);
    assert.equal(await h.stockOf(event._id, 'Tee'), 5, 'no partial deduction for the item that had stock');
    assert.equal(await h.stockOf(event._id, 'Cap'), 0);
    assert.equal((await Registration.findById(b.body.data._id).lean()).paymentStatus, 'Pending');

    const tooMany = await order(await h.makeParticipant(), event, [{ itemName: 'Tee', variant: 'S', quantity: 6 }]);
    assert.equal(tooMany.status, 400);
  });

  it('concurrent approvals for the last unit never drive stock negative', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeMerchEvent(organizer);
    const ids = [];
    for (let i = 0; i < 4; i++) {
      const res = await order(await h.makeParticipant(), event, [{ itemName: 'Cap', quantity: 1 }]);
      ids.push(res.body.data._id);
    }
    const results = await Promise.all(ids.map((id) => decide(organizer, event, id, 'Approved')));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    assert.equal(await h.stockOf(event._id, 'Cap'), 0);
    assert.equal(await Registration.countDocuments({ eventId: event._id, paymentStatus: 'Approved' }), 1);
  });

  it('validates quantities', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeMerchEvent(organizer);
    const buyer = await h.makeParticipant();
    for (const quantity of [0, -1, 1.5, 'two']) {
      const res = await order(buyer, event, [{ itemName: 'Tee', variant: 'S', quantity }]);
      assert.equal(res.status, 400, `quantity ${quantity}`);
    }
    assert.equal(await Registration.countDocuments(), 0);
  });
});

describe('E19 merchandise purchase limit', () => {
  it('applies the limit per user across active orders', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeMerchEvent(organizer, {
      merchandiseConfig: { items: [{ name: 'Tee', variants: [], price: 300, stock: 50 }], purchaseLimit: 3 },
    });
    const buyer = await h.makeParticipant();
    const other = await h.makeParticipant();

    const first = await order(buyer, event, [{ itemName: 'Tee', quantity: 2 }]);
    assert.equal(first.status, 201);
    const second = await order(buyer, event, [{ itemName: 'Tee', quantity: 2 }]);
    assert.equal(second.status, 400);
    assert.match(second.body.message, /Purchase limit is 3 items per user/);
    assert.equal((await order(other, event, [{ itemName: 'Tee', quantity: 3 }])).status, 201, 'limits are per user');

    assert.equal((await cancel(buyer, first.body.data._id)).status, 200);
    assert.equal((await order(buyer, event, [{ itemName: 'Tee', quantity: 3 }])).status, 201, 'cancelled orders do not count');
  });
});

describe('E19 purchase limit under concurrency', () => {
  it('concurrent orders by one user cannot jointly exceed the per-user limit', async () => {
    const organizer = await h.makeOrganizer();
    const event = await h.makeMerchEvent(organizer, {
      merchandiseConfig: { items: [{ name: 'Tee', variants: [], price: 300, stock: 50 }], purchaseLimit: 3 },
    });
    const buyer = await h.makeParticipant();

    const results = await Promise.all(Array.from({ length: 6 }, () => order(buyer, event, [{ itemName: 'Tee', quantity: 2 }])));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.ok(results.filter((r) => r.status !== 201).every((r) => r.status === 400));
    const orders = await Registration.find({ userId: buyer._id, eventId: event._id, status: { $ne: 'Cancelled' } }).lean();
    const total = orders.reduce((sum, o) => sum + o.merchandiseSelections.reduce((s, m) => s + m.quantity, 0), 0);
    assert.equal(total, 2);
  });
});
