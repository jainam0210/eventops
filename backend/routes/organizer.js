const express = require('express');
const {
  getMyEvents,
  getGlobalAnalytics,
  getEventAnalytics,
  getParticipants,
  exportParticipantsCSV,
  getProfile,
  updateProfile,
  reviewPayments,
  approveRejectPayment,
  requestPasswordReset,
  getMyResetRequests,
} = require('../controllers/organizerController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/events', protect, authorize('organizer'), getMyEvents);

router.get('/analytics', protect, authorize('organizer'), getGlobalAnalytics);

router.get('/events/:eventId/analytics', protect, authorize('organizer'), getEventAnalytics);

router.get('/events/:eventId/participants', protect, authorize('organizer'), getParticipants);

router.get('/events/:eventId/export', protect, authorize('organizer'), exportParticipantsCSV);

router.get('/profile', protect, authorize('organizer'), getProfile);

router.put('/profile', protect, authorize('organizer'), updateProfile);

router.get('/events/:eventId/payments', protect, authorize('organizer'), reviewPayments);

router.put('/events/:eventId/payments/:registrationId', protect, authorize('organizer'), approveRejectPayment);

router.post('/password-reset-request', protect, authorize('organizer'), requestPasswordReset);

router.get('/password-reset-requests', protect, authorize('organizer'), getMyResetRequests);

module.exports = router;
