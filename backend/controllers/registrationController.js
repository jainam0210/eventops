const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');
const Registration = require('../models/Registration');
const Event = require('../models/Event');
const Team = require('../models/Team');
const { Participant } = require('../utils/userLookup');
const { generateTicketQR } = require('../utils/qrService');
const { sendTicketEmailSafe } = require('../utils/emailService');
const { HttpError, runInTransaction } = require('../utils/transaction');
const {
  assertRegistrationOpen,
  reserveSeats,
  releaseSeats,
  totalsByItem,
  restoreStock,
  validateFormResponses,
  lockParticipant,
  activeMerchandiseQuantity,
} = require('../utils/registrationRules');

// Registers the logged-in user for an event, or processes a merchandise order
const registerForEvent = async (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user._id;

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    assertRegistrationOpen(event);

    // Team events register through the join-code team workflow (POST /api/teams/create|join),
    // which enforces team membership, size and capacity rules.
    if (event.type === 'normal' && event.isTeamEvent) {
      throw new HttpError(400, 'This is a team event. Create or join a team to register.');
    }

    let totalAmount = 0;
    let merchSelectionsToSave;
    let formResponses;

    if (event.type === 'normal') {
      const existing = await Registration.findOne({
        userId,
        eventId,
        status: { $ne: 'Cancelled' },
      });
      if (existing) {
        throw new HttpError(400, 'You are already registered for this event');
      }

      // Early feedback only; the authoritative capacity check is the conditional update when the seat is reserved
      if (event.registrationLimit && (event.registrationCount || 0) + 1 > event.registrationLimit) {
        throw new HttpError(400, 'Registration limit reached. This event is full.');
      }

      formResponses = validateFormResponses(event.formSchema, req.body.formResponses);
      totalAmount = event.price || 0;

      if (event.price > 0) {
        const { paymentProof } = req.body;
        if (!paymentProof || typeof paymentProof !== 'string' || !paymentProof.trim()) {
          throw new HttpError(400, 'Payment proof (image) is required for paid events');
        }
      }
    } else if (event.type === 'merchandise') {
      const { merchandiseSelections, paymentReceipt } = req.body;
      if (
        !merchandiseSelections ||
        !Array.isArray(merchandiseSelections) ||
        merchandiseSelections.length === 0
      ) {
        throw new HttpError(400, 'merchandiseSelections array is required for merchandise events');
      }

      if (!paymentReceipt || typeof paymentReceipt !== 'string' || !paymentReceipt.trim()) {
        throw new HttpError(400, 'paymentReceipt (Base64 string) is required for merchandise purchases');
      }

      const items = (event.merchandiseConfig && event.merchandiseConfig.items) || [];
      merchSelectionsToSave = [];

      for (const sel of merchandiseSelections) {
        const { itemName, variant } = sel || {};
        const quantity = sel && sel.quantity !== undefined ? Number(sel.quantity) : 1;

        if (!Number.isInteger(quantity) || quantity < 1) {
          throw new HttpError(400, `Quantity for "${itemName}" must be a whole number of at least 1`);
        }

        const itemConfig = items.find((i) => i.name === itemName);
        if (!itemConfig) {
          throw new HttpError(400, `Merchandise item "${itemName}" not found in this event`);
        }

        if (itemConfig.variants.length > 0 && variant) {
          if (!itemConfig.variants.includes(variant)) {
            throw new HttpError(
              400,
              `Variant "${variant}" not available for "${itemName}". Available: ${itemConfig.variants.join(', ')}`
            );
          }
        }

        merchSelectionsToSave.push({
          itemName,
          variant: variant || '',
          quantity,
          unitPrice: itemConfig.price,
        });

        totalAmount += itemConfig.price * quantity;
      }

      // Stock is tracked per item, so quantities of the same item (e.g. different variants) are summed.
      // Stock is only deducted when the organizer approves the order.
      for (const [name, qty] of totalsByItem(merchSelectionsToSave)) {
        const itemConfig = items.find((i) => i.name === name);
        if (itemConfig.stock < qty) {
          throw new HttpError(400, `Insufficient stock for "${name}". Only ${itemConfig.stock} left.`);
        }
      }

      // The purchase limit applies per user per event, across all of the user's active (pending or approved) orders
      const purchaseLimit = event.merchandiseConfig.purchaseLimit;
      if (purchaseLimit) {
        const orderQty = merchSelectionsToSave.reduce((sum, s) => sum + s.quantity, 0);
        // Early check; re-checked inside the order transaction below
        const previousQty = await activeMerchandiseQuantity(userId, event._id);
        if (previousQty + orderQty > purchaseLimit) {
          throw new HttpError(
            400,
            `Purchase limit is ${purchaseLimit} items per user` +
              (previousQty > 0 ? ` (you already have ${previousQty} in active orders)` : '')
          );
        }
      }
    }

    const ticketId = uuidv4();

    const isPaidNormal = event.type === 'normal' && (event.price || 0) > 0;
    const needsApproval = event.type === 'merchandise' || isPaidNormal;

    const registrationData = {
      ticketId,
      userId,
      eventId,
      registrationType: event.type,
      status: 'Registered',
      totalAmount,
    };

    if (event.type === 'normal') {
      registrationData.formResponses = formResponses;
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

    let registration;
    let qrDataUrl = null;

    const purchaseLimit =
      event.type === 'merchandise' ? event.merchandiseConfig.purchaseLimit : undefined;

    if (needsApproval && purchaseLimit) {
      // Serialize this participant's orders so concurrent orders cannot jointly exceed the per-user limit
      const orderQty = merchSelectionsToSave.reduce((sum, s) => sum + s.quantity, 0);
      registration = await runInTransaction(async (session) => {
        await lockParticipant(userId, session);
        const previousQty = await activeMerchandiseQuantity(userId, event._id, session);
        if (previousQty + orderQty > purchaseLimit) {
          throw new HttpError(
            400,
            `Purchase limit is ${purchaseLimit} items per user (you already have ${previousQty} in active orders)`
          );
        }
        const [created] = await Registration.create([registrationData], { session });
        return created;
      });
    } else if (needsApproval) {
      // No seat or stock is allocated until the organizer approves the payment
      registration = await Registration.create(registrationData);
    } else {
      qrDataUrl = await generateTicketQR({
        ticketId,
        userId: userId.toString(),
        eventId: eventId.toString(),
      });
      registrationData.qrCode = qrDataUrl;

      // The registration and the seat reservation commit together or not at all
      registration = await runInTransaction(async (session) => {
        const [created] = await Registration.create([registrationData], { session });
        const reserved = await reserveSeats(event._id, 1, session);
        if (!reserved) {
          throw new HttpError(400, 'Registration limit reached. This event is full.');
        }
        return created;
      });

      const user = await Participant.findById(userId).select('firstName lastName email');
      if (user) {
        const eventDateStr = event.startDate
          ? new Date(event.startDate).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
          : 'TBD';

        await sendTicketEmailSafe(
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
    }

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
    if (error instanceof HttpError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    // Duplicate key on the active-registration unique index: a concurrent request registered first
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'You are already registered for this event',
      });
    }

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

// Returns all registrations for the logged-in user with event and team details
const getMyRegistrations = async (req, res) => {
  try {
    const registrations = await Registration.find({ userId: req.user._id })
      .populate({
        path: 'eventId',
        select: 'name type startDate endDate price organizerId tags status isTeamEvent venue upiId',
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

// Returns a single registration by id if the requester is the owner or an admin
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

// Cancels a registration and releases only what it actually held: a seat if one was allocated and
// merchandise stock if it was deducted. For team registrations the leader cancels every member.
// 'Refunded' is only an application status label for a cancelled approved payment; no money is moved.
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

    if (registration.teamId) {
      const team = await Team.findById(registration.teamId);
      const isLeader = team && team.leaderId.toString() === req.user._id.toString();

      if (!isLeader && !isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Only the team leader can cancel a team registration',
        });
      }

      const cancelledCount = await runInTransaction(async (session) => {
        const active = await Registration.find({
          teamId: registration.teamId,
          status: { $ne: 'Cancelled' },
        }).session(session);
        if (active.length === 0) {
          throw new HttpError(400, 'Registration is already cancelled');
        }

        for (const reg of active) {
          const result = await Registration.updateOne(
            { _id: reg._id, status: reg.status, paymentStatus: reg.paymentStatus },
            {
              $set: {
                status: 'Cancelled',
                ...(reg.paymentStatus === 'Approved' ? { paymentStatus: 'Refunded' } : {}),
              },
            },
            { session }
          );
          if (result.modifiedCount !== 1) {
            throw new HttpError(409, 'Registration was modified concurrently. Please retry.');
          }
        }

        // Every completed-team registration holds one seat (reserved when the team completed)
        await releaseSeats(registration.eventId, active.length, session, { teams: 1 });

        // Free the members so they can form or join another team for this event
        if (team) {
          await Team.updateOne({ _id: team._id }, { $set: { members: [] } }, { session });
        }
        return active.length;
      });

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

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this registration',
      });
    }

    const event = await Event.findById(registration.eventId).select('type price');

    await runInTransaction(async (session) => {
      // Read the state being cancelled inside the transaction, before anything is changed
      const current = await Registration.findById(registration._id).session(session);
      if (!current || current.status === 'Cancelled') {
        throw new HttpError(400, 'Registration is already cancelled');
      }

      const priorPaymentStatus = current.paymentStatus;
      const isMerchandise = (current.merchandiseSelections || []).length > 0;
      const isPaidIndividual =
        !isMerchandise &&
        ((event && event.type === 'normal' && (event.price || 0) > 0) || !!current.paymentProof);
      const requiresApproval = isMerchandise || isPaidIndividual;

      const seatAllocated = !requiresApproval || priorPaymentStatus === 'Approved';
      const stockDeducted = isMerchandise && priorPaymentStatus === 'Approved';

      const result = await Registration.updateOne(
        { _id: current._id, status: current.status, paymentStatus: priorPaymentStatus },
        {
          $set: {
            status: 'Cancelled',
            ...(priorPaymentStatus === 'Approved' ? { paymentStatus: 'Refunded' } : {}),
          },
        },
        { session }
      );
      if (result.modifiedCount !== 1) {
        throw new HttpError(409, 'Registration was modified concurrently. Please retry.');
      }

      if (seatAllocated) {
        await releaseSeats(current.eventId, current.teamSize || 1, session);
      }
      if (stockDeducted) {
        await restoreStock(current.eventId, current.merchandiseSelections, session);
      }
    });

    res.status(200).json({
      success: true,
      message: 'Registration cancelled successfully',
      data: {
        _id: registration._id,
        ticketId: registration.ticketId,
        status: 'Cancelled',
      },
    });
  } catch (error) {
    if (error instanceof HttpError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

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

// Returns all registrations for a given event to its organizer or an admin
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
