

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { onApiError } from '../services/api';
import '../styles/Toast.css';

const ToastContext = createContext(null);

let nextId = 1;

// Manages the toast queue and wires up the global API error listener
export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef({});

  

  // Adds a new toast with an auto-dismiss timer and returns its id
  const addToast = useCallback((message, type = 'info', duration = 5000) => {
    const id = nextId++;
    setToasts((prev) => [...prev, { id, message, type }]);

    
    timersRef.current[id] = setTimeout(() => {
      removeToast(id);
    }, duration);

    return id;
  }, []);

  // Cancels the dismiss timer and removes a toast from the list by id
  const removeToast = useCallback((id) => {
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  
  useEffect(() => {
    const unsubscribe = onApiError((message, type) => {
      addToast(message, type);
    });
    return unsubscribe;
  }, [addToast]);

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}

      {}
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

// Returns the toast context value; throws if called outside a ToastProvider
export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

export default ToastContext;
