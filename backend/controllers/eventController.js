const Event = require('../models/Event');
const { Organizer } = require('../utils/userLookup');
const Registration = require('../models/Registration');
const Team = require('../models/Team');
const Message = require('../models/Message');
const { sendDiscordEventEmbed } = require('../utils/discordWebhook');

// =========================================================================
// createEvent  –  ORGANIZER ONLY
// =========================================================================

/**
 * @desc    Create a new Event (Normal or Merchandise)
 * @route   POST /api/events
 * @access  Private – Organizer
 *
 * Validates:
 *   - type must be 'normal' or 'merchandise'
 *   - normal events must include formSchema[]
 *   - merchandise events must include merchandiseConfig.items[]
 *
 * @body {
 *   name, description, type,
 *   eligibility?, registrationDeadline?, startDate?, endDate?,
 *   registrationLimit?, tags?, price?,
 *   formSchema?           (required for type='normal'),
 *   merchandiseConfig?    (required for type='merchandise')
 * }
 */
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
      formSchema,
      merchandiseConfig,
      isTeamEvent,
      minTeamSize,
      maxTeamSize,
    } = req.body;

    // ── 1. Required field validation ─────────────────────────────────
    if (!name || !description || !type) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, description, and type',
      });
    }

    // ── 2. Type-specific validation ──────────────────────────────────
    if (type === 'normal') {
      // formSchema is optional for normal events, but if provided validate each field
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

    // ── 3. Date validation ───────────────────────────────────────────
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      return res.status(400).json({
        success: false,
        message: 'startDate must be before endDate',
      });
    }

    // Registration deadline must be before event start date
    if (registrationDeadline && startDate && new Date(registrationDeadline) >= new Date(startDate)) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline must be before the event start date',
      });
    }

    // ── 3b. Price validation (mandatory) ─────────────────────────────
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

    // ── 3c. Team event validation ────────────────────────────────────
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

    // ── 3d. Duplicate event check ───────────────────────────────────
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

    // ── 4. Build event object ────────────────────────────────────────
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

    // Team event fields
    if (isTeamEvent) {
      eventData.isTeamEvent = true;
      eventData.minTeamSize = Number(minTeamSize);
      eventData.maxTeamSize = Number(maxTeamSize);
    }

    if (type === 'normal') {
      // Only include formSchema if it has valid fields
      if (formSchema && Array.isArray(formSchema) && formSchema.length > 0) {
        eventData.formSchema = formSchema;
      }
    }
    if (type === 'merchandise') {
      eventData.merchandiseConfig = merchandiseConfig;
    }

    // ── 5. Create & return ───────────────────────────────────────────
    const event = await Event.create(eventData);

    // ── 6. Discord webhook: auto-post if created with Published status ─
    if (event.status === 'Published') {
      const organizer = await Organizer.findById(req.user._id).select(
        'firstName category discordWebhookUrl'
      );
      if (organizer?.discordWebhookUrl) {
        // Fire-and-forget: don't block the response
        sendDiscordEventEmbed(organizer.discordWebhookUrl, event, organizer).catch(
          () => {} // already logged inside the utility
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

// =========================================================================
// getEvents  –  ANY AUTHENTICATED USER  (Advanced Search & Filters)
// =========================================================================

/**
 * @desc    Get all events with advanced search, filters & pagination
 * @route   GET /api/events
 * @access  Private
 *
 * @query   search      - Fuzzy match on event name AND organizer name (regex)
 * @query   type        - Filter by event type ('normal' | 'merchandise')
 * @query   organizerId - Filter by organizer ObjectId
 * @query   startDate   - Filter events starting on or after this ISO date
 * @query   endDate     - Filter events ending on or before this ISO date
 * @query   tag         - Filter by tag (partial match)
 * @query   page        - Pagination page number (default: 1)
 * @query   limit       - Items per page (default: 20)
 */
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

    // Build filter object
    const filter = {};
    if (type) filter.type = type;
    if (organizerId) filter.organizerId = organizerId;
    if (tag) filter.tags = { $in: [tag] };

    // ── Hide Draft events from non-organizer/non-admin users ─────
    // Organizers only see their own drafts; admins see everything.
    // We use $and so this coexists with the search $or added later.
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

    // ── Date range filter ────────────────────────────────────────────
    if (startDate || endDate) {
      filter.startDate = {};
      if (startDate) filter.startDate.$gte = new Date(startDate);
      if (endDate) {
        // Set to end of day (23:59:59.999) so same-day queries work
        const endOfDay = new Date(endDate);
        endOfDay.setUTCHours(23, 59, 59, 999);
        filter.startDate.$lte = endOfDay;
      }
      // Remove empty object if neither branch ran
      if (Object.keys(filter.startDate).length === 0) delete filter.startDate;
    }

    // ── Fuzzy search on event name AND organizer name ────────────────
    // Strategy: if `search` is provided, first find organizer IDs whose
    // firstName matches the regex, then $or-match event name OR those IDs.
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escapedSearch, 'i');

      // Find organizers whose name matches the search term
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

// =========================================================================
// getTrendingEvents  –  ANY AUTHENTICATED USER
// =========================================================================

/**
 * @desc    Get top 6 trending events (most registrations in last 24 hours)
 * @route   GET /api/events/trending
 * @access  Private
 *
 * Logic:
 *   1. Aggregate registrations created in the last 24 hours.
 *   2. For team registrations, count each team member individually
 *      (teamSize field on Registration).
 *   3. Sort by total individual registrations, return top 6.
 *   4. Don't show registration count to users — just the ordering.
 *   5. Fall back to top 6 by all-time registrationCount if no recent data.
 */
const getTrendingEvents = async (req, res) => {
  try {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Aggregate registrations from the last 24 hours, counting team members individually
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
            $sum: { $ifNull: ['$teamSize', 1] }, // teamSize for team regs, 1 for individual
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

      // Re-sort in aggregation order
      const idOrder = {};
      trendingEventIds.forEach((id, i) => { idOrder[id.toString()] = i; });
      trending.sort((a, b) => (idOrder[a._id.toString()] || 0) - (idOrder[b._id.toString()] || 0));
    }

    // Fall-back if fewer than 6 trending events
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

// =========================================================================
// getEventById  –  ANY AUTHENTICATED USER
// =========================================================================

/**
 * @desc    Get a single event by ID (full details)
 * @route   GET /api/events/:id
 * @access  Private
 *
 * Returns the complete event document including formSchema (normal)
 * or merchandiseConfig (merchandise).
 */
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

    // ── Hide Draft events from non-owner / non-admin users ──────────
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

    // Handle invalid ObjectId format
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

// =========================================================================
// updateEvent  –  ORGANIZER (owner) ONLY  +  STATUS STATE-MACHINE
// =========================================================================

/**
 * @desc    Update an existing event with strict status-based editing rules
 * @route   PUT /api/events/:id
 * @access  Private – Organizer (must be event owner)
 *
 * Section 10.4 — State-machine editing rules:
 *
 *   Draft       → Free edits to ALL fields. Can transition to "Published".
 *   Published   → If registrations > 0 ⇒ formLocked = true.
 *                  ONLY allow: description, extending registrationDeadline,
 *                  increasing registrationLimit, or status → "Closed".
 *   Ongoing     → NO detail edits.  Only status → "Completed" or "Closed".
 *   Completed   → NO detail edits.  Only status → "Closed".
 *   Closed      → NO edits at all.
 */
const updateEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);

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
        message: 'You can only update your own events',
      });
    }

    const currentStatus = event.status || 'Draft';
    const updates = { ...req.body };

    // Never allow changing type or ownership
    delete updates.type;
    delete updates.organizerId;
    delete updates.registrationCount;

    // ── VALID STATUS TRANSITIONS ────────────────────────────────────
    const validTransitions = {
      Draft: ['Published'],
      Published: ['Closed'],
      Ongoing: ['Completed', 'Closed'],
      Completed: ['Closed'],
      Closed: [],
    };

    // Validate status transition if requested
    if (updates.status && updates.status !== currentStatus) {
      const allowed = validTransitions[currentStatus] || [];
      if (!allowed.includes(updates.status)) {
        return res.status(400).json({
          success: false,
          message: `Cannot transition from "${currentStatus}" to "${updates.status}". Allowed transitions: ${allowed.length > 0 ? allowed.join(', ') : 'none'}`,
        });
      }

      // Block publishing if organizer has no Discord webhook configured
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

    // ── STATUS-BASED EDITING RULES ──────────────────────────────────

    if (currentStatus === 'Closed') {
      // ──────── CLOSED: No edits allowed ────────────────────────────
      return res.status(400).json({
        success: false,
        message: 'Closed events cannot be edited',
      });
    }

    if (currentStatus === 'Ongoing' || currentStatus === 'Completed') {
      // ──────── ONGOING / COMPLETED: Only status changes ────────────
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
      // ──────── PUBLISHED: Restricted edits ─────────────────────────
      const allowedPublishedFields = ['description', 'registrationDeadline', 'registrationLimit', 'status'];

      // Check database for existing registrations → auto-lock form
      const regCount = await Registration.countDocuments({ eventId: event._id, status: { $ne: 'Cancelled' } });
      if (regCount > 0) {
        updates.formLocked = true;
      } else {
        // No registrations yet → allow formSchema edits
        allowedPublishedFields.push('formSchema');
      }

      // Explicitly reject formSchema changes when form is locked
      if ((updates.formLocked || event.formLocked) && updates.formSchema !== undefined) {
        return res.status(400).json({
          success: false,
          message: 'Form schema cannot be modified after registrations have been received. Forms are locked.',
        });
      }

      // Filter out disallowed fields
      const attemptedFields = Object.keys(updates).filter((k) => k !== 'formLocked');
      const disallowed = attemptedFields.filter((k) => !allowedPublishedFields.includes(k));

      if (disallowed.length > 0) {
        return res.status(400).json({
          success: false,
          message: `Published events only allow editing: ${allowedPublishedFields.join(', ')}. Disallowed: ${disallowed.join(', ')}`,
        });
      }

      // Registration deadline can only be extended (pushed further into the future)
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

      // Registration limit can only be increased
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
      // ──────── DRAFT: Free edits — validate formSchema if present ──

      // Duplicate event check on name/startDate change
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

      // Date validation for drafts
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

    // ── APPLY & RETURN ──────────────────────────────────────────────
    const updated = await Event.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).populate('organizerId', 'firstName lastName email category');

    // ── Discord webhook: auto-post on Draft → Published transition ──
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

// =========================================================================
// deleteEvent  –  ORGANIZER (owner) or ADMIN
// =========================================================================

/**
 * @desc    Delete an event
 * @route   DELETE /api/events/:id
 * @access  Private – Organizer (owner) or Admin
 */
const deleteEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // Allow deletion by owner or admin
    const isOwner = event.organizerId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Only the event organizer or an admin can delete this event',
      });
    }

    // Cascade: find all teams for this event, delete their messages, then delete teams & registrations
    const eventTeams = await Team.find({ eventId: req.params.id }).select('_id');
    const teamIds = eventTeams.map((t) => t._id);

    if (teamIds.length > 0) {
      await Message.deleteMany({ teamId: { $in: teamIds } });
    }
    await Team.deleteMany({ eventId: req.params.id });
    await Registration.deleteMany({ eventId: req.params.id });
    await Event.findByIdAndDelete(req.params.id);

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
