const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');
const Registration = require('../models/Registration');
const Event = require('../models/Event');
const Team = require('../models/Team');
const { Participant } = require('../utils/userLookup');
const { generateTicketQR } = require('../utils/qrService');
const { sendTicketEmail } = require('../utils/emailService');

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

    
    if (event.status !== 'Published' && event.status !== 'Ongoing') {
      return res.status(400).json({
        success: false,
        message:
          event.status === 'Draft'
            ? 'This event has not been published yet. Registration is not open.'
            : 'Registration is closed.',
      });
    }

    
    if (event.registrationDeadline && new Date() > new Date(event.registrationDeadline)) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline has passed',
      });
    }

    
    let totalAmount = 0;
    let merchSelectionsToSave;
    let teamDataToSave = {};

    if (event.type === 'normal') {
      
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

      
      if (!paymentReceipt || typeof paymentReceipt !== 'string' || !paymentReceipt.trim()) {
        return res.status(400).json({
          success: false,
          message: 'paymentReceipt (Base64 string) is required for merchandise purchases',
        });
      }

      
      const totalQty = merchandiseSelections.reduce((s, m) => s + (m.quantity || 1), 0);
      if (event.merchandiseConfig.purchaseLimit && totalQty > event.merchandiseConfig.purchaseLimit) {
        return res.status(400).json({
          success: false,
          message: `Purchase limit is ${event.merchandiseConfig.purchaseLimit} items per user`,
        });
      }

      
      
      
      merchSelectionsToSave = [];

      for (const sel of merchandiseSelections) {
        const { itemName, variant, quantity = 1 } = sel;

        
        const itemConfig = event.merchandiseConfig.items.find(
          (i) => i.name === itemName
        );
        if (!itemConfig) {
          return res.status(400).json({
            success: false,
            message: `Merchandise item "${itemName}" not found in this event`,
          });
        }

        
        if (itemConfig.variants.length > 0 && variant) {
          if (!itemConfig.variants.includes(variant)) {
            return res.status(400).json({
              success: false,
              message: `Variant "${variant}" not available for "${itemName}". Available: ${itemConfig.variants.join(', ')}`,
            });
          }
        }

        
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

    
    const ticketId = uuidv4();

    
    const isPaidNormal = event.type === 'normal' && (event.price || 0) > 0;
    const needsApproval = event.type === 'merchandise' || isPaidNormal;

    
    let qrDataUrl = null;
    if (!needsApproval) {
      qrDataUrl = await generateTicketQR({
        ticketId,
        userId: userId.toString(),
        eventId: eventId.toString(),
      });
    }

    
    const registrationData = {
      ticketId,
      userId,
      eventId,
      status: 'Registered',
      totalAmount,
    };

    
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

    
    if (!needsApproval) {
      
      const incrementBy = teamDataToSave.teamSize || 1;

      
      
      const updateFields = { $inc: { registrationCount: incrementBy } };
      if (event.status === 'Published' && (event.registrationCount || 0) === 0) {
        updateFields.$set = { formLocked: true };
      }
      await Event.findByIdAndUpdate(eventId, updateFields);
    }

    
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

// Returns all registrations for the logged-in user with event and team details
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

// Cancels a registration and reverses slot counts; for team events cancels all members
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

    
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this registration',
      });
    }

    
    registration.status = 'Cancelled';
    
    if (registration.paymentStatus === 'Approved' || registration.paymentStatus === 'Pending') {
      registration.paymentStatus = 'Refunded';
    }
    await registration.save();

    
    
    
    const needsApproval =
      (registration.merchandiseSelections && registration.merchandiseSelections.length > 0) ||
      registration.paymentProof;

    const wasApproved = registration.paymentStatus === 'Refunded'; 
    const shouldDecrement = !needsApproval || wasApproved;

    if (shouldDecrement) {
      const decrementBy = registration.teamSize || 1;
      await Event.findByIdAndUpdate(registration.eventId, {
        $inc: { registrationCount: -decrementBy },
      });
    }

    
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
