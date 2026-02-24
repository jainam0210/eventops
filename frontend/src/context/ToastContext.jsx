/**
 * Toast Context
 * Global toast notification system for displaying success/error/info messages.
 *
 * Usage:
 *   const { addToast } = useToast();
 *   addToast('Something went wrong', 'error');
 *   addToast('Registration successful!', 'success');
 */

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { onApiError } from '../services/api';
import '../styles/Toast.css';

const ToastContext = createContext(null);

let nextId = 1;

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef({});

  /**
   * Add a toast notification
   * @param {string} message - Message to display
   * @param {'success'|'error'|'info'|'warning'} type - Toast type
   * @param {number} duration - Auto-dismiss duration in ms (default 5000)
   */
  const addToast = useCallback((message, type = 'info', duration = 5000) => {
    const id = nextId++;
    setToasts((prev) => [...prev, { id, message, type }]);

    // Auto-dismiss
    timersRef.current[id] = setTimeout(() => {
      removeToast(id);
    }, duration);

    return id;
  }, []);

  const removeToast = useCallback((id) => {
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Subscribe to API-level errors (fires from axios interceptor)
  useEffect(() => {
    const unsubscribe = onApiError((message, type) => {
      addToast(message, type);
    });
    return unsubscribe;
  }, [addToast]);

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}

      {/* Toast Container */}
      {toasts.length > 0 && (
        <div className="toast-container" aria-live="polite">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`toast toast--${toast.type}`}
              role="alert"
            >
              <span className="toast__icon">
                {toast.type === 'success' && 'OK'}
                {toast.type === 'error' && '!'}
                {toast.type === 'warning' && '!'}
                {toast.type === 'info' && 'i'}
              </span>
              <span className="toast__message">{toast.message}</span>
              <button
                className="toast__close"
                onClick={() => removeToast(toast.id)}
                type="button"
                aria-label="Dismiss"
              >
                x
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
};

/**
 * Hook to access the toast system
 * @returns {{ addToast: Function, removeToast: Function }}
 */
export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

export default ToastContext;
