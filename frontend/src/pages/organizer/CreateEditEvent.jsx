/**
 * CreateEditEvent Page (Section 10.4)
 *
 * Dual-purpose form:
 *   - CREATE mode  (no id param) → empty form, submits via eventsAPI.create
 *   - EDIT mode    (id param)    → loads event, submits via eventsAPI.update
 *
 * Features:
 *   - Form Builder with Add Field, Move Up / Move Down, Required toggle, checkbox fieldType
 *   - Status-based field disabling (Published: name/type/formBuilder locked)
 *   - formLocked banner when forms are locked after first registration
 *   - name/order fields in formSchema
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { eventsAPI } from '../../services/api';
import '../../styles/CreateEditEvent.css';

/* ================================================================
   STATUS EDITING RULES  (mirrors backend state-machine)
   ================================================================ */

const EDITABLE_WHEN_PUBLISHED = new Set([
  'description',
  'registrationDeadline',
  'registrationLimit',
]);

/* ================================================================
   COMPONENT
   ================================================================ */

const CreateEditEvent = () => {
  const { id } = useParams();             // present ⇒ edit mode
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  /* ── Event meta (edit mode) ────────────────────────────────────── */
  const [eventStatus, setEventStatus] = useState('Draft');
  const [formLocked, setFormLocked] = useState(false);

  /* ── Common form state ─────────────────────────────────────────── */
  const [eventType, setEventType] = useState('normal');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    eligibility: '',
    registrationLimit: '',
    price: '',
  });

  /* ── Date-Time state ───────────────────────────────────────────── */
  const [dateTime, setDateTime] = useState({
    startDate: '',
    startTime: '',
    startPeriod: 'AM',
    endDate: '',
    endTime: '',
    endPeriod: 'AM',
    deadlineDate: '',
    deadlineTime: '',
    deadlinePeriod: 'AM',
  });
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');

  /* ── Form Builder state (normal events) ────────────────────────── */
  const [formFields, setFormFields] = useState([]);

  /* ── Merchandise state ─────────────────────────────────────────── */
  const [merchItems, setMerchItems] = useState([
    { name: '', variants: '', price: '', stock: '' },
  ]);
  const [purchaseLimit, setPurchaseLimit] = useState('');

  /* ── Team event state ──────────────────────────────────────────── */
  const [isTeamEvent, setIsTeamEvent] = useState(false);
  const [minTeamSize, setMinTeamSize] = useState('');
  const [maxTeamSize, setMaxTeamSize] = useState('');

  /* ── UI state ──────────────────────────────────────────────────── */
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(isEdit);
  const [alert, setAlert] = useState(null);

  /* ================================================================
     POPULATE FORM (Edit mode)
     ================================================================ */

  const isoToLocal = (iso) => {
    if (!iso) return { date: '', time: '', period: 'AM' };
    const d = new Date(iso);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    let hh = d.getHours();
    const min = String(d.getMinutes()).padStart(2, '0');
    const period = hh >= 12 ? 'PM' : 'AM';
    if (hh === 0) hh = 12;
    else if (hh > 12) hh -= 12;
    return {
      date: `${yyyy}-${mm}-${dd}`,
      time: `${hh}:${min}`,
      period,
    };
  };

  useEffect(() => {
    if (!isEdit) return;
    const loadEvent = async () => {
      try {
        const res = await eventsAPI.getById(id);
        if (!res.data.success) throw new Error('Failed to load');
        const ev = res.data.data;

        setEventStatus(ev.status || 'Draft');
        setFormLocked(ev.formLocked || false);
        setEventType(ev.type || 'normal');

        setFormData({
          name: ev.name || '',
          description: ev.description || '',
          eligibility: (ev.eligibility || []).join(', '),
          registrationLimit: ev.registrationLimit != null ? String(ev.registrationLimit) : '',
          price: ev.price != null ? String(ev.price) : '',
        });

        const start = isoToLocal(ev.startDate);
        const end   = isoToLocal(ev.endDate);
        const dead  = isoToLocal(ev.registrationDeadline);
        setDateTime({
          startDate: start.date,
          startTime: start.time,
          startPeriod: start.period,
          endDate: end.date,
          endTime: end.time,
          endPeriod: end.period,
          deadlineDate: dead.date,
          deadlineTime: dead.time,
          deadlinePeriod: dead.period,
        });

        setTags(ev.tags || []);

        if (ev.isTeamEvent) {
          setIsTeamEvent(true);
          setMinTeamSize(String(ev.minTeamSize || ''));
          setMaxTeamSize(String(ev.maxTeamSize || ''));
        }

        if (ev.type === 'normal' && ev.formSchema?.length) {
          setFormFields(
            ev.formSchema
              .sort((a, b) => (a.order || 0) - (b.order || 0))
              .map((f) => ({
                name: f.name || '',
                label: f.label || '',
                fieldType: f.fieldType || 'text',
                required: f.required || false,
                options: f.options || [],
                _optionsText: (f.options || []).join(', '),
                order: f.order || 0,
              }))
          );
        }

        if (ev.type === 'merchandise' && ev.merchandiseConfig?.items?.length) {
          setMerchItems(
            ev.merchandiseConfig.items.map((m) => ({
              name: m.name || '',
              variants: (m.variants || []).join(', '),
              price: m.price != null ? String(m.price) : '',
              stock: m.stock != null ? String(m.stock) : '',
            }))
          );
          if (ev.merchandiseConfig.purchaseLimit) {
            setPurchaseLimit(String(ev.merchandiseConfig.purchaseLimit));
          }
        }
      } catch (err) {
        setAlert({ type: 'error', message: err.response?.data?.message || 'Failed to load event' });
      } finally {
        setPageLoading(false);
      }
    };
    loadEvent();
  }, [id, isEdit]);

  /* ================================================================
     DISABLED LOGIC (status-based)
     ================================================================ */

  /**
   * Returns true when a field should be disabled.
   * Draft → nothing locked. Published → name/type/formBuilder locked.
   * Ongoing/Completed/Closed → everything locked.
   */
  const isFieldDisabled = (fieldName) => {
    if (!isEdit) return false;                                // create mode = free
    if (loading) return true;
    if (['Ongoing', 'Completed', 'Closed'].includes(eventStatus)) return true;
    if (eventStatus === 'Published') {
      return !EDITABLE_WHEN_PUBLISHED.has(fieldName);
    }
    return false;                                             // Draft
  };

  const isFormBuilderDisabled = () => {
    if (!isEdit) return false;
    if (formLocked) return true;
    if (['Ongoing', 'Completed', 'Closed'].includes(eventStatus)) return true;
    // Published events: form builder is editable until first registration (formLocked)
    return false;
  };

  /* ================================================================
     HANDLERS
     ================================================================ */

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    setAlert(null);
  };

  /* ── Date / Time helpers ─────────────────────────────────────── */

  const parseDateTimeToISO = (dateStr, timeStr, period) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return '';
    const [yyyy, mm, dd] = parts.map(Number);
    if (!dd || !mm || !yyyy) return '';
    let hh, min;
    if (!timeStr) {
      // No time provided — default to end of day (23:59)
      hh = 23;
      min = 59;
    } else {
      [hh, min] = timeStr.split(':').map(Number);
      if (isNaN(hh) || isNaN(min)) return '';
      if (period === 'AM' && hh === 12) hh = 0;
      if (period === 'PM' && hh !== 12) hh += 12;
    }
    const d = new Date(yyyy, mm - 1, dd, hh, min);
    return isNaN(d.getTime()) ? '' : d.toISOString();
  };

  const handleDateTimeChange = (e) => {
    const { name, value } = e.target;
    setDateTime((prev) => ({ ...prev, [name]: value }));
    const base = name.replace(/Date$|Time$|Period$/, '');
    const errorKey = base === 'deadline' ? 'registrationDeadline' : base === 'start' ? 'startDate' : 'endDate';
    if (errors[errorKey]) setErrors((prev) => ({ ...prev, [errorKey]: '' }));
    setAlert(null);
  };

  const handleAddTag = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = tagInput.trim();
      if (val && !tags.includes(val)) setTags((prev) => [...prev, val]);
      setTagInput('');
    }
  };

  const removeTag = (idx) => setTags((prev) => prev.filter((_, i) => i !== idx));

  /* ── Form Builder handlers ─────────────────────────────────────── */

  const addFormField = () => {
    const nextOrder = formFields.length > 0
      ? Math.max(...formFields.map((f) => f.order || 0)) + 1
      : 1;
    setFormFields((prev) => [
      ...prev,
      { name: '', label: '', fieldType: 'text', required: false, options: [], _optionsText: '', order: nextOrder },
    ]);
  };

  const updateFormField = (idx, key, value) => {
    setFormFields((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [key]: value };
      // Auto-populate name from label if name is empty
      if (key === 'label' && !copy[idx].name) {
        copy[idx].name = value.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
      }
      return copy;
    });
  };

  const removeFormField = (idx) => {
    setFormFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveField = (idx, direction) => {
    setFormFields((prev) => {
      const copy = [...prev];
      const target = direction === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= copy.length) return prev;
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      // Reassign order numbers
      return copy.map((f, i) => ({ ...f, order: i + 1 }));
    });
  };

  /* ── Merchandise handlers ──────────────────────────────────────── */

  const addMerchItem = () => {
    setMerchItems((prev) => [...prev, { name: '', variants: '', price: '', stock: '' }]);
  };

  const updateMerchItem = (idx, key, value) => {
    setMerchItems((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [key]: value };
      return copy;
    });
  };

  const removeMerchItem = (idx) => {
    if (merchItems.length <= 1) return;
    setMerchItems((prev) => prev.filter((_, i) => i !== idx));
  };

  /* ================================================================
     VALIDATION
     ================================================================ */

  const validate = () => {
    const errs = {};

    if (!formData.name.trim()) errs.name = 'Event name is required';
    if (!formData.description.trim()) errs.description = 'Description is required';

    const timeRegex = /^\d{1,2}:\d{2}$/;

    ['start', 'end', 'deadline'].forEach((prefix) => {
      const tKey = `${prefix}Time`;
      const timeVal = dateTime[tKey];
      const errorKey = prefix === 'deadline' ? 'registrationDeadline' : `${prefix}Date`;
      if (timeVal && !timeRegex.test(timeVal)) {
        errs[errorKey] = 'Use HH:MM format for time';
      }
    });

    const startISO = parseDateTimeToISO(dateTime.startDate, dateTime.startTime, dateTime.startPeriod);
    const endISO   = parseDateTimeToISO(dateTime.endDate, dateTime.endTime, dateTime.endPeriod);
    const deadlineISO = parseDateTimeToISO(dateTime.deadlineDate, dateTime.deadlineTime, dateTime.deadlinePeriod);

    if (startISO && endISO && new Date(startISO) > new Date(endISO)) {
      errs.endDate = 'End date must be after start date';
    }

    if (deadlineISO && startISO && new Date(deadlineISO) >= new Date(startISO)) {
      errs.registrationDeadline = 'Registration deadline must be before the event start date';
    }

    if (formData.price === '' || formData.price === undefined || formData.price === null) {
      errs.price = 'Price is required (enter 0 for free events)';
    } else if (Number(formData.price) < 0) {
      errs.price = 'Price cannot be negative';
    }

    if (formData.registrationLimit && Number(formData.registrationLimit) < 0) {
      errs.registrationLimit = 'Limit cannot be negative';
    }

    if (eventType === 'normal') {
      for (let i = 0; i < formFields.length; i++) {
        const f = formFields[i];
        if (f.label.trim() && f.fieldType === 'dropdown') {
          const effectiveOptions = f._optionsText !== undefined
            ? f._optionsText.split(',').map((s) => s.trim()).filter(Boolean)
            : f.options;
          if (!effectiveOptions || effectiveOptions.length === 0) {
            errs[`field_${i}_options`] = `Dropdown "${f.label}" needs at least one option`;
          }
        }
      }
    }

    if (eventType === 'merchandise') {
      const validItems = merchItems.filter((m) => m.name.trim());
      if (validItems.length === 0) {
        errs.merchItems = 'Add at least one merchandise item';
      }
      for (let i = 0; i < merchItems.length; i++) {
        const m = merchItems[i];
        if (m.name.trim()) {
          if (m.price === '' || Number(m.price) < 0) errs[`merch_${i}_price`] = `Item "${m.name}" needs a valid price`;
          if (m.stock === '' || Number(m.stock) < 0) errs[`merch_${i}_stock`] = `Item "${m.name}" needs a valid stock count`;
        }
      }
    }

    if (isTeamEvent) {
      if (!minTeamSize || Number(minTeamSize) < 1) errs.minTeamSize = 'Minimum team size must be at least 1';
      if (!maxTeamSize || Number(maxTeamSize) < 1) errs.maxTeamSize = 'Maximum team size must be at least 1';
      if (minTeamSize && maxTeamSize && Number(minTeamSize) > Number(maxTeamSize)) {
        errs.maxTeamSize = 'Max team size must be ≥ min team size';
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  /* ================================================================
     SUBMIT
     ================================================================ */

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAlert(null);
    if (!validate()) return;

    setLoading(true);
    try {
      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        type: eventType,
      };

      if (formData.eligibility.trim()) {
        payload.eligibility = formData.eligibility.split(',').map((s) => s.trim()).filter(Boolean);
      }

      const startISO    = parseDateTimeToISO(dateTime.startDate, dateTime.startTime, dateTime.startPeriod);
      const endISO      = parseDateTimeToISO(dateTime.endDate, dateTime.endTime, dateTime.endPeriod);
      const deadlineISO = parseDateTimeToISO(dateTime.deadlineDate, dateTime.deadlineTime, dateTime.deadlinePeriod);

      if (deadlineISO) payload.registrationDeadline = deadlineISO;
      if (startISO)    payload.startDate = startISO;
      if (endISO)      payload.endDate = endISO;
      if (formData.registrationLimit) payload.registrationLimit = Number(formData.registrationLimit);
      payload.price = Number(formData.price);
      if (tags.length > 0) payload.tags = tags;

      if (isTeamEvent) {
        payload.isTeamEvent = true;
        payload.minTeamSize = Number(minTeamSize);
        payload.maxTeamSize = Number(maxTeamSize);
      }

      if (eventType === 'normal' && !isFormBuilderDisabled()) {
        payload.formSchema = formFields
          .filter((f) => f.label.trim())
          .map((f, i) => ({
            name: f.name || f.label.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, ''),
            label: f.label.trim(),
            fieldType: f.fieldType,
            required: f.required,
            options: f.fieldType === 'dropdown'
              ? (f._optionsText !== undefined
                  ? f._optionsText.split(',').map((s) => s.trim()).filter(Boolean)
                  : f.options)
              : [],
            order: f.order || i + 1,
          }));
      }

      if (eventType === 'merchandise') {
        payload.merchandiseConfig = {
          items: merchItems
            .filter((m) => m.name.trim())
            .map((m) => ({
              name: m.name.trim(),
              variants: m.variants ? m.variants.split(',').map((v) => v.trim()).filter(Boolean) : [],
              price: Number(m.price),
              stock: Number(m.stock),
            })),
        };
        if (purchaseLimit) payload.merchandiseConfig.purchaseLimit = Number(purchaseLimit);
      }

      let res;
      if (isEdit) {
        // For Published events, only send backend-allowed fields
        // to avoid 400 rejection from the state-machine
        if (eventStatus === 'Published') {
          const allowedKeys = ['description', 'registrationDeadline', 'registrationLimit', 'status'];
          // Backend allows formSchema edits when no registrations yet (formLocked === false)
          if (!formLocked) {
            allowedKeys.push('formSchema');
          }
          const filteredPayload = {};
          for (const key of allowedKeys) {
            if (payload[key] !== undefined) filteredPayload[key] = payload[key];
          }
          res = await eventsAPI.update(id, filteredPayload);
        } else {
          res = await eventsAPI.update(id, payload);
        }
      } else {
        res = await eventsAPI.create(payload);
      }

      if (res.data.success) {
        const verb = isEdit ? 'updated' : 'created';
        setAlert({ type: 'success', message: `Event "${res.data.data.name}" ${verb}!` });
        setTimeout(() => navigate(isEdit ? `/organizer/manage/${id}` : '/organizer'), 1500);
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        (err.request ? 'Cannot connect to server. Is the backend running?' : 'Something went wrong.');
      setAlert({ type: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  };

  /* ================================================================
     RENDER
     ================================================================ */

  if (pageLoading) {
    return (
      <div className="edit-event__loading">
        <div className="spinner" /> Loading event…
      </div>
    );
  }

  const builderDisabled = isFormBuilderDisabled();
  const cannotEditAnything = ['Ongoing', 'Completed', 'Closed'].includes(eventStatus) && isEdit;

  return (
    <div className="create-event">
      <div className="create-event__content">
        <div className="create-event__card">
          {/* ── Back Button ──────────────────────────────────────── */}
          {isEdit && (
            <button
              className="edit-event__back"
              onClick={() => navigate(`/organizer/manage/${id}`)}
              type="button"
            >
              ← Back to Manage Event
            </button>
          )}

          <h1 className="create-event__title">
            {isEdit ? 'Edit Event' : 'Create New Event'}
          </h1>
          <p className="create-event__subtitle">
            {isEdit
              ? `Editing "${formData.name}" — Status: ${eventStatus}`
              : 'Set up a new event or merchandise sale for your organization.'}
          </p>

          {/* ── Status warning banners ───────────────────────────── */}
          {isEdit && eventStatus === 'Published' && (
            <div className="edit-event__banner edit-event__banner--warning">
               <strong>Published event.</strong> Only description, deadline, and capacity can be edited.
            </div>
          )}

          {cannotEditAnything && (
            <div className="edit-event__banner edit-event__banner--danger">
               <strong>{eventStatus} event.</strong> No edits are allowed. Use the Manage page to change status.
            </div>
          )}

          {formLocked && !cannotEditAnything && (
            <div className="edit-event__banner edit-event__banner--info">
               <strong>Forms are locked</strong> after the first registration is received. Form fields cannot be modified.
            </div>
          )}

          {alert && <div className={`alert alert--${alert.type}`}>{alert.message}</div>}

          <form className="form" onSubmit={handleSubmit}>
            {/* ── Event Type Toggle ────────────────────────────── */}
            <div className="form-group">
              <label className="form-label">Event Type *</label>
              <div className="type-toggle">
                <button
                  type="button"
                  className={`type-toggle__btn ${eventType === 'normal' ? 'type-toggle__btn--active' : ''}`}
                  onClick={() => setEventType('normal')}
                  disabled={isFieldDisabled('type')}
                >
                   Normal Event
                </button>
                <button
                  type="button"
                  className={`type-toggle__btn ${eventType === 'merchandise' ? 'type-toggle__btn--active' : ''}`}
                  onClick={() => setEventType('merchandise')}
                  disabled={isFieldDisabled('type')}
                >
                   Merchandise
                </button>
              </div>
            </div>

            {/* ── Common Fields ─────────────────────────────────── */}
            <h2 className="create-event__section-title"> Basic Information</h2>

            <div className="form-group">
              <label className="form-label" htmlFor="name">Event Name *</label>
              <input
                className={`form-input ${errors.name ? 'form-input--error' : ''}`}
                id="name"
                name="name"
                placeholder="e.g. Hackathon 2026"
                value={formData.name}
                onChange={handleChange}
                disabled={isFieldDisabled('name') || loading}
              />
              {errors.name && <span className="form-error">{errors.name}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="description">Description *</label>
              <textarea
                className={`form-textarea ${errors.description ? 'form-input--error' : ''}`}
                id="description"
                name="description"
                placeholder="Describe the event — purpose, rules, prizes…"
                value={formData.description}
                onChange={handleChange}
                disabled={isFieldDisabled('description') || loading}
              />
              {errors.description && <span className="form-error">{errors.description}</span>}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Start Date &amp; Time</label>
                <div className="datetime-row">
                  <input
                    className="form-input datetime-date"
                    type="date"
                    name="startDate"
                    value={dateTime.startDate}
                    onChange={handleDateTimeChange}
                    disabled={isFieldDisabled('startDate') || loading}
                  />
                  <input
                    className="form-input datetime-time"
                    name="startTime"
                    placeholder="HH:MM"
                    value={dateTime.startTime}
                    onChange={handleDateTimeChange}
                    disabled={isFieldDisabled('startDate') || loading}
                    maxLength={5}
                  />
                  <select
                    className="form-select datetime-ampm"
                    name="startPeriod"
                    value={dateTime.startPeriod}
                    onChange={handleDateTimeChange}
                    disabled={isFieldDisabled('startDate') || loading}
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
                {errors.startDate && <span className="form-error">{errors.startDate}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">End Date &amp; Time</label>
                <div className="datetime-row">
                  <input
                    className="form-input datetime-date"
                    type="date"
                    name="endDate"
                    value={dateTime.endDate}
                    onChange={handleDateTimeChange}
                    disabled={isFieldDisabled('endDate') || loading}
                  />
                  <input
                    className="form-input datetime-time"
                    name="endTime"
                    placeholder="HH:MM"
                    value={dateTime.endTime}
                    onChange={handleDateTimeChange}
                    disabled={isFieldDisabled('endDate') || loading}
                    maxLength={5}
                  />
                  <select
                    className="form-select datetime-ampm"
                    name="endPeriod"
                    value={dateTime.endPeriod}
                    onChange={handleDateTimeChange}
                    disabled={isFieldDisabled('endDate') || loading}
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
                {errors.endDate && <span className="form-error">{errors.endDate}</span>}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Registration Deadline</label>
                <div className="datetime-row">
                  <input
                    className="form-input datetime-date"
                    type="date"
                    name="deadlineDate"
                    value={dateTime.deadlineDate}
                    onChange={handleDateTimeChange}
                    disabled={isFieldDisabled('registrationDeadline') || loading}
                  />
                  <input
                    className="form-input datetime-time"
                    name="deadlineTime"
                    placeholder="HH:MM"
                    value={dateTime.deadlineTime}
                    onChange={handleDateTimeChange}
                    disabled={isFieldDisabled('registrationDeadline') || loading}
                    maxLength={5}
                  />
                  <select
                    className="form-select datetime-ampm"
                    name="deadlinePeriod"
                    value={dateTime.deadlinePeriod}
                    onChange={handleDateTimeChange}
                    disabled={isFieldDisabled('registrationDeadline') || loading}
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
                {errors.registrationDeadline && <span className="form-error">{errors.registrationDeadline}</span>}
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="registrationLimit">Registration Limit</label>
                <input
                  className={`form-input ${errors.registrationLimit ? 'form-input--error' : ''}`}
                  type="number"
                  id="registrationLimit"
                  name="registrationLimit"
                  placeholder="No limit"
                  min="0"
                  value={formData.registrationLimit}
                  onChange={handleChange}
                  disabled={isFieldDisabled('registrationLimit') || loading}
                />
                {errors.registrationLimit && <span className="form-error">{errors.registrationLimit}</span>}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="price">Price (₹) *</label>
                <input
                  className={`form-input ${errors.price ? 'form-input--error' : ''}`}
                  type="number"
                  id="price"
                  name="price"
                  placeholder="0 for free events"
                  min="0"
                  value={formData.price}
                  onChange={handleChange}
                  disabled={isFieldDisabled('price') || loading}
                />
                {errors.price && <span className="form-error">{errors.price}</span>}
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="eligibility">Eligibility</label>
                <input
                  className="form-input"
                  id="eligibility"
                  name="eligibility"
                  placeholder="e.g. All IIIT students, UG only"
                  value={formData.eligibility}
                  onChange={handleChange}
                  disabled={isFieldDisabled('eligibility') || loading}
                />
                <p className="form-help">Comma-separated if multiple</p>
              </div>
            </div>

            {/* Tags */}
            <div className="form-group">
              <label className="form-label">Tags</label>
              <div className="tags-input">
                {tags.map((t, i) => (
                  <span className="tag-chip" key={i}>
                    {t}
                    {!isFieldDisabled('tags') && (
                      <button type="button" onClick={() => removeTag(i)}>×</button>
                    )}
                  </span>
                ))}
                <input
                  className="form-input"
                  style={{ flex: 1, minWidth: 140 }}
                  placeholder="Type and press Enter"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleAddTag}
                  disabled={isFieldDisabled('tags') || loading}
                />
              </div>
              <p className="form-help">Press Enter or comma to add a tag</p>
            </div>

            {/* ── Team Event Toggle ──────────────────────────────── */}
            {eventType === 'normal' && (
              <>
                <h2 className="create-event__section-title"> Team Settings</h2>

                <div className="form-group">
                  <label className="field-checkbox" style={{ fontSize: 15, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={isTeamEvent}
                      onChange={(e) => setIsTeamEvent(e.target.checked)}
                      disabled={isFieldDisabled('isTeamEvent') || loading}
                    />
                    This is a team event
                  </label>
                  <p className="form-help">
                    Enable this if participants register as teams.
                  </p>
                </div>

                {isTeamEvent && (
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label" htmlFor="minTeamSize">Min Team Size *</label>
                      <input
                        className={`form-input ${errors.minTeamSize ? 'form-input--error' : ''}`}
                        type="number"
                        id="minTeamSize"
                        placeholder="e.g. 2"
                        min="1"
                        value={minTeamSize}
                        onChange={(e) => { setMinTeamSize(e.target.value); if (errors.minTeamSize) setErrors((prev) => ({ ...prev, minTeamSize: '' })); }}
                        disabled={isFieldDisabled('minTeamSize') || loading}
                      />
                      {errors.minTeamSize && <span className="form-error">{errors.minTeamSize}</span>}
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="maxTeamSize">Max Team Size *</label>
                      <input
                        className={`form-input ${errors.maxTeamSize ? 'form-input--error' : ''}`}
                        type="number"
                        id="maxTeamSize"
                        placeholder="e.g. 5"
                        min="1"
                        value={maxTeamSize}
                        onChange={(e) => { setMaxTeamSize(e.target.value); if (errors.maxTeamSize) setErrors((prev) => ({ ...prev, maxTeamSize: '' })); }}
                        disabled={isFieldDisabled('maxTeamSize') || loading}
                      />
                      {errors.maxTeamSize && <span className="form-error">{errors.maxTeamSize}</span>}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ── Form Builder (Normal Events) ───────────────────── */}
            {eventType === 'normal' && (
              <>
                <h2 className="create-event__section-title">
                   Custom Registration Form Builder
                  {builderDisabled && <span className="edit-event__locked-badge"> Locked</span>}
                </h2>

                {builderDisabled && formLocked && (
                  <div className="edit-event__banner edit-event__banner--info" style={{ marginBottom: 12 }}>
                     Forms are locked after the first registration is received. Form fields cannot be modified.
                  </div>
                )}

                {!builderDisabled && (
                  <p className="form-help" style={{ marginBottom: 8, marginTop: -8 }}>
                    Define the fields that participants fill in when registering.
                    This is optional — events can have no custom form.
                  </p>
                )}

                {errors.formSchema && <span className="form-error">{errors.formSchema}</span>}

                {formFields.length === 0 && !builderDisabled && (
                  <p className="form-help" style={{ marginBottom: 12, fontStyle: 'italic' }}>
                    No custom form fields added. Participants will register without a form.
                  </p>
                )}

                {formFields.map((field, idx) => (
                  <div
                    className={`field-row ${builderDisabled ? 'field-row--disabled' : ''}`}
                    key={idx}
                  >
                    <span className="field-index">{idx + 1}</span>
                    <div className="field-inputs">
                      {/* Name field (internal identifier) */}
                      <div className="field-row-inline">
                        <input
                          className="form-input field-input-sm"
                          placeholder="Internal name (auto-generated)"
                          value={field.name}
                          onChange={(e) => updateFormField(idx, 'name', e.target.value)}
                          disabled={builderDisabled || loading}
                          style={{ maxWidth: 200, fontSize: 13, color: '#718096' }}
                          title="Internal field identifier"
                        />
                      </div>
                      <div className="field-row-inline">
                        <input
                          className="form-input field-input-sm"
                          placeholder="Field label (e.g. Team Name)"
                          value={field.label}
                          onChange={(e) => updateFormField(idx, 'label', e.target.value)}
                          disabled={builderDisabled || loading}
                        />
                        <select
                          className="form-select field-select-sm"
                          value={field.fieldType}
                          onChange={(e) => updateFormField(idx, 'fieldType', e.target.value)}
                          disabled={builderDisabled || loading}
                        >
                          <option value="text">Text</option>
                          <option value="number">Number</option>
                          <option value="dropdown">Dropdown</option>
                          <option value="checkbox">Checkbox</option>
                          <option value="file">File Upload</option>
                        </select>
                        <label className="field-checkbox">
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={(e) => updateFormField(idx, 'required', e.target.checked)}
                            disabled={builderDisabled || loading}
                          />
                          Required
                        </label>
                      </div>

                      {/* Dropdown options */}
                      {field.fieldType === 'dropdown' && (
                        <div className="form-group">
                          <input
                            className="form-input field-input-sm"
                            placeholder="Options (comma-separated, e.g. S, M, L, XL)"
                            value={field._optionsText ?? field.options.join(', ')}
                            onChange={(e) =>
                              updateFormField(idx, '_optionsText', e.target.value)
                            }
                            onBlur={(e) => {
                              const parsed = e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean);
                              updateFormField(idx, 'options', parsed);
                            }}
                            disabled={builderDisabled || loading}
                          />
                          {errors[`field_${idx}_options`] && (
                            <span className="form-error">{errors[`field_${idx}_options`]}</span>
                          )}
                        </div>
                      )}

                      {/* Action buttons */}
                      {!builderDisabled && (
                        <div className="field-row-inline edit-event__field-actions">
                          <button
                            className="edit-event__move-btn"
                            type="button"
                            onClick={() => moveField(idx, 'up')}
                            disabled={idx === 0 || loading}
                            title="Move Up"
                          >
                            ⬆ Up
                          </button>
                          <button
                            className="edit-event__move-btn"
                            type="button"
                            onClick={() => moveField(idx, 'down')}
                            disabled={idx === formFields.length - 1 || loading}
                            title="Move Down"
                          >
                            ⬇ Down
                          </button>
                          <button
                            className="field-remove-btn"
                            type="button"
                            onClick={() => removeFormField(idx)}
                            disabled={loading}
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {!builderDisabled && (
                  <button className="btn-add" type="button" onClick={addFormField} disabled={loading}>
                    + Add Field
                  </button>
                )}
              </>
            )}

            {/* ── Merchandise Config ─────────────────────────────── */}
            {eventType === 'merchandise' && (
              <>
                <h2 className="create-event__section-title"> Merchandise Configuration</h2>
                <p className="form-help" style={{ marginBottom: 8, marginTop: -8 }}>
                  Define the items available for purchase.
                </p>

                {errors.merchItems && <span className="form-error">{errors.merchItems}</span>}

                {merchItems.map((item, idx) => (
                  <div className="merch-card" key={idx}>
                    <div className="merch-card__header">
                      <span className="merch-card__index">Item #{idx + 1}</span>
                      {merchItems.length > 1 && (
                        <button
                          className="field-remove-btn"
                          type="button"
                          onClick={() => removeMerchItem(idx)}
                          disabled={isFieldDisabled('merchandiseConfig') || loading}
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Item Name *</label>
                        <input
                          className="form-input"
                          placeholder="e.g. Fest T-Shirt"
                          value={item.name}
                          onChange={(e) => updateMerchItem(idx, 'name', e.target.value)}
                          disabled={isFieldDisabled('merchandiseConfig') || loading}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Variants</label>
                        <input
                          className="form-input"
                          placeholder="e.g. S, M, L, XL"
                          value={item.variants}
                          onChange={(e) => updateMerchItem(idx, 'variants', e.target.value)}
                          disabled={isFieldDisabled('merchandiseConfig') || loading}
                        />
                        <p className="form-help">Comma-separated (sizes, colors, etc.)</p>
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Price (₹) *</label>
                        <input
                          className={`form-input ${errors[`merch_${idx}_price`] ? 'form-input--error' : ''}`}
                          type="number"
                          placeholder="499"
                          min="0"
                          value={item.price}
                          onChange={(e) => updateMerchItem(idx, 'price', e.target.value)}
                          disabled={isFieldDisabled('merchandiseConfig') || loading}
                        />
                        {errors[`merch_${idx}_price`] && (
                          <span className="form-error">{errors[`merch_${idx}_price`]}</span>
                        )}
                      </div>
                      <div className="form-group">
                        <label className="form-label">Stock *</label>
                        <input
                          className={`form-input ${errors[`merch_${idx}_stock`] ? 'form-input--error' : ''}`}
                          type="number"
                          placeholder="100"
                          min="0"
                          value={item.stock}
                          onChange={(e) => updateMerchItem(idx, 'stock', e.target.value)}
                          disabled={isFieldDisabled('merchandiseConfig') || loading}
                        />
                        {errors[`merch_${idx}_stock`] && (
                          <span className="form-error">{errors[`merch_${idx}_stock`]}</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {!isFieldDisabled('merchandiseConfig') && (
                  <button className="btn-add" type="button" onClick={addMerchItem} disabled={loading}>
                    + Add Item
                  </button>
                )}

                <div className="form-group">
                  <label className="form-label" htmlFor="purchaseLimit">
                    Purchase Limit (per user)
                  </label>
                  <input
                    className="form-input"
                    type="number"
                    id="purchaseLimit"
                    placeholder="No limit"
                    min="1"
                    value={purchaseLimit}
                    onChange={(e) => setPurchaseLimit(e.target.value)}
                    disabled={isFieldDisabled('merchandiseConfig') || loading}
                    style={{ maxWidth: 200 }}
                  />
                  <p className="form-help">Max items a single user can purchase</p>
                </div>
              </>
            )}

            {/* ── Submit ─────────────────────────────────────────── */}
            {!cannotEditAnything && (
              <button className="btn-submit" type="submit" disabled={loading}>
                {loading ? (
                  <><span className="spinner" /> {isEdit ? 'Saving…' : 'Creating Event…'}</>
                ) : isEdit ? (
                  'Save Changes'
                ) : eventType === 'normal' ? (
                  'Create Event'
                ) : (
                  'Create Merchandise Event'
                )}
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};

export default CreateEditEvent;
