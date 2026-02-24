/**
 * Create Event Page  –  Organizer Only
 *
 * Two distinct creation flows based on event type:
 *   1. "Normal" events   → includes a dynamic Form Builder
 *   2. "Merchandise" events → includes Merchandise Config (items, variants, stock)
 */

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { eventsAPI } from '../../services/api';
import '../../styles/CreateEventPage.css';

/* ================================================================
   COMPONENT
   ================================================================ */

const CreateEventPage = () => {
  const navigate = useNavigate();

  /* ── Common form state ─────────────────────────────────────────── */
  const [eventType, setEventType] = useState('normal');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    eligibility: '',
    registrationLimit: '',
    price: '',
  });

  /* ── Date-Time state (calendar picker + 12hr format) ─────────── */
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
  const [alert, setAlert] = useState(null);

  /* ================================================================
     HANDLERS – Common
     ================================================================ */

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    setAlert(null);
  };

  /* ── Date / Time helpers ─────────────────────────────────────── */

  const parseDateTimeToISO = (dateStr, timeStr, period) => {
    if (!dateStr || !timeStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return '';
    const [yyyy, mm, dd] = parts.map(Number);
    if (!dd || !mm || !yyyy) return '';
    let [hh, min] = timeStr.split(':').map(Number);
    if (isNaN(hh) || isNaN(min)) return '';
    if (period === 'AM' && hh === 12) hh = 0;
    if (period === 'PM' && hh !== 12) hh += 12;
    const d = new Date(yyyy, mm - 1, dd, hh, min);
    return isNaN(d.getTime()) ? '' : d.toISOString();
  };

  const formatDateDisplay = (dateStr) => {
    if (!dateStr) return '';
    const [yyyy, mm, dd] = dateStr.split('-');
    return `${dd}/${mm}/${yyyy}`;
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

  /* ================================================================
     HANDLERS – Form Builder (Normal)
     ================================================================ */

  const addFormField = () => {
    setFormFields((prev) => [
      ...prev,
      { label: '', fieldType: 'text', required: false, options: [] },
    ]);
  };

  const updateFormField = (idx, key, value) => {
    setFormFields((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [key]: value };
      return copy;
    });
  };

  const removeFormField = (idx) => {
    setFormFields((prev) => prev.filter((_, i) => i !== idx));
  };

  /* ================================================================
     HANDLERS – Merchandise
     ================================================================ */

  const addMerchItem = () => {
    setMerchItems((prev) => [
      ...prev,
      { name: '', variants: '', price: '', stock: '' },
    ]);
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

    // Registration deadline must be before event start date
    if (deadlineISO && startISO && new Date(deadlineISO) >= new Date(startISO)) {
      errs.registrationDeadline = 'Registration deadline must be before the event start date';
    }

    // Price is mandatory (0 = free is acceptable)
    if (formData.price === '' || formData.price === undefined || formData.price === null) {
      errs.price = 'Price is required (enter 0 for free events)';
    } else if (Number(formData.price) < 0) {
      errs.price = 'Price cannot be negative';
    }

    if (formData.registrationLimit && Number(formData.registrationLimit) < 0) {
      errs.registrationLimit = 'Limit cannot be negative';
    }

    if (eventType === 'normal') {
      // formSchema is optional — only validate fields that have labels
      for (let i = 0; i < formFields.length; i++) {
        const f = formFields[i];
        if (f.label.trim() && f.fieldType === 'dropdown' && (!f.options || f.options.length === 0)) {
          errs[`field_${i}_options`] = `Dropdown "${f.label}" needs at least one option`;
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

    // Team event validation
    if (isTeamEvent) {
      if (!minTeamSize || Number(minTeamSize) < 1) {
        errs.minTeamSize = 'Minimum team size must be at least 1';
      }
      if (!maxTeamSize || Number(maxTeamSize) < 1) {
        errs.maxTeamSize = 'Maximum team size must be at least 1';
      }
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

      // Team event fields
      if (isTeamEvent) {
        payload.isTeamEvent = true;
        payload.minTeamSize = Number(minTeamSize);
        payload.maxTeamSize = Number(maxTeamSize);
      }

      if (eventType === 'normal') {
        payload.formSchema = formFields
          .filter((f) => f.label.trim())
          .map((f) => ({
            label: f.label.trim(),
            fieldType: f.fieldType,
            required: f.required,
            options: f.fieldType === 'dropdown' ? f.options : [],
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

      const res = await eventsAPI.create(payload);

      if (res.data.success) {
        setAlert({ type: 'success', message: `Event "${res.data.data.name}" created!` });
        setTimeout(() => navigate('/organizer'), 1500);
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        (err.request ? 'Cannot connect to server. Is the backend running?' : 'Failed to create event. Please try again.');
      setAlert({ type: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  };

  /* ================================================================
     RENDER
     ================================================================ */

  return (
    <div className="create-event">
      <div className="create-event__content">
        <div className="create-event__card">
          <h1 className="create-event__title">Create New Event</h1>
          <p className="create-event__subtitle">
            Set up a new event or merchandise sale for your organization.
          </p>

          {alert && <div className={`alert alert--${alert.type}`}>{alert.message}</div>}

          <form className="form" onSubmit={handleSubmit}>
            {/* ── Event Type Toggle ─────────────────────────────── */}
            <div className="form-group">
              <label className="form-label">Event Type *</label>
              <div className="type-toggle">
                <button
                  type="button"
                  className={`type-toggle__btn ${eventType === 'normal' ? 'type-toggle__btn--active' : ''}`}
                  onClick={() => setEventType('normal')}
                >
                   Normal Event
                </button>
                <button
                  type="button"
                  className={`type-toggle__btn ${eventType === 'merchandise' ? 'type-toggle__btn--active' : ''}`}
                  onClick={() => setEventType('merchandise')}
                >
                   Merchandise
                </button>
              </div>
            </div>

            {/* ── Common Fields ──────────────────────────────────── */}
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
                disabled={loading}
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
                disabled={loading}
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
                    disabled={loading}
                  />
                  <input
                    className="form-input datetime-time"
                    name="startTime"
                    placeholder="HH:MM"
                    value={dateTime.startTime}
                    onChange={handleDateTimeChange}
                    disabled={loading}
                    maxLength={5}
                  />
                  <select
                    className="form-select datetime-ampm"
                    name="startPeriod"
                    value={dateTime.startPeriod}
                    onChange={handleDateTimeChange}
                    disabled={loading}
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
                    disabled={loading}
                  />
                  <input
                    className="form-input datetime-time"
                    name="endTime"
                    placeholder="HH:MM"
                    value={dateTime.endTime}
                    onChange={handleDateTimeChange}
                    disabled={loading}
                    maxLength={5}
                  />
                  <select
                    className="form-select datetime-ampm"
                    name="endPeriod"
                    value={dateTime.endPeriod}
                    onChange={handleDateTimeChange}
                    disabled={loading}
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
                    disabled={loading}
                  />
                  <input
                    className="form-input datetime-time"
                    name="deadlineTime"
                    placeholder="HH:MM"
                    value={dateTime.deadlineTime}
                    onChange={handleDateTimeChange}
                    disabled={loading}
                    maxLength={5}
                  />
                  <select
                    className="form-select datetime-ampm"
                    name="deadlinePeriod"
                    value={dateTime.deadlinePeriod}
                    onChange={handleDateTimeChange}
                    disabled={loading}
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
                  disabled={loading}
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
                  disabled={loading}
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
                  disabled={loading}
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
                    <button type="button" onClick={() => removeTag(i)}>×</button>
                  </span>
                ))}
                <input
                  className="form-input"
                  style={{ flex: 1, minWidth: 140 }}
                  placeholder="Type and press Enter"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleAddTag}
                  disabled={loading}
                />
              </div>
              <p className="form-help">Press Enter or comma to add a tag</p>
            </div>

            {/* ── Team Event Toggle (for normal events) ────────────── */}
            {eventType === 'normal' && (
              <>
                <h2 className="create-event__section-title"> Team Settings</h2>

                <div className="form-group">
                  <label className="field-checkbox" style={{ fontSize: 15, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={isTeamEvent}
                      onChange={(e) => setIsTeamEvent(e.target.checked)}
                      disabled={loading}
                    />
                    This is a team event
                  </label>
                  <p className="form-help">
                    Enable this if participants register as teams. Each registration consumes slots equal to team size.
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
                        disabled={loading}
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
                        disabled={loading}
                      />
                      {errors.maxTeamSize && <span className="form-error">{errors.maxTeamSize}</span>}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ── Normal Event: Form Builder ─────────────────────── */}
            {eventType === 'normal' && (
              <>
                <h2 className="create-event__section-title"> Custom Registration Form Builder</h2>
                <p className="form-help" style={{ marginBottom: 8, marginTop: -8 }}>
                  Define the fields that participants fill in when registering.
                  This is optional — events can have no custom form.
                </p>

                {errors.formSchema && <span className="form-error">{errors.formSchema}</span>}

                {formFields.length === 0 && (
                  <p className="form-help" style={{ marginBottom: 12, fontStyle: 'italic' }}>
                    No custom form fields added. Participants will register without a form.
                  </p>
                )}

                {formFields.map((field, idx) => (
                  <div className="field-row" key={idx}>
                    <span className="field-index">{idx + 1}</span>
                    <div className="field-inputs">
                      <div className="field-row-inline">
                        <input
                          className="form-input field-input-sm"
                          placeholder="Field label (e.g. Team Name)"
                          value={field.label}
                          onChange={(e) => updateFormField(idx, 'label', e.target.value)}
                          disabled={loading}
                        />
                        <select
                          className="form-select field-select-sm"
                          value={field.fieldType}
                          onChange={(e) => updateFormField(idx, 'fieldType', e.target.value)}
                          disabled={loading}
                        >
                          <option value="text">Text</option>
                          <option value="number">Number</option>
                          <option value="dropdown">Dropdown</option>
                          <option value="file">File Upload</option>
                        </select>
                        <label className="field-checkbox">
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={(e) => updateFormField(idx, 'required', e.target.checked)}
                            disabled={loading}
                          />
                          Required
                        </label>
                        <button className="field-remove-btn" type="button" onClick={() => removeFormField(idx)}>
                          Remove
                        </button>
                      </div>
                      {field.fieldType === 'dropdown' && (
                        <div className="form-group">
                          <input
                            className="form-input field-input-sm"
                            placeholder="Options (comma-separated, e.g. S, M, L, XL)"
                            value={field.options.join(', ')}
                            onChange={(e) =>
                              updateFormField(idx, 'options', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))
                            }
                            disabled={loading}
                          />
                          {errors[`field_${idx}_options`] && (
                            <span className="form-error">{errors[`field_${idx}_options`]}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                <button className="btn-add" type="button" onClick={addFormField} disabled={loading}>
                  + Add Field
                </button>
              </>
            )}

            {/* ── Merchandise Event: Config ───────────────────────── */}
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
                        <button className="field-remove-btn" type="button" onClick={() => removeMerchItem(idx)}>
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
                          disabled={loading}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Variants</label>
                        <input
                          className="form-input"
                          placeholder="e.g. S, M, L, XL"
                          value={item.variants}
                          onChange={(e) => updateMerchItem(idx, 'variants', e.target.value)}
                          disabled={loading}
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
                          disabled={loading}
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
                          disabled={loading}
                        />
                        {errors[`merch_${idx}_stock`] && (
                          <span className="form-error">{errors[`merch_${idx}_stock`]}</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                <button className="btn-add" type="button" onClick={addMerchItem} disabled={loading}>
                  + Add Item
                </button>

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
                    disabled={loading}
                    style={{ maxWidth: 200 }}
                  />
                  <p className="form-help">Max items a single user can purchase</p>
                </div>
              </>
            )}

            {/* ── Submit ─────────────────────────────────────────── */}
            <button className="btn-submit" type="submit" disabled={loading}>
              {loading ? (
                <><span className="spinner" /> Creating Event…</>
              ) : eventType === 'normal' ? (
                'Create Event'
              ) : (
                'Create Merchandise Event'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default CreateEventPage;
