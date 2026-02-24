const Participant = require('../models/Participant');
const Organizer = require('../models/Organizer');
const Admin = require('../models/Admin');

/**
 * Find a user across all three collections by a filter object.
 *
 * Searches in order: Admin → Organizer → Participant.
 * Returns the first match with the model name attached as `role`.
 *
 * @param {Object} filter      – Mongoose query filter (e.g. { email }, { _id })
 * @param {string} selectExtra – Optional select override (e.g. '+password')
 * @returns {Promise<{ user: Document, role: string } | null>}
 *
 * Usage:
 *   const result = await findUserAcross({ email: 'a@b.com' }, '+password');
 *   if (result) { result.user, result.role } // role = 'admin'|'organizer'|'participant'
 */
const findUserAcross = async (filter, selectExtra = '') => {
  // Search order: Admin first (fewest records), then Organizer, then Participant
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

/**
 * Find a user by ID across all three collections.
 * Convenience wrapper around findUserAcross.
 *
 * @param {string} id          – The _id to search for
 * @param {string} selectExtra – Optional select override
 * @returns {Promise<{ user: Document, role: string } | null>}
 */
const findUserById = async (id, selectExtra = '') => {
  return findUserAcross({ _id: id }, selectExtra);
};

/**
 * Get the correct model for a given role string.
 * @param {string} role – 'admin' | 'organizer' | 'participant'
 * @returns {mongoose.Model}
 */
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
