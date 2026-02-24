const mongoose = require('mongoose');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const { Organizer, Participant } = require('../utils/userLookup');
const PasswordResetRequest = require('../models/PasswordResetRequest');
const { Parser } = require('json2csv');
const { generateTicketQR } = require('../utils/qrService');
const { sendTicketEmail } = require('../utils/emailService');

// =========================================================================
// getMyEvents  –  GET /api/organizer/events
// =========================================================================

/**
 * @desc    Get all events created by the logged-in organizer (for Carousel / Dashboard)
 * @route   GET /api/organizer/events
 * @access  Private – Organizer
 *
 * Supports optional query params:
 *   ?status=Published   – filter by status
 *   ?sort=startDate     – sort field (default: createdAt desc)
 */
const getMyEvents = async (req, res) => {
  try {
    const { status, sort } = req.query;

    const filter = { organizerId: req.user._id };
    if (status) filter.status = status;

    let sortObj = { createdAt: -1 };
    if (sort === 'startDate') sortObj = { startDate: -1 };
    if (sort === 'name') sortObj = { name: 1 };

    const events = await Event.find(filter)
      .populate('organizerId', 'firstName lastName email category')
      .sort(sortObj);

    res.status(200).json({
      success: true,
      count: events.length,
      data: events,
    });
  } catch (error) {
    console.error('Get My Events Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching organizer events',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getGlobalAnalytics  –  GET /api/organizer/analytics
// =========================================================================

/**
 * @desc    Global analytics across ALL organizer's events
 * @route   GET /api/organizer/analytics
 * @access  Private – Organizer
 *
 * Uses MongoDB Aggregation ($match, $group) to compute:
 *   - totalEvents, eventsByStatus
 *   - totalRegistrations, totalRevenue
 *   - attendance stats (for Completed events)
 *
 * Pipeline:
 *   1. $match all events belonging to this organizer
 *   2. $lookup registrations for each event
 *   3. $group to compute aggregated totals
 */
const getGlobalAnalytics = async (req, res) => {
  try {
    const organizerId = new mongoose.Types.ObjectId(req.user._id);

    // ── Pipeline 1: Event-level stats ───────────────────────────────
    const eventStats = await Event.aggregate([
      { $match: { organizerId } },
      {
        $group: {
          _id: null,
          totalEvents: { $sum: 1 },
          totalRegistrations: { $sum: '$registrationCount' },
        },
      },
    ]);

    // ── Pipeline 2: Events grouped by status ────────────────────────
    const statusBreakdown = await Event.aggregate([
      { $match: { organizerId } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]);

    // ── Pipeline 3: Revenue & sales from COMPLETED events only ─────
    // Assignment requirement: analytics must filter for completed events
    const revenueAndAttendance = await Registration.aggregate([
      {
        $lookup: {
          from: 'events',
          localField: 'eventId',
          foreignField: '_id',
          as: 'event',
        },
      },
      { $unwind: '$event' },
      {
        $match: {
          'event.organizerId': organizerId,
          'event.status': 'Completed',
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: {
            $sum: {
              $cond: [{ $ne: ['$status', 'Cancelled'] }, '$totalAmount', 0],
            },
          },
          totalSales: {
            $sum: {
              $cond: [{ $ne: ['$status', 'Cancelled'] }, 1, 0],
            },
          },
          totalCancelled: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Cancelled'] }, 1, 0],
            },
          },
          totalCompleted: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0],
            },
          },
        },
      },
    ]);

    // ── Pipeline 4: Completed-event attendance breakdown ────────────
    const attendanceStats = await Registration.aggregate([
      {
        $lookup: {
          from: 'events',
          localField: 'eventId',
          foreignField: '_id',
          as: 'event',
        },
      },
      { $unwind: '$event' },
      {
        $match: {
          'event.organizerId': organizerId,
          'event.status': 'Completed',
        },
      },
      {
        $group: {
          _id: null,
          attendedCount: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0],
            },
          },
          registeredCount: {
            $sum: {
              $cond: [{ $ne: ['$status', 'Cancelled'] }, 1, 0],
            },
          },
        },
      },
    ]);

    // ── Format response ─────────────────────────────────────────────
    const evtStats = eventStats[0] || { totalEvents: 0, totalRegistrations: 0 };
    const revStats = revenueAndAttendance[0] || {
      totalRevenue: 0,
      totalSales: 0,
      totalCancelled: 0,
      totalCompleted: 0,
    };
    const attStats = attendanceStats[0] || {
      attendedCount: 0,
      registeredCount: 0,
    };

    // Convert statusBreakdown array to object
    const eventsByStatus = {};
    for (const s of statusBreakdown) {
      eventsByStatus[s._id || 'Unknown'] = s.count;
    }

    res.status(200).json({
      success: true,
      data: {
        totalEvents: evtStats.totalEvents,
        eventsByStatus,
        totalRegistrations: evtStats.totalRegistrations,
        totalSales: revStats.totalSales,
        totalRevenue: revStats.totalRevenue,
        totalCancelled: revStats.totalCancelled,
        attendance: {
          completedEvents: attStats.registeredCount,
          attended: attStats.attendedCount,
          attendanceRate:
            attStats.registeredCount > 0
              ? Math.round((attStats.attendedCount / attStats.registeredCount) * 100)
              : 0,
        },
      },
    });
  } catch (error) {
    console.error('Global Analytics Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while computing analytics',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getEventAnalytics  –  GET /api/organizer/events/:eventId/analytics
// =========================================================================

/**
 * @desc    Analytics for a single event
 * @route   GET /api/organizer/events/:eventId/analytics
 * @access  Private – Organizer (event owner)
 *
 * Returns:
 *   - Registrations / Sales count
 *   - Attendance count (Completed registrations)
 *   - Team completion stats (for team events)
 *   - Revenue
 */
const getEventAnalytics = async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // Verify ownership
    if (event.organizerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only view analytics for your own events',
      });
    }

    const eventId = new mongoose.Types.ObjectId(req.params.eventId);

    // Aggregate registration stats for this event
    const stats = await Registration.aggregate([
      { $match: { eventId } },
      {
        $group: {
          _id: null,
          totalRegistrations: { $sum: 1 },
          activeRegistrations: {
            $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, 1, 0] },
          },
          cancelledRegistrations: {
            $sum: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 1, 0] },
          },
          completedRegistrations: {
            $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] },
          },
          totalRevenue: {
            $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, '$totalAmount', 0] },
          },
          // Team stats
          teamRegistrations: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$status', 'Cancelled'] },
                    { $gt: ['$teamSize', 0] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          totalTeamMembers: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$status', 'Cancelled'] },
                    { $gt: ['$teamSize', 0] },
                  ],
                },
                '$teamSize',
                0,
              ],
            },
          },
          individualRegistrations: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$status', 'Cancelled'] },
                    { $or: [{ $eq: ['$teamSize', 0] }, { $eq: ['$teamSize', null] }] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);

    const s = stats[0] || {
      totalRegistrations: 0,
      activeRegistrations: 0,
      cancelledRegistrations: 0,
      completedRegistrations: 0,
      totalRevenue: 0,
      teamRegistrations: 0,
      totalTeamMembers: 0,
      individualRegistrations: 0,
    };

    const result = {
      eventId: event._id,
      eventName: event.name,
      eventStatus: event.status,
      registrations: {
        total: s.totalRegistrations,
        active: s.activeRegistrations,
        cancelled: s.cancelledRegistrations,
      },
      attendance: {
        attended: s.completedRegistrations,
        attendanceRate:
          s.activeRegistrations > 0
            ? Math.round((s.completedRegistrations / s.activeRegistrations) * 100)
            : 0,
      },
      revenue: s.totalRevenue,
      capacity: {
        limit: event.registrationLimit || null,
        filled: event.registrationCount || 0,
        remaining: event.registrationLimit
          ? Math.max(0, event.registrationLimit - (event.registrationCount || 0))
          : null,
      },
    };

    // Add team stats if team event
    if (event.isTeamEvent) {
      result.teams = {
        totalTeams: s.teamRegistrations,
        totalMembers: s.totalTeamMembers,
        individualRegistrations: s.individualRegistrations,
        avgTeamSize:
          s.teamRegistrations > 0
            ? Math.round((s.totalTeamMembers / s.teamRegistrations) * 10) / 10
            : 0,
        minTeamSize: event.minTeamSize,
        maxTeamSize: event.maxTeamSize,
      };
    }

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Event Analytics Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while computing event analytics',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getParticipants  –  GET /api/organizer/events/:eventId/participants
// =========================================================================

/**
 * @desc    List participants for an event with search & filter
 * @route   GET /api/organizer/events/:eventId/participants
 * @access  Private – Organizer (event owner)
 *
 * Query params:
 *   ?search=john          – search by participant name or email (regex)
 *   ?status=Registered    – filter by registration status
 *   ?attendance=attended  – filter: "attended" (Completed) | "not-attended" (Registered)
 *   ?page=1&limit=20      – pagination
 */
const getParticipants = async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // Verify ownership
    if (event.organizerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only view participants for your own events',
      });
    }

    const {
      search,
      status,
      attendance,
      page = 1,
      limit = 20,
    } = req.query;

    // Build registration filter
    const regFilter = { eventId: event._id };

    if (status) {
      regFilter.status = status;
    }

    if (attendance === 'attended') {
      regFilter.status = 'Completed';
    } else if (attendance === 'not-attended') {
      regFilter.status = 'Registered';
    }

    // If search is provided, we need to find matching user IDs first
    let matchingUserIds = null;
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escapedSearch, 'i');

      const matchingUsers = await Participant.find({
        $or: [
          { firstName: regex },
          { lastName: regex },
          { email: regex },
        ],
      }).select('_id');

      matchingUserIds = matchingUsers.map((u) => u._id);
      regFilter.userId = { $in: matchingUserIds };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [registrations, total] = await Promise.all([
      Registration.find(regFilter)
        .populate('userId', 'firstName lastName email contactNumber participantType collegeName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Registration.countDocuments(regFilter),
    ]);

    res.status(200).json({
      success: true,
      count: registrations.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      data: registrations,
    });
  } catch (error) {
    console.error('Get Participants Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while fetching participants',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// exportParticipantsCSV  –  GET /api/organizer/events/:eventId/export
// =========================================================================

/**
 * @desc    Export participants list as CSV download
 * @route   GET /api/organizer/events/:eventId/export
 * @access  Private – Organizer (event owner)
 *
 * Columns: Name, Email, Registration Date, Payment (totalAmount),
 *          Team Name, Attendance (status)
 *
 * Uses json2csv Parser to build the CSV and pipes it as a file download.
 */
const exportParticipantsCSV = async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // Verify ownership
    if (event.organizerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only export participants for your own events',
      });
    }

    // Fetch all non-cancelled registrations with user data
    const registrations = await Registration.find({
      eventId: event._id,
      status: { $ne: 'Cancelled' },
    })
      .populate('userId', 'firstName lastName email contactNumber participantType collegeName')
      .sort({ createdAt: 1 });

    // Map to flat rows for CSV
    const rows = registrations.map((reg) => {
      const user = reg.userId || {};
      return {
        Name: `${user.firstName || ''}${user.lastName ? ' ' + user.lastName : ''}`.trim(),
        Email: user.email || '',
        'Contact Number': user.contactNumber || '',
        'Registration Date': reg.createdAt
          ? new Date(reg.createdAt).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })
          : '',
        'Payment (₹)': reg.totalAmount || 0,
        'Ticket ID': reg.ticketId || '',
        'Team Name': reg.teamName || 'N/A',
        'Team Size': reg.teamSize || 'N/A',
        'Team Members': reg.teamMembers ? reg.teamMembers.join(', ') : 'N/A',
        Attendance: reg.status === 'Completed' ? 'Attended' : 'Not Attended',
        Status: reg.status,
      };
    });

    // Build CSV
    const fields = [
      'Name',
      'Email',
      'Contact Number',
      'Registration Date',
      'Payment (₹)',
      'Ticket ID',
      'Team Name',
      'Team Size',
      'Team Members',
      'Attendance',
      'Status',
    ];

    const parser = new Parser({ fields });
    const csv = parser.parse(rows);

    // Sanitize event name for filename
    const safeEventName = event.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${safeEventName}_participants_${Date.now()}.csv`;

    // Send as downloadable file
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (error) {
    console.error('Export CSV Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while exporting participants',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getProfile  –  GET /api/organizer/profile
// =========================================================================

/**
 * @desc    Get the logged-in organizer's profile
 * @route   GET /api/organizer/profile
 * @access  Private – Organizer
 */
const getProfile = async (req, res) => {
  try {
    const user = await Organizer.findById(req.user._id).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Organizer not found',
      });
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    console.error('Get Organizer Profile Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching profile',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// updateProfile  –  PUT /api/organizer/profile
// =========================================================================

/**
 * @desc    Update the logged-in organizer's profile
 * @route   PUT /api/organizer/profile
 * @access  Private – Organizer
 *
 * Allowed edits:
 *   firstName (name), category, description,
 *   contactEmail, contactNumber, discordWebhookUrl
 *
 * Strict block:
 *   The login `email` field is ALWAYS ignored / rejected if present.
 *   `role`, `password` are also stripped for safety.
 */
const updateProfile = async (req, res) => {
  try {
    const updates = { ...req.body };

    // ── Strictly block immutable fields ─────────────────────────────
    const blockedFields = ['email', 'role', 'password'];
    const attemptedBlocked = blockedFields.filter((f) => updates[f] !== undefined);

    if (attemptedBlocked.length > 0) {
      // Remove them from the payload and warn
      for (const f of blockedFields) delete updates[f];
    }

    // ── Whitelist only allowed fields ───────────────────────────────
    const allowedFields = [
      'firstName',
      'category',
      'description',
      'contactEmail',
      'contactNumber',
      'discordWebhookUrl',
    ];
    const sanitized = {};
    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        sanitized[key] = updates[key];
      }
    }

    if (Object.keys(sanitized).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields provided for update',
      });
    }

    // ── Validate Discord Webhook URL format if provided ─────────────
    if (sanitized.discordWebhookUrl && sanitized.discordWebhookUrl.trim()) {
      const webhookRegex = /^https:\/\/discord\.com\/api\/webhooks\/\d+\/.+$/;
      if (!webhookRegex.test(sanitized.discordWebhookUrl.trim())) {
        return res.status(400).json({
          success: false,
          message: 'Invalid Discord Webhook URL. Expected format: https://discord.com/api/webhooks/...',
        });
      }
    }

    const user = await Organizer.findByIdAndUpdate(req.user._id, sanitized, {
      new: true,
      runValidators: true,
    }).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Organizer not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: user,
    });
  } catch (error) {
    console.error('Update Organizer Profile Error:', error);

    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({
        success: false,
        message: messages.join(', '),
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while updating profile',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// reviewPayments  –  GET /api/organizer/events/:eventId/payments
// =========================================================================

/**
 * @desc    Get pending payment registrations for an event (merchandise + paid normal)
 * @route   GET /api/organizer/events/:eventId/payments
 * @access  Private – Organizer (event owner)
 *
 * If query param ?all=true, returns ALL registrations (all payment statuses).
 * Otherwise, returns only paymentStatus === 'Pending'.
 */
const reviewPayments = async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // Verify ownership
    if (event.organizerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only review payments for your own events',
      });
    }

    // Allow for merchandise events AND paid normal events
    const isPaidNormal = event.type === 'normal' && (event.price || 0) > 0;
    if (event.type !== 'merchandise' && !isPaidNormal) {
      return res.status(400).json({
        success: false,
        message: 'Payment review is only applicable to merchandise or paid events',
      });
    }

    const filter = {
      eventId: event._id,
      status: { $ne: 'Cancelled' },
    };

    // If ?all=true, return all registrations; otherwise only Pending
    if (req.query.all !== 'true') {
      filter.paymentStatus = 'Pending';
    }

    const registrations = await Registration.find(filter)
      .populate('userId', 'firstName lastName email contactNumber')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: registrations.length,
      data: registrations,
    });
  } catch (error) {
    console.error('Review Payments Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while fetching pending payments',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// approveRejectPayment  –  PUT /api/organizer/events/:eventId/payments/:registrationId
// =========================================================================

/**
 * @desc    Approve or reject a merchandise payment
 * @route   PUT /api/organizer/events/:eventId/payments/:registrationId
 * @access  Private – Organizer (event owner)
 *
 * @body    { status: 'Approved' | 'Rejected' }
 *
 * If rejected, the merchandise stock is restored atomically using
 * $inc on each item in the merchandiseConfig.items array, so the
 * items become available for other buyers.
 */
const approveRejectPayment = async (req, res) => {
  try {
    const { eventId, registrationId } = req.params;
    const { status } = req.body;

    // ── 1. Validate status value ─────────────────────────────────────
    if (!status || !['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'status must be "Approved" or "Rejected"',
      });
    }

    // ── 2. Fetch event & verify ownership ────────────────────────────
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    if (event.organizerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only manage payments for your own events',
      });
    }

    const isPaidNormal = event.type === 'normal' && (event.price || 0) > 0;
    if (event.type !== 'merchandise' && !isPaidNormal) {
      return res.status(400).json({
        success: false,
        message: 'Payment approval is only applicable to merchandise or paid events',
      });
    }

    // ── 3. Fetch registration ────────────────────────────────────────
    const registration = await Registration.findById(registrationId);
    if (!registration) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found',
      });
    }

    if (registration.eventId.toString() !== eventId) {
      return res.status(400).json({
        success: false,
        message: 'Registration does not belong to this event',
      });
    }

    if (registration.paymentStatus !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: `Payment has already been ${registration.paymentStatus.toLowerCase()}`,
      });
    }

    // ── 4. If Approved → process approval ───────────────────────────
    if (status === 'Approved') {
      // Merchandise-specific: atomically decrement stock for each selected item
      if (
        event.type === 'merchandise' &&
        registration.merchandiseSelections &&
        registration.merchandiseSelections.length > 0
      ) {
        for (const sel of registration.merchandiseSelections) {
          const result = await Event.findOneAndUpdate(
            {
              _id: eventId,
              'merchandiseConfig.items': {
                $elemMatch: {
                  name: sel.itemName,
                  stock: { $gte: sel.quantity },
                },
              },
            },
            {
              $inc: { 'merchandiseConfig.items.$.stock': -sel.quantity },
            },
            { new: true }
          );

          if (!result) {
            return res.status(400).json({
              success: false,
              message: `Insufficient stock for "${sel.itemName}". Cannot approve this order.`,
            });
          }
        }
      }

      // Increment event registrationCount
      await Event.findByIdAndUpdate(eventId, {
        $inc: { registrationCount: 1 },
      });

      // Generate QR code now that payment is approved
      const qrDataUrl = await generateTicketQR({
        ticketId: registration.ticketId,
        userId: registration.userId.toString(),
        eventId: eventId.toString(),
      });
      registration.qrCode = qrDataUrl;

      // Send confirmation email
      const buyer = await Participant.findById(registration.userId).select(
        'firstName lastName email'
      );
      if (buyer) {
        const eventDateStr = event.startDate
          ? new Date(event.startDate).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          : 'TBD';

        await sendTicketEmail(
          buyer.email,
          { name: event.name, startDate: event.startDate, type: event.type },
          registration.ticketId,
          qrDataUrl,
          {
            userName:
              buyer.firstName +
              (buyer.lastName ? ` ${buyer.lastName}` : ''),
            eventDate: eventDateStr,
            totalAmount: registration.totalAmount,
          }
        );
      }
    }

    // ── 4b. If Rejected → no stock to restore (wasn't decremented) ──

    // ── 5. Update payment status ─────────────────────────────────────
    registration.paymentStatus = status;
    await registration.save();

    res.status(200).json({
      success: true,
      message: `Payment ${status.toLowerCase()} successfully`,
      data: {
        _id: registration._id,
        ticketId: registration.ticketId,
        paymentStatus: registration.paymentStatus,
        totalAmount: registration.totalAmount,
      },
    });
  } catch (error) {
    console.error('Approve/Reject Payment Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while processing payment decision',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// requestPasswordReset  –  POST /api/organizer/password-reset-request
// =========================================================================

/**
 * @desc    Submit a password reset request to the admin
 * @route   POST /api/organizer/password-reset-request
 * @access  Private – Organizer
 *
 * @body    { reason: String }
 */
const requestPasswordReset = async (req, res) => {
  try {
    const organizerId = req.user._id;
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a reason for the password reset request',
      });
    }

    // Check for existing pending request
    const existingPending = await PasswordResetRequest.findOne({
      organizerId,
      status: 'Pending',
    });
    if (existingPending) {
      return res.status(400).json({
        success: false,
        message: 'You already have a pending password reset request',
      });
    }

    const request = await PasswordResetRequest.create({
      organizerId,
      reason: reason.trim(),
    });

    res.status(201).json({
      success: true,
      message: 'Password reset request submitted. Admin will review it shortly.',
      data: {
        _id: request._id,
        reason: request.reason,
        status: request.status,
        createdAt: request.createdAt,
      },
    });
  } catch (error) {
    console.error('Request Password Reset Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while submitting password reset request',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getMyResetRequests  –  GET /api/organizer/password-reset-requests
// =========================================================================

/**
 * @desc    Get the logged-in organizer's password reset request history
 * @route   GET /api/organizer/password-reset-requests
 * @access  Private – Organizer
 */
const getMyResetRequests = async (req, res) => {
  try {
    const requests = await PasswordResetRequest.find({
      organizerId: req.user._id,
    })
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: requests.length,
      data: requests,
    });
  } catch (error) {
    console.error('Get My Reset Requests Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching reset requests',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

module.exports = {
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
};
