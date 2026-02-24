const express = require('express');
const { createOrganizer, listOrganizers, addOrganizer, removeOrganizer, resetOrganizerPassword, getPasswordResetRequests, processPasswordResetRequest, setOrganizerAccountStatus, permanentlyDeleteOrganizer } = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * All routes below require:
 *   1. A valid JWT (protect middleware)
 *   2. The user's role to be "admin" (authorize middleware)
 */

/**
 * @route   POST /api/admin/create-organizer
 * @desc    Create a new Organizer account (legacy – manual email & password)
 * @access  Private – Admin only
 * @body    { name, email, password, contact? }
 */
router.post('/create-organizer', protect, authorize('admin'), createOrganizer);

/**
 * @route   POST /api/admin/organizers
 * @desc    Create Organizer with auto-generated email & password
 * @access  Private – Admin only
 * @body    { name, category?, description? }
 */
router.post('/organizers', protect, authorize('admin'), addOrganizer);

/**
 * @route   GET /api/admin/organizers
 * @desc    List all organizer accounts
 * @access  Private – Admin only
 */
router.get('/organizers', protect, authorize('admin'), listOrganizers);

/**
 * @route   DELETE /api/admin/organizers/:id
 * @desc    Remove organizer + cascade delete their events & registrations
 * @access  Private – Admin only
 */
router.delete('/organizers/:id', protect, authorize('admin'), removeOrganizer);

/**
 * @route   POST /api/admin/organizers/:id/reset-password
 * @desc    Reset an organizer's password to a new random value
 * @access  Private – Admin only
 */
router.post('/organizers/:id/reset-password', protect, authorize('admin'), resetOrganizerPassword);

/**
 * @route   GET /api/admin/password-reset-requests
 * @desc    Get all password reset requests (optionally filter by status)
 * @access  Private – Admin only
 * @query   ?status=Pending
 */
router.get('/password-reset-requests', protect, authorize('admin'), getPasswordResetRequests);

/**
 * @route   PUT /api/admin/password-reset-requests/:id
 * @desc    Approve or reject a password reset request
 * @access  Private – Admin only
 * @body    { status: 'Approved' | 'Rejected', comments?: String }
 */
router.put('/password-reset-requests/:id', protect, authorize('admin'), processPasswordResetRequest);

/**
 * @route   PATCH /api/admin/organizers/:id/account-status
 * @desc    Set organizer account status (Active or Disabled)
 * @access  Private – Admin only
 * @body    { status: 'Active' | 'Disabled' }
 */
router.patch('/organizers/:id/account-status', protect, authorize('admin'), setOrganizerAccountStatus);

/**
 * @route   DELETE /api/admin/organizers/:id/permanent
 * @desc    Permanently delete organizer and all associated data
 * @access  Private – Admin only
 */
router.delete('/organizers/:id/permanent', protect, authorize('admin'), permanentlyDeleteOrganizer);

module.exports = router;
