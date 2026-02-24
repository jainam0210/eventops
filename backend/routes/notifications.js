const express = require('express');
const {
  getNotifications,
  markAsRead,
  markAllRead,
  deleteNotification,
} = require('../controllers/notificationController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * @route   GET /api/notifications
 * @desc    Get all notifications for the logged-in participant
 * @access  Private – Participant
 * @query   unreadOnly=true (optional)
 */
router.get('/', protect, authorize('participant'), getNotifications);

/**
 * @route   PUT /api/notifications/read-all
 * @desc    Mark all notifications as read
 * @access  Private – Participant
 */
router.put('/read-all', protect, authorize('participant'), markAllRead);

/**
 * @route   PUT /api/notifications/:id/read
 * @desc    Mark a single notification as read
 * @access  Private – Participant
 */
router.put('/:id/read', protect, authorize('participant'), markAsRead);

/**
 * @route   DELETE /api/notifications/:id
 * @desc    Delete a single notification
 * @access  Private – Participant
 */
router.delete('/:id', protect, authorize('participant'), deleteNotification);

module.exports = router;
