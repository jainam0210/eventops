const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Participant = require('../models/Participant');
const { HttpError } = require('./transaction');

const PAID_TEAM_EVENT_MESSAGE =
  'Paid team events are not supported: team registration has no payment verification step. Set the price to 0 or disable team registration.';

// True for normal team events that charge a fee, a configuration the team workflow cannot collect payment for
const isPaidTeamEvent = (event) =>
  event.type === 'normal' && !!event.isTeamEvent && Number(event.price || 0) > 0;

// Throws an HttpError when the event is not currently accepting registrations
const assertRegistrationOpen = (event) => {
  if (event.status === 'Draft') {
    throw new HttpError(400, 'This event has not been published yet. Registration is not open.');
  }
  if (event.status !== 'Published' && event.status !== 'Ongoing') {
    throw new HttpError(400, 'Registration is closed.');
  }
  if (event.computedStatus === 'Completed') {
    throw new HttpError(400, 'This event has already ended. Registration is closed.');
  }
  if (event.registrationDeadline && new Date() > new Date(event.registrationDeadline)) {
    throw new HttpError(400, 'Registration deadline has passed');
  }
};

// Atomically adds `seats` to registrationCount; when enforceLimit is set the update only applies if the
// configured registrationLimit (0 or unset = unlimited) would not be exceeded. Returns false when full.
const reserveSeats = async (eventId, seats, session, { enforceLimit = true } = {}) => {
  const filter = { _id: eventId };
  if (enforceLimit) {
    filter.$or = [
      { registrationLimit: null },
      { registrationLimit: { $lte: 0 } },
      {
        $expr: {
          $lte: [{ $add: [{ $ifNull: ['$registrationCount', 0] }, seats] }, '$registrationLimit'],
        },
      },
    ];
  }
  const result = await Event.updateOne(
    filter,
    { $inc: { registrationCount: seats }, $set: { formLocked: true } },
    { session }
  );
  return result.matchedCount === 1;
};

// Decrements a counter field by `amount` without letting it go below zero
const decrementCounter = async (eventId, field, amount, session) => {
  if (amount <= 0) return;
  const result = await Event.updateOne(
    { _id: eventId, [field]: { $gte: amount } },
    { $inc: { [field]: -amount } },
    { session }
  );
  if (result.matchedCount === 0) {
    await Event.updateOne({ _id: eventId }, { $set: { [field]: 0 } }, { session });
  }
};

// Releases previously reserved seats (and optionally a formed team) on an event
const releaseSeats = async (eventId, seats, session, { teams = 0 } = {}) => {
  await decrementCounter(eventId, 'registrationCount', seats, session);
  await decrementCounter(eventId, 'teamsFormed', teams, session);
};

// Sums selected quantities per merchandise item (stock is tracked per item, not per variant)
const totalsByItem = (selections) => {
  const totals = new Map();
  for (const sel of selections || []) {
    totals.set(sel.itemName, (totals.get(sel.itemName) || 0) + sel.quantity);
  }
  return [...totals.entries()];
};

// Applies a stock delta to every selected item in a single atomic update of the event document.
// When `requireStock` is set, the update only applies if every item has enough stock.
const changeStock = async (eventId, selections, sign, session, requireStock) => {
  const totals = totalsByItem(selections);
  if (totals.length === 0) return true;

  const filter = { _id: eventId };
  if (requireStock) {
    filter.$and = totals.map(([name, qty]) => ({
      'merchandiseConfig.items': { $elemMatch: { name, stock: { $gte: qty } } },
    }));
  }
  const inc = {};
  const arrayFilters = [];
  totals.forEach(([name, qty], i) => {
    inc[`merchandiseConfig.items.$[m${i}].stock`] = sign * qty;
    arrayFilters.push({ [`m${i}.name`]: name });
  });

  const result = await Event.updateOne(filter, { $inc: inc }, { session, arrayFilters });
  return result.matchedCount === 1;
};

// Deducts stock for all items of an order or none. Returns null on success,
// otherwise the name of the first item without enough stock.
const deductStock = async (eventId, selections, session) => {
  if (await changeStock(eventId, selections, -1, session, true)) return null;
  const event = await Event.findById(eventId).select('merchandiseConfig').session(session);
  const items = event?.merchandiseConfig?.items || [];
  const short = totalsByItem(selections).find(([name, qty]) => {
    const item = items.find((i) => i.name === name);
    return !item || item.stock < qty;
  });
  return short ? short[0] : 'selected item';
};

// Returns previously deducted stock for an order
const restoreStock = (eventId, selections, session) =>
  changeStock(eventId, selections, 1, session, false);

// Writes to the participant's own document inside the caller's transaction. Concurrent transactions for the
// same participant then hit a write conflict and are retried one after another by the driver, so per-user
// rules re-checked after this call (purchase limits, one team per event) see each other's committed writes.
// Side effect: the participant's updatedAt timestamp is refreshed.
const lockParticipant = async (userId, session) => {
  await Participant.updateOne({ _id: userId }, { $set: { updatedAt: new Date() } }, { session });
};

// Total merchandise quantity in the participant's active (pending or approved) orders for an event
const activeMerchandiseQuantity = async (userId, eventId, session) => {
  const orders = await Registration.find({
    userId,
    eventId,
    status: { $ne: 'Cancelled' },
    paymentStatus: { $in: ['Pending', 'Approved'] },
  })
    .select('merchandiseSelections')
    .session(session || null);
  return orders.reduce(
    (sum, order) => sum + (order.merchandiseSelections || []).reduce((s, m) => s + (m.quantity || 0), 0),
    0
  );
};

const isBlank = (value) =>
  value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

// Validates custom form answers (keyed by field label, as the frontend submits them) against the
// event's formSchema. Returns only the answers for fields defined in the schema.
const validateFormResponses = (formSchema, responses) => {
  const fields = Array.isArray(formSchema) ? formSchema : [];
  if (fields.length === 0) return {};

  if (
    responses !== undefined &&
    responses !== null &&
    (typeof responses !== 'object' || Array.isArray(responses))
  ) {
    throw new HttpError(400, 'formResponses must be an object');
  }
  const input = responses || {};
  const clean = {};

  for (const field of fields) {
    const { label, fieldType } = field;
    const value = input[label];
    const missing = isBlank(value) || (fieldType === 'checkbox' && value === false);

    if (missing) {
      if (field.required) throw new HttpError(400, `"${label}" is required`);
      if (value !== undefined) clean[label] = value;
      continue;
    }

    switch (fieldType) {
      case 'text':
        if (typeof value !== 'string' && typeof value !== 'number') {
          throw new HttpError(400, `"${label}" must be text`);
        }
        break;
      case 'number':
        if (
          (typeof value !== 'string' && typeof value !== 'number') ||
          !Number.isFinite(Number(value))
        ) {
          throw new HttpError(400, `"${label}" must be a number`);
        }
        break;
      case 'dropdown':
        if (!(field.options || []).includes(value)) {
          throw new HttpError(400, `"${label}" must be one of: ${(field.options || []).join(', ')}`);
        }
        break;
      case 'checkbox':
        if (typeof value !== 'boolean') {
          throw new HttpError(400, `"${label}" must be true or false`);
        }
        break;
      case 'file':
        if (
          typeof value !== 'object' ||
          typeof value.base64 !== 'string' ||
          !value.base64.startsWith('data:')
        ) {
          throw new HttpError(400, `"${label}" must be an uploaded file`);
        }
        break;
      default:
        break;
    }
    clean[label] = value;
  }
  return clean;
};

module.exports = {
  PAID_TEAM_EVENT_MESSAGE,
  isPaidTeamEvent,
  assertRegistrationOpen,
  reserveSeats,
  releaseSeats,
  totalsByItem,
  deductStock,
  restoreStock,
  validateFormResponses,
  lockParticipant,
  activeMerchandiseQuantity,
};
