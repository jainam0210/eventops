const mongoose = require('mongoose');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const { Organizer, Participant } = require('../utils/userLookup');
const PasswordResetRequest = require('../models/PasswordResetRequest');
const { Parser } = require('json2csv');
const { generateTicketQR } = require('../utils/qrService');
const { sendTicketEmailSafe } = require('../utils/emailService');
const { HttpError, runInTransaction } = require('../utils/transaction');
const { reserveSeats, deductStock } = require('../utils/registrationRules');

// Returns all events created by the logged-in organizer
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

// Returns aggregate stats across all events for the logged-in organizer's dashboard
const getGlobalAnalytics = async (req, res) => {
  try {
    const organizerId = new mongoose.Types.ObjectId(req.user._id);

    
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

    
    const statusBreakdown = await Event.aggregate([
      { $match: { organizerId } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]);

    
    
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

// Returns registration counts, revenue, and attendee breakdown for a single event
const getEventAnalytics = async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    
    if (event.organizerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only view analytics for your own events',
      });
    }

    const eventId = new mongoose.Types.ObjectId(req.params.eventId);

    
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

// Returns the registrant list for a given event with optional filters
const getParticipants = async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    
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

    
    const regFilter = { eventId: event._id };

    if (status) {
      regFilter.status = status;
    }

    if (attendance === 'attended') {
      regFilter.status = 'Completed';
    } else if (attendance === 'not-attended') {
      regFilter.status = 'Registered';
    }

    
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

// Streams a CSV file of all participants for a given event to the browser
const exportParticipantsCSV = async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    
    if (event.organizerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only export participants for your own events',
      });
    }

    
    const registrations = await Registration.find({
      eventId: event._id,
      status: { $ne: 'Cancelled' },
    })
      .populate('userId', 'firstName lastName email contactNumber participantType collegeName')
      .sort({ createdAt: 1 });

    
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

    
    const safeEventName = event.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${safeEventName}_participants_${Date.now()}.csv`;

    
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

// Returns the profile of the logged-in organizer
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

// Updates the organizer's profile fields including Discord webhook
const updateProfile = async (req, res) => {
  try {
    const updates = { ...req.body };

    
    const blockedFields = ['email', 'role', 'password'];
    const attemptedBlocked = blockedFields.filter((f) => updates[f] !== undefined);

    if (attemptedBlocked.length > 0) {
      
      for (const f of blockedFields) delete updates[f];
    }

    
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

// Returns all pending payment or merchandise orders for an event awaiting organizer review
const reviewPayments = async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    
    if (event.organizerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only review payments for your own events',
      });
    }

    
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

// Approves or rejects a pending payment. On approval, the payment state, the seat reservation (capacity-checked
// for normal events) and the merchandise stock deduction commit together in one transaction, so a failure
// leaves no partial change and a payment can only be decided once.
const approveRejectPayment = async (req, res) => {
  try {
    const { eventId, registrationId } = req.params;
    const { status } = req.body;

    if (!status || !['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'status must be "Approved" or "Rejected"',
      });
    }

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

    const registration = await Registration.findById(registrationId);
    if (!registration) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found',
      });
    }

    if (registration.eventId.toString() !== event._id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Registration does not belong to this event',
      });
    }

    if (registration.status === 'Cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Cannot process the payment of a cancelled registration',
      });
    }

    if (registration.paymentStatus !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: `Payment has already been ${registration.paymentStatus.toLowerCase()}`,
      });
    }

    let qrDataUrl = null;
    if (status === 'Approved') {
      qrDataUrl = await generateTicketQR({
        ticketId: registration.ticketId,
        userId: registration.userId.toString(),
        eventId: event._id.toString(),
      });
    }

    const updated = await runInTransaction(async (session) => {
      // Only a registration that is still active and pending can transition; a concurrent decision loses here
      const reg = await Registration.findOneAndUpdate(
        { _id: registration._id, eventId: event._id, status: 'Registered', paymentStatus: 'Pending' },
        { $set: { paymentStatus: status, ...(status === 'Approved' ? { qrCode: qrDataUrl } : {}) } },
        { new: true, session }
      );
      if (!reg) {
        throw new HttpError(400, 'Payment has already been processed');
      }

      if (status === 'Approved') {
        if (event.type === 'merchandise' && (reg.merchandiseSelections || []).length > 0) {
          const shortItem = await deductStock(event._id, reg.merchandiseSelections, session);
          if (shortItem) {
            throw new HttpError(400, `Insufficient stock for "${shortItem}". Cannot approve this order.`);
          }
        }

        const seats = event.type === 'merchandise' ? 1 : reg.teamSize || 1;
        const reserved = await reserveSeats(event._id, seats, session, {
          enforceLimit: event.type === 'normal',
        });
        if (!reserved) {
          throw new HttpError(400, 'Registration limit reached. The event is full, so this payment cannot be approved.');
        }
      }
      return reg;
    });

    // The decision is committed; a failed email is logged and does not change the result
    if (status === 'Approved') {
      const buyer = await Participant.findById(updated.userId).select('firstName lastName email');
      if (buyer) {
        const eventDateStr = event.startDate
          ? new Date(event.startDate).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
          : 'TBD';

        await sendTicketEmailSafe(
          buyer.email,
          { name: event.name, startDate: event.startDate, type: event.type },
          updated.ticketId,
          qrDataUrl,
          {
            userName: buyer.firstName + (buyer.lastName ? ` ${buyer.lastName}` : ''),
            eventDate: eventDateStr,
            totalAmount: updated.totalAmount,
          }
        );
      }
    }

    res.status(200).json({
      success: true,
      message: `Payment ${status.toLowerCase()} successfully`,
      data: {
        _id: updated._id,
        ticketId: updated.ticketId,
        paymentStatus: updated.paymentStatus,
        totalAmount: updated.totalAmount,
      },
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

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

// Submits a password reset request to the admin queue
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

// Returns all password reset requests submitted by the logged-in organizer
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
