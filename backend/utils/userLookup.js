const Participant = require('../models/Participant');
const Organizer = require('../models/Organizer');
const Admin = require('../models/Admin');

// Searches admin, organizer, and participant collections in order and returns the first match
const findUserAcross = async (filter, selectExtra = '') => {
  
  const models = [
    { Model: Admin, role: 'admin' },
    { Model: Organizer, role: 'organizer' },
    { Model: Participant, role: 'participant' },
  ];

  for (const { Model, role } of models) {
    const query = Model.findOne(filter);
    if (selectExtra) query.select(selectExtra);
    const user = await query;
    if (user) return { user, role };
  }

  return null;
};

// Finds a user by _id across all three collections
const findUserById = async (id, selectExtra = '') => {
  return findUserAcross({ _id: id }, selectExtra);
};

// Returns the Mongoose model that corresponds to a given role string
const getModelForRole = (role) => {
  switch (role) {
    case 'admin':
      return Admin;
    case 'organizer':
      return Organizer;
    case 'participant':
      return Participant;
    default:
      throw new Error(`Unknown role: ${role}`);
  }
};

module.exports = {
  findUserAcross,
  findUserById,
  getModelForRole,
  Participant,
  Organizer,
  Admin,
};
