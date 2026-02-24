/**
 * BrowseEvents Page (Section 9.3)
 *
 * Features:
 *   - Search bar with debounced input (300ms)
 *   - Filter sidebar: Event Type checkboxes, Date Range, Club dropdown
 *   - Trending Events carousel at the top
 *   - Event Grid with cards showing Name, Date, Type badge, "View Details"
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { eventsAPI, usersAPI } from '../services/api';
import '../styles/BrowseEvents.css';

/* ================================================================
   HELPERS
   ================================================================ */

const formatDate = (dateStr) => {
  if (!dateStr) return 'TBD';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

/* ================================================================
   COMPONENT
   ================================================================ */

const BrowseEvents = () => {
  const navigate = useNavigate();

  /* ── State ─────────────────────────────────────────────────────── */
  // Search
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Filters
  const [filterType, setFilterType] = useState('');            // '' | 'normal' | 'merchandise'
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterOrganizer, setFilterOrganizer] = useState('');  // organizerId

  // Data
  const [events, setEvents] = useState([]);
  const [trending, setTrending] = useState([]);
  const [organizers, setOrganizers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });

  // UI
  const [loading, setLoading] = useState(true);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const searchTimerRef = useRef(null);

  /* ── Debounce Search ───────────────────────────────────────────── */
  useEffect(() => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 300);
    return () => clearTimeout(searchTimerRef.current);
  }, [searchInput]);

  /* ── Fetch Trending on mount ───────────────────────────────────── */
  useEffect(() => {
    const fetchTrending = async () => {
      try {
        const res = await eventsAPI.getTrending();
        if (res.data.success) setTrending(res.data.data);
      } catch (err) {
        console.error('Failed to fetch trending:', err);
      } finally {
        setTrendingLoading(false);
      }
    };
    fetchTrending();
  }, []);

  /* ── Fetch organizers for filter dropdown ──────────────────────── */
  useEffect(() => {
    const fetchOrganizers = async () => {
      try {
        const res = await usersAPI.getOrganizers();
        if (res.data.success) setOrganizers(res.data.data);
      } catch (err) {
        console.error('Failed to fetch organizers:', err);
      }
    };
    fetchOrganizers();
  }, []);

  /* ── Fetch events when filters/search/page change ──────────────── */
  const fetchEvents = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: 12 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterType) params.type = filterType;
      if (filterStartDate) params.startDate = filterStartDate;
      if (filterEndDate) params.endDate = filterEndDate;
      if (filterOrganizer) params.organizerId = filterOrganizer;

      const res = await eventsAPI.getAll(params);
      if (res.data.success) {
        setEvents(res.data.data);
        setPagination({
          page: res.data.page,
          pages: res.data.pages,
          total: res.data.total,
        });
      }
    } catch (err) {
      console.error('Failed to fetch events:', err);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, filterType, filterStartDate, filterEndDate, filterOrganizer]);

  useEffect(() => {
    fetchEvents(1);
  }, [fetchEvents]);

  /* ── Clear filters ─────────────────────────────────────────────── */
  const clearFilters = () => {
    setFilterType('');
    setFilterStartDate('');
    setFilterEndDate('');
    setFilterOrganizer('');
    setSearchInput('');
  };

  const hasActiveFilters = filterType || filterStartDate || filterEndDate || filterOrganizer || searchInput;

  /* ── Render ────────────────────────────────────────────────────── */
  return (
    <div className="browse">
      {/* ── Trending Section ─────────────────────────────────────── */}
      <section className="browse__trending">
        <div className="browse__section-container">
          <h2 className="browse__section-title"> Trending Events</h2>
          {trendingLoading ? (
            <div className="browse__trending-loader">Loading trending events…</div>
          ) : trending.length === 0 ? (
            <p className="browse__empty-text">No trending events right now.</p>
          ) : (
            <div className="browse__trending-row">
              {trending.map((event) => (
                <div
                  key={event._id}
                  className="trending-card"
                  onClick={() => navigate(`/events/${event._id}`)}
                >
                  <div className="trending-card__badge">
                    {event.type === 'merchandise' ? '' : ''} {event.type}
                  </div>
                  <h3 className="trending-card__name">{event.name}</h3>
                  <p className="trending-card__date"> {formatDate(event.startDate)}</p>
                  <p className="trending-card__stat">
                    {event.isTeamEvent && (event.teamsFormed || 0) > 0
                      ? `${event.teamsFormed} team${event.teamsFormed !== 1 ? 's' : ''} · ${event.minTeamSize}–${event.maxTeamSize} members`
                      : event.registrationLimit
                        ? `${event.registrationLimit - (event.registrationCount || 0)} / ${event.registrationLimit} spots left`
                        : event.isTeamEvent
                          ? `Team event · ${event.minTeamSize}–${event.maxTeamSize} members`
                          : 'Open for registration'}
                  </p>
                  {event.organizerId && (
                    <p className="trending-card__organizer">
                      by {event.organizerId.firstName || ''} {event.organizerId.lastName || ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Main Content ─────────────────────────────────────────── */}
      <div className="browse__main">
        <div className="browse__section-container browse__layout">
          {/* ── Filter Sidebar ───────────────────────────────────── */}
          <aside className={`browse__sidebar ${sidebarOpen ? 'browse__sidebar--open' : ''}`}>
            <div className="browse__sidebar-header">
              <h3 className="browse__sidebar-title">Filters</h3>
              {hasActiveFilters && (
                <button className="browse__clear-btn" onClick={clearFilters} type="button">
                  Clear All
                </button>
              )}
            </div>

            {/* Type filter */}
            <div className="filter-group">
              <label className="filter-group__label">Event Type</label>
              <div className="filter-group__options">
                <label className="filter-checkbox">
                  <input
                    type="radio"
                    name="type"
                    value=""
                    checked={filterType === ''}
                    onChange={() => setFilterType('')}
                  />
                  <span>All Types</span>
                </label>
                <label className="filter-checkbox">
                  <input
                    type="radio"
                    name="type"
                    value="normal"
                    checked={filterType === 'normal'}
                    onChange={() => setFilterType('normal')}
                  />
                  <span> Normal Events</span>
                </label>
                <label className="filter-checkbox">
                  <input
                    type="radio"
                    name="type"
                    value="merchandise"
                    checked={filterType === 'merchandise'}
                    onChange={() => setFilterType('merchandise')}
                  />
                  <span> Merchandise</span>
                </label>
              </div>
            </div>

            {/* Date filter */}
            <div className="filter-group">
              <label className="filter-group__label">Date Range</label>
              <div className="filter-group__dates">
                <input
                  type="date"
                  className="filter-date"
                  value={filterStartDate}
                  onChange={(e) => setFilterStartDate(e.target.value)}
                  placeholder="From"
                />
                <input
                  type="date"
                  className="filter-date"
                  value={filterEndDate}
                  onChange={(e) => setFilterEndDate(e.target.value)}
                  placeholder="To"
                />
              </div>
            </div>

            {/* Club/Organizer filter */}
            <div className="filter-group">
              <label className="filter-group__label">Club / Organizer</label>
              <select
                className="filter-select"
                value={filterOrganizer}
                onChange={(e) => setFilterOrganizer(e.target.value)}
              >
                <option value="">All Clubs</option>
                {organizers.map((org) => (
                  <option key={org._id} value={org._id}>
                    {org.firstName || ''} {org.lastName || ''}
                    {org.category ? ` (${org.category})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile close */}
            <button
              className="browse__sidebar-close"
              onClick={() => setSidebarOpen(false)}
              type="button"
            >
              Apply Filters
            </button>
          </aside>

          {/* ── Events Content ───────────────────────────────────── */}
          <div className="browse__content">
            {/* Search Bar */}
            <div className="browse__search-bar">
              <div className="browse__search-input-wrapper">
                <span className="browse__search-icon"></span>
                <input
                  type="text"
                  className="browse__search-input"
                  placeholder="Search events, clubs, or descriptions…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
                {searchInput && (
                  <button
                    className="browse__search-clear"
                    onClick={() => setSearchInput('')}
                    type="button"
                  >
                    x
                  </button>
                )}
              </div>
              <button
                className="browse__filter-toggle"
                onClick={() => setSidebarOpen(true)}
                type="button"
              >
                 Filters
              </button>
            </div>

            {/* Results info */}
            <div className="browse__results-info">
              <span>{pagination.total} event{pagination.total !== 1 ? 's' : ''} found</span>
              {hasActiveFilters && (
                <button className="browse__clear-link" onClick={clearFilters} type="button">
                  Clear filters
                </button>
              )}
            </div>

            {/* Event Grid */}
            {loading ? (
              <div className="browse__loader">
                <div className="spinner" /> Loading events…
              </div>
            ) : events.length === 0 ? (
              <div className="browse__empty">
                <p className="browse__empty-emoji"></p>
                <p className="browse__empty-text">No events found.</p>
                <p className="browse__empty-hint">
                  Try adjusting your search or filters.
                </p>
              </div>
            ) : (
              <>
                <div className="browse__grid">
                  {events.map((event) => (
                    <div key={event._id} className="event-card">
                      <div className="event-card__header">
                        <span className={`event-card__type event-card__type--${event.type}`}>
                          {event.type === 'merchandise' ? 'Merch' : 'Event'}
                        </span>
                        {event.price > 0 && (
                          <span className="event-card__price">₹{event.price}</span>
                        )}
                      </div>

                      <h3 className="event-card__name">{event.name}</h3>

                      <p className="event-card__desc">
                        {event.description?.length > 100
                          ? event.description.slice(0, 100) + '…'
                          : event.description}
                      </p>

                      <div className="event-card__meta">
                        <span className="event-card__date"> {formatDate(event.startDate)}</span>
                        {event.organizerId && (
                          <span className="event-card__organizer">
                             {event.organizerId.firstName || ''} {event.organizerId.lastName || ''}
                          </span>
                        )}
                      </div>

                      {event.tags?.length > 0 && (
                        <div className="event-card__tags">
                          {event.tags.slice(0, 3).map((tag, i) => (
                            <span key={i} className="event-card__tag">{tag}</span>
                          ))}
                        </div>
                      )}

                      <button
                        className="event-card__btn"
                        onClick={() => navigate(`/events/${event._id}`)}
                        type="button"
                      >
                        View Details →
                      </button>
                    </div>
                  ))}
                </div>

                {/* Pagination */}
                {pagination.pages > 1 && (
                  <div className="browse__pagination">
                    <button
                      className="browse__page-btn"
                      disabled={pagination.page <= 1}
                      onClick={() => fetchEvents(pagination.page - 1)}
                      type="button"
                    >
                      ← Prev
                    </button>
                    <span className="browse__page-info">
                      Page {pagination.page} of {pagination.pages}
                    </span>
                    <button
                      className="browse__page-btn"
                      disabled={pagination.page >= pagination.pages}
                      onClick={() => fetchEvents(pagination.page + 1)}
                      type="button"
                    >
                      Next →
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default BrowseEvents;
