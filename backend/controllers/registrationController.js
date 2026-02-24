const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');
const Registration = require('../models/Registration');
const Event = require('../models/Event');
const Team = require('../models/Team');
const { Participant } = require('../utils/userLookup');
const { generateTicketQR } = require('../utils/qrService');
const { sendTicketEmail } = require('../utils/emailService');

// =========================================================================
// registerForEvent  –  POST /api/registrations/:eventId
// =========================================================================

/**
 * @desc    Register the authenticated user for an event (or purchase merch)
 * @route   POST /api/registrations/:eventId
 * @access  Private – Participant
 *
 * @body    Normal events:
 *            { formResponses: { "Team Name": "Alpha", ... } }
 *          Merchandise events:
 *            { merchandiseSelections: [{ itemName, variant?, quantity }] }
 *
 * Flow:
 *   1. Validate event exists & is still open
 *   2. For normal events – check duplicate registration & capacity
 *   3. For merchandise events – check stock atomically ($inc with filter)
 *   4. Generate UUID ticketId
 *   5. Generate QR code (Base64 data-URL)
 *   6. Create Registration document
 *   7. Increment event registrationCount
 *   8. Send confirmation email (async, non-blocking)
 */
const registerForEvent = async (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user._id;

    // ── 1. Fetch event ─────────────────────────────────────────────
    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // ── 1b. Only allow registration for Published / Ongoing events ──
    if (event.status !== 'Published' && event.status !== 'Ongoing') {
      return res.status(400).json({
        success: false,
        message:
          event.status === 'Draft'
            ? 'This event has not been published yet. Registration is not open.'
            : 'Registration is closed.',
      });
    }

    // ── 2. Check registration deadline ─────────────────────────────
    if (event.registrationDeadline && new Date() > new Date(event.registrationDeadline)) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline has passed',
      });
    }

    // ── 3. Type-specific logic ─────────────────────────────────────
    let totalAmount = 0;
    let merchSelectionsToSave;
    let teamDataToSave = {};

    if (event.type === 'normal') {
      // ── 3a. Duplicate check (one registration per user per event) ─
      const existing = await Registration.findOne({
        userId,
        eventId,
        status: { $ne: 'Cancelled' },
      });
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'You are already registered for this event',
        });
      }

      // ── 3a-team. Team event validation ───────────────────────────
      let slotsToDecrement = 1;
      if (event.isTeamEvent) {
        const { teamName, teamMembers } = req.body;

        if (!teamName || !teamName.trim()) {
          return res.status(400).json({
            success: false,
            message: 'Team name is required for team events',
          });
        }

        if (!teamMembers || !Array.isArray(teamMembers) || teamMembers.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Team members list is required for team events',
          });
        }

        // teamSize = teamMembers.length (the registering user + other members)
        const teamSize = teamMembers.length;

        if (teamSize < event.minTeamSize || teamSize > event.maxTeamSize) {
          return res.status(400).json({
            success: false,
            message: `Team size must be between ${event.minTeamSize} and ${event.maxTeamSize}. You provided ${teamSize} members.`,
          });
        }

        slotsToDecrement = teamSize;
        teamDataToSave = {
          teamName: teamName.trim(),
          teamMembers,
          teamSize,
        };
      }

      // ── 3b. Capacity check ───────────────────────────────────────
      if (
        event.registrationLimit &&
        (event.registrationCount + slotsToDecrement) > event.registrationLimit
      ) {
        return res.status(400).json({
          success: false,
          message: event.isTeamEvent
            ? `Not enough spots for a team of ${slotsToDecrement}. Only ${event.registrationLimit - event.registrationCount} spot(s) remaining.`
            : 'Registration limit reached. This event is full.',
        });
      }

      totalAmount = event.price || 0;

      // ── 3b-pay. Paid normal events require payment proof ─────────
      if (event.price > 0 && !event.isTeamEvent) {
        const { paymentProof } = req.body;
        if (!paymentProof || typeof paymentProof !== 'string' || !paymentProof.trim()) {
          return res.status(400).json({
            success: false,
            message: 'Payment proof (image) is required for paid events',
          });
        }
      }
    } else if (event.type === 'merchandise') {
      // ── 3c. Validate merchandise selections ──────────────────────
      const { merchandiseSelections, paymentReceipt } = req.body;
      if (
        !merchandiseSelections ||
        !Array.isArray(merchandiseSelections) ||
        merchandiseSelections.length === 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'merchandiseSelections array is required for merchandise events',
        });
      }

      // ── 3c-pay. Require payment receipt (Base64) ─────────────────
      if (!paymentReceipt || typeof paymentReceipt !== 'string' || !paymentReceipt.trim()) {
        return res.status(400).json({
          success: false,
          message: 'paymentReceipt (Base64 string) is required for merchandise purchases',
        });
      }

      // ── 3d. Check purchase limit ─────────────────────────────────
      const totalQty = merchandiseSelections.reduce((s, m) => s + (m.quantity || 1), 0);
      if (event.merchandiseConfig.purchaseLimit && totalQty > event.merchandiseConfig.purchaseLimit) {
        return res.status(400).json({
          success: false,
          message: `Purchase limit is ${event.merchandiseConfig.purchaseLimit} items per user`,
        });
      }

      // ── 3e. Validate merchandise items (stock checked on approval) ──
      // Stock is NOT decremented here — it will be decremented
      // atomically when the organizer approves the payment.
      merchSelectionsToSave = [];

      for (const sel of merchandiseSelections) {
        const { itemName, variant, quantity = 1 } = sel;

        // Find the item in the event's config
        const itemConfig = event.merchandiseConfig.items.find(
          (i) => i.name === itemName
        );
        if (!itemConfig) {
          return res.status(400).json({
            success: false,
            message: `Merchandise item "${itemName}" not found in this event`,
          });
        }

        // Validate variant if the item has variants
        if (itemConfig.variants.length > 0 && variant) {
          if (!itemConfig.variants.includes(variant)) {
            return res.status(400).json({
              success: false,
              message: `Variant "${variant}" not available for "${itemName}". Available: ${itemConfig.variants.join(', ')}`,
            });
          }
        }

        // Check that stock is available (soft check — atomic decrement on approval)
        if (itemConfig.stock < quantity) {
          return res.status(400).json({
            success: false,
            message: `Insufficient stock for "${itemName}"${variant ? ` (${variant})` : ''}. Only ${itemConfig.stock} left.`,
          });
        }

        merchSelectionsToSave.push({
          itemName,
          variant: variant || '',
          quantity,
          unitPrice: itemConfig.price,
        });

        totalAmount += itemConfig.price * quantity;
      }
    }

    // ── 4. Generate ticket ID ──────────────────────────────────────
    const ticketId = uuidv4();

    // Is this a paid normal event that needs organizer approval?
    const isPaidNormal = event.type === 'normal' && (event.price || 0) > 0;
    const needsApproval = event.type === 'merchandise' || isPaidNormal;

    // ── 5. Generate QR code (skip if needs approval — generated on payment approval)
    let qrDataUrl = null;
    if (!needsApproval) {
      qrDataUrl = await generateTicketQR({
        ticketId,
        userId: userId.toString(),
        eventId: eventId.toString(),
      });
    }

    // ── 6. Create registration document ────────────────────────────
    const registrationData = {
      ticketId,
      userId,
      eventId,
      status: 'Registered',
      totalAmount,
    };

    // Only attach QR for free events
    if (qrDataUrl) {
      registrationData.qrCode = qrDataUrl;
    }

    if (event.type === 'normal' && req.body.formResponses) {
      registrationData.formResponses = req.body.formResponses;
    }
    if (event.type === 'normal' && teamDataToSave.teamName) {
      registrationData.teamName = teamDataToSave.teamName;
      registrationData.teamMembers = teamDataToSave.teamMembers;
      registrationData.teamSize = teamDataToSave.teamSize;
    }
    if (event.type === 'merchandise') {
      registrationData.merchandiseSelections = merchSelectionsToSave;
      registrationData.paymentReceipt = req.body.paymentReceipt;
      registrationData.paymentStatus = 'Pending';
    }
    if (isPaidNormal) {
      registrationData.paymentProof = req.body.paymentProof;
      registrationData.paymentStatus = 'Pending';
    }

    const registration = await Registration.create(registrationData);

    // ── 7. Increment event registrationCount (skip if needs approval — done on approval) ──
    if (!needsApproval) {
      // For team events, increment by teamSize; otherwise by 1
      const incrementBy = teamDataToSave.teamSize || 1;

      // Also lock the form on first registration for Published events
      // (Section 10.4 — formLocked triggered on first registration)
      const updateFields = { $inc: { registrationCount: incrementBy } };
      if (event.status === 'Published' && (event.registrationCount || 0) === 0) {
        updateFields.$set = { formLocked: true };
      }
      await Event.findByIdAndUpdate(eventId, updateFields);
    }

    // ── 8. Send confirmation email (skip if needs approval — sent on approval) ──
    if (!needsApproval) {
      const user = await Participant.findById(userId).select('firstName lastName email');
      const eventDateStr = event.startDate
        ? new Date(event.startDate).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
        : 'TBD';

      await sendTicketEmail(
        user.email,
        { name: event.name, startDate: event.startDate, type: event.type },
        ticketId,
        qrDataUrl,
        {
          userName: user.firstName + (user.lastName ? ` ${user.lastName}` : ''),
          eventDate: eventDateStr,
          totalAmount,
        }
      );
    }

    // ── 9. Respond ─────────────────────────────────────────────────
    const responseMessage =
      event.type === 'merchandise'
        ? 'Order placed! Your payment is pending organizer approval.'
        : isPaidNormal
          ? 'Registration submitted! Your payment proof is pending organizer verification.'
          : 'Registration successful! Check your email for the ticket.';

    res.status(201).json({
      success: true,
      message: responseMessage,
      data: {
        _id: registration._id,
        ticketId: registration.ticketId,
        eventId: registration.eventId,
        status: registration.status,
        qrCode: registration.qrCode,
        totalAmount: registration.totalAmount,
        merchandiseSelections: registration.merchandiseSelections || [],
        teamName: registration.teamName || null,
        teamMembers: registration.teamMembers || [],
        teamSize: registration.teamSize || null,
        createdAt: registration.createdAt,
      },
    });
  } catch (error) {
    console.error('Register For Event Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error during registration',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getMyRegistrations  –  GET /api/registrations/me
// =========================================================================

/**
 * @desc    Get all registrations for the logged-in user
 * @route   GET /api/registrations/me
 * @access  Private
 */
const getMyRegistrations = async (req, res) => {
  try {
    const registrations = await Registration.find({ userId: req.user._id })
      .populate({
        path: 'eventId',
        select: 'name type startDate endDate price organizerId tags status isTeamEvent venue',
        populate: {
          path: 'organizerId',
          select: 'firstName lastName email category',
        },
      })
      .populate({
        path: 'teamId',
        select: 'name members leaderId eventId isComplete joinCode targetSize',
        populate: {
          path: 'members',
          select: 'firstName lastName email',
        },
      })
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: registrations.length,
      data: registrations,
    });
  } catch (error) {
    console.error('Get My Registrations Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching registrations',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getRegistrationById  –  GET /api/registrations/:id
// =========================================================================

/**
 * @desc    Get a single registration by ID (owner or admin only)
 * @route   GET /api/registrations/:id
 * @access  Private
 */
const getRegistrationById = async (req, res) => {
  try {
    const registration = await Registration.findById(req.params.id)
      .populate({
        path: 'eventId',
        select: 'name type startDate endDate price organizerId',
        populate: {
          path: 'organizerId',
          select: 'firstName lastName email category',
        },
      })
      .populate('userId', 'firstName lastName email');

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found',
      });
    }

    // Only the owner or an admin can view
    const isOwner = registration.userId._id.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this registration',
      });
    }

    res.status(200).json({
      success: true,
      data: registration,
    });
  } catch (error) {
    console.error('Get Registration By ID Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid registration ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while fetching registration',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// cancelRegistration  –  PUT /api/registrations/:id/cancel
// =========================================================================

/**
 * @desc    Cancel a registration (owner, team leader, or admin)
 * @route   PUT /api/registrations/:id/cancel
 * @access  Private
 *
 * For individual events: owner or admin can cancel.
 * For team events: only the team leader or admin can cancel.
 *   When a team event is cancelled, ALL member registrations are cancelled.
 *
 * Sets status to 'Cancelled' and decrements the event's registrationCount.
 * For paid events: sets paymentStatus to 'Refunded'.
 * For merchandise events, restores stock for each item.
 */
const cancelRegistration = async (req, res) => {
  try {
    const registration = await Registration.findById(req.params.id);

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: 'Registration not found',
      });
    }

    if (registration.status === 'Cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Registration is already cancelled',
      });
    }

    const isOwner = registration.userId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    // ── Team event cancellation — only leader or admin ──────────────
    if (registration.teamId) {
      const team = await Team.findById(registration.teamId);
      const isLeader = team && team.leaderId.toString() === req.user._id.toString();

      if (!isLeader && !isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Only the team leader can cancel a team registration',
        });
      }

      // Cancel ALL registrations for this team
      const teamRegistrations = await Registration.find({
        teamId: team._id,
        status: { $ne: 'Cancelled' },
      });

      let cancelledCount = 0;
      for (const reg of teamRegistrations) {
        reg.status = 'Cancelled';
        if (reg.paymentStatus === 'Approved' || reg.paymentStatus === 'Pending') {
          reg.paymentStatus = 'Refunded';
        }
        await reg.save();
        cancelledCount++;
      }

      // Decrement event counts (only for approved registrations that incremented the count)
      const event = await Event.findById(registration.eventId);
      if (event) {
        event.registrationCount = Math.max(0, (event.registrationCount || 0) - cancelledCount);
        if (event.teamsFormed > 0) {
          event.teamsFormed = Math.max(0, event.teamsFormed - 1);
        }
        await event.save();
      }

      return res.status(200).json({
        success: true,
        message: `Team registration cancelled. ${cancelledCount} member registration(s) cancelled.`,
        data: {
          _id: registration._id,
          ticketId: registration.ticketId,
          status: 'Cancelled',
        },
      });
    }

    // ── Individual cancellation ─────────────────────────────────────
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this registration',
      });
    }

    // Update status
    registration.status = 'Cancelled';
    // For paid events, mark as refunded
    if (registration.paymentStatus === 'Approved' || registration.paymentStatus === 'Pending') {
      registration.paymentStatus = 'Refunded';
    }
    await registration.save();

    // Decrement registrationCount
    // For merchandise / paid normal events, only decrement if payment was Approved
    // (Pending orders never incremented the count)
    const needsApproval =
      (registration.merchandiseSelections && registration.merchandiseSelections.length > 0) ||
      registration.paymentProof;

    const wasApproved = registration.paymentStatus === 'Refunded'; // was Approved, now Refunded
    const shouldDecrement = !needsApproval || wasApproved;

    if (shouldDecrement) {
      const decrementBy = registration.teamSize || 1;
      await Event.findByIdAndUpdate(registration.eventId, {
        $inc: { registrationCount: -decrementBy },
      });
    }

    // Restore merchandise stock only if payment was already Approved
    if (
      registration.merchandiseSelections &&
      registration.merchandiseSelections.length > 0 &&
      wasApproved
    ) {
      for (const sel of registration.merchandiseSelections) {
        await Event.findOneAndUpdate(
          {
            _id: registration.eventId,
            'merchandiseConfig.items.name': sel.itemName,
          },
          {
            $inc: { 'merchandiseConfig.items.$.stock': sel.quantity },
          }
        );
      }
    }

    res.status(200).json({
      success: true,
      message: 'Registration cancelled successfully',
      data: {
        _id: registration._id,
        ticketId: registration.ticketId,
        status: registration.status,
      },
    });
  } catch (error) {
    console.error('Cancel Registration Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid registration ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while cancelling registration',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// =========================================================================
// getEventRegistrations  –  GET /api/registrations/event/:eventId
// =========================================================================

/**
 * @desc    Get all registrations for a specific event (organizer-owner or admin)
 * @route   GET /api/registrations/event/:eventId
 * @access  Private – Organizer (event owner) or Admin
 */
const getEventRegistrations = async (req, res) => {
  try {
    const { eventId } = req.params;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // Only event owner or admin
    const isOwner = event.organizerId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Only the event organizer or an admin can view registrations',
      });
    }

    const registrations = await Registration.find({ eventId })
      .populate('userId', 'firstName lastName email contactNumber participantType collegeName')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: registrations.length,
      data: registrations,
    });
  } catch (error) {
    console.error('Get Event Registrations Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while fetching registrations',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

module.exports = {
  registerForEvent,
  getMyRegistrations,
  getRegistrationById,
  cancelRegistration,
  getEventRegistrations,
};
