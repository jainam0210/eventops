const mongoose = require('mongoose');

// An error carrying an HTTP status whose message is safe to return to the client.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

// Runs `work(session)` inside a MongoDB transaction and returns its result.
// Transient errors (e.g. write conflicts between concurrent requests) are retried by the driver,
// so `work` must re-read any state it depends on through the session.
// Transactions require a replica set or sharded cluster (MongoDB Atlas qualifies; a standalone mongod does not).
const runInTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

module.exports = { HttpError, runInTransaction };
