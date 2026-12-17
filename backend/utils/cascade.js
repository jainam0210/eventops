const Event = require('../models/Event');
const Registration = require('../models/Registration');
const Team = require('../models/Team');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const PasswordResetRequest = require('../models/PasswordResetRequest');
const Organizer = require('../models/Organizer');

// Deletes the given events and every record that only exists because of them
const deleteEventsCascade = async (eventIds, session) => {
  if (!eventIds.length) return;
  const teams = await Team.find({ eventId: { $in: eventIds } }).select('_id').session(session);
  const teamIds = teams.map((t) => t._id);

  await Message.deleteMany({ teamId: { $in: teamIds } }, { session });
  await Notification.deleteMany(
    { $or: [{ teamId: { $in: teamIds } }, { eventId: { $in: eventIds } }] },
    { session }
  );
  await Team.deleteMany({ eventId: { $in: eventIds } }, { session });
  await Registration.deleteMany({ eventId: { $in: eventIds } }, { session });
  await Event.deleteMany({ _id: { $in: eventIds } }, { session });
};

// Deletes an organizer together with their events, the events' dependent records and their reset requests.
// Returns the number of events removed.
const deleteOrganizerCascade = async (organizerId, session) => {
  const events = await Event.find({ organizerId }).select('_id').session(session);
  await deleteEventsCascade(events.map((e) => e._id), session);
  await PasswordResetRequest.deleteMany({ organizerId }, { session });
  await Organizer.deleteOne({ _id: organizerId }, { session });
  return events.length;
};

module.exports = { deleteEventsCascade, deleteOrganizerCascade };
