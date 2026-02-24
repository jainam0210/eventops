const Notification = require('../models/Notification');

// =========================================================================
// getNotifications  –  GET /api/notifications
// =========================================================================

/**
 * @desc    Get all notifications for the logged-in participant (newest first)
 * @route   GET /api/notifications
 * @access  Private – Participant
 *
 * Query params:
 *   unreadOnly=true  — return only unread notifications
 */
const getNotifications = async (req, res) => {
  try {
    const userId = req.user._id;
    const unreadOnly = req.query.unreadOnly === 'true';

    const query = { userId };
    if (unreadOnly) query.read = false;

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const unreadCount = await Notification.countDocuments({ userId, read: false });

    res.status(200).json({
      success: true,
      unreadCount,
      data: notifications,
    });
  } catch (error) {
    console.error('Get Notifications Error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// =========================================================================
// markAsRead  –  PUT /api/notifications/:id/read
// =========================================================================

/**
 * @desc    Mark a single notification as read
 * @route   PUT /api/notifications/:id/read
 * @access  Private – Participant (must own the notification)
 */
const markAsRead = async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { read: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.status(200).json({ success: true, data: notification });
  } catch (error) {
    console.error('Mark As Read Error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// =========================================================================
// markAllRead  –  PUT /api/notifications/read-all
// =========================================================================

/**
 * @desc    Mark all notifications as read for the logged-in user
 * @route   PUT /api/notifications/read-all
 * @access  Private – Participant
 */
const markAllRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { userId: req.user._id, read: false },
      { read: true }
    );

    res.status(200).json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    console.error('Mark All Read Error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// =========================================================================
// deleteNotification  –  DELETE /api/notifications/:id
// =========================================================================

/**
 * @desc    Delete a single notification
 * @route   DELETE /api/notifications/:id
 * @access  Private – Participant (must own the notification)
 */
const deleteNotification = async (req, res) => {
  try {
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.status(200).json({ success: true, message: 'Notification deleted' });
  } catch (error) {
    console.error('Delete Notification Error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getNotifications, markAsRead, markAllRead, deleteNotification };
