const express = require('express');
const { createOrganizer, listOrganizers, addOrganizer, removeOrganizer, resetOrganizerPassword, getPasswordResetRequests, processPasswordResetRequest, setOrganizerAccountStatus, permanentlyDeleteOrganizer } = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/create-organizer', protect, authorize('admin'), createOrganizer);

router.post('/organizers', protect, authorize('admin'), addOrganizer);

router.get('/organizers', protect, authorize('admin'), listOrganizers);

router.delete('/organizers/:id', protect, authorize('admin'), removeOrganizer);

router.post('/organizers/:id/reset-password', protect, authorize('admin'), resetOrganizerPassword);

router.get('/password-reset-requests', protect, authorize('admin'), getPasswordResetRequests);

router.put('/password-reset-requests/:id', protect, authorize('admin'), processPasswordResetRequest);

router.patch('/organizers/:id/account-status', protect, authorize('admin'), setOrganizerAccountStatus);

router.delete('/organizers/:id/permanent', protect, authorize('admin'), permanentlyDeleteOrganizer);

module.exports = router;
