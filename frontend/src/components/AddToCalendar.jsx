import React, { useState, useRef, useEffect } from 'react';
import { calendarAPI } from '../services/api';
import '../styles/AddToCalendar.css';

/* ================================================================
   Helpers
   ================================================================ */

/**
 * Format a date to Google/Outlook calendar URL date format: YYYYMMDDTHHmmssZ
 */
const toCalDate = (dateStr) => {
  if (!dateStr) return '';
  return new Date(dateStr)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace('.000', '');
};

/**
 * Build Google Calendar "Add to Calendar" URL
 */
const buildGoogleURL = (event) => {
  const base = 'https://calendar.google.com/calendar/render?action=TEMPLATE';
  const text = encodeURIComponent(event.name || 'Event');
  const start = toCalDate(event.startDate);
  const end = event.endDate
    ? toCalDate(event.endDate)
    : toCalDate(new Date(new Date(event.startDate).getTime() + 60 * 60 * 1000).toISOString());
  const dates = `${start}/${end}`;
  const details = encodeURIComponent(event.description || '');
  const location = encodeURIComponent(event.location || '');
  return `${base}&text=${text}&dates=${dates}&details=${details}&location=${location}`;
};

/**
 * Build Outlook Web "Add to Calendar" URL
 */
const buildOutlookURL = (event) => {
  const base = 'https://outlook.office.com/calendar/0/deeplink/compose?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent';
  const subject = encodeURIComponent(event.name || 'Event');
  const startdt = encodeURIComponent(
    event.startDate ? new Date(event.startDate).toISOString() : new Date().toISOString()
  );
  const enddt = encodeURIComponent(
    event.endDate
      ? new Date(event.endDate).toISOString()
      : new Date(new Date(event.startDate).getTime() + 60 * 60 * 1000).toISOString()
  );
  const body = encodeURIComponent(event.description || '');
  const location = encodeURIComponent(event.location || '');
  return `${base}&subject=${subject}&startdt=${startdt}&enddt=${enddt}&body=${body}&location=${location}`;
};

/**
 * Trigger a blob download in the browser
 */
const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

/* ================================================================
   AddToCalendar Component
   ================================================================
   Props:
     event          – event object (name, startDate, endDate, description, location)
     registrationId – (optional) for single-event .ics download via backend
     label          – button label override (default: "Add to Calendar")
   ================================================================ */

const AddToCalendar = ({ event, registrationId, label = 'Add to Calendar' }) => {
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const menuRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const handleDownloadICS = async () => {
    setError('');
    setDownloading(true);
    try {
      const res = await calendarAPI.exportSingle(registrationId);
      const safeFilename = `${(event.name || 'event').replace(/[^a-z0-9]/gi, '_')}.ics`;
      downloadBlob(res.data, safeFilename);
      setOpen(false);
    } catch (err) {
      setError('Failed to download. Please try again.');
      console.error('ICS download error:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleGoogleCalendar = () => {
    window.open(buildGoogleURL(event), '_blank', 'noopener,noreferrer');
    setOpen(false);
  };

  const handleOutlook = () => {
    window.open(buildOutlookURL(event), '_blank', 'noopener,noreferrer');
    setOpen(false);
  };

  if (!event) return null;

  return (
    <div className="atc__wrapper" ref={menuRef}>
      <button
        className="atc__trigger"
        type="button"
        onClick={() => { setOpen((prev) => !prev); setError(''); }}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <span className="atc__icon">📅</span>
        {label}
        <span className={`atc__chevron ${open ? 'atc__chevron--up' : ''}`}>▾</span>
      </button>

      {open && (
        <div className="atc__menu" role="menu">
          <div className="atc__menu-header">Add to Calendar</div>

          {registrationId && (
            <button
              className="atc__menu-item"
              type="button"
              onClick={handleDownloadICS}
              disabled={downloading}
              role="menuitem"
            >
              <span className="atc__menu-icon">⬇</span>
              {downloading ? 'Downloading…' : 'Download .ics File'}
              <span className="atc__menu-sub">Works with Apple Calendar, Thunderbird &amp; more</span>
            </button>
          )}

          <button
            className="atc__menu-item"
            type="button"
            onClick={handleGoogleCalendar}
            role="menuitem"
          >
            <span className="atc__menu-icon atc__menu-icon--google">G</span>
            Google Calendar
            <span className="atc__menu-sub">Opens in a new tab</span>
          </button>

          <button
            className="atc__menu-item"
            type="button"
            onClick={handleOutlook}
            role="menuitem"
          >
            <span className="atc__menu-icon atc__menu-icon--outlook">⬛</span>
            Microsoft Outlook
            <span className="atc__menu-sub">Opens Outlook Web in a new tab</span>
          </button>

          {error && <p className="atc__error">{error}</p>}
        </div>
      )}
    </div>
  );
};

/* ================================================================
   BatchExportCalendar Component
   ================================================================
   Renders a single "Export All to Calendar" button that downloads
   a combined .ics for all upcoming/active registrations.

   Props:
     registrations  – array of registration objects (must have _id and eventId)
     label          – button label override
   ================================================================ */

export const BatchExportCalendar = ({ registrations, label = 'Export All to Calendar' }) => {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  const activeRegs = (registrations || []).filter(
    (r) => r.status !== 'Cancelled' && r.eventId
  );

  const handleBatchExport = async () => {
    if (activeRegs.length === 0) return;
    setError('');
    setDownloading(true);
    try {
      const ids = activeRegs.map((r) => r._id);
      const res = await calendarAPI.exportBatch(ids);
      downloadBlob(res.data, 'my_events.ics');
    } catch (err) {
      setError('Failed to export. Please try again.');
      console.error('Batch ICS export error:', err);
    } finally {
      setDownloading(false);
    }
  };

  if (activeRegs.length === 0) return null;

  return (
    <div className="atc__batch-wrapper">
      <button
        className="atc__batch-btn"
        type="button"
        onClick={handleBatchExport}
        disabled={downloading}
      >
        <span>📅</span>
        {downloading ? 'Exporting…' : label}
      </button>
      {error && <p className="atc__error atc__error--batch">{error}</p>}
    </div>
  );
};

export default AddToCalendar;
