const Registration = require('../models/Registration');
const Event = require('../models/Event');

// =========================================================================
// Helpers
// =========================================================================

/**
 * Format a JS Date to ICS DTSTART/DTEND format: YYYYMMDDTHHmmssZ (UTC)
 */
const toICSDate = (date) => {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    'T' +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    'Z'
  );
};

/**
 * Escape special ICS characters in text values
 */
const escapeICS = (str) =>
  String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');

/**
 * Build a single VEVENT block
 */
const buildVEVENT = (event, registrationId) => {
  const start = event.startDate ? toICSDate(event.startDate) : toICSDate(new Date());
  // If no endDate, default to 1 hour after start
  const end = event.endDate
    ? toICSDate(event.endDate)
    : toICSDate(new Date(new Date(event.startDate).getTime() + 60 * 60 * 1000));

  const uid = `${registrationId || event._id}-${Date.now()}@eventmgmt`;
  const description = [
    event.description || '',
    event.eligibility?.length ? `Eligibility: ${event.eligibility.join(', ')}` : '',
    event.registrationDeadline
      ? `Registration Deadline: ${new Date(event.registrationDeadline).toLocaleString('en-US', { timeZone: 'UTC' })} UTC`
      : '',
  ]
    .filter(Boolean)
    .join('\\n\\n');

  const location = event.location || '';

  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toICSDate(new Date())}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeICS(event.name)}`,
    description ? `DESCRIPTION:${escapeICS(description)}` : '',
    location ? `LOCATION:${escapeICS(location)}` : '',
    // 30-minute reminder
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:Reminder: ${escapeICS(event.name)} starts in 30 minutes`,
    'END:VALARM',
    'END:VEVENT',
  ]
    .filter((line) => line !== '')
    .join('\r\n');
};

/**
 * Wrap VEVENTs in a VCALENDAR
 */
const buildVCALENDAR = (vevents, calendarName = 'My Events') => {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EventManagement//EventMgmt//EN',
    `X-WR-CALNAME:${escapeICS(calendarName)}`,
    'X-WR-TIMEZONE:UTC',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...vevents,
    'END:VCALENDAR',
  ].join('\r\n');
};

// =========================================================================
// exportSingleEvent  –  GET /api/calendar/registration/:registrationId
// =========================================================================

/**
 * @desc    Download an .ics file for a single registered event
 * @route   GET /api/calendar/registration/:registrationId
 * @access  Private – Participant (must own the registration)
 */
const exportSingleEvent = async (req, res) => {
  try {
    const { registrationId } = req.params;
    const userId = req.user._id;

    const registration = await Registration.findById(registrationId).populate('eventId');
    if (!registration) {
      return res.status(404).json({ success: false, message: 'Registration not found' });
    }

    // Ownership check: participant must own the registration
    if (registration.userId.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const event = registration.eventId;
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const vevent = buildVEVENT(event, registrationId);
    const ics = buildVCALENDAR([vevent], event.name);

    const filename = `${event.name.replace(/[^a-z0-9]/gi, '_')}.ics`;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(ics);
  } catch (error) {
    console.error('Export Single Event Calendar Error:', error);
    res.status(500).json({ success: false, message: 'Server error generating calendar file' });
  }
};

// =========================================================================
// exportBatchEvents  –  POST /api/calendar/batch
// =========================================================================

/**
 * @desc    Download a combined .ics file for multiple registered events
 * @route   POST /api/calendar/batch
 * @access  Private – Participant
 * @body    { registrationIds: ["id1", "id2", ...] }
 */
const exportBatchEvents = async (req, res) => {
  try {
    const userId = req.user._id;
    const { registrationIds } = req.body;

    if (!Array.isArray(registrationIds) || registrationIds.length === 0) {
      return res.status(400).json({ success: false, message: 'registrationIds array is required' });
    }

    // Fetch all registrations belonging to this user
    const registrations = await Registration.find({
      _id: { $in: registrationIds },
      userId,
    }).populate('eventId');

    if (registrations.length === 0) {
      return res.status(404).json({ success: false, message: 'No valid registrations found' });
    }

    const vevents = registrations
      .filter((r) => r.eventId) // skip if event was deleted
      .map((r) => buildVEVENT(r.eventId, r._id));

    const ics = buildVCALENDAR(vevents, 'My Registered Events');

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="my_events.ics"');
    res.send(ics);
  } catch (error) {
    console.error('Export Batch Events Calendar Error:', error);
    res.status(500).json({ success: false, message: 'Server error generating calendar file' });
  }
};

module.exports = { exportSingleEvent, exportBatchEvents };
