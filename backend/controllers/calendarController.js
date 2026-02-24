const Registration = require('../models/Registration');
const Event = require('../models/Event');

// Converts a JS Date to the UTC date-time string format required by ICS files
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

// Escapes special characters in a string so it is safe to use inside an ICS field
const escapeICS = (str) =>
  String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');

// Builds a single VEVENT block string for an event and optional registration id
const buildVEVENT = (event, registrationId) => {
  const start = event.startDate ? toICSDate(event.startDate) : toICSDate(new Date());
  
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

// Wraps one or more VEVENT blocks inside a VCALENDAR container string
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

// Sends a downloadable .ics file for one registered event to the participant
const exportSingleEvent = async (req, res) => {
  try {
    const { registrationId } = req.params;
    const userId = req.user._id;

    const registration = await Registration.findById(registrationId).populate('eventId');
    if (!registration) {
      return res.status(404).json({ success: false, message: 'Registration not found' });
    }

    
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

// Sends a combined .ics file covering multiple registered events
const exportBatchEvents = async (req, res) => {
  try {
    const userId = req.user._id;
    const { registrationIds } = req.body;

    if (!Array.isArray(registrationIds) || registrationIds.length === 0) {
      return res.status(400).json({ success: false, message: 'registrationIds array is required' });
    }

    
    const registrations = await Registration.find({
      _id: { $in: registrationIds },
      userId,
    }).populate('eventId');

    if (registrations.length === 0) {
      return res.status(404).json({ success: false, message: 'No valid registrations found' });
    }

    const vevents = registrations
      .filter((r) => r.eventId) 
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
