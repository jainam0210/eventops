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

/**
 * All organizer routes require:
 *   1. Valid JWT token (protect)
 *   2. Organizer role (authorize('organizer'))
 */

/**
 * @route   GET /api/organizer/events
 * @desc    Get all events created by the logged-in organizer
 * @access  Private – Organizer
 * @query   ?status=Published  – filter by event status
 * @query   ?sort=startDate    – sort field
 */
router.get('/events', protect, authorize('organizer'), getMyEvents);

/**
 * @route   GET /api/organizer/analytics
 * @desc    Global analytics across all organizer's events
 * @access  Private – Organizer
 */
router.get('/analytics', protect, authorize('organizer'), getGlobalAnalytics);

/**
 * @route   GET /api/organizer/events/:eventId/analytics
 * @desc    Analytics for a single event (registrations, attendance, revenue)
 * @access  Private – Organizer (event owner)
 */
router.get('/events/:eventId/analytics', protect, authorize('organizer'), getEventAnalytics);

/**
 * @route   GET /api/organizer/events/:eventId/participants
 * @desc    List participants with search & filter support
 * @access  Private – Organizer (event owner)
 * @query   ?search=john         – search by name/email
 * @query   ?status=Registered   – filter by registration status
 * @query   ?attendance=attended – filter by attendance
 * @query   ?page=1&limit=20     – pagination
 */
router.get('/events/:eventId/participants', protect, authorize('organizer'), getParticipants);

/**
 * @route   GET /api/organizer/events/:eventId/export
 * @desc    Export participants as CSV file download
 * @access  Private – Organizer (event owner)
 */
router.get('/events/:eventId/export', protect, authorize('organizer'), exportParticipantsCSV);

/**
 * @route   GET /api/organizer/profile
 * @desc    Get the logged-in organizer's profile
 * @access  Private – Organizer
 */
router.get('/profile', protect, authorize('organizer'), getProfile);

/**
 * @route   PUT /api/organizer/profile
 * @desc    Update organizer profile (name, category, description, contactEmail, contactNumber, discordWebhookUrl)
 * @access  Private – Organizer
 */
router.put('/profile', protect, authorize('organizer'), updateProfile);

/**
 * @route   GET /api/organizer/events/:eventId/payments
 * @desc    Get all pending merchandise payment registrations for review
 * @access  Private – Organizer (event owner)
 */
router.get('/events/:eventId/payments', protect, authorize('organizer'), reviewPayments);

/**
 * @route   PUT /api/organizer/events/:eventId/payments/:registrationId
 * @desc    Approve or reject a merchandise payment
 * @access  Private – Organizer (event owner)
 * @body    { status: 'Approved' | 'Rejected' }
 */
router.put('/events/:eventId/payments/:registrationId', protect, authorize('organizer'), approveRejectPayment);

/**
 * @route   POST /api/organizer/password-reset-request
 * @desc    Submit a password reset request to admin
 * @access  Private – Organizer
 * @body    { reason: String }
 */
router.post('/password-reset-request', protect, authorize('organizer'), requestPasswordReset);

/**
 * @route   GET /api/organizer/password-reset-requests
 * @desc    Get the organizer's own password reset request history
 * @access  Private – Organizer
 */
router.get('/password-reset-requests', protect, authorize('organizer'), getMyResetRequests);

module.exports = router;
