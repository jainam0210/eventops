/**
 * API Service
 * Centralized Axios instance with JWT token management
 * Automatically attaches token to all requests via interceptor
 */

import axios from 'axios';

/**
 * Base URL Configuration
 * Uses environment variable or defaults to localhost:5000
 * In production, set VITE_API_BASE_URL in .env file
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

/**
 * Toast Event Emitter
 * Used to broadcast API errors to the global Toast system without
 * requiring a React context reference inside this non-React module.
 *
 * Usage (from ToastContext):
 *   import { onApiError } from '../services/api';
 *   useEffect(() => onApiError((msg, type) => addToast(msg, type)), []);
 */
let _apiErrorListener = null;

export const onApiError = (listener) => {
  _apiErrorListener = listener;
  return () => { _apiErrorListener = null; }; // cleanup
};

const emitApiError = (message, type = 'error') => {
  if (_apiErrorListener) _apiErrorListener(message, type);
};

/**
 * Create Axios Instance
 * All API calls should use this instance instead of raw axios
 */
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000, // 10 second timeout
});

/**
 * Request Interceptor
 * Automatically attaches JWT token to Authorization header for every request
 * This ensures authenticated requests work seamlessly without manual token handling
 */
api.interceptors.request.use(
  (config) => {
    // Retrieve token from localStorage
    const token = localStorage.getItem('token');

    // If token exists, add it to Authorization header
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Log request in development mode (optional)
    if (import.meta.env.DEV) {
      console.log('📤 API Request:', config.method.toUpperCase(), config.url);
    }

    return config;
  },
  (error) => {
    // Handle request errors
    console.error('❌ Request Error:', error);
    return Promise.reject(error);
  }
);

/**
 * Response Interceptor
 * Handles global response processing and error handling
 */
api.interceptors.response.use(
  (response) => {
    // Log successful responses in development
    if (import.meta.env.DEV) {
      console.log('✅ API Response:', response.status, response.config.url);
    }
    return response;
  },
  (error) => {
    // Handle different error scenarios
    if (error.response) {
      // Server responded with error status
      const { status, data } = error.response;

      if (import.meta.env.DEV) {
        console.error('❌ API Error:', status, data.message || error.message);
      }

      // Handle 401 Unauthorized - token expired or invalid
      if (status === 401) {
        // Clear invalid token
        localStorage.removeItem('token');
        localStorage.removeItem('user');

        // Redirect to login if not already there
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }

      // Handle 403 Forbidden - insufficient permissions
      if (status === 403) {
        console.error('Access Denied: Insufficient permissions');
        emitApiError(data.message || 'Access denied: insufficient permissions', 'error');
      }

      // Handle 400 Bad Request — show user-friendly message
      if (status === 400) {
        emitApiError(data.message || 'Bad request', 'error');
      }

      // Handle 404 Not Found
      if (status === 404) {
        emitApiError(data.message || 'Resource not found', 'warning');
      }

      // Handle 500 Internal Server Error
      if (status >= 500) {
        emitApiError(data.message || 'Server error — please try again later', 'error');
      }
    } else if (error.request) {
      // Request made but no response received
      console.error('❌ Network Error: No response from server');
      emitApiError('Network error — unable to reach the server', 'error');
    } else {
      // Error in request configuration
      console.error('❌ Request Setup Error:', error.message);
    }

    return Promise.reject(error);
  }
);

/**
 * Authentication API Endpoints
 */
export const authAPI = {
  /**
   * Register new participant (IIIT students only)
   * @param {Object} userData - { name, email, password, contact? }
   * @returns {Promise} - Response with user data and token
   */
  register: (userData) => api.post('/api/auth/register', userData),

  /**
   * Login any user (Participant, Organizer, Admin)
   * @param {Object} credentials - { email, password }
   * @returns {Promise} - Response with user data, token, and role
   */
  login: (credentials) => api.post('/api/auth/login', credentials),

  /**
   * Get current user profile
   * @returns {Promise} - Response with user profile
   */
  getMe: () => api.get('/api/auth/me'),
};

/**
 * Admin API Endpoints (requires admin JWT)
 */
export const adminAPI = {
  /**
   * Create a new Organizer account (legacy – manual email & password)
   * @param {Object} organizerData - { name, email, password, contact? }
   * @returns {Promise} - Response with created organizer data
   */
  createOrganizer: (organizerData) =>
    api.post('/api/admin/create-organizer', organizerData),

  /**
   * Create Organizer with auto-generated email & password
   * @param {Object} data - { name, category?, description? }
   * @returns {Promise} - Response with organizer data + credentials
   */
  addOrganizer: (data) => api.post('/api/admin/organizers', data),

  /**
   * List all organizer accounts
   * @returns {Promise} - Response with array of organizers
   */
  listOrganizers: () => api.get('/api/admin/organizers'),

  /**
   * Remove an organizer (cascade deletes events & registrations)
   * @param {string} id - Organizer ObjectId
   * @returns {Promise}
   */
  removeOrganizer: (id) => api.delete(`/api/admin/organizers/${id}`),

  /**
   * Reset an organizer's password (generates new random password)
   * @param {string} id - Organizer ObjectId
   * @returns {Promise} - Response with new credentials (email + password)
   */
  resetOrganizerPassword: (id) =>
    api.post(`/api/admin/organizers/${id}/reset-password`),

  /**
   * Get all password reset requests (admin reviews organizer requests)
   * @param {Object} params - { status?: 'Pending' | 'Approved' | 'Rejected' }
   * @returns {Promise}
   */
  getPasswordResetRequests: (params) =>
    api.get('/api/admin/password-reset-requests', { params }),

  /**
   * Approve or reject a password reset request
   * @param {string} id - PasswordResetRequest ObjectId
   * @param {Object} data - { status: 'Approved' | 'Rejected', comments?: String }
   * @returns {Promise}
   */
  processPasswordResetRequest: (id, data) =>
    api.put(`/api/admin/password-reset-requests/${id}`, data),

  /**
   * Set organizer account status (Active or Disabled)
   * @param {string} id - Organizer ObjectId
   * @param {string} status - 'Active' | 'Disabled'
   * @returns {Promise}
   */
  setOrganizerAccountStatus: (id, status) =>
    api.patch(`/api/admin/organizers/${id}/account-status`, { status }),

  /**
   * Permanently delete organizer and all associated data
   * @param {string} id - Organizer ObjectId
   * @returns {Promise}
   */
  permanentlyDeleteOrganizer: (id) =>
    api.delete(`/api/admin/organizers/${id}/permanent`),
};

/**
 * Events API Endpoints
 */
export const eventsAPI = {
  /**
   * Get all events with optional filters
   * @param {Object} params - { search?, type?, organizerId?, startDate?, endDate?, tag?, page?, limit? }
   * @returns {Promise} - Paginated list of events
   */
  getAll: (params) => api.get('/api/events', { params }),

  /**
   * Get trending events (top 5 by registration count)
   * @returns {Promise} - Array of trending events
   */
  getTrending: () => api.get('/api/events/trending'),

  /**
   * Get a single event by ID (includes formSchema or merchandiseConfig)
   * @param {string} id - Event ObjectId
   * @returns {Promise} - Full event details
   */
  getById: (id) => api.get(`/api/events/${id}`),

  /**
   * Create a new event (organizer only)
   * @param {Object} eventData - Full event payload (normal or merchandise)
   * @returns {Promise} - Created event
   */
  create: (eventData) => api.post('/api/events', eventData),

  /**
   * Update an existing event (organizer-owner only)
   * @param {string} id - Event ObjectId
   * @param {Object} eventData - Fields to update
   * @returns {Promise} - Updated event
   */
  update: (id, eventData) => api.put(`/api/events/${id}`, eventData),

  /**
   * Delete an event (organizer-owner or admin)
   * @param {string} id - Event ObjectId
   * @returns {Promise}
   */
  delete: (id) => api.delete(`/api/events/${id}`),
};

/**
 * Registration API Endpoints
 */
export const registrationsAPI = {
  /**
   * Register for an event (participant only)
   * @param {string} eventId - Event ObjectId
   * @param {Object} data - { formResponses? } or { merchandiseSelections? }
   * @returns {Promise} - Registration with ticketId, qrCode
   */
  register: (eventId, data) => api.post(`/api/registrations/${eventId}`, data),

  /**
   * Get all registrations for the logged-in user
   * @returns {Promise} - Array of registrations with populated event
   */
  getMyRegistrations: () => api.get('/api/registrations/me'),

  /**
   * Get a single registration by ID
   * @param {string} id - Registration ObjectId
   * @returns {Promise} - Full registration details
   */
  getById: (id) => api.get(`/api/registrations/${id}`),

  /**
   * Cancel a registration
   * @param {string} id - Registration ObjectId
   * @returns {Promise}
   */
  cancel: (id) => api.put(`/api/registrations/${id}/cancel`),

  /**
   * Get all registrations for a specific event (organizer/admin)
   * @param {string} eventId - Event ObjectId
   * @returns {Promise}
   */
  getEventRegistrations: (eventId) => api.get(`/api/registrations/event/${eventId}`),
};

/**
 * Users API Endpoints
 */
export const usersAPI = {
  /**
   * Update the logged-in user's preferences (interests & followed organizers)
   * @param {Object} data - { interests?: string[], followedOrganizers?: string[] }
   * @returns {Promise} - Response with updated user data
   */
  updatePreferences: (data) => api.put('/api/users/preferences', data),

  /**
   * Get all organizer accounts (for follow-organizers UI)
   * @returns {Promise} - Response with array of organizers
   */
  getOrganizers: () => api.get('/api/users/organizers'),

  /**
   * Get a single organizer account by ID
   * @param {string} id - Organizer ObjectId
   * @returns {Promise} - Response with organizer data
   */
  getOrganizerById: (id) => api.get(`/api/users/organizers/${id}`),

  /**
   * Get logged-in user's event registrations
   * @returns {Promise} - Array of registrations with populated events
   */
  getMyEvents: () => api.get('/api/users/me/events'),

  /**
   * Update the logged-in user's profile
   * @param {Object} data - { firstName?, lastName?, contactNumber?, collegeName? }
   * @returns {Promise} - Updated user data
   */
  updateProfile: (data) => api.put('/api/users/profile', data),

  /**
   * Change the logged-in user's password
   * @param {Object} data - { currentPassword, newPassword }
   * @returns {Promise}
   */
  changePassword: (data) => api.put('/api/users/change-password', data),

  getAll: () => api.get('/api/users'),
  getById: (id) => api.get(`/api/users/${id}`),
  update: (id, userData) => api.put(`/api/users/${id}`, userData),
  delete: (id) => api.delete(`/api/users/${id}`),
};

/**
 * Organizer API Endpoints (requires organizer JWT)
 */
export const organizerAPI = {
  /**
   * Get all events created by the logged-in organizer
   * @param {Object} params - { status?, sort? }
   * @returns {Promise} - Array of organizer's events
   */
  getMyEvents: (params) => api.get('/api/organizer/events', { params }),

  /**
   * Get global analytics across all organizer's events
   * @returns {Promise} - Aggregated analytics data
   */
  getGlobalAnalytics: () => api.get('/api/organizer/analytics'),

  /**
   * Get analytics for a single event
   * @param {string} eventId - Event ObjectId
   * @returns {Promise} - Event-specific analytics
   */
  getEventAnalytics: (eventId) => api.get(`/api/organizer/events/${eventId}/analytics`),

  /**
   * Get participants for a specific event with search & filter
   * @param {string} eventId - Event ObjectId
   * @param {Object} params - { search?, status?, attendance?, page?, limit? }
   * @returns {Promise} - Paginated participant list
   */
  getParticipants: (eventId, params) => api.get(`/api/organizer/events/${eventId}/participants`, { params }),

  /**
   * Export participants as CSV file download
   * @param {string} eventId - Event ObjectId
   * @returns {Promise} - CSV file blob
   */
  exportCSV: (eventId) => api.get(`/api/organizer/events/${eventId}/export`, {
    responseType: 'blob',
  }),

  /**
   * Get the logged-in organizer's profile
   * @returns {Promise} - Organizer user data
   */
  getProfile: () => api.get('/api/organizer/profile'),

  /**
   * Update the logged-in organizer's profile
   * @param {Object} data - { firstName?, category?, description?, contactEmail?, contactNumber?, discordWebhookUrl? }
   * @returns {Promise} - Updated organizer data
   */
  updateProfile: (data) => api.put('/api/organizer/profile', data),

  /**
   * Get all pending merchandise payment registrations for review
   * @param {string} eventId - Event ObjectId
   * @returns {Promise} - Array of registrations with paymentStatus 'Pending'
   */
  getPayments: (eventId, params = {}) => api.get(`/api/organizer/events/${eventId}/payments`, { params }),

  /**
   * Approve or reject a merchandise payment
   * @param {string} eventId - Event ObjectId
   * @param {string} registrationId - Registration ObjectId
   * @param {Object} data - { status: 'Approved' | 'Rejected' }
   * @returns {Promise} - Updated registration
   */
  approveRejectPayment: (eventId, registrationId, data) =>
    api.put(`/api/organizer/events/${eventId}/payments/${registrationId}`, data),

  /**
   * Submit a password reset request to admin
   * @param {Object} data - { reason: String }
   * @returns {Promise}
   */
  requestPasswordReset: (data) =>
    api.post('/api/organizer/password-reset-request', data),

  /**
   * Get the organizer's password reset request history
   * @returns {Promise}
   */
  getMyResetRequests: () =>
    api.get('/api/organizer/password-reset-requests'),
};

/**
 * Teams API Endpoints (requires participant JWT)
 */
export const teamsAPI = {
  /**
   * Create a new team for a team event
   * @param {Object} data - { eventId, teamName }
   * @returns {Promise} - Created team with joinCode
   */
  createTeam: (data) => api.post('/api/teams/create', data),

  /**
   * Join an existing team using a join code
   * @param {Object} data - { eventId, joinCode }
   * @returns {Promise} - Updated team
   */
  joinTeam: (data) => api.post('/api/teams/join', data),

  /**
   * Get the logged-in user's team for a specific event
   * @param {string} eventId - Event ObjectId
   * @returns {Promise} - Team data or 404 if not in a team
   */
  getMyTeam: (eventId) => api.get(`/api/teams/event/${eventId}`),

  /**
   * Fetch the last 50 chat messages for a team
   * @param {string} teamId - Team ObjectId
   * @returns {Promise} - Array of messages (oldest-first)
   */
  getTeamMessages: (teamId) => api.get(`/api/teams/${teamId}/messages`),

  /**
   * Get all teams for an event (organizer view)
   * @param {string} eventId - Event ObjectId
   * @returns {Promise} - Teams array with summary
   */
  getEventTeams: (eventId) => api.get(`/api/teams/event/${eventId}/all`),
};

/**
 * Calendar API Endpoints – Add to Calendar / ICS export
 */
export const calendarAPI = {
  /**
   * Download .ics file for a single registration
   * Returns a blob response
   * @param {string} registrationId
   */
  exportSingle: (registrationId) =>
    api.get(`/api/calendar/registration/${registrationId}`, { responseType: 'blob' }),

  /**
   * Download combined .ics file for multiple registrations
   * @param {string[]} registrationIds
   */
  exportBatch: (registrationIds) =>
    api.post('/api/calendar/batch', { registrationIds }, { responseType: 'blob' }),
};

/**
 * Notifications API Endpoints (Team Chat Notifications)
 */
export const notificationsAPI = {
  /** Get all notifications (newest first); pass unreadOnly=true to filter */
  getAll: (unreadOnly = false) =>
    api.get(`/api/notifications${unreadOnly ? '?unreadOnly=true' : ''}`),

  /** Mark a single notification as read */
  markRead: (id) => api.put(`/api/notifications/${id}/read`),

  /** Mark all notifications as read */
  markAllRead: () => api.put('/api/notifications/read-all'),

  /** Delete a single notification */
  remove: (id) => api.delete(`/api/notifications/${id}`),
};

// Export the configured axios instance as default
export default api;
