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
      }
    } else if (error.request) {
      // Request made but no response received
      console.error('❌ Network Error: No response from server');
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
   * Create a new Organizer account
   * @param {Object} organizerData - { name, email, password, contact? }
   * @returns {Promise} - Response with created organizer data
   */
  createOrganizer: (organizerData) =>
    api.post('/api/admin/create-organizer', organizerData),

  /**
   * List all organizer accounts
   * @returns {Promise} - Response with array of organizers
   */
  listOrganizers: () => api.get('/api/admin/organizers'),
};

/**
 * Events API Endpoints (placeholder for future implementation)
 */
export const eventsAPI = {
  getAll: () => api.get('/api/events'),
  getById: (id) => api.get(`/api/events/${id}`),
  create: (eventData) => api.post('/api/events', eventData),
  update: (id, eventData) => api.put(`/api/events/${id}`, eventData),
  delete: (id) => api.delete(`/api/events/${id}`),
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

  getAll: () => api.get('/api/users'),
  getById: (id) => api.get(`/api/users/${id}`),
  update: (id, userData) => api.put(`/api/users/${id}`, userData),
  delete: (id) => api.delete(`/api/users/${id}`),
};

// Export the configured axios instance as default
export default api;
