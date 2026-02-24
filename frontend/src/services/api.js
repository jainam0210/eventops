

import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

let _apiErrorListener = null;

// Registers a callback to receive toast-style API error messages
export const onApiError = (listener) => {
  _apiErrorListener = listener;
  return () => { _apiErrorListener = null; }; 
};

// Fires the registered error listener with a message and optional severity type
const emitApiError = (message, type = 'error') => {
  if (_apiErrorListener) _apiErrorListener(message, type);
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000, 
});

api.interceptors.request.use(
  (config) => {
    
    const token = localStorage.getItem('token');

    
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    
    if (import.meta.env.DEV) {
      console.log('📤 API Request:', config.method.toUpperCase(), config.url);
    }

    return config;
  },
  (error) => {
    
    console.error('❌ Request Error:', error);
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    
    if (import.meta.env.DEV) {
      console.log('✅ API Response:', response.status, response.config.url);
    }
    return response;
  },
  (error) => {
    
    if (error.response) {
      
      const { status, data } = error.response;

      if (import.meta.env.DEV) {
        console.error('❌ API Error:', status, data.message || error.message);
      }

      
      if (status === 401) {
        
        localStorage.removeItem('token');
        localStorage.removeItem('user');

        
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }

      
      if (status === 403) {
        console.error('Access Denied: Insufficient permissions');
        emitApiError(data.message || 'Access denied: insufficient permissions', 'error');
      }

      
      if (status === 400) {
        emitApiError(data.message || 'Bad request', 'error');
      }

      
      if (status === 404) {
        emitApiError(data.message || 'Resource not found', 'warning');
      }

      
      if (status >= 500) {
        emitApiError(data.message || 'Server error — please try again later', 'error');
      }
    } else if (error.request) {
      
      console.error('❌ Network Error: No response from server');
      emitApiError('Network error — unable to reach the server', 'error');
    } else {
      
      console.error('❌ Request Setup Error:', error.message);
    }

    return Promise.reject(error);
  }
);

export const authAPI = {
  

  register: (userData) => api.post('/api/auth/register', userData),

  

  login: (credentials) => api.post('/api/auth/login', credentials),

  

  getMe: () => api.get('/api/auth/me'),
};

export const adminAPI = {
  

  createOrganizer: (organizerData) =>
    api.post('/api/admin/create-organizer', organizerData),

  

  addOrganizer: (data) => api.post('/api/admin/organizers', data),

  

  listOrganizers: () => api.get('/api/admin/organizers'),

  

  removeOrganizer: (id) => api.delete(`/api/admin/organizers/${id}`),

  

  resetOrganizerPassword: (id) =>
    api.post(`/api/admin/organizers/${id}/reset-password`),

  

  getPasswordResetRequests: (params) =>
    api.get('/api/admin/password-reset-requests', { params }),

  

  processPasswordResetRequest: (id, data) =>
    api.put(`/api/admin/password-reset-requests/${id}`, data),

  

  setOrganizerAccountStatus: (id, status) =>
    api.patch(`/api/admin/organizers/${id}/account-status`, { status }),

  

  permanentlyDeleteOrganizer: (id) =>
    api.delete(`/api/admin/organizers/${id}/permanent`),
};

export const eventsAPI = {
  

  getAll: (params) => api.get('/api/events', { params }),

  

  getTrending: () => api.get('/api/events/trending'),

  

  getById: (id) => api.get(`/api/events/${id}`),

  

  create: (eventData) => api.post('/api/events', eventData),

  

  update: (id, eventData) => api.put(`/api/events/${id}`, eventData),

  

  delete: (id) => api.delete(`/api/events/${id}`),
};

export const registrationsAPI = {
  

  register: (eventId, data) => api.post(`/api/registrations/${eventId}`, data),

  

  getMyRegistrations: () => api.get('/api/registrations/me'),

  

  getById: (id) => api.get(`/api/registrations/${id}`),

  

  cancel: (id) => api.put(`/api/registrations/${id}/cancel`),

  

  getEventRegistrations: (eventId) => api.get(`/api/registrations/event/${eventId}`),
};

export const usersAPI = {
  

  updatePreferences: (data) => api.put('/api/users/preferences', data),

  

  getOrganizers: () => api.get('/api/users/organizers'),

  

  getOrganizerById: (id) => api.get(`/api/users/organizers/${id}`),

  

  getMyEvents: () => api.get('/api/users/me/events'),

  

  updateProfile: (data) => api.put('/api/users/profile', data),

  

  changePassword: (data) => api.put('/api/users/change-password', data),

  getAll: () => api.get('/api/users'),
  getById: (id) => api.get(`/api/users/${id}`),
  update: (id, userData) => api.put(`/api/users/${id}`, userData),
  delete: (id) => api.delete(`/api/users/${id}`),
};

export const organizerAPI = {
  

  getMyEvents: (params) => api.get('/api/organizer/events', { params }),

  

  getGlobalAnalytics: () => api.get('/api/organizer/analytics'),

  

  getEventAnalytics: (eventId) => api.get(`/api/organizer/events/${eventId}/analytics`),

  

  getParticipants: (eventId, params) => api.get(`/api/organizer/events/${eventId}/participants`, { params }),

  

  exportCSV: (eventId) => api.get(`/api/organizer/events/${eventId}/export`, {
    responseType: 'blob',
  }),

  

  getProfile: () => api.get('/api/organizer/profile'),

  

  updateProfile: (data) => api.put('/api/organizer/profile', data),

  

  getPayments: (eventId, params = {}) => api.get(`/api/organizer/events/${eventId}/payments`, { params }),

  

  approveRejectPayment: (eventId, registrationId, data) =>
    api.put(`/api/organizer/events/${eventId}/payments/${registrationId}`, data),

  

  requestPasswordReset: (data) =>
    api.post('/api/organizer/password-reset-request', data),

  

  getMyResetRequests: () =>
    api.get('/api/organizer/password-reset-requests'),
};

export const teamsAPI = {
  

  createTeam: (data) => api.post('/api/teams/create', data),

  

  joinTeam: (data) => api.post('/api/teams/join', data),

  

  getMyTeam: (eventId) => api.get(`/api/teams/event/${eventId}`),

  

  getTeamMessages: (teamId) => api.get(`/api/teams/${teamId}/messages`),

  

  getEventTeams: (eventId) => api.get(`/api/teams/event/${eventId}/all`),
};

export const calendarAPI = {
  

  exportSingle: (registrationId) =>
    api.get(`/api/calendar/registration/${registrationId}`, { responseType: 'blob' }),

  

  exportBatch: (registrationIds) =>
    api.post('/api/calendar/batch', { registrationIds }, { responseType: 'blob' }),
};

export const notificationsAPI = {
  
  getAll: (unreadOnly = false) =>
    api.get(`/api/notifications${unreadOnly ? '?unreadOnly=true' : ''}`),

  
  markRead: (id) => api.put(`/api/notifications/${id}/read`),

  
  markAllRead: () => api.put('/api/notifications/read-all'),

  
  remove: (id) => api.delete(`/api/notifications/${id}`),
};

export default api;
