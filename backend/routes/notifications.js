const express = require('express');
const {
  getNotifications,
  markAsRead,
  markAllRead,
  deleteNotification,
} = require('../controllers/notificationController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect, authorize('participant'), getNotifications);

router.put('/read-all', protect, authorize('participant'), markAllRead);

router.put('/:id/read', protect, authorize('participant'), markAsRead);

router.delete('/:id', protect, authorize('participant'), deleteNotification);

module.exports = router;
