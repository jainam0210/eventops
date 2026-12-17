const Event = require('../models/Event');
const { Organizer } = require('../utils/userLookup');
const Registration = require('../models/Registration');
const Team = require('../models/Team');
const Message = require('../models/Message');
const { sendDiscordEventEmbed } = require('../utils/discordWebhook');
const { runInTransaction } = require('../utils/transaction');
const { deleteEventsCascade } = require('../utils/cascade');
const { PAID_TEAM_EVENT_MESSAGE } = require('../utils/registrationRules');

// Internal or ownership fields that ordinary update requests may never change
const PROTECTED_EVENT_FIELDS = [
  '_id', 'id', '__v', 'organizerId', 'type', 'registrationCount', 'teamsFormed',
  'formLocked', 'manualStatusOverride', 'computedStatus', 'createdAt', 'updatedAt',
];

// Fields an organizer may set while an event is still a Draft (the same fields accepted on creation)
const DRAFT_EDITABLE_FIELDS = [
  'name', 'description', 'eligibility', 'registrationDeadline', 'startDate', 'endDate',
  'registrationLimit', 'tags', 'price', 'upiId', 'formSchema', 'merchandiseConfig',
  'isTeamEvent', 'minTeamSize', 'maxTeamSize', 'status',
];

// Creates a new event under the logged-in organizer's account
const createEvent = async (req, res) => {
  try {
    const {
      name,
      description,
      type,
      eligibility,
      registrationDeadline,
      startDate,
      endDate,
      registrationLimit,
      tags,
      price,
      upiId,
      formSchema,
      merchandiseConfig,
      isTeamEvent,
      minTeamSize,
      maxTeamSize,
    } = req.body;

    
    if (!name || !description || !type) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, description, and type',
      });
    }

    
    if (type === 'normal') {
      
      if (formSchema && Array.isArray(formSchema) && formSchema.length > 0) {
        for (const field of formSchema) {
          if (!field.label || !field.fieldType) {
            return res.status(400).json({
              success: false,
              message: 'Each formSchema field must have a label and fieldType',
            });
          }
          if (
            field.fieldType === 'dropdown' &&
            (!field.options || field.options.length === 0)
          ) {
            return res.status(400).json({
              success: false,
              message: `Dropdown field "${field.label}" must include at least one option`,
            });
          }
        }
      }
    } else if (type === 'merchandise') {
      if (
        !merchandiseConfig ||
        !merchandiseConfig.items ||
        !Array.isArray(merchandiseConfig.items) ||
        merchandiseConfig.items.length === 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Merchandise events must include merchandiseConfig.items with at least one item',
        });
      }
      for (const item of merchandiseConfig.items) {
        if (!item.name || item.price === undefined || item.stock === undefined) {
          return res.status(400).json({
            success: false,
            message:
              'Each merchandise item must have name, price, and stock',
          });
        }
      }
    } else {
      return res.status(400).json({
        success: false,
        message: 'type must be "normal" or "merchandise"',
      });
    }

    
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      return res.status(400).json({
        success: false,
        message: 'startDate must be before endDate',
      });
    }

    
    if (registrationDeadline && startDate && new Date(registrationDeadline) >= new Date(startDate)) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline must be before the event start date',
      });
    }

    
    if (price === undefined || price === null || price === '') {
      return res.status(400).json({
        success: false,
        message: 'Price is required (use 0 for free events)',
      });
    }
    if (Number(price) < 0) {
      return res.status(400).json({
        success: false,
        message: 'Price cannot be negative',
      });
    }

    if (type === 'normal' && isTeamEvent && Number(price) > 0) {
      return res.status(400).json({ success: false, message: PAID_TEAM_EVENT_MESSAGE });
    }

    
    if (isTeamEvent) {
      if (!minTeamSize || !maxTeamSize) {
        return res.status(400).json({
          success: false,
          message: 'Team events must specify minTeamSize and maxTeamSize',
        });
      }
      if (Number(minTeamSize) > Number(maxTeamSize)) {
        return res.status(400).json({
          success: false,
          message: 'minTeamSize cannot be greater than maxTeamSize',
        });
      }
      if (Number(minTeamSize) < 1) {
        return res.status(400).json({
          success: false,
          message: 'minTeamSize must be at least 1',
        });
      }
    }

    
    if (name && startDate) {
      const duplicate = await Event.findOne({
        name: name.trim(),
        startDate: new Date(startDate),
        organizerId: req.user._id,
      });
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `You already have an event named "${name}" on that date. Please change the name or date.`,
        });
      }
    }

    
    const eventData = {
      name,
      description,
      type,
      organizerId: req.user._id,
    };

    if (eligibility) eventData.eligibility = eligibility;
    if (registrationDeadline) eventData.registrationDeadline = registrationDeadline;
    if (startDate) eventData.startDate = startDate;
    if (endDate) eventData.endDate = endDate;
    if (registrationLimit !== undefined) eventData.registrationLimit = registrationLimit;
    if (tags) eventData.tags = tags;
    eventData.price = Number(price);
    if (upiId && upiId.trim()) eventData.upiId = upiId.trim();

    
    if (isTeamEvent) {
      eventData.isTeamEvent = true;
      eventData.minTeamSize = Number(minTeamSize);
      eventData.maxTeamSize = Number(maxTeamSize);
    }

    if (type === 'normal') {
      
      if (formSchema && Array.isArray(formSchema) && formSchema.length > 0) {
        eventData.formSchema = formSchema;
      }
    }
    if (type === 'merchandise') {
      eventData.merchandiseConfig = merchandiseConfig;
    }

    
    const event = await Event.create(eventData);

    
    if (event.status === 'Published') {
      const organizer = await Organizer.findById(req.user._id).select(
        'firstName category discordWebhookUrl'
      );
      if (organizer?.discordWebhookUrl) {
        
        sendDiscordEventEmbed(organizer.discordWebhookUrl, event, organizer).catch(
          () => {} 
        );
      }
    }

    res.status(201).json({
      success: true,
      message: `${type === 'normal' ? 'Event' : 'Merchandise event'} "${event.name}" created successfully`,
      data: event,
    });
  } catch (error) {
    console.error('Create Event Error:', error);

    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({
        success: false,
        message: messages.join(', '),
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while creating event',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// Returns a filtered, paginated list of published events
const getEvents = async (req, res) => {
  try {
    const {
      search,
      type,
      organizerId,
      startDate,
      endDate,
      tag,
      page = 1,
      limit = 20,
    } = req.query;

    
    const filter = {};
    if (type) filter.type = type;
    if (organizerId) filter.organizerId = organizerId;
    if (tag) filter.tags = { $in: [tag] };

    
    
    
    if (req.user.role === 'organizer') {
      if (!filter.$and) filter.$and = [];
      filter.$and.push({
        $or: [
          { status: { $ne: 'Draft' } },
          { organizerId: req.user._id },
        ],
      });
    } else if (req.user.role !== 'admin') {
      filter.status = { $ne: 'Draft' };
    }

    
    if (startDate || endDate) {
      filter.startDate = {};
      if (startDate) filter.startDate.$gte = new Date(startDate);
      if (endDate) {
        
        const endOfDay = new Date(endDate);
        endOfDay.setUTCHours(23, 59, 59, 999);
        filter.startDate.$lte = endOfDay;
      }
      
      if (Object.keys(filter.startDate).length === 0) delete filter.startDate;
    }

    
    
    
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escapedSearch, 'i');

      
      const matchingOrganizers = await Organizer.find({
        $or: [
          { firstName: regex },
          { lastName: regex },
        ],
      }).select('_id');

      const orgIds = matchingOrganizers.map((o) => o._id);

      filter.$or = [
        { name: regex },
        { description: regex },
        ...(orgIds.length > 0 ? [{ organizerId: { $in: orgIds } }] : []),
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [events, total] = await Promise.all([
      Event.find(filter)
        .populate('organizerId', 'firstName lastName email category')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Event.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: events.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      data: events,
    });
  } catch (error) {
    console.error('Get Events Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching events',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// Returns the top events sorted by registration count
const getTrendingEvents = async (req, res) => {
  try {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    
    const pipeline = [
      {
        $match: {
          createdAt: { $gte: oneDayAgo },
          status: { $ne: 'Cancelled' },
        },
      },
      {
        $group: {
          _id: '$eventId',
          recentCount: {
            $sum: { $ifNull: ['$teamSize', 1] }, 
          },
        },
      },
      { $sort: { recentCount: -1 } },
      { $limit: 6 },
    ];

    const recentAgg = await Registration.aggregate(pipeline);
    let trendingEventIds = recentAgg.map((r) => r._id);

    let trending;
    if (trendingEventIds.length >= 1) {
      trending = await Event.find({
        _id: { $in: trendingEventIds },
        status: { $ne: 'Draft' },
      }).populate('organizerId', 'firstName lastName email category');

      
      const idOrder = {};
      trendingEventIds.forEach((id, i) => { idOrder[id.toString()] = i; });
      trending.sort((a, b) => (idOrder[a._id.toString()] || 0) - (idOrder[b._id.toString()] || 0));
    }

    
    if (!trending || trending.length < 6) {
      trending = await Event.find({ status: { $ne: 'Draft' } })
        .populate('organizerId', 'firstName lastName email category')
        .sort({ registrationCount: -1 })
        .limit(6);
    }

    res.status(200).json({
      success: true,
      count: trending.length,
      data: trending,
    });
  } catch (error) {
    console.error('Get Trending Events Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching trending events',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// Returns full details for a single event by id
const getEventById = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id).populate(
      'organizerId',
      'firstName lastName email category description'
    );

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    
    if (
      event.status === 'Draft' &&
      req.user.role !== 'admin' &&
      event.organizerId._id.toString() !== req.user._id.toString()
    ) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    res.status(200).json({
      success: true,
      data: event,
    });
  } catch (error) {
    console.error('Get Event By ID Error:', error);

    
    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while fetching event',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// Updates event fields; locks certain fields once registrations exist
const updateEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    
    if (event.organizerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only update your own events',
      });
    }

    const currentStatus = event.status || 'Draft';
    const updates = { ...req.body };
    for (const field of PROTECTED_EVENT_FIELDS) delete updates[field];

    
    const validTransitions = {
      Draft: ['Published'],
      Published: ['Closed'],
      Ongoing: ['Completed', 'Closed'],
      Completed: ['Closed'],
      Closed: [],
    };

    
    if (updates.status && updates.status !== currentStatus) {
      const allowed = validTransitions[currentStatus] || [];
      if (!allowed.includes(updates.status)) {
        return res.status(400).json({
          success: false,
          message: `Cannot transition from "${currentStatus}" to "${updates.status}". Allowed transitions: ${allowed.length > 0 ? allowed.join(', ') : 'none'}`,
        });
      }

      
      if (currentStatus === 'Draft' && updates.status === 'Published') {
        const organizer = await Organizer.findById(req.user._id).select('discordWebhookUrl');
        if (!organizer || !organizer.discordWebhookUrl || !organizer.discordWebhookUrl.trim()) {
          return res.status(400).json({
            success: false,
            message: 'Cannot publish event: Your account does not have a Discord webhook URL configured. Please add one in your profile settings before publishing.',
          });
        }
      }
    }

    

    if (currentStatus === 'Closed') {
      
      return res.status(400).json({
        success: false,
        message: 'Closed events cannot be edited',
      });
    }

    if (currentStatus === 'Ongoing' || currentStatus === 'Completed') {
      
      const nonStatusKeys = Object.keys(updates).filter((k) => k !== 'status');
      if (nonStatusKeys.length > 0) {
        return res.status(400).json({
          success: false,
          message: `${currentStatus} events can only have their status changed. Cannot edit: ${nonStatusKeys.join(', ')}`,
        });
      }
      if (!updates.status) {
        return res.status(400).json({
          success: false,
          message: `${currentStatus} events can only have their status changed`,
        });
      }
    }

    if (currentStatus === 'Published') {
      
      const allowedPublishedFields = ['description', 'registrationDeadline', 'registrationLimit', 'status', 'upiId'];

      
      const regCount = await Registration.countDocuments({ eventId: event._id, status: { $ne: 'Cancelled' } });
      if (regCount > 0) {
        updates.formLocked = true;
      } else {
        
        allowedPublishedFields.push('formSchema');
      }

      
      if ((updates.formLocked || event.formLocked) && updates.formSchema !== undefined) {
        return res.status(400).json({
          success: false,
          message: 'Form schema cannot be modified after registrations have been received. Forms are locked.',
        });
      }

      
      const attemptedFields = Object.keys(updates).filter((k) => k !== 'formLocked');
      const disallowed = attemptedFields.filter((k) => !allowedPublishedFields.includes(k));

      if (disallowed.length > 0) {
        return res.status(400).json({
          success: false,
          message: `Published events only allow editing: ${allowedPublishedFields.join(', ')}. Disallowed: ${disallowed.join(', ')}`,
        });
      }

      
      if (updates.registrationDeadline) {
        const currentDeadline = event.registrationDeadline
          ? new Date(event.registrationDeadline).getTime()
          : 0;
        const newDeadline = new Date(updates.registrationDeadline).getTime();
        if (newDeadline < currentDeadline) {
          return res.status(400).json({
            success: false,
            message: 'Registration deadline can only be extended, not shortened, for published events',
          });
        }
      }

      
      if (updates.registrationLimit !== undefined) {
        const currentLimit = event.registrationLimit || 0;
        if (Number(updates.registrationLimit) < currentLimit) {
          return res.status(400).json({
            success: false,
            message: 'Registration limit can only be increased, not decreased, for published events',
          });
        }
      }
    }

    if (currentStatus === 'Draft') {
      for (const key of Object.keys(updates)) {
        if (!DRAFT_EDITABLE_FIELDS.includes(key)) delete updates[key];
      }

      const nextIsTeamEvent =
        updates.isTeamEvent !== undefined ? !!updates.isTeamEvent : event.isTeamEvent;
      const nextPrice = updates.price !== undefined ? Number(updates.price) : event.price;
      if (event.type === 'normal' && nextIsTeamEvent && nextPrice > 0) {
        return res.status(400).json({ success: false, message: PAID_TEAM_EVENT_MESSAGE });
      }

      

      
      const newName = updates.name || event.name;
      const newStart = updates.startDate || event.startDate;
      if (newName && newStart) {
        const duplicate = await Event.findOne({
          _id: { $ne: event._id },
          name: typeof newName === 'string' ? newName.trim() : newName,
          startDate: new Date(newStart),
          organizerId: req.user._id,
        });
        if (duplicate) {
          return res.status(400).json({
            success: false,
            message: `You already have an event named "${newName}" on that date. Please change the name or date.`,
          });
        }
      }

      if (updates.formSchema && Array.isArray(updates.formSchema)) {
        for (const field of updates.formSchema) {
          if (!field.label || !field.fieldType) {
            return res.status(400).json({
              success: false,
              message: 'Each formSchema field must have a label and fieldType',
            });
          }
          if (field.fieldType === 'dropdown' && (!field.options || field.options.length === 0)) {
            return res.status(400).json({
              success: false,
              message: `Dropdown field "${field.label}" must include at least one option`,
            });
          }
        }
      }

      
      const newStartDate = updates.startDate || event.startDate;
      const newEndDate = updates.endDate || event.endDate;
      if (newStartDate && newEndDate && new Date(newStartDate) > new Date(newEndDate)) {
        return res.status(400).json({
          success: false,
          message: 'startDate must be before endDate',
        });
      }

      const newRegDeadline = updates.registrationDeadline || event.registrationDeadline;
      if (newRegDeadline && newStartDate && new Date(newRegDeadline) >= new Date(newStartDate)) {
        return res.status(400).json({
          success: false,
          message: 'Registration deadline must be before the event start date',
        });
      }
    }

    
    // save() (rather than findByIdAndUpdate) runs the schema validators and the pre-save business rules
    event.set(updates);
    await event.save();
    const updated = await event.populate('organizerId', 'firstName lastName email category');

    
    if (
      currentStatus === 'Draft' &&
      updates.status === 'Published' &&
      updated
    ) {
      const organizer = await Organizer.findById(req.user._id).select(
        'firstName category discordWebhookUrl'
      );
      if (organizer?.discordWebhookUrl) {
        sendDiscordEventEmbed(organizer.discordWebhookUrl, updated, organizer).catch(
          () => {}
        );
      }
    }

    res.status(200).json({
      success: true,
      message: 'Event updated successfully',
      data: updated,
    });
  } catch (error) {
    console.error('Update Event Error:', error);

    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(', ') });
    }

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while updating event',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// Deletes an event and removes all related registrations, teams, and messages
const deleteEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);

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
        message: 'Only the event organizer or an admin can delete this event',
      });
    }

    
    // Messages, notifications, teams, registrations and the event are removed together or not at all
    await runInTransaction((session) => deleteEventsCascade([event._id], session));

    res.status(200).json({
      success: true,
      message: `Event "${event.name}" deleted successfully`,
    });
  } catch (error) {
    console.error('Delete Event Error:', error);

    if (error.kind === 'ObjectId' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while deleting event',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

module.exports = {
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  getTrendingEvents,
};
